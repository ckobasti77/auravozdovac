"""
Aura Voždovac — procedural texture set for the round-06 model.

  blender -b --factory-startup --python scripts/blender/aura_textures.py -- assets/blender/textures

Everything is generated here (no downloads): tileable surface maps come from
FFT-filtered periodic noise, the interior and foliage atlases are small Cycles
renders. All maps are <= 1024 px so they can be packed into the web GLB.
"""
import math
import os
import random
import sys

import bpy
import numpy as np
from mathutils import Vector

OUT = os.path.abspath(sys.argv[sys.argv.index("--") + 1])
ONLY = set(sys.argv[sys.argv.index("--") + 2:])
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(32)


# --------------------------------------------------------------------------- numpy helpers
def noise(n, lo, hi, slope=1.0, stretch=(1.0, 1.0), seed=None):
    """Periodic band-limited noise, zero mean / unit std. lo..hi = cycles per tile."""
    r = rng if seed is None else np.random.default_rng(seed)
    f = np.fft.fft2(r.standard_normal((n, n)))
    k = np.fft.fftfreq(n) * n
    ky, kx = np.meshgrid(k * stretch[1], k * stretch[0], indexing="ij")
    kk = np.hypot(kx, ky)
    amp = np.where((kk >= lo) & (kk <= hi), 1.0 / np.maximum(kk, 1e-6) ** slope, 0)
    out = np.real(np.fft.ifft2(f * amp))
    return (out - out.mean()) / (out.std() + 1e-9)


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def hexrgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def mix(a, b, t):
    return a * (1 - t[..., None]) + b * t[..., None]


def save(name, rgb, alpha=None):
    h, w = rgb.shape[:2]
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = np.clip(rgb, 0, 1)
    if alpha is not None:
        px[..., 3] = alpha
    img = bpy.data.images.new(name, w, h, alpha=alpha is not None)
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw = os.path.join(OUT, name + ".png")
    img.file_format = "PNG"
    img.save()
    print("TEX", name, w, h)


def normal_map(height, strength):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    v = np.stack([-dx, -dy, np.ones_like(height)], -1)
    v /= np.linalg.norm(v, axis=-1, keepdims=True)
    return v * 0.5 + 0.5


