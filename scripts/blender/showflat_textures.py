"""
Aura show flat (A-504) — procedural texture set. Nothing is downloaded.

  blender -b --factory-startup --python scripts/blender/showflat_textures.py -- assets/blender/textures/showflat [T_Name ...]
"""
import os
import sys

import bpy
import numpy as np

ARGS = sys.argv[sys.argv.index("--") + 1:]
OUT, ONLY = os.path.abspath(ARGS[0]), set(ARGS[1:])
os.makedirs(OUT, exist_ok=True)


def noise(n, lo, hi, slope=1.0, sx=1.0, sy=1.0, seed=0):
    """Periodic band-limited noise (zero mean, unit std). sx/sy > 1 stretch features along that axis."""
    r = np.random.default_rng(seed)
    f = np.fft.fft2(r.standard_normal((n, n)))
    k = np.fft.fftfreq(n) * n
    ky, kx = np.meshgrid(k * sy, k * sx, indexing="ij")
    kk = np.hypot(kx, ky)
    f *= np.where((kk >= lo) & (kk <= hi), 1 / np.maximum(kk, 1e-6) ** slope, 0)
    o = np.real(np.fft.ifft2(f))
    return (o - o.mean()) / (o.std() + 1e-9)


def ss(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def rgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def mix(a, b, t):
    return a * (1 - t[..., None]) + b * t[..., None]


def save(name, px):
    h, w = px.shape[:2]
    a = np.ones((h, w, 4), np.float32)
    a[..., :3] = np.clip(px, 0, 1)
    im = bpy.data.images.new(name, w, h)
    im.pixels.foreach_set(a.ravel())
    im.filepath_raw = os.path.join(OUT, name + ".png")
    im.file_format = "PNG"
    im.save()
    print("TEX", name, w, h)


def nmap(h, s):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * s
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * s
    v = np.stack([-dx, -dy, np.ones_like(h)], -1)
    return v / np.linalg.norm(v, axis=-1, keepdims=True) * .5 + .5


def samp(a, x, y):
    """Periodic lookup in pixel units."""
    n = a.shape[0]
    return a[np.mod(y.astype(np.int64), n), np.mod(x.astype(np.int64), n)]


def grid(n):
    y, x = np.mgrid[0:n, 0:n]
    return (x + .5) / n, (y + .5) / n


# ---------------------------------------------------------------- wood
def oak_fields(n, seed=1):
    """(tone, pores) of flat-sawn oak, grain along +y."""
    x, _ = grid(n)
    warp = noise(n, 1, 6, 1.6, 1, 5, seed) * .05 + noise(n, 2, 14, 1.4, 1, 7, seed + 1) * .012
    ring = np.sin(2 * np.pi * (x * 9 + warp * 22))
    ring = .5 + .5 * ring
    ring = ring ** 2.2
    fine = noise(n, 20, n / 2, .55, 1, 34, seed + 2)
    broad = noise(n, 1, 8, 1.2, 1, 5, seed + 3)
    pores = ss(noise(n, 60, n / 2, .2, 1, 22, seed + 4), 1.15, 2.3)
    tone = .42 * ring + .13 * fine + .12 * broad
    tone = (tone - tone.mean()) / tone.std()
    return tone, pores


def oak_rgb(tone, pores, light, mid, dark):
    t = np.clip(.5 + tone * .19, 0, 1)
    c = np.where((t < .5)[..., None], mix(rgb(light), rgb(mid), t * 2), mix(rgb(mid), rgb(dark), t * 2 - 1))
    return c * (1 - .20 * pores[..., None])


def oak():  # 1.0 x 1.0 m veneer, grain along v
    save("T_Oak_BC", oak_rgb(*oak_fields(1024, 5), "#c7a178", "#b48c62", "#97704c"))


def chevron():  # 2.0 x 2.0 m, 0.5 m columns, 16 boards per column
    n = 2048
    tone, pores = oak_fields(2048, 21)
    x, y = grid(n)
    col = np.floor(x * 4).astype(int)
    sgn = np.where(col % 2 == 0, 1, -1)
    lx = x * 4 - col  # 0..1 inside the column (0.5 m)
    t = y * 16 + sgn * (lx - .5) * 4  # 0.5 m rise per column = 4 boards (45 degrees)
    idx = np.floor(t)
    fr = t - idx
    bid = (np.mod(idx, 16) + col * 16).astype(int)
    r = np.random.default_rng(4)
    ox, oy, sh, hue = r.random(64) * n, r.random(64) * n, r.normal(0, 1, 64), r.normal(0, 1, 64)
    # board-local pixels: across = perpendicular distance, along = run
    across = fr * .125 / np.sqrt(2) * n * .9
    along = lx * .5 * np.sqrt(2) * n * .5
    T, P = samp(tone, across + ox[bid], along + oy[bid]), samp(pores, across + ox[bid], along + oy[bid])
    c = oak_rgb(T * .85 + sh[bid] * .75, P, "#cfa97e", "#bc9267", "#9c7450")
    c = c * (1 + hue[bid][..., None] * np.array([.012, 0, -.02]))
    edge = np.minimum(fr, 1 - fr) * .125 / np.sqrt(2)  # metres to the long joint
    cedge = np.minimum(lx, 1 - lx) * .5
    j = 1 - ss(np.minimum(edge, cedge), .0004, .0022)
    c = mix(c, rgb("#5f3f24"), j * .75)
    save("T_FloorChevron_BC", c)


# ---------------------------------------------------------------- stone
def marble():  # 1.6 x 1.6 m warm white quartz
    n = 1024
    w = noise(n, 1, 10, 1.5, seed=30) * 34
    w2 = noise(n, 1, 10, 1.5, seed=31) * 34
    yy, xx = np.mgrid[0:n, 0:n]

    def vein(seed, lo, hi, k):
        a = samp(noise(n, lo, hi, 1.7, seed=seed), xx + w, yy + w2)
        return np.exp(-(a / k) ** 2)

    big = vein(32, 1, 6, .06) * ss(noise(n, 1, 4, 1, seed=33), -1.2, .5)
    thin = vein(34, 2, 12, .03) * ss(noise(n, 1, 5, 1, seed=35), -.8, 1)
    cloud = noise(n, 1, 20, 1.5, seed=36)
    c = mix(rgb("#ece6dc"), rgb("#ddd4c7"), ss(cloud, -1, 2))
    c = mix(c, rgb("#9b8a78"), big * .62)
    c = mix(c, rgb("#b58d5e"), thin * .5)
    save("T_Marble_BC", c + noise(n, 100, 400, 0, seed=37)[..., None] * .004)


def plaster():  # 2.5 x 2.5 m microcement, as on the client's living-room wall
    n = 1024
    a = noise(n, 1, 12, 1.25, seed=40) + .45 * noise(n, 8, 90, .9, seed=41)
    c = mix(rgb("#c9beaf"), rgb("#b1a595"), ss(a, -2.4, 2.6))
    sp = ss(noise(n, 60, 300, .4, seed=42), 1.9, 3.2)
    save("T_Plaster_BC", mix(c, rgb("#877b6c"), sp * .35))


def tile():  # 2.4 x 2.4 m: eight 0.6 x 1.2 m porcelain slabs
    n = 1024
    x, y = grid(n)
    ix, iy = np.floor(x * 4).astype(int), np.floor(y * 2).astype(int)
    r = np.random.default_rng(8)
    ox, oy, sh = r.random((2, 4)) * n, r.random((2, 4)) * n, r.normal(0, 1, (2, 4))
    a = noise(n, 1, 14, 1.15, seed=50) + .5 * noise(n, 10, 120, .7, seed=51)
    yy, xx = np.mgrid[0:n, 0:n]
    A = samp(a, xx + ox[iy, ix], yy + oy[iy, ix]) + sh[iy, ix] * .28
    c = mix(rgb("#d0c7ba"), rgb("#b7ad9f"), ss(A, -2.4, 2.6))
    pit = ss(samp(noise(n, 50, 260, .4, seed=52), xx + oy[iy, ix], yy), 2.0, 3)
    c = mix(c, rgb("#8d8172"), pit * .4)
    d = np.minimum(np.minimum(x * 4 - ix, 1 - (x * 4 - ix)) * .6, np.minimum(y * 2 - iy, 1 - (y * 2 - iy)) * 1.2)
    save("T_BathTile_BC", mix(c, rgb("#8b8072"), (1 - ss(d, .0012, .0034)) * .85))


# ---------------------------------------------------------------- textiles
def fabric():
    n = 512
    x, y = grid(n)
    # linen, 0.25 m tile
    k = 64
    j = noise(n, 2, 40, .8, seed=60) * .25
    w = np.sin(2 * np.pi * x * k + j) * np.sign(np.sin(2 * np.pi * y * k / 2)) + np.sin(2 * np.pi * y * k + j) * .8
    slub = noise(n, 4, 120, .5, 1, 14, 61) + noise(n, 4, 120, .5, 14, 1, 62)
    v = .94 + .017 * w + .016 * slub
    save("T_Linen_BC", np.repeat(v[..., None], 3, 2))
    save("T_Linen_N", nmap(w * .5 + slub * .25, .55))
    # boucle, 0.3 m tile: looped yarn blobs
    a = noise(n, 22, 60, .2, seed=63)
    b = noise(n, 40, 130, .4, seed=64)
    h = np.abs(a) * .8 + b * .25
    h = (h - h.mean()) / h.std()
    save("T_Boucle_BC", np.repeat(np.clip(.88 + .05 * h, 0, 1)[..., None], 3, 2))
    save("T_Boucle_N", nmap(h, .65))


def rug():  # whole rug 0..1
    n = 1024
    x, y = grid(n)
    a = noise(n, 1, 7, 1.3, seed=70)
    b = noise(n, 1, 9, 1.3, seed=71)
    worn = ss(noise(n, 4, 90, .75, seed=72), -1.2, 1.6)
    c = mix(rgb("#ddd2c0"), rgb("#cdbfaa"), ss(a, -1.5, 1.5))
    arc = lambda cx, cy, r, w: np.exp(-((np.hypot(x - cx, y - cy) - r) / w) ** 4)
    shape = np.zeros((n, n))
    for cx, cy, r in ((.12, .2, .42), (.95, .85, .5), (.6, .05, .25)):
        for q in range(3):
            shape = np.maximum(shape, arc(cx, cy, r - q * .055, .011))
    c = mix(c, rgb("#a98d70"), shape * worn * .75)
    c = mix(c, rgb("#b9785a"), ss(b, .9, 1.5) * worn * .38)
    e = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y))
    c = mix(c, rgb("#b39c80"), np.exp(-((e - .03) / .004) ** 4) * .8)
    pile = np.sin(2 * np.pi * y * 170) * .022 + noise(n, 90, 420, 0, seed=73) * .028
    save("T_Rug_BC", c * (1 + pile[..., None]))