def down(a, f):
    h, w = a.shape[:2]
    return a.reshape(h // f, f, w // f, f, *a.shape[2:]).mean((1, 3))


# --------------------------------------------------------------------------- surfaces
def travertine():
    n = 1024  # 3.0 m tile
    cloud = noise(n, 1, 7, 1.3)
    mid = noise(n, 6, 40, 1.0)
    fine = noise(n, 60, 400, 0.4)
    ridged = 1 - np.abs(noise(n, 14, 90, 0.9))
    patch = smooth(noise(n, 3, 10, 0.8), 0.75, 1.7)  # scattered "fossil" blotches
    veins = smooth(ridged, 0.70, 0.98) * patch
    pits = smooth(noise(n, 70, 220, 0.2), 2.15, 2.9) * (0.35 + 0.65 * patch)
    base = mix(hexrgb("#c2ae90"), hexrgb("#d1c0a4"), smooth(cloud, -1.6, 1.6))
    base = mix(base, hexrgb("#ad9672"), 0.36 * smooth(mid, 0.2, 2.2))
    base = mix(base, hexrgb("#80613d"), 0.62 * veins)
    base = mix(base, hexrgb("#5f4a32"), 0.80 * pits)
    base *= (1 + 0.012 * fine)[..., None]
    save("T_Travertine_BC", base)
    height = 0.10 * mid + 0.05 * fine - 0.9 * veins - 2.2 * pits
    save("T_Travertine_N", normal_map(height, 0.55))
    rough = np.clip(0.66 + 0.05 * mid + 0.14 * veins + 0.2 * pits, 0.45, 0.95)
    orm = np.stack([np.ones_like(rough), rough, np.zeros_like(rough)], -1)
    save("T_Travertine_ORM", down(orm, 2))


def wood():
    n = 512  # 0.64 m across grain (u) x 2.56 m along grain (v)
    tone = noise(n, 1, 9, 0.6, (1, 9))
    grain = noise(n, 10, 200, 0.7, (1, 18))
    pores = smooth(noise(n, 60, 250, 0.1, (1, 10)), 1.4, 2.6)
    base = mix(hexrgb("#95704a"), hexrgb("#b99571"), smooth(tone, -1.8, 1.8))
    base = mix(base, hexrgb("#76553a"), 0.40 * smooth(grain, 0.1, 2.0))
    base = mix(base, hexrgb("#5a402a"), 0.45 * pores)
    save("T_Wood_BC", base)


def plaster():
    n = 512  # 1.5 m tile
    h = noise(n, 20, 160, 0.6) + 0.5 * noise(n, 120, 250, 0.1)
    save("T_Plaster_N", normal_map(h, 0.11))


def paving():
    n = 1024  # 2.4 m tile, rows of 0.40 / 0.20 m, mixed lengths
    c = np.zeros((n, n))
    joint = np.ones((n, n))
    r = random.Random(7)
    m = n / 2.4
    y = 0.0
    rows = [0.4, 0.2, 0.4, 0.2, 0.4, 0.4, 0.2, 0.2]
    g = 0.007
    yy, xx = np.meshgrid((np.arange(n) + .5) / m, (np.arange(n) + .5) / m, indexing="ij")
    for hgt in rows:
        lens, tot = [], 0
        while tot < 2.4 - 1e-6:
            L = r.choice([0.4, 0.6, 0.6, 0.8])
            if 2.4 - tot - L < 0.39:
                L = 2.4 - tot
            lens.append(L)
            tot += L
        x = r.choice([0, 0.15, 0.3])
        for L in lens:
            dx = (xx - x) % 2.4
            inside = (dx < L) & (yy >= y) & (yy < y + hgt)
            edge = np.minimum.reduce([dx, L - dx, yy - y, y + hgt - yy])
            c[inside] = r.gauss(0, 1)
            joint[inside] = smooth(edge, g * 0.4, g * 1.3)[inside]
            x += L
        y += hgt
    speck = noise(n, 40, 400, 0.3)
    cloud = noise(n, 1, 8, 1.0)
    base = mix(hexrgb("#a79f95"), hexrgb("#cdc6bb"), smooth(c, -1.7, 1.7))
    base *= (1 + 0.025 * speck + 0.02 * cloud)[..., None]
    base = mix(hexrgb("#6f685f"), base, joint)
    save("T_Paving_BC", base)
    save("T_Paving_N", down(normal_map(joint * 2.4 + 0.05 * speck, 0.6), 2))


def grass():
    n = 512  # 2 m tile
    a = noise(n, 8, 60, 0.6)
    b = noise(n, 50, 250, 0.2)
    base = mix(hexrgb("#47532f"), hexrgb("#5f6c40"), smooth(a, -1.8, 1.8))
    base = mix(base, hexrgb("#2f3a20"), 0.55 * smooth(b, 0.2, 2.0))
    base = mix(base, hexrgb("#7f8a56"), 0.40 * smooth(-b, 0.9, 2.4))
    save("T_Grass_BC", base)


# --------------------------------------------------------------------------- Cycles helpers
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    pr = bpy.context.preferences.addons["cycles"].preferences
    pr.compute_device_type = "OPTIX"
    pr.get_devices()
    for d in pr.devices:
        d.use = d.type == "OPTIX"
    s.cycles.device = "GPU"
    s.view_settings.view_transform = "Standard"
    s.render.resolution_percentage = 100
    s.world = bpy.data.worlds.new("W")
    s.world.use_nodes = True
    return s


def bg(s, col, strength):
    n = next(n for n in s.world.node_tree.nodes if n.type == "BACKGROUND")
    n.inputs[0].default_value = (*col, 1)
    n.inputs[1].default_value = strength


def mat(name, col, rough=0.7, emit=0.0, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*col, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*col, 1)
        b.inputs["Emission Strength"].default_value = emit
    return m


def box(x0, x1, y0, y1, z0, z1, m):
    v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me = bpy.data.meshes.new("b")
    me.from_pydata(v, [], f)
    me.materials.append(m)
    o = bpy.data.objects.new("b", me)
    bpy.context.scene.collection.objects.link(o)
    return o


def cyl(x, y, z0, z1, r, m, r2=None, seg=24):
    r2 = r if r2 is None else r2
    v = [(x + r * math.cos(a), y + r * math.sin(a), z0) for a in [i * math.tau / seg for i in range(seg)]]
    v += [(x + r2 * math.cos(a), y + r2 * math.sin(a), z1) for a in [i * math.tau / seg for i in range(seg)]]
    f = [(i, (i + 1) % seg, seg + (i + 1) % seg, seg + i) for i in range(seg)]
    f += [tuple(range(seg))[::-1], tuple(range(seg, 2 * seg))]
    me = bpy.data.meshes.new("c")
    me.from_pydata(v, [], f)
    me.materials.append(m)
    o = bpy.data.objects.new("c", me)
    bpy.context.scene.collection.objects.link(o)


def light(kind, loc, energy, col, size=0.1, rot=(0, 0, 0)):
    d = bpy.data.lights.new("l", kind)
    d.energy = energy
    d.color = col
    if kind == "AREA":
        d.size = size
    else:
        d.shadow_soft_size = size
    o = bpy.data.objects.new("l", d)
    o.location = loc
    o.rotation_euler = rot
    bpy.context.scene.collection.objects.link(o)


WARM = (1.0, 0.62, 0.30)


def room(kind, seed, w, h, d):
    """Build one room: opening at y=0, depth +y."""
    r = random.Random(seed)
    lit = kind != "dim"
    wall = mat("wall", r.choice([(.55, .50, .44), (.42, .40, .38), (.60, .54, .46), (.34, .33, .33)]), 0.9)
    floor = mat("floor", (.22, .13, .07), 0.45)
    white = mat("white", (.75, .73, .70), 0.8)
    dark = mat("dark", (.03, .03, .035), 0.5)
    oak = mat("oak", (.36, .20, .09), 0.5)
    fabric = mat("fabric", r.choice([(.30, .29, .28), (.12, .16, .17), (.45, .38, .30)]), 0.95)
    t = .1
    box(0, w, d, d + t, 0, h, wall)
    box(-t, 0, 0, d, 0, h, wall)
    box(w, w + t, 0, d, 0, h, wall)
    box(0, w, 0, d, -t, 0, floor)
    box(0, w, 0, d, h, h + t, white)
    shade = mat("shade", (1.0, .70, .42), 0.8, 5.0 if lit else 0.0)
    if kind in ("lit", "dim"):
        style = r.randrange(4)
        sx = r.uniform(.15, .5)
        if style in (0, 3):  # sofa, floor lamp, pictures
            box(sx, sx + 1.7, d - 1.0, d - .15, .12, .45, fabric)
            box(sx, sx + 1.7, d - .35, d - .12, .45, .85, fabric)
            lx = min(w - .3, sx + 2.0)
            cyl(lx, d - .5, 0, 1.45, .015, dark)
            cyl(lx, d - .5, 1.35, 1.65, .20, shade, .13)
            if lit:
                light("POINT", (lx, d - .5, 1.30), 26, WARM, .12)
            for _ in range(r.randint(3, 6)):
                px, pz, s = r.uniform(.2, w - .7), r.uniform(1.15, 1.95), r.uniform(.2, .42)
                box(px, px + s, d - .03, d, pz, pz + s * r.uniform(.8, 1.4), dark)
                box(px + .03, px + s - .03, d - .035, d, pz + .03, pz + s * .8 - .03, white)
        elif style == 1:  # dining table and pendant
            box(.5, w - .5, 1.2, 2.0, .70, .75, oak)
            for cx in (.8, w / 2, w - .8):
                box(cx - .2, cx + .2, 2.05, 2.45, .42, .46, dark)
                box(cx - .2, cx + .2, 2.42, 2.46, .46, .95, dark)
            cyl(w / 2, 1.6, 1.75, h, .008, dark)
            cyl(w / 2, 1.6, 1.55, 1.80, .26, shade, .08)
            if lit:
                light("POINT", (w / 2, 1.6, 1.48), 30, WARM, .12)
            box(.2, 1.5, d - .35, d, 0, 2.1, oak)
        else:  # bookshelf wall
            box(.15, w - .15, d - .32, d, 0, .5, oak)
            for zz in (.5, .9, 1.3, 1.7, 2.1):
                box(.15, w - .15, d - .3, d, zz, zz + .03, oak)
                x = .2
                while x < w - .3:
                    bw = r.uniform(.03, .08)
                    if r.random() < .72:
                        c = r.choice([(.5, .45, .4), (.2, .1, .06), (.1, .14, .16), (.6, .56, .5)])
                        box(x, x + bw, d - .25, d - .03, zz + .03, zz + r.uniform(.2, .33), mat("bk", c, .9))
                    x += bw + .005
            cyl(w - .6, d - .9, 0, 1.4, .015, dark)
            cyl(w - .6, d - .9, 1.3, 1.6, .2, shade, .13)
            if lit:
                light("POINT", (w - .6, d - .9, 1.25), 24, WARM, .12)
    elif kind == "shop":
        led = mat("led", (1.0, .80, .58), .5, 7.0)
        for k in range(3):
            yy = .7 + k * 1.0
            box(.3, w - .3, yy, yy + .05, h - .03, h - .02, led)
        box(w * .55, w * .92, 1.9, 2.5, 0, 1.05, oak)
        box(w * .53, w * .94, 1.85, 2.55, 1.05, 1.10, white)
        for zz in (.6, 1.1, 1.6, 2.1):
            box(.2, w * .48, d - .4, d, zz, zz + .04, oak)
            x = .3
            while x < w * .46:
                s = r.uniform(.08, .2)
                c = r.choice([(.7, .6, .5), (.35, .18, .10), (.15, .25, .22), (.8, .75, .7)])
                box(x, x + s, d - .3, d - .08, zz + .04, zz + r.uniform(.15, .38), mat("g", c, .6))
                x += s + r.uniform(.03, .12)
        for k in range(3):
            px = w * (.58 + .13 * k)
            cyl(px, 2.2, 2.2, h, .006, dark)
            cyl(px, 2.2, 2.0, 2.22, .12, shade, .05)
            light("POINT", (px, 2.2, 1.95), 12, WARM, .06)
        for k in range(2):
            tx = w * (.12 + .22 * k)
            cyl(tx, 1.2, .70, .74, .32, oak)
            cyl(tx, 1.2, 0, .70, .03, dark)
    elif kind == "lobby":
        led = mat("led", (1.0, .78, .55), .5, 8.0)
        box(0, w, d - .04, d, 0, h, oak)
        for k in range(int(w / .1)):
            box(k * .1, k * .1 + .05, d - .10, d - .04, 0, h, oak)
        box(.4, w - .4, 1.0, 1.06, h - .03, h - .02, led)
        box(.4, w - .4, 2.4, 2.46, h - .03, h - .02, led)
        box(w * .55, w * .80, d - .14, d - .1, 0, 2.2, dark)
        box(w * .12, w * .42, 2.2, 2.6, 0, .45, fabric)
        cyl(w * .9, 2.5, 0, .5, .16, white, .2)
    light("AREA", (w / 2, -1.2, h * .75), 14 if lit else 46, (.75, .86, 1.0), 2.2, (math.radians(80), 0, 0))


def interiors():
    """4x4 atlas: rows 0-1 = 8 flats (4 lit, 4 dim); rows 2-3 = 4 wide cells (3 shops, lobby)."""
    atlas = np.zeros((1024, 1024, 3), np.float32)
    jobs = [("lit", s, 2.85, 2.6, 3.2, i % 4, 0, 256) for i, s in enumerate((3, 11, 5, 8))]
    jobs += [("dim", s, 2.85, 2.6, 3.2, i % 4, 1, 256) for i, s in enumerate((21, 14, 33, 47))]
    jobs += [("shop", 1, 5.7, 3.0, 4.2, 0, 2, 512), ("shop", 2, 5.7, 3.0, 4.2, 2, 2, 512),
             ("shop", 4, 5.7, 3.0, 4.2, 0, 3, 512), ("lobby", 5, 5.7, 3.0, 4.2, 2, 3, 512)]
    for kind, seed, w, h, d, cx, cy, pw in jobs:
        s = reset()
        bg(s, (.5, .6, .75), .05)
        room(kind, seed, w, h, d)
        cam = bpy.data.cameras.new("c")
        o = bpy.data.objects.new("c", cam)
        s.collection.objects.link(o)
        dist = 6.0
        o.location = (w / 2, -dist, h * .5)
        o.rotation_euler = (math.pi / 2, 0, 0)
        cam.sensor_fit = "HORIZONTAL"
        cam.angle = 2 * math.atan(w / 2 / dist)
        s.camera = o
        s.render.resolution_x = pw
        s.render.resolution_y = 256
        s.render.pixel_aspect_y = (h / 256) / (w / pw)
        s.cycles.samples = 256
        s.cycles.use_denoising = True
        tmp = os.path.join(OUT, "_tmp.png")
        s.render.filepath = tmp
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(tmp)
        px = np.empty(pw * 256 * 4, np.float32)
        im.pixels.foreach_get(px)
        atlas[1024 - (cy + 1) * 256:1024 - cy * 256, cx * 256:cx * 256 + pw] = px.reshape(256, pw, 4)[..., :3]
        os.remove(tmp)
    save("T_Interior_Atlas", atlas)


# --------------------------------------------------------------------------- foliage
def leaf(verts, faces, cols, pos, direc, size, width, col, up):
    """One leaf: folded 6-gon, coloured by face."""
    direc = direc.normalized()
    side = direc.cross(up)
    side = side.normalized() if side.length > 1e-4 else Vector((1, 0, 0))
    n = side.cross(direc)
    i = len(verts)
    for a, b, c in ((0, 0, 0), (.35, .5, .10), (.72, .34, .06), (1, 0, -.02), (.72, -.34, .06), (.35, -.5, .10)):
        verts.append(pos + direc * a * size + side * b * size * width + n * c * size)
    faces += [(i, i + 1, i + 2, i + 3), (i, i + 3, i + 4, i + 5)]
    cols += [[c * 1.10 for c in col], [c * .84 for c in col]]


def foliage():
    """2x2 atlas of 512 px cells: green spray | pink blossom / grass tuft | shrub."""
    atlas = np.zeros((1024, 1024, 4), np.float32)
    r = random.Random(5)
    up = Vector((0, -1, 0))

    def twig(V, F, C, a, b, w, col):
        d = (b - a).normalized()
        s = Vector((-d.z, 0, d.x)) * w
        i = len(V)
        V += [a - s, a + s, b + s * .4, b - s * .4]
        F.append((i, i + 1, i + 2, i + 3))
        C.append(col)

    def spray(V, F, C, n, size, width, pal, rad=.43):
        o = Vector((0, 0, -.42))
        for k in range(8):
            ang = math.radians(-62 + k * 17.7 + r.uniform(-5, 5))
            tip = o + Vector((math.sin(ang), 0, math.cos(ang))) * r.uniform(.62, .88)
            twig(V, F, C, o, tip, .006, (.16, .10, .06))
            for _ in range(n):
                t = r.uniform(.22, 1.0)
                p = o.lerp(tip, t) + Vector((r.gauss(0, .035), r.uniform(-.1, .1), r.gauss(0, .035)))
                if (p.x ** 2 + p.z ** 2) > rad ** 2:
                    continue
                a2 = ang + r.choice((-1, 1)) * r.uniform(.3, 1.3)
                dv = Vector((math.sin(a2), r.uniform(-.5, .3), math.cos(a2)))
                c = r.choice(pal)
                j = r.uniform(.8, 1.2)
                leaf(V, F, C, p, dv, size * r.uniform(.7, 1.2), width, [x * j for x in c], up)

    for cell in range(4):
        V, F, C = [], [], []
        if cell == 0:
            spray(V, F, C, 17, .115, .62, [(.13, .25, .05), (.17, .31, .07), (.10, .19, .04), (.24, .36, .09)])
        elif cell == 1:
            spray(V, F, C, 5, .09, .5, [(.15, .24, .07), (.11, .18, .05)])
            for _ in range(95):
                a, q = r.uniform(0, math.tau), .41 * math.sqrt(r.random())
                p = Vector((q * math.cos(a), r.uniform(-.25, -.1), q * math.sin(a)))
                c = r.choice([(.78, .30, .46), (.86, .46, .60), (.66, .20, .36), (.92, .62, .72)])
                rot = r.uniform(0, math.tau)
                for k in range(5):
                    an = rot + k * math.tau / 5
                    leaf(V, F, C, p, Vector((math.cos(an), -.15, math.sin(an))), r.uniform(.036, .05), .95, c, up)
        elif cell == 2:
            for _ in range(130):
                x0 = r.gauss(0, .045)
                lean = r.gauss(0, .42)
                hgt = r.uniform(.5, .92)
                c = r.choice([(.20, .30, .09), (.30, .38, .14), (.14, .22, .06), (.42, .42, .20)])
                pts = []
                for k in range(8):
                    t = k / 7
                    pts.append(Vector((x0 + lean * t * t * .9, r.uniform(-.1, .1) if k == 0 else 0, -.47 + hgt * (t - .22 * abs(lean) * t * t))))
                for k in range(7):
                    if max(abs(pts[k + 1].x), abs(pts[k + 1].z)) < .48:
                        twig(V, F, C, pts[k], pts[k + 1], .0065 * (1 - k / 7.5), [q * (.6 + .6 * k / 7) for q in c])
        else:
            for _ in range(620):
                a, q = r.uniform(0, math.tau), .42 * math.sqrt(r.random())
                p = Vector((q * math.cos(a), r.uniform(-.3, 0), q * math.sin(a)))
                an = a + r.uniform(-1.2, 1.2)
                c = r.choice([(.08, .17, .04), (.11, .22, .05), (.15, .27, .07), (.06, .12, .03)])
                leaf(V, F, C, p, Vector((math.cos(an), -.2, math.sin(an))), r.uniform(.045, .075), .6, c, up)
        s = reset()
        s.render.film_transparent = True
        bg(s, (0, 0, 0), 0)
        me = bpy.data.meshes.new("f")
        me.from_pydata(V, [], F)
        ca = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
        for poly, c in zip(me.polygons, C):
            for li in poly.loop_indices:
                ca.data[li].color = (*c, 1)
        m = bpy.data.materials.new("e")
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        a = nt.nodes.new("ShaderNodeVertexColor")
        a.layer_name = "Col"
        em = nt.nodes.new("ShaderNodeEmission")
        ou = nt.nodes.new("ShaderNodeOutputMaterial")
        nt.links.new(a.outputs[0], em.inputs[0])
        nt.links.new(em.outputs[0], ou.inputs[0])
        me.materials.append(m)
        s.collection.objects.link(bpy.data.objects.new("f", me))
        cam = bpy.data.cameras.new("c")
        cam.type = "ORTHO"
        cam.ortho_scale = 1.0
        o = bpy.data.objects.new("c", cam)
        o.location = (0, -3, 0)
        o.rotation_euler = (math.pi / 2, 0, 0)
        s.collection.objects.link(o)
        s.camera = o
        s.render.resolution_x = s.render.resolution_y = 512
        s.cycles.samples = 64
        s.cycles.use_denoising = False
        tmp = os.path.join(OUT, "_tmp.png")
        s.render.image_settings.color_mode = "RGBA"
        s.render.filepath = tmp
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(tmp)
        im.alpha_mode = "CHANNEL_PACKED"
        px = np.empty(512 * 512 * 4, np.float32)
        im.pixels.foreach_get(px)
        px = px.reshape(512, 512, 4)
        os.remove(tmp)
        # bleed colour outwards so mip-mapped edges never go dark
        col, al = px[..., :3].copy(), px[..., 3]
        w = (al > .5).astype(np.float32)
        acc = col * w[..., None]
        for _ in range(24):
            aw = sum(np.roll(w, sh, ax) for ax in (0, 1) for sh in (-1, 1))
            ac = sum(np.roll(acc, sh, ax) for ax in (0, 1) for sh in (-1, 1))
            new = (w == 0) & (aw > 0)
            acc[new] = ac[new] / aw[new][..., None]
            w[new] = 1
        mean = col[al > .5].mean(0)
        acc[w == 0] = mean
        cx, cy = cell % 2, cell // 2
        y0 = 1024 - (cy + 1) * 512
        atlas[y0:y0 + 512, cx * 512:cx * 512 + 512, :3] = acc
        atlas[y0:y0 + 512, cx * 512:cx * 512 + 512, 3] = al
    save("T_Foliage_Atlas", atlas[..., :3], atlas[..., 3])


def sign():
    """Garage sign board, drawn with simple shapes (P / clearance / speed / arrow)."""
    w, h = 512, 128
    y, x = np.meshgrid(np.arange(h), np.arange(w), indexing="ij")
    img = np.ones((h, w, 3)) * hexrgb("#e9ebee")

    def disc(cx, r0, r1, c):
        d = np.hypot(x - cx, y - 64)
        img[(d >= r0) & (d < r1)] = hexrgb(c)

    def rect(x0, x1, y0, y1, c):
        img[(x >= x0) & (x < x1) & (y >= y0) & (y < y1)] = hexrgb(c)

    rect(22, 106, 22, 106, "#1c56a6")
    rect(46, 57, 34, 94, "#ffffff")
    d = np.hypot(x - 62, y - 77)
    img[(d < 18) & (d > 8) & (x > 55)] = 1
    for cx in (164, 260):
        disc(cx, 0, 44, "#ffffff")
        disc(cx, 34, 44, "#c3272b")
    glyph = {"2": "111001111100111", "0": "111101101101111", ".": "000000000000010"}

    def text(cx, t, k):
        x0 = cx - (len(t) * 4 - 1) * k / 2
        for i, ch in enumerate(t):
            for q, bit in enumerate(glyph[ch]):
                if bit == "1":
                    px, py = x0 + (i * 4 + q % 3) * k, 64 + (2.5 - q // 3) * k
                    rect(px, px + k, py - k, py, "#1b1b1d")

    text(164, "20", 7)
    text(260, "2.2", 5)
    rect(320, 404, 22, 106, "#1c56a6")
    rect(356, 368, 32, 74, "#ffffff")
    img[(y >= 70) & (y < 98) & (np.abs(x - 362) < (98 - y))] = 1
    disc(452, 0, 44, "#1c56a6"); disc(452, 34, 44, "#c3272b")
    img[(np.hypot(x - 452, y - 64) < 36) & (np.abs((x - 452) - (y - 64)) < 7)] = hexrgb("#c3272b")
    save("T_Garage_Sign", img)


JOBS = dict(travertine=travertine, wood=wood, plaster=plaster, paving=paving, grass=grass,
            interiors=interiors, foliage=foliage, sign=sign)
for name, fn in JOBS.items():
    if not ONLY or name in ONLY:
        fn()