# ---------------------------------------------------------------- art, leaf
def art():
    n = 768
    x, y = grid(n)
    g = lambda lo, hi, s, seed, sx=1, sy=1: noise(n, lo, hi, s, sx, sy, seed)
    # A: cream sheet with an ink / rust burst (the client's dining-room canvas)
    c = mix(rgb("#ece4d6"), rgb("#d8cab4"), ss(g(1, 10, 1.4, 80), -1.5, 2))
    d = x * 1.15 - y * .95 + g(1, 40, 1.25, 81) * .17
    c = mix(c, rgb("#c08a5c"), ss(d, .08, .3) * .75)
    c = mix(c, rgb("#39434f"), ss(d + g(3, 90, 1, 82) * .05, .26, .42))
    c = mix(c, rgb("#14191f"), ss(d + g(3, 120, .9, 83) * .07, .44, .62))
    c = mix(c, rgb("#d9a36b"), ss(g(12, 160, .8, 84), 1.7, 2.5) * ss(d, .1, .35))
    save("T_Art_A", c)
    # B: stacked arches, terracotta / sand / black
    c = np.ones((n, n, 3)) * rgb("#e9e0d1")
    wob = g(1, 6, 1.6, 85) * .004
    for r, col in ((.40, "#b86f4e"), (.315, "#e2c9a6"), (.235, "#2b2825"), (.15, "#cf9b6d")):
        q = np.where(y > .42, np.hypot(x - .5, y - .42), np.abs(x - .5)) + wob
        c = mix(c, rgb(col), (1 - ss(q, r - .004, r + .004)) * (y > .12))
    save("T_Art_B", c * (1 + .03 * g(60, 300, .2, 86)[..., None]))
    # C: colour fields
    c = np.ones((n, n, 3)) * rgb("#e6dccb")
    for x0, x1, y0, y1, col, s in ((.08, .46, .52, .93, "#c9a06a", 87), (.4, .93, .3, .66, "#8f5f45", 88),
                                   (.55, .9, .7, .92, "#2c2f33", 89), (.1, .52, .1, .42, "#a9a397", 90)):
        e = g(4, 90, 1.0, s) * .012
        m = ss(x + e, x0, x0 + .015) * ss(x1 - x + e, 0, .015) * ss(y + e, y0, y0 + .015) * ss(y1 - y + e, 0, .015)
        c = mix(c, rgb(col), m * (.82 + .12 * np.clip(g(2, 120, .8, s + 9), -1.4, 1.4)))
    save("T_Art_C", c * (1 + .03 * g(60, 300, .2, 99)[..., None]))


def art2():
    n = 768
    x, y = grid(n)
    g = lambda lo, hi, s, seed, sx=1, sy=1: noise(n, lo, hi, s, sx, sy, seed)
    # D: layered dunes
    c = mix(rgb("#efe7da"), rgb("#e3d3bd"), ss(y, .95, .5))
    c = mix(c, rgb("#d9a987"), 1 - ss(np.hypot((x - .66), (y - .68)), .085, .09))
    for k, (h, col) in enumerate((( .60, "#d8c3a6"), (.50, "#c29a78"), (.40, "#a5775c"), (.31, "#75604f"), (.235, "#3b3733"))):
        e = h + .055 * np.sin(2 * np.pi * (x * (.7 + .22 * k) + .31 * k)) + .012 * g(1, 9, 1.5, 100 + k)
        c = mix(c, rgb(col) * (1 + .035 * g(2, 200, .6, 110 + k)[..., None]), 1 - ss(y, e - .003, e + .003))
    save("T_Art_D", c * (1 + .02 * g(60, 300, .2, 120)[..., None]))
    # E: ink horizon on linen
    c = mix(rgb("#e8dfd0"), rgb("#d6c8b3"), ss(g(1, 14, 1.3, 121), -1.5, 2))
    d = np.abs(y - .47 - .03 * g(1, 5, 1.6, 122)) + .035 * g(3, 120, .9, 123, 1, 4)
    c = mix(c, rgb("#8d8577"), (1 - ss(d, .02, .24)) * .7)
    c = mix(c, rgb("#26282a"), 1 - ss(d, .0, .075))
    c = mix(c, rgb("#b98a5a"), np.exp(-((y - .53 - .03 * g(1, 5, 1.6, 122)) / .006) ** 2) * ss(g(2, 60, .9, 124, 1, 8), -.6, .6))
    save("T_Art_E", c * (1 + .025 * g(60, 300, .2, 125)[..., None]))


def leaf():  # u across, v along
    n = 256
    x, y = grid(n)
    u = np.abs(x - .5) * 2
    rib = np.sin((y * 26 + u * 5) * 2 * np.pi) * .5 + .5
    c = mix(rgb("#3f6b34"), rgb("#2c5229"), ss(noise(n, 1, 12, 1, seed=95), -1.5, 1.5))
    c = mix(c, rgb("#5d8845"), rib * .22)
    save("T_Leaf_BC", mix(c, rgb("#a9bd77"), np.exp(-(u / .045) ** 2) * .8))


for names, fn in ((("T_Oak_BC",), oak), (("T_FloorChevron_BC",), chevron), (("T_Marble_BC",), marble),
                  (("T_Plaster_BC",), plaster), (("T_BathTile_BC",), tile), (("T_Linen_BC", "T_Boucle_BC"), fabric),
                  (("T_Rug_BC",), rug), (("T_Art_A",), art), (("T_Art_D",), art2), (("T_Leaf_BC",), leaf)):
    if not ONLY or ONLY & set(names):
        fn()
