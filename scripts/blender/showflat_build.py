"""
Aura show flat (A-504) — rebuilds the interior inside the original shell.

  blender -b assets/blender/aura_showflat_qwen_backup.blend --python scripts/blender/showflat_build.py -- assets/blender/aura_showflat.blend

Contract with src/components/sites/auravozdovac/viewer3d/ShowFlatMode.tsx:
- origin, axes and the WALK_* names / zones stay as they were, floor top at z = 0
- the viewer centres the flat by its bounding box, so x = ±3.54 and y = -1.33..8.24 must not change
- the room teleport points stay free of furniture where the plan allows it (see FREE)
"""
import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import aura_lib as A  # noqa: E402
import showflat_lib as K  # noqa: E402
from showflat_lib import Item, R, T, arc, box, catmull, curtain, cyl, drape, lathe, pillow, prism, quad, rrect, soft, sweep, tube  # noqa: E402

OUT = os.path.abspath(sys.argv[sys.argv.index("--") + 1])
ROOT = os.path.dirname(os.path.dirname(HERE))
BBOX = (-3.54, 3.54, -1.33, 8.24)
H = 2.80
OAK, SMOKED, BLACK, GLOSS, BRASS, MARBLE = "MAT_Oak", "MAT_Oak_Smoked", "MAT_Black_Matte", "MAT_Black_Gloss", "MAT_Brass", "MAT_Marble"
TAUPE, CREAM, SOFA, LED = "MAT_Lacquer_Taupe", "MAT_Fabric_Cream", "MAT_Fabric_Sofa", "MAT_Emit_LED"

# ------------------------------------------------------------------ clear the old content, keep shell bounds
walls = {}
for o in list(bpy.data.objects):
    if o.name.startswith(("Wall_", "Part_")):
        b = [o.matrix_world @ Vector(c) for c in o.bound_box]
        walls[o.name] = [f(p[i] for p in b) for i in range(3) for f in (min, max)]
    if o.type in {"MESH", "LIGHT"}:
        bpy.data.objects.remove(o)
for blk in (bpy.data.meshes, bpy.data.lights, bpy.data.materials):
    for d in list(blk):
        blk.remove(d)
K.build_materials(os.path.join(ROOT, "assets/blender/textures/showflat"))
C = {c.name: c for c in bpy.data.collections}
SH, LI, KI, BE, BA, TE, LT = (C["SF_" + n] for n in ("Shell", "Living", "Kitchen", "Bedroom", "Bathroom", "Terrace", "Lights"))


# ------------------------------------------------------------------ shell
def panel(it, plane, at, sign, u0, u1, v0, v1, holes, mat):
    """Wall lining quads on plane x/y = at, facing sign, split around holes (u0, u1, v0, v1)."""
    for a, b, c, d, _ in A.pieces(u0, u1, v0, v1, holes):
        P = [(a, c), (b, c), (b, d), (a, d)]
        if plane == "y":
            q = [(u, at, v) for u, v in P]
            if sign > 0:
                q.reverse()
        else:
            q = [(at, u, v) for u, v in P]
            if sign < 0:
                q.reverse()
        it.add(quad(*q), mat, off=(0, 0))


def shell():
    w = Item("SM_Shell_Walls", SH)
    e = Item("SM_Shell_Exterior", SH)
    for b in walls.values():
        V, F = box(*b, skip="" if b[4] > .1 or b[5] < H - .01 else "zZ")
        for f in F:
            c = sum((V[i] for i in f), Vector()) / 4
            out = abs(abs(c.x) - 3.54) < .002 or abs(c.y + .24) < .002 or abs(c.y - 8.24) < .002
            if c.z > H - .01 or c.z < .001:
                continue
            (e if out else w).add(([V[i] for i in f], [(0, 1, 2, 3)]), "MAT_Wall_Ext" if out else "MAT_Wall")
    e.add(box(-3.54, 3.54, -.24, 8.24, H, 2.88, skip="z"), "MAT_Wall_Ext")
    e.done()
    w.done()
    c = Item("SM_Shell_Ceiling", SH)
    c.add(quad((-3.54, 8.24, H), (3.54, 8.24, H), (3.54, -.24, H), (-3.54, -.24, H)), "MAT_Ceiling")
    c.done()

    # accent plaster: dining wall and bedroom headboard wall, as in the client's renders
    p = Item("SM_Shell_Plaster", SH)
    panel(p, "x", -3.297, 1, 0, 4.94, 0, H, [(1.8, 3.8, 0, 2.6)], "MAT_Plaster")
    panel(p, "y", 7.997, -1, .16, 3.3, 0, H, [], "MAT_Plaster")
    p.done()

    s = Item("SM_Shell_Skirting", SH)
    sk = lambda x0, x1, y0, y1: s.add(box(x0, x1, y0, y1, 0, .07, .003, 1, "z"), "MAT_Ceiling")
    t = .013
    for x0, x1, y0, y1 in (
        (-3.3, -1.8, 0, t), (1.8, 3.3, 0, t), (-3.3, -3.3 + t, 0, 1.8), (-3.3, -3.3 + t, 3.8, 4.94), (3.3 - t, 3.3, 0, 1.8),
        (3.3 - t, 3.3, 4.2, 4.94), (-3.3, -3.1, 4.94 - t, 4.94), (-3.3, -3.3 + t, 5.06, 8), (-3.3, -2.99, 8 - t, 8),
        (-2.01, -1.76, 8 - t, 8), (-1.76 - t, -1.76, 5.06, 6.04), (-1.76 - t, -1.76, 6.96, 8), (-3.3, -3.1, 5.06, 5.06 + t),
        (.16, .16 + t, 5.06, 8), (.16, 3.3, 8 - t, 8), (3.3 - t, 3.3, 7.02, 8), (.16, 1.19, 5.06, 5.06 + t), (2.21, 2.74, 5.06, 5.06 + t)):
        sk(x0, x1, y0, y1)
    s.done()

    # door linings (slim black frames) + entry door
    d = Item("SM_Shell_Doors", SH)
    f = .05
    for x0, x1, y0, y1, ztop in ((1.25, 2.15, 4.915, 5.075, 2.1), (-3.1, -1.9, 4.925, 5.075, 2.4)):
        for a, b in ((x0 - .0, x0 + .022), (x1 - .022, x1)):
            d.add(box(a, b, y0, y1, 0, ztop, .002, 1), BLACK)
        d.add(box(x0, x1, y0, y1, ztop - .022, ztop, .002, 1), BLACK)
    for y0, y1 in ((6.1, 6.122), (6.878, 6.9)):
        d.add(box(-1.775, -1.59, y0, y1, 0, 2.1, .002, 1), BLACK)
    d.add(box(-1.775, -1.59, 6.1, 6.9, 2.078, 2.1, .002, 1), BLACK)
    # entry door: oak leaf, black casing, handle, peephole
    d.add(box(-2.95, -2.05, 8.06, 8.10, 0, 2.1, .003, 1), OAK)
    for a, b in ((-2.99, -2.93), (-2.07, -2.01)):
        d.add(box(a, b, 7.975, 8.06, 0, 2.14, .003, 1), BLACK)
    d.add(box(-2.99, -2.01, 7.975, 8.06, 2.08, 2.14, .003, 1), BLACK)
    d.add(box(-2.95, -2.05, 7.985, 8.2, -.02, .012, .002, 1), BLACK)  # sill
    d.add(tube([(-2.16, 8.06, 1.02), (-2.16, 8.0, 1.02), (-2.28, 8.0, 1.02)], .011, 8), BLACK)
    d.add(cyl(.026, 0, .008, seg=16), BLACK, T((-2.16, 8.06, 1.02)) @ R(90, "X"))
    d.add(cyl(.014, 0, .008, seg=12), BRASS, T((-2.5, 8.06, 1.5)) @ R(90, "X"))
    d.done()


def glazing():
    """Slim black frames; single glass quads facing outwards so three.js lets the sun through them."""
    fr, gl = Item("SM_Shell_WindowFrames", SH), Item("SM_Shell_Glass", SH)
    w = .045

    def bay(plane, at, sign, u0, u1, z0, z1, glass="MAT_Glass", d=.05, pane=True):
        def b(a0, a1, c0, c1):
            fr.add(box(a0, a1, at - d / 2, at + d / 2, c0, c1, .003, 1) if plane == "y" else box(at - d / 2, at + d / 2, a0, a1, c0, c1, .003, 1), BLACK)
        b(u0, u0 + w, z0, z1), b(u1 - w, u1, z0, z1), b(u0 + w, u1 - w, z1 - w, z1), b(u0 + w, u1 - w, z0, z0 + w)
        if pane:
            panel(gl, plane, at, sign, u0 + w, u1 - w, z0 + w, z1 - w, [], glass)

    for u0, u1 in ((-1.8, -.9), (.9, 1.8)):
        bay("y", -.14, -1, u0, u1, 0, 2.6)  # fixed panes
    for u0, u1 in ((-1.76, -.88), (.88, 1.76)):
        bay("y", -.07, -1, u0, u1, .012, 2.59)  # sliding leaves, parked open
    fr.add(box(-.9, .9, -.18, -.04, 0, .012, .002, 1), BLACK)
    fr.add(box(-.9, .9, -.18, -.04, 2.56, 2.6, .002, 1), BLACK)
    for x in (-.93, .93):
        fr.add(tube([(x, -.045, .95), (x, -.01, .95), (x, -.01, 1.3), (x, -.045, 1.3)], .008, 6), BRASS)
    for a, b in ((1.8, 3.0), (3.0, 4.2)):
        bay("x", 3.42, 1, a, b, 0, 2.6)
    for a, b in ((1.8, 2.8), (2.8, 3.8)):
        bay("x", -3.42, -1, a, b, 0, 2.6)
    bay("y", 8.12, -1, -1.25, -.35, 1.0, 2.2, "MAT_Glass_Frosted")
    fr.done()
    gl.done(weighted=False)


def curtains():
    t = Item("SM_Living_CurtainTracks", LI)
    for q in ((-2.0, 2.0, .05, .09), (-3.24, -3.20, 1.6, 4.0), (3.20, 3.24, 1.6, 4.4)):
        t.add(box(*q, H - .03, H, .002, 1), BLACK)
    t.done()
    li, sh = Item("SM_Living_Curtains", LI), Item("SM_Living_Sheers", LI)
    n = 0
    for a, b, k in (((-2.0, .085), (-1.66, .085), 4), ((1.66, .085), (2.0, .085), 4), ((-3.21, 1.52), (-3.21, 1.84), 4),
                    ((-3.21, 3.78), (-3.21, 4.08), 4), ((3.2, 1.62), (3.2, 1.86), 3), ((3.2, 4.14), (3.2, 4.44), 4)):
        li.add(curtain(a, b, .015, H - .03, k, .038, n), "MAT_Curtain_Linen")
        n += 1
    for a, b, k in (((-1.70, .06), (-1.02, .06), 7), ((1.02, .06), (1.70, .06), 7), ((-3.23, 1.8), (-3.23, 2.45), 6),
                    ((-3.23, 3.3), (-3.23, 3.82), 5), ((3.22, 1.84), (3.22, 2.45), 6), ((3.22, 3.6), (3.22, 4.18), 6)):
        sh.add(curtain(a, b, .015, H - .03, k, .026, n), "MAT_Curtain_Sheer")
        n += 1
    li.done(80, False)
    sh.done(80, False)


def floors():
    """WALK_*: the raycast targets. One mesh, one material each, top at z = 0, no overlaps."""
    def walk(name, coll, rects, mat):
        it = Item(name, coll)
        for x0, x1, y0, y1 in rects:
            it.add(quad((x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0)), mat, off=(0, 0), grain="y")
        return it.done(weighted=False)
    walk("WALK_Living", LI, [(-3.3, 3.3, 0, 2.4), (-3.3, -1.9, 2.4, 4.94), (0, 3.3, 2.4, 4.94), (-3.3, -1.76, 4.94, 8),
                             (1.25, 2.15, 4.94, 5.06), (-1.76, -1.64, 6.1, 6.9)], "MAT_Floor_Chevron")
    walk("WALK_Kitchen", KI, [(-1.9, 0, 2.4, 4.94)], "MAT_Floor_Chevron")
    walk("WALK_Bedroom", BE, [(.16, 3.3, 5.06, 8)], "MAT_Floor_Chevron")
    walk("WALK_Bathroom", BA, [(-1.64, .04, 5.06, 8)], "MAT_BathTile")
    d = Item("WALK_Terrace", TE)
    d.add(quad((-1.42, -1.30, -.018), (1.42, -1.30, -.018), (1.42, -.02, -.018), (-1.42, -.02, -.018)), "MAT_Deck")
    n = 10
    p = 1.28 / n
    for i in range(n):
        d.add(box(-1.42, 1.42, -1.30 + i * p + .003, -1.30 + (i + 1) * p - .003, -.018, 0, .003, 1, "z"), "MAT_Deck", grain="x")
    d.done()


# ------------------------------------------------------------------ small props
def books(it, M, spec, r):
    z = 0
    for w, d, h, m in spec:
        it.add(box(-w / 2, w / 2, -d / 2, d / 2, z, z + h, .002, 1), m, M @ R(r.uniform(-9, 9)))
        it.add(box(-w / 2 + .004, w / 2 + .002, -d / 2 + .004, d / 2 - .004, z + .004, z + h - .004), "MAT_Paper", M @ R(0))
        z += h
    return z


def vase(it, M, s=1.0, mat="MAT_Stoneware", prof=((0, 0), (.05, 0), (.075, .04), (.082, .10), (.06, .17), (.032, .21), (.036, .235), (.03, .235), (.026, .20), (0, .19))):
    it.add(lathe([(r * s, z * s) for r, z in prof], 28), mat, M)


def branches(it, M, n, h, r, leafs=9, mat="MAT_Grass", seed=0):
    """Dry olive-like stems."""
    import random
    q = random.Random(seed)
    for i in range(n):
        a = math.tau * i / n + q.uniform(-.4, .4)
        top = Vector((math.cos(a) * r * q.uniform(.5, 1), math.sin(a) * r * q.uniform(.5, 1), h * q.uniform(.75, 1)))
        P = catmull([(0, 0, 0), (top.x * .25, top.y * .25, top.z * .5), top], 5)
        it.add(tube(P, .0022, 4, r1=.001), "MAT_Soil", M)
        for k in range(leafs):
            t = .35 + .65 * k / leafs
            p = P[int(t * (len(P) - 1))]
            b = q.uniform(0, math.tau)
            d = Vector((math.cos(b), math.sin(b), q.uniform(.2, .9))).normalized()
            s = d.orthogonal().normalized() * .0085
            ln = q.uniform(.035, .055)
            it.add(([p, p + d * ln * .5 + s, p + d * ln, p + d * ln * .5 - s], [(0, 1, 2, 3)]), mat, M)


def plant(name, coll, x, y, h=1.35, leaves=11, pot=.17, seed=0, z=0.0, potmat="MAT_Stoneware", spread=.5, away=(0, 0)):
    """Strelitzia-style plant: arched blades on petioles in a tapered pot. away = wall direction to lean from."""
    import random
    q = random.Random(seed)
    it = Item(name, coll, seed)
    M = T((x, y, z))
    ph = pot * 1.75
    it.add(lathe([(0, 0), (pot * .72, 0), (pot * .76, .01), (pot, ph - .01), (pot * .99, ph), (pot * .9, ph), (pot * .88, ph - .04), (0, ph - .04)], 32), potmat, M)
    it.add(lathe([(pot * .88, ph - .035), (0, ph - .03)], 20), "MAT_Soil", M)
    for i in range(leaves):
        a = i * 2.399 + q.uniform(-.3, .3)
        k = (i + .5) / leaves
        hh = h * (1 - .45 * k) * q.uniform(.92, 1.06)
        out = spread * h * (.16 + .62 * k)
        d = Vector((math.cos(a), math.sin(a), 0))
        tight = 1 - .72 * max(0, d.x * away[0] + d.y * away[1])
        out *= tight
        ln = h * q.uniform(.36, .46) * (.5 + .5 * tight)
        base = d * pot * .3 + Vector((0, 0, ph - .04))
        neck = d * out * .55 + Vector((0, 0, ph + (hh - ph) * .62))
        P = catmull([base, base.lerp(neck, .5) + Vector((0, 0, .05)), neck], 4)
        it.add(tube(P, .007 * h, 5, r1=.004 * h), "MAT_Grass", M)
        t = (P[-1] - P[-2]).normalized()
        side = d.cross(Vector((0, 0, 1))).normalized()
        wd = ln * q.uniform(.17, .21)
        V, uv, p = [], [], neck.copy()
        n = 9
        for j in range(n + 1):
            v = j / n
            w = wd * math.sin(math.pi * min(1, .06 + v * .94) ** .8) ** .75
            up = side.cross(t).normalized()
            for s in (-1, -.5, 0, .5, 1):
                V.append(p + side * s * w + up * abs(s) * w * .32)
                uv.append((.5 + s * .5, v))
            t = (t + (d * .10 * tight - Vector((0, 0, .135 + .05 * k)))).normalized()
            p = p + t * ln / n
        for v in V:  # never through the wall it leans from
            for c, at, w in ((0, x, away[0]), (1, y, away[1])):
                if w:
                    v[c] = min(v[c] * w, (3.27 if c == 0 else 0) - at * w if c == 0 else -.16 + at) * w
        F = [(j * 5 + s, j * 5 + s + 1, (j + 1) * 5 + s + 1, (j + 1) * 5 + s) for j in range(n) for s in range(4)]
        it.add((V, F), "MAT_Leaf", M, uv=uv)
    return it.done(60, False)


def framed(it, plane, at, sign, u, z, w, h, mat, frame=BLACK, mount=.0):
    """Framed picture on a wall."""
    d, f = .028, .016
    M = {("x", 1): T((at, u, z)) @ R(90), ("x", -1): T((at, u, z)) @ R(-90), ("y", 1): T((u, at, z)) @ R(180), ("y", -1): T((u, at, z))}[plane, sign]
    # local frame: picture faces -y, x to the right seen from the front
    for a, b, c, e in ((-w / 2, w / 2, h / 2 - f, h / 2), (-w / 2, w / 2, -h / 2, -h / 2 + f), (-w / 2, -w / 2 + f, -h / 2 + f, h / 2 - f), (w / 2 - f, w / 2, -h / 2 + f, h / 2 - f)):
        it.add(box(a, b, -d, 0, c, e, .002, 1), frame, M, grain="x" if b - a > .1 else "z")
    a, b = w / 2 - f, h / 2 - f
    it.add(quad((-a, -.012, -b), (a, -.012, -b), (a, -.012, b), (-a, -.012, b)), mat, M, uv=crop(w, h))


def crop(w, h):
    """Centre-crop 0..1 to the picture's aspect."""
    u = min(1, w / h) / 2 * .98
    v = min(1, h / w) / 2 * .98
    return [(.5 - u, .5 - v), (.5 + u, .5 - v), (.5 + u, .5 + v), (.5 - u, .5 + v)]


# ------------------------------------------------------------------ seating
def dining_chair():
    """Oak wrap-around chair with boucle seat and back (client's dining set). Faces +y."""
    it = Item("chair", None, 3)
    it.add(soft(-.25, .25, -.24, .25, .385, .485, .048, (.01, .01, .018), 9), CREAM)
    it.add(prism(rrect(.46, .44, .12), .35, .392, .004), OAK, T((0, .005, 0)), grain="x")
    sec = [(a, b) for a, b in rrect(.028, .07, .010, 2)]
    it.add(sweep([p + Vector((0, 0, .665)) for p in [Vector((.27, .17, 0))] + arc(.27, 0, -180, 22, sy=.98) + [Vector((-.27, .17, 0))]], sec), OAK, grain="x")
    for sx in (-1, 1):
        it.add(box(.256 * sx - .015, .256 * sx + .015, .09, .178, 0, .70, .007, 2), OAK)
        it.add(box(-.015, .015, -.04, .04, 0, .64, .007, 2), OAK, T((.178 * sx, -.20, 0)) @ R(42 * sx))
    pad = rrect(.055, .25, .027, 4)
    it.add(sweep([p + Vector((0, 0, .675)) for p in arc(.228, -18, -162, 18)], pad), CREAM)
    return it


def bar_stool():
    """Black frame, brass foot ring, boucle bucket. Faces +y."""
    it = Item("stool", None, 4)
    it.add(soft(-.2, .2, -.19, .19, .615, .695, .04, (.006, .006, .014), 8), CREAM)
    it.add(cyl(.15, .59, .617, seg=24), BLACK)
    it.add(sweep([p + Vector((0, 0, .80)) for p in arc(.195, -12, -168, 18)], rrect(.042, .18, .02, 3)), CREAM)
    L = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            a, b = Vector((.12 * sx, .12 * sy, .60)), Vector((.195 * sx, .195 * sy, 0))
            it.add(tube([a, b], .0105, 8), BLACK)
            L.append(a.lerp(b, .64))
    r = math.hypot(L[0].x, L[0].y)
    it.add(tube(arc(r, 0, 354, 30, L[0].z), .0075, 6, True), BRASS)
    for sx in (-1, 1):
        it.add(tube([(.14 * sx, -.10, .60), (.17 * sx, -.115, .72)], .008, 6), BLACK)
    return it


def living(P):
    s = Item("SM_Living_Sofa", LI)
    x0, x1, y0, y1, yc = 1.05, 3.20, .16, 1.10, 2.32  # outer size; yc = end of the chaise
    xc = 2.27
    for q in ((x0 + .06, x1 - .06, y0 + .06, y1 - .08), (xc + .06, x1 - .06, y1 - .1, yc - .08)):
        s.add(box(*q, .05, .12, .004, 1), BLACK)
    for x, y in ((x0 + .1, y0 + .1), (x0 + .1, y1 - .12), (x1 - .1, y0 + .1), (xc + .1, yc - .12), (x1 - .1, yc - .12)):
        s.add(cyl(.016, 0, .06, x, y, 12), BRASS)
    s.add(soft(x0, x1, y0, y1, .11, .29, .05, (0, 0, 0), 8), SOFA)
    s.add(soft(xc, x1, y1 - .12, yc, .11, .29, .05, (0, 0, 0), 8), SOFA)
    s.add(soft(x0, x1, y0, y0 + .19, .14, .70, .075, (0, .008, .006), 10), SOFA)  # back
    s.add(soft(x1 - .19, x1, y0, 1.78, .14, .70, .075, (.008, 0, .006), 10), SOFA)
    s.add(soft(x0, x0 + .2, y0 + .02, y1, .14, .58, .08, (.008, .006, .008), 10), SOFA)  # arm
    seats = ((x0 + .2, xc - .003, y0 + .17, y1 + .015), (xc + .003, x1 - .17, y0 + .17, 1.215), (xc + .003, x1 - .17, 1.221, yc + .015))
    for i, q in enumerate(seats):
        s.add(soft(*q, .275, .455, .062, (.006, .006, .022), 14, .006, i), SOFA)
    # loose back cushions and throw pillows (simulated)
    up = lambda x, y, z, rz, tilt, spin=0: T((x, y, z)) @ R(rz) @ R(tilt, "X") @ R(spin)
    for x, rz, sc in ((1.61, 3, 1), (2.45, -4, 1)):
        s.add(P["big"], SOFA, up(x - .02, y0 + .285, .665, rz, 74))
    s.add(P["big"], SOFA, up(x1 - .285, 1.18, .665, 92, 74))
    for x, y, z, rz, tilt, spin, g, m in (
        (1.42, .60, .63, 14, 62, 6, "mid", "MAT_Fabric_Terracotta"), (1.72, .62, .60, -10, 58, -8, "small", "MAT_Linen_Sand"),
        (2.72, .58, .64, 36, 64, 5, "mid", "MAT_Fabric_Taupe"), (2.74, .98, .62, 80, 60, -6, "mid", "MAT_Fabric_Terracotta"),
        (2.70, 1.40, .60, 98, 58, 8, "small", "MAT_Linen_White")):
        s.add(P[g], m, up(x, y, z, rz, tilt, spin))
    s.done(60)

    b = Item("SM_Living_Throw", LI)
    col = [box(xc, x1, 1.0, yc + .015, .0, .478, .06, 3), box(-5, 9, -5, 12, -.1, .03)]
    b.add(drape(xc - .30, x1 - .16, 1.66, 2.16, .56, .028, col, 46, 5, rot=5, bend=.25, thick=.008, mass=.25), "MAT_Fabric_Terracotta")
    b.done(70, False)

    g = Item("SM_Living_Rug", LI)
    g.add(box(.62, 3.02, .92, 3.22, .001, .014, .005, 2, "z"), "MAT_Rug", uv="unit:x,y")
    g.done()

    t = Item("SM_Living_CoffeeTables", LI)
    M = T((1.56, 1.86, .014))
    t.add(cyl(.37, .315, .35, seg=48, b=.006), OAK, M, grain="x")
    n = 40  # fluted drum
    prof = [((.285 + .010 * (i % 2)) * math.cos(math.tau * i / (2 * n)), (.285 + .010 * (i % 2)) * math.sin(math.tau * i / (2 * n))) for i in range(2 * n)]
    t.add(prism(prof, .02, .316, .001), OAK, M)
    t.add(cyl(.27, 0, .022, seg=40), BLACK, M)
    M2 = T((1.98, 2.50, .014))
    t.add(cyl(.245, .435, .455, seg=44, b=.005), MARBLE, M2)
    t.add(tube(arc(.235, 0, 352, 44, .428), .007, 6, True), BLACK, M2)
    for i in range(3):
        a = math.tau * i / 3 + .4
        t.add(tube([(.225 * math.cos(a), .225 * math.sin(a), .428), (.20 * math.cos(a), .20 * math.sin(a), 0)], .008, 8), BLACK, M2)
    t.add(tube(arc(.201, 0, 352, 40, .012), .007, 6, True), BLACK, M2)
    books(t, M @ T((-.08, -.06, .35)) @ R(24), [(.30, .22, .028, "MAT_Fabric_Taupe"), (.26, .19, .022, "MAT_Linen_White")], t.r)
    t.add(lathe([(0, 0), (.05, 0), (.085, .035), (.09, .05), (.084, .05), (.05, .012), (0, .01)], 28), "MAT_Terracotta", M @ T((.15, .10, .35)))
    t.add(cyl(.032, 0, .075, seg=20, b=.004), "MAT_Ceramic", M @ T((-.12, -.07, .40)))
    vase(t, M2 @ T((.04, .03, .455)), .95, "MAT_Glass_Amber")
    branches(t, M2 @ T((.04, .03, .62)), 7, .42, .2, 9, "MAT_Curtain_Linen", 2)
    t.done()

    # TV wall: smoked backing, full-height oak slats around the bedroom door, recessed console, thin screen
    w = Item("SM_Living_TVWall", LI)
    panel(w, "y", 4.937, -1, 1.15, 3.3, 0, H, [(1.25, 2.15, 0, 2.1)], BLACK)
    pit, sw, x = .0415, .027, 1.156
    while x + sw < 3.3:
        z0 = 2.1 if x + sw > 1.25 and x < 2.15 else 0
        if not (z0 == 0 and 1.22 < x + sw and x < 1.25):
            w.add(box(x, x + sw, 4.912, 4.937, z0, H, .002, 1, "Y"), OAK)
        x += pit
    # console: smoked-oak case set back on a shadow plinth, open niche with light
    cx0, cx1, cy0 = 2.20, 3.285, 4.545
    w.add(box(cx0 + .06, cx1 - .02, cy0 + .08, 4.91, 0, .10, .002, 1), BLACK)
    w.add(box(cx0, cx1, cy0, 4.91, .44, .465, .004, 2), SMOKED, grain="x")
    w.add(box(cx0, cx1, cy0, 4.91, .10, .125, .004, 2), SMOKED, grain="x")
    for a, b in ((cx0, cx0 + .022), (cx1 - .022, cx1), (2.86, 2.88)):
        w.add(box(a, b, cy0 + .002, 4.91, .125, .44, .002, 1), SMOKED)
    w.add(box(cx0 + .022, 2.86, cy0 + .01, cy0 + .028, .129, .436, .003, 1), SMOKED, grain="x")
    w.add(box(cx0 + .022, 2.86, cy0 + .004, cy0 + .012, .418, .428, .002, 1), BRASS)
    w.add(quad((2.88, 4.90, .125), (cx1 - .022, 4.90, .125), (cx1 - .022, 4.90, .44), (2.88, 4.90, .44)), BLACK)
    w.add(box(2.89, cx1 - .03, 4.86, 4.872, .428, .438), LED)
    w.add(box(cx0 + .08, cx1 - .04, cy0 + .10, cy0 + .112, .088, .098), LED)
    w.add(box(2.16 + .06, 3.28, 4.872, 4.898, .83, 1.44, .004, 2), BLACK)  # 48" screen
    w.add(quad((2.227, 4.8712, .84), (3.273, 4.8712, .84), (3.273, 4.8712, 1.433), (2.227, 4.8712, 1.433)), GLOSS)
    w.add(box(2.45, 3.05, 4.895, 4.915, 1.0, 1.3), BLACK)
    w.add(box(2.38, 3.12, 4.70, 4.78, .465, .52, .012, 2), BLACK)  # soundbar
    books(w, T((3.06, 4.72, .125)), [(.20, .15, .03, "MAT_Terracotta"), (.19, .14, .025, "MAT_Linen_White"), (.17, .13, .028, "MAT_Fabric_Taupe")], w.r)
    vase(w, T((3.2, 4.68, .465)), .8, "MAT_Ceramic")
    w.done()

    a = Item("SM_Living_Art", LI)
    framed(a, "x", -3.297, 1, .92, 1.62, 1.15, .95, "MAT_Art_A", OAK)
    framed(a, "x", 3.3, -1, .52, 1.52, .56, .76, "MAT_Art_B")
    framed(a, "x", 3.3, -1, 1.24, 1.52, .56, .76, "MAT_Art_C")
    framed(a, "y", 0, 1, 2.62, 1.62, 1.0, .72, "MAT_Art_E", OAK)
    a.done()

    l = Item("SM_Living_FloorLamp", LI)
    M = T((3.02, 2.64, 0))
    l.add(cyl(.13, 0, .02, seg=32, b=.004), BLACK, M)
    l.add(tube([(0, 0, .02), (0, 0, 1.36)], .009, 8), BRASS, M)
    l.add(lathe([(.097, 1.598), (.166, 1.32), (.17, 1.32), (.10, 1.60)], 36), "MAT_Emit_Shade", M)
    l.done()
    plant("SM_Living_Plant_A", LI, 2.84, 3.82, 1.5, 12, .18, 3, away=(1, 0))
    plant("SM_Living_Plant_B", LI, -2.98, 4.5, 1.25, 10, .15, 8, potmat="MAT_Terracotta", away=(-1, 0))


def dining(P):
    t = Item("SM_Dining_Table", LI)
    cx, cy = -2.46, 1.20
    M = T((cx, cy, 0))
    t.add(prism(rrect(1.5, .86, .10, 6), .715, .75, .007), OAK, M, grain="x")
    for sx in (-1, 1):  # V-plan slab legs, as on the client's table
        for sy in (-1, 1):
            t.add(box(-.02, .02, -.17, .17, 0, .716, .006, 2), OAK, M @ T((.42 * sx + .05 * sx, .13 * sy, 0)) @ R(24 * sx * sy))
    vase(t, M @ T((-.22, .04, .75)), 1.15, "MAT_Stoneware")
    branches(t, M @ T((-.22, .04, .98)), 9, .46, .24, 10, "MAT_Grass", 5)
    t.add(lathe([(0, 0), (.07, 0), (.14, .045), (.15, .07), (.143, .07), (.07, .014), (0, .012)], 32), "MAT_Ceramic", M @ T((.2, -.02, .75)))
    for i, (x, y) in enumerate(((.16, 0), (.24, .02), (.2, -.07))):
        t.add(lathe([(0, 0), (.02, .004), (.035, .02), (.037, .035), (.03, .057), (.012, .069), (0, .07)], 14), "MAT_Citrus", M @ T((x, y, .768)))
    t.done()
    ch = dining_chair()
    g = Item("SM_Dining_Chairs", LI)
    for x, y, r in ((-.39, .66, 178), (.39, .645, 184), (-.39, -.64, 3), (.39, -.66, -2)):
        g.merge(ch, M @ T((x, y, 0)) @ R(r))
    g.done(50)

    # slim linear pendant
    l = Item("SM_Dining_Pendant", LI)
    l.add(tube([(cx - .55, cy, 1.80), (cx + .55, cy, 1.80)], .011, 10), BRASS)
    l.add(box(cx - .53, cx + .53, cy - .006, cy + .006, 1.782, 1.791), LED)
    for s in (-1, 1):
        l.add(tube([(cx + .42 * s, cy, 1.80), (cx + .42 * s, cy, H - .02)], .0022, 5), BLACK)
        l.add(cyl(.016, 1.785, 1.815, seg=12), BLACK, T((cx + .56 * s, cy, 1.8)) @ R(90, "Y") @ T((0, 0, -1.8)))
    l.add(box(cx - .46, cx + .46, cy - .02, cy + .02, H - .022, H, .003, 1), BLACK)
    l.done()


def kitchen():
    k = Item("SM_Kitchen_Cabinets", KI)
    x0, xt, x2, yf = -1.85, -.05, 1.15, 4.34
    door = lambda a, b, z0, z1, y, m=TAUPE: k.add(box(a + .002, b - .002, y, y + .019, z0 + .002, z1 - .002, .0025, 2), m, grain="z")
    # base run
    k.add(box(x0, xt, yf + .021, 4.94, .10, .895, 0, 1, "Y"), BLACK)
    k.add(box(x0 + .02, xt, yf + .07, 4.9, 0, .10, 0, 1, "zY"), BLACK)
    k.add(box(x0 - .018, x0, yf, 4.94, 0, .90, .002, 1), TAUPE)
    for i in range(3):
        a = x0 + .6 * i
        if i == 1:  # drawers below the hob
            for z0, z1 in ((.10, .36), (.364, .62), (.624, .855)):
                door(a, a + .6, z0, z1, yf)
        else:
            door(a, a + .6, .10, .855, yf)
    k.add(box(x0, xt, yf + .004, yf + .022, .858, .872, .002, 1), BRASS)  # continuous grip profile
    # tall units: oven column + integrated fridge
    k.add(box(xt, x2, yf + .021, 4.94, .10, 2.45, 0, 1, "Y"), BLACK)
    k.add(box(xt, x2, yf + .07, 4.9, 0, .10, 0, 1, "zY"), BLACK)
    k.add(box(x2, x2 + .018, yf, 4.94, 0, 2.45, .002, 1), TAUPE)
    k.add(box(xt - .018, xt, yf, 4.94, .94, 2.45, .002, 1), TAUPE)
    m = .55
    door(xt, m, .10, .78, yf), door(xt, m, 1.84, 2.45, yf)
    door(m, x2, .10, .78, yf), door(m, x2, .784, 2.45, yf)
    for z0, z1 in ((.79, 1.38), (1.39, 1.83)):  # oven, compact oven
        k.add(box(xt + .004, m - .004, yf - .004, yf + .019, z0, z1, .004, 2), GLOSS)
        k.add(box(xt + .03, m - .03, yf - .006, yf - .003, z1 - .10, z1 - .096), "MAT_Print_Grey")
        k.add(tube([(xt + .06, yf - .035, z1 - .13), (m - .06, yf - .035, z1 - .13)], .007, 8), BRASS)
        for x in (xt + .09, m - .09):
            k.add(tube([(x, yf - .035, z1 - .13), (x, yf, z1 - .13)], .005, 6), BRASS)
    for x, z0, z1 in ((m + .035, .95, 1.75), (m + .035, .50, .74), (m - .035, .50, .74), (m - .035, 1.90, 2.14)):
        k.add(box(x - .006, x + .006, yf - .03, yf - .018, z0, z1, .003, 2), BRASS)
        for z in (z0 + .03, z1 - .03):
            k.add(box(x - .004, x + .004, yf - .02, yf + .002, z - .004, z + .004), BRASS)
    # wall units with extractor, under-cabinet light, oak shelf
    yu = 4.58
    k.add(box(x0, xt - .018, yu + .021, 4.94, 1.56, 2.45, 0, 1, "Y"), TAUPE)
    for i in range(3):
        door(x0 + .594 * i, x0 + .594 * (i + 1), 1.54, 2.45, yu)
    k.add(box(x0 + .61, x0 + 1.17, yu + .05, 4.88, 1.545, 1.561, .002, 1), BLACK)
    k.add(box(x0 + .03, xt - .05, 4.895, 4.907, 1.548, 1.559), LED)
    k.add(box(x0 - .018, x2 + .018, yu + .04, 4.94, 2.45, H, 0, 1, "ZY"), "MAT_Wall")
    k.add(box(xt - .018, x2 + .018, yf + .02, yu + .05, 2.45, H, 0, 1, "ZY"), "MAT_Wall")
    k.done()

    s = Item("SM_Kitchen_Stone", KI)
    s.add(box(x0 - .02, xt - .019, yf - .02, 4.937, .90, .938, .003, 2), MARBLE, off=(.1, .2))
    s.add(box(x0 - .018, xt - .019, 4.922, 4.937, .938, 1.558, .001, 1), MARBLE, off=(.1, .35))
    # island top with sink cut-out + waterfall ends
    ix0, ix1, iy0, iy1 = -1.95, -.35, 2.30, 3.25
    sx0, sx1, sy0, sy1 = -.98, -.52, 2.78, 3.14
    for a, b, c, d, free in A.pieces(ix0, ix1, iy0, iy1, [(sx0, sx1, sy0, sy1)]):
        s.add(box(a, b, c, d, .90, .94), MARBLE, off=(.4, .1))
    for a, b in ((ix0, ix0 + .04), (ix1 - .04, ix1)):
        s.add(box(a, b, iy0, iy1, 0, .90, 0, 1, "zZ"), MARBLE, off=(.4, .1))
    s.done(weighted=False)

    i = Item("SM_Kitchen_Island", KI)
    a, b, c, d = ix0 + .04, ix1 - .04, 2.64, 3.21
    i.add(box(a, b, c + .03, d - .021, .08, .90, 0, 1, "zZ"), BLACK)
    i.add(box(a, b, c + .06, d - .07, 0, .08, 0, 1, "zZ"), BLACK)
    n = 37
    p = (b - a) / n
    for q in range(n):  # fluted oak front towards the living room
        i.add(sweep([Vector((a + p * q + .002, c + .03, .49)), Vector((a + p * q + p * .27, c + .012, .49)), Vector((a + p * q + p * .5, c + .006, .49)), Vector((a + p * q + p * .73, c + .012, .49)), Vector((a + p * (q + 1) - .002, c + .03, .49))],
                    [(0, -.41), (.004, -.41), (.004, .41), (0, .41)]), OAK)
    for q in range(3):
        w = (b - a) / 3
        i.add(box(a + w * q + .002, a + w * (q + 1) - .002, d - .019, d, .10, .855, .0025, 2), TAUPE)
    i.add(box(a, b, d - .02, d - .004, .86, .874, .002, 1), BRASS)
    # black undermount sink
    z = .72
    i.add(([Vector(v) for v in ((sx0, sy0, .936), (sx1, sy0, .936), (sx1, sy1, .936), (sx0, sy1, .936), (sx0 + .015, sy0 + .015, z), (sx1 - .015, sy0 + .015, z), (sx1 - .015, sy1 - .015, z), (sx0 + .015, sy1 - .015, z))],
           [(0, 4, 5, 1)[::-1], (1, 5, 6, 2)[::-1], (2, 6, 7, 3)[::-1], (3, 7, 4, 0)[::-1], (4, 5, 6, 7)]), BLACK)
    i.add(cyl(.035, z, z + .004, (sx0 + sx1) / 2, 2.96, 20), BRASS)
    # tall black gooseneck tap
    fx, fy = -.75, 2.70
    i.add(cyl(.024, .94, .955, fx, fy, 20), BLACK)
    i.add(tube([(fx, fy, .95), (fx, fy, 1.24)] + [(fx, fy + .095 - .095 * math.cos(t * math.pi / 10), 1.24 + .095 * math.sin(t * math.pi / 10)) for t in range(1, 11)] + [(fx, fy + .19, 1.17)], .0125, 10), BLACK)
    i.add(tube([(fx, fy, 1.0), (fx + .075, fy, 1.03)], .006, 8), BRASS)
    # tray, boards, bowl
    i.add(box(-1.66, -1.24, 2.72, 2.98, .94, .958, .008, 2), SMOKED, grain="x")
    M = T((-1.42, 2.85, .958))
    i.add(lathe([(0, 0), (.06, 0), (.115, .04), (.125, .075), (.118, .075), (.06, .014), (0, .012)], 30), "MAT_Ceramic", M)
    for x, y, zz in ((-.035, -.02, .02), (.04, -.01, .02), (0, .045, .02), (.005, .005, .07)):
        i.add(lathe([(0, 0), (.02, .004), (.035, .02), (.037, .035), (.03, .057), (.012, .069), (0, .07)], 14), "MAT_Citrus", M @ T((x, y, zz)))
    i.done()

    h = Item("SM_Kitchen_Hob", KI)
    hx, hy, hz = -.95, 4.63, .938
    h.add(prism(rrect(.58, .50, .012, 3), hz, hz + .006, .002), GLOSS, T((hx, hy, 0)))
    for x, y, r in ((-.15, .11, .075), (.15, .11, .095), (-.15, -.10, .095), (.15, -.10, .075)):
        for q in (r, r * .18):
            O, I2 = arc(q, 0, 350, 35, hz + .0066, hx + x, hy + y), arc(q - .0022, 0, 350, 35, hz + .0066, hx + x, hy + y)
            V = O + I2
            m = len(O)
            h.add((V, [(j, (j + 1) % m, m + (j + 1) % m, m + j) for j in range(m)]), "MAT_Print_Grey")
    for q in range(5):
        h.add(box(hx - .10 + q * .045, hx - .085 + q * .045, hy - .228, hy - .222, hz + .006, hz + .0068), "MAT_Print_Grey")
    h.done()

    c = Item("SM_Kitchen_Counter_Props", KI)
    z = .938
    c.add(box(-.16, .16, -.011, .011, 0, .40, .008, 2), OAK, T((-1.62, 4.86, z)) @ R(-9, "X"))
    c.add(prism(rrect(.22, .30, .11, 8), -.009, .009, .003), SMOKED, T((-1.42, 4.83, z + .155)) @ R(80, "X"))
    for x, r, hh in ((-.42, .042, .15), (-.31, .036, .115), (-.215, .03, .09)):
        c.add(cyl(r, 0, hh, x, 0, 24, .004), "MAT_Ceramic", T((0, 4.80, z)))
        c.add(cyl(r * 1.02, hh, hh + .016, x, 0, 24, .003), OAK, T((0, 4.80, z)))
    c.add(lathe([(0, 0), (.07, 0), (.074, .01), (.052, .17), (.048, .18), (.012, .19), (.012, .205), (0, .208)], 28), BLACK, T((-1.66, 4.56, z)))  # kettle
    c.add(tube(catmull([(.05, 0, .17), (.11, 0, .16), (.11, 0, .06), (.072, 0, .03)], 5), .006, 6), BLACK, T((-1.66, 4.56, z)) @ R(200))
    c.add(tube([(-.055, 0, .10), (-.10, 0, .165)], .011, 8, r1=.006), BLACK, T((-1.66, 4.56, z)) @ R(200))
    c.done()

    st, g = bar_stool(), Item("SM_Kitchen_Stools", KI)
    for x, r in ((-1.62, 4), (-1.14, -5), (-.66, 2)):
        g.merge(st, T((x, 2.14, 0)) @ R(r))
    g.done(50)
    l = Item("SM_Kitchen_Pendants", KI)
    for x in (-1.55, -1.15, -.75):
        M = T((x, 2.78, 0))
        l.add(cyl(.02, 2.02, 2.30, seg=18), BLACK, M)
        l.add(cyl(.0212, 1.995, 2.03, seg=18), BRASS, M)
        l.add(cyl(.015, 1.990, 1.998, seg=14, b=.001), "MAT_Emit_Spot", M)
        l.add(tube([(0, 0, 2.30), (0, 0, H)], .002, 5), BLACK, M)
        l.add(cyl(.032, H - .016, H, seg=20), BLACK, M)
    l.done()


def hall():
    it = Item("SM_Hall", LI)
    # oak coat panel, bench, round mirror-free hooks: keeps the passage 1.2 m clear
    for q in range(16):
        it.add(box(-3.297, -3.275, 5.62 + q * .062, 5.62 + q * .062 + .04, .46, 1.95, .002, 1, "x"), OAK)
    it.add(box(-3.3, -2.98, 5.58, 6.64, .40, .44, .006, 2), OAK, grain="y")
    it.add(soft(-3.29, -2.99, 5.60, 6.62, .44, .49, .022, (0, 0, .006), 8), "MAT_Fabric_Taupe")
    it.add(box(-3.28, -3.02, 5.62, 6.60, .12, .145, .004, 1), BLACK)
    for y in (5.62, 6.58):
        it.add(box(-3.29, -3.0, y, y + .02, 0, .40, .003, 1), BLACK)
    for y in (5.78, 6.10, 6.42):
        it.add(tube([(-3.275, y, 1.70), (-3.22, y, 1.70), (-3.215, y, 1.73)], .008, 8), BRASS)
    framed(it, "x", -1.76, -1, 5.55, 1.55, .5, .7, "MAT_Art_B", OAK)
    it.done()


# ------------------------------------------------------------------ bedroom
def bedroom(P):
    cx, y0, y1 = 1.55, 5.92, 7.90
    x0, x1 = cx - .80, cx + .80
    b = Item("SM_Bedroom_Bed", BE)
    b.add(box(x0 + .08, x1 - .08, y0 + .08, y1, 0, .07, .003, 1), BLACK)
    b.add(soft(x0 - .03, x1 + .03, y0 - .03, y1, .06, .33, .05, (.004, .004, 0), 10), "MAT_Fabric_Taupe")
    b.add(soft(x0 + .02, x1 - .02, y0 + .02, y1 - .02, .30, .54, .07, (0, 0, .012), 12), "MAT_Linen_White")
    n, w = 11, 1.86  # channelled headboard with rounded shoulders
    p = w / n
    for i in range(n):
        u = cx - w / 2 + p * (i + .5)
        top = 1.20 - .16 * max(0, (abs(u - cx) - .30) / .55) ** 2
        b.add(soft(u - p / 2 + .001, u + p / 2 - .001, 7.865, 7.985, .10, top, .055, (0, .012, 0), 8), "MAT_Fabric_Taupe")
    z = .60
    for x, y, zz, rz, tilt, g, m in (
        (cx - .38, 7.70, .80, 2, 62, "bed", "MAT_Linen_White"), (cx + .38, 7.70, .80, -3, 62, "bed", "MAT_Linen_White"),
        (cx - .37, 7.50, .755, -3, 54, "bed", "MAT_Linen_Sand"), (cx + .37, 7.50, .755, 4, 54, "bed", "MAT_Linen_Sand"),
        (cx - .02, 7.31, .715, 3, 52, "mid", "MAT_Fabric_Terracotta")):
        b.add(P[g], m, T((x, y, zz)) @ R(rz) @ R(tilt, "X"))
    b.done(60)

    mat = box(x0 - .03, x1 + .03, y0 - .03, y1, 0, .555, .07, 3)
    floor = box(-5, 9, -5, 12, -.1, .02)
    dv = drape(x0 - .36, x1 + .36, y0 - .30, 7.10, .66, .034, [mat, floor], 60, 1, bend=1.6, thick=0, mass=.5, crumple=.03)
    d = Item("SM_Bedroom_Duvet", BE)
    d.add(thicken(dv, .028), "MAT_Linen_White")
    d.done(75, False)
    t = Item("SM_Bedroom_Throw", BE)
    t.add(drape(x0 - .33, x1 + .33, 5.98, 6.62, .74, .034, [thicken(dv, .032), floor], 60, 2, rot=3, bend=.5, thick=.010, mass=.35, crumple=.03), "MAT_Fabric_Terracotta")
    t.done(75, False)

    g = Item("SM_Bedroom_Rug", BE)
    g.add(box(.36, 2.72, 5.36, 7.35, .001, .012, .005, 2, "z"), "MAT_Rug", uv="unit:x,y")
    g.done()

    s = Item("SM_Bedroom_Nightstands", BE)
    for c in (.42, 2.71):
        M = T((c, 7.74, 0))
        a = .205
        s.add(prism(rrect(2 * a, .40, .05, 5), .18, .50, .004), OAK, M, grain="x")
        s.add(prism(rrect(2 * a + .012, .412, .052, 5), .50, .515, .003), MARBLE, M)
        s.add(box(-a + .012, a - .012, -.203, -.199, .336, .341), BLACK, M)
        for q in (.255, .425):
            s.add(box(-.05, .05, -.214, -.200, q - .004, q + .004, .002, 1), BRASS, M)
        for sx in (-1, 1):
            for sy in (-1, 1):
                s.add(tube([(.15 * sx, .14 * sy, .18), (.165 * sx, .155 * sy, 0)], .009, 8), BRASS, M)
        # mushroom lamp
        L = M @ T((0, .02, .515))
        s.add(lathe([(0, 0), (.065, 0), (.068, .008), (.02, .02), (.013, .05), (.013, .20), (0, .205)], 24), BRASS, L)
        s.add(lathe([(.128, .185), (.134, .195), (.125, .25), (.085, .295), (.04, .312), (0, .315)], 32), "MAT_Emit_Shade", L)
        s.add(lathe([(0, .187), (.128, .185)], 32), "MAT_Emit_Shade", L)
    books(s, T((2.70, 7.60, .515)) @ R(12), [(.17, .12, .02, "MAT_Terracotta"), (.16, .115, .018, "MAT_Linen_White")], s.r)
    s.done()

    w = Item("SM_Bedroom_Wardrobe", BE)
    wx, wy0, wy1 = 2.74, 5.07, 7.0
    w.add(box(wx + .021, 3.3, wy0, wy1 - .018, .06, H - .004, 0, 1, "X"), BLACK)
    w.add(box(wx + .05, 3.3, wy0, wy1 - .02, 0, .06, 0, 1, "Xz"), BLACK)
    w.add(box(wx, 3.3, wy1 - .018, wy1, 0, H - .002, .002, 1), "MAT_Lacquer_Cream")
    n = 4
    q = (wy1 - .018 - wy0) / n
    for i in range(n):
        a = wy0 + q * i
        for z0, z1 in ((.06, 2.20), (2.204, H - .006)):
            w.add(box(wx, wx + .019, a + .002, a + q - .002, z0, z1, .0025, 2), "MAT_Lacquer_Cream")
        y = a + (q - .035 if i % 2 == 0 else .035)
        w.add(box(wx - .024, wx - .012, y - .006, y + .006, .85, 1.45, .003, 2), BRASS)
        for z in (.88, 1.42):
            w.add(box(wx - .014, wx + .002, y - .004, y + .004, z - .004, z + .004), BRASS)
    w.done()
    a = Item("SM_Bedroom_Art", BE)
    framed(a, "y", 7.997, -1, cx, 1.78, 1.15, .72, "MAT_Art_D", OAK)
    framed(a, "x", .16, 1, 6.35, 1.55, .5, .7, "MAT_Art_C", BLACK)
    a.done()


def thicken(g, t):
    """Offset copy along averaged normals; returns outer skin + rim + inner skin."""
    V, F = g
    me = bpy.data.meshes.new("t")
    me.from_pydata(V, [], F)
    o = bpy.data.objects.new("t", me)
    bpy.context.scene.collection.objects.link(o)
    s = o.modifiers.new("s", "SOLIDIFY")
    s.thickness, s.offset = t, 1
    u = o.modifiers.new("b", "SMOOTH")
    u.iterations = 2
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    r = [v.co.copy() for v in e.vertices], [tuple(p.vertices) for p in e.polygons]
    bpy.data.objects.remove(o)
    bpy.data.meshes.remove(me)
    return r


# ------------------------------------------------------------------ bathroom
def bathroom(P):
    W, E, S, N = -1.625, .025, 5.075, 7.985
    t = Item("SM_Bath_Tiles", BA)
    TL = "MAT_BathTile"
    panel(t, "x", W, 1, S, N, 0, H, [(6.1, 6.9, 0, 2.1)], TL)
    panel(t, "x", E, -1, S, N, 0, H, [], TL)
    panel(t, "y", S, 1, W, E, 0, H, [], TL)
    panel(t, "y", N, -1, W, E, 0, H, [(-1.25, -.35, 1.0, 2.2)], TL)
    for q in (((-1.25, N, 1.0), (-.35, N, 1.0), (-.35, 8.11, 1.0), (-1.25, 8.11, 1.0)), ((-1.25, N, 1.0), (-1.25, 8.11, 1.0), (-1.25, 8.11, 2.2), (-1.25, N, 2.2)),
              ((-.35, 8.11, 1.0), (-.35, N, 1.0), (-.35, N, 2.2), (-.35, 8.11, 2.2)), ((-1.25, 8.11, 2.2), (-.35, 8.11, 2.2), (-.35, N, 2.2), (-1.25, N, 2.2))):
        t.add(quad(*q), TL)
    t.done(weighted=False)

    v = Item("SM_Bath_Vanity", BA)
    y0, y1, xf = 5.085, 6.03, -1.135
    v.add(box(W, xf - .001, y0, y1, .30, .80, 0, 1, "x"), BLACK)
    for a, b in ((y0, (y0 + y1) / 2), ((y0 + y1) / 2, y1)):
        v.add(box(xf, xf + .02, a + .002, b - .002, .30, .785, .003, 2), OAK)
    v.add(box(W, xf + .02, y1, y1 + .018, .30, .80, .002, 1), OAK)
    v.add(box(xf + .002, xf + .016, y0, y1, .787, .798, .002, 1), BRASS)
    v.add(box(W, xf + .035, y0 - .008, y1 + .03, .80, .835, .003, 2), MARBLE)
    v.add(box(W + .05, xf - .06, y0 + .05, y1 - .05, .288, .298), LED)
    by, bz = 5.56, .835  # vessel basin
    v.add(lathe([(0, 0), (.80, 0), (.90, .02), (1, .115), (.99, .125), (.955, .125), (.93, .115), (.80, .035), (.5, .022), (0, .02)], 44, sx=.185, sy=.27, pw=.55), "MAT_Ceramic", T((-1.365, by, bz)))
    v.add(cyl(.02, .020, .024, seg=16), BRASS, T((-1.365, by, bz)))
    v.add(cyl(.019, 0, .285, -1.578, by, 18), BLACK, T((0, 0, bz)))
    v.add(tube([(-1.578, by, bz + .262), (-1.42, by, bz + .262), (-1.415, by, bz + .245)], .0115, 10), BLACK)
    v.add(tube([(-1.578, by, bz + .285), (-1.578, by + .0, bz + .30), (-1.53, by, bz + .315)], .005, 6), BRASS)
    for y, r, hh, m in ((5.95, .028, .13, "MAT_Glass_Amber"), (5.885, .024, .10, "MAT_Ceramic")):
        v.add(cyl(r, 0, hh, -1.47, y, 20, .006), m, T((0, 0, bz)))
        v.add(tube([(-1.47, y, bz + hh), (-1.47, y, bz + hh + .035), (-1.435, y, bz + hh + .035)], .005, 6), BLACK)
    v.add(soft(-1.50, -1.22, 5.12, 5.25, bz, bz + .05, .022, (0, 0, .004), 6), "MAT_Linen_White")
    v.add(soft(-1.49, -1.23, 5.125, 5.245, bz + .05, bz + .095, .02, (0, 0, .004), 6), "MAT_Linen_Sand")
    v.done(45)

    m = Item("SM_Bath_Mirror", BA)
    M = T((W, by, 1.56)) @ R(90, "Y")
    r = .37
    m.add(cyl(r - .04, .002, .022, seg=48), BLACK, M)
    m.add(tube(arc(r - .025, 0, 352.5, 47, .014), .009, 6, True), LED, M)
    m.add(lathe([(r - .012, .022), (r, .024), (r, .038), (r - .010, .040), (r - .010, .036)], 64), BLACK, M)
    m.done()
    g = Item("SM_Bath_MirrorGlass", BA)
    g.add((arc(r - .010, 0, 354.375, 63, 0), [tuple(range(64))]), "MAT_Mirror", M @ T((0, 0, .037)), uv="unit:x,y")
    g.done(weighted=False)

    w = Item("SM_Bath_WC", BA)
    M = T((E, 5.56, 0)) @ R(90)  # local +y points into the room
    plan = lambda s, z, l=.53, yb=0: [Vector((.18 * s * math.copysign(abs(math.cos(a)) ** .75, math.cos(a)), yb + (l * .42 + l * .58 * s * math.sin(a) if math.sin(a) > 0 else l * .42 * (1 + max(-1, 1.6 * math.sin(a)))), z)) for a in (math.tau * i / 36 for i in range(36))]
    rings = [plan(.55, .12, .36), plan(.80, .16, .44), plan(.95, .25, .50), plan(1, .37, .53), plan(1, .395, .53)]
    V = [p for q in rings for p in q]
    F = [(k * 36 + i, k * 36 + (i + 1) % 36, (k + 1) * 36 + (i + 1) % 36, (k + 1) * 36 + i) for k in range(4) for i in range(36)] + [tuple(reversed(range(36))), tuple(range(144, 180))]
    w.add((V, F), "MAT_Ceramic", M)
    w.add(prism([(p.x, p.y) for p in plan(1.02, 0, .535)], .398, .425, .007), "MAT_Ceramic", M)
    w.add(box(-.12, .12, 0, .010, .92, 1.06, .003, 2), BLACK, M)
    w.add(box(-.105, -.002, .010, .013, .935, 1.045, .002, 1), BLACK, M)
    w.add(box(.002, .105, .010, .013, .935, 1.045, .002, 1), BLACK, M)
    for z in (1.34, 1.68):
        w.add(box(-.10, .52, 0, .15, z, z + .026, .003, 2), OAK, M, grain="x")
    for x, z, n2 in ((.06, 1.366, 3), (.36, 1.706, 2)):
        for i in range(n2):
            w.add(soft(x - .12, x + .12, .02, .145, z + i * .042, z + .041 + i * .042, .019, (0, 0, .003), 6), ("MAT_Linen_White", "MAT_Linen_Sand", "MAT_Linen_White")[i], M)
    vase(w, M @ T((.36, .075, 1.366)), .7, "MAT_Terracotta")
    vase(w, M @ T((.06, .075, 1.706)), .6, "MAT_Stoneware")
    w.done(45)

    r = Item("SM_Bath_TowelRail", BA)
    for y in (6.26, 6.74):
        r.add(tube([(E - .05, y, .75), (E - .05, y, 1.75)], .011, 8), BLACK)
        for z in (.8, 1.7):
            r.add(tube([(E, y, z), (E - .05, y, z)], .008, 6), BLACK)
    for i in range(9):
        r.add(tube([(E - .05, 6.26, .80 + i * .112), (E - .05, 6.74, .80 + i * .112)], .007, 6), BLACK)
    V = []
    prof = [(-.072, .98), (-.076, 1.2), (-.074, 1.45), (-.066, 1.478), (-.05, 1.49), (-.034, 1.478), (-.028, 1.4), (-.028, 1.1)]
    for i in range(13):
        for x, z in prof:
            V.append(Vector((E + x - .004 * math.sin(i * 1.3) * (1.5 - z), 6.33 + i * .028, z)))
    m2 = len(prof)
    r.add((V, [(i * m2 + j, i * m2 + j + 1, (i + 1) * m2 + j + 1, (i + 1) * m2 + j)[::-1] for i in range(12) for j in range(m2 - 1)]), "MAT_Curtain_Linen")
    r.done()

    s = Item("SM_Bath_Shower", BA)
    gy = 7.02
    gx1 = -.62
    for a, b, c, d in ((W, W + .022, .0, 2.12), (gx1 - .022, gx1, .0, 2.12), (W + .022, gx1 - .022, 2.098, 2.12), (W + .022, gx1 - .022, .0, .022)):
        s.add(box(a, b, gy - .011, gy + .011, c, d, .002, 1), BLACK)
    s.add(box(gx1, E, gy - .008, gy + .008, 2.098, 2.12, .002, 1), BLACK)  # stabiliser bar
    s.add(box(W + .02, E - .02, 7.90, 7.955, .0005, .004), BLACK)  # linear drain
    fy = 7.50
    s.add(tube([(W + .045, fy, 1.10), (W + .045, fy, 2.16)], .011, 10), BLACK)  # riser
    s.add(tube(catmull([(W + .045, fy, 2.14), (W + .06, fy, 2.2), (W + .14, fy, 2.22), (W + .42, fy, 2.22), (W + .45, fy, 2.2), (W + .45, fy, 2.17)], 5), .011, 10), BLACK)
    s.add(cyl(.125, 2.150, 2.166, W + .45, fy, 40, .003), BLACK)
    s.add(tube([(W + .05, fy - .135, 1.10), (W + .05, fy + .135, 1.10)], .021, 14), BLACK)  # thermostatic mixer
    for q in (-1, 1):
        s.add(tube([(W + .05, fy + .135 * q, 1.10), (W + .05, fy + .175 * q, 1.10)], .023, 14), BRASS)
        s.add(tube([(W, fy + .075 * q, 1.10), (W + .05, fy + .075 * q, 1.10)], .014, 10), BLACK)
    s.add(box(W + .03, W + .075, fy - .018, fy + .018, 1.62, 1.66, .005, 2), BLACK)
    s.add(tube([(W + .085, fy, 1.50), (W + .10, fy, 1.68)], .010, 8), BLACK)
    s.add(cyl(.048, 0, .014, seg=28), BLACK, T((W + .105, fy, 1.70)) @ R(72, "Y"))
    s.add(tube(catmull([(W + .085, fy, 1.50), (W + .09, fy + .05, 1.1), (W + .09, fy + .10, .72), (W + .08, fy + .06, .60), (W + .065, fy + .01, .74), (W + .05, fy, 1.08)], 8), .0065, 6), BLACK)
    s.add(box(W, W + .10, 7.72, 7.97, 1.02, 1.04, .003, 1), BLACK)  # shelf
    for y, hh, mm in ((7.79, .17, "MAT_Glass_Amber"), (7.88, .14, "MAT_Ceramic")):
        s.add(cyl(.028, 1.04, 1.04 + hh, W + .05, y, 18, .006), mm)
    s.done()
    g = Item("SM_Bath_ShowerGlass", BA)
    g.add(quad((W + .022, gy, .022), (gx1 - .022, gy, .022), (gx1 - .022, gy, 2.098), (W + .022, gy, 2.098)), "MAT_Glass_Shower")
    g.done(weighted=False)
    m = Item("SM_Bath_Mat", BA)
    m.add(soft(-1.02, -.62, 5.2, 5.95, .0, .016, .0075, (0, 0, 0), 6), "MAT_Linen_Sand")
    m.done()


# ------------------------------------------------------------------ terrace
def terrace(P):
    r = Item("SM_Terrace_Railing", TE)
    g = Item("SM_Terrace_Glass", TE)
    zb, zt = .055, 1.04
    # base channel + slab edge; the south face at y = -1.33 is part of the bounding-box contract
    r.add(box(-1.45, 1.45, -1.33, -1.285, -.14, zb, .003, 1), BLACK)
    for s in (-1, 1):
        a, b = sorted((1.405 * s, 1.45 * s))
        r.add(box(a, b, -1.285, -.24, -.14, zb, .003, 1), BLACK)
        r.add(box(a + .012, b - .012, -1.295, -.24, zt, zt + .016, .004, 2), BLACK)
        panel(g, "x", 1.4275 * s, s, -1.30, -.25, zb, zt, [], "MAT_Glass")
    r.add(box(-1.44, 1.44, -1.318, -1.297, zt, zt + .016, .004, 2), BLACK)
    for a, b in ((-1.42, -.01), (.01, 1.42)):
        panel(g, "y", -1.3075, -1, a, b, zb, zt, [], "MAT_Glass")
    r.add(quad((-1.42, -1.30, -.14), (-1.42, -.24, -.14), (1.42, -.24, -.14), (1.42, -1.30, -.14)), "MAT_Wall_Ext")
    r.done()
    g.done(weighted=False)

    c = Item("lounge", None, 9)  # faces +y
    for sx in (-1, 1):
        c.add(tube(catmull([(.30 * sx, .30, 0), (.30 * sx, .29, .30), (.30 * sx, .25, .50), (.30 * sx, .05, .53), (.30 * sx, -.22, .52), (.30 * sx, -.31, .40), (.30 * sx, -.30, 0)], 6), .012, 8), BLACK)
        c.add(soft(.30 * sx - .027, .30 * sx + .027, -.18, .24, .525, .548, .010, (0, 0, 0), 5), OAK, grain="y")
    for y in (.27, -.29):
        c.add(tube([(-.30, y, .24), (.30, y, .24)], .010, 8), BLACK)
    c.add(box(-.285, .285, -.27, .28, .236, .258, .006, 2), OAK, grain="x")
    c.add(soft(-.275, .275, -.25, .31, .256, .40, .055, (.004, .006, .018), 12, .004, 2), CREAM)
    c.add(soft(-.27, .27, -.07, .07, -.02, .46, .06, (.004, .016, .006), 12, .004, 3), CREAM, T((0, -.24, .37)) @ R(14, "X"))
    it = Item("SM_Terrace_Lounge", TE)
    for s in (-1, 1):
        M = T((1.00 * s, -.62 if s < 0 else -.56, 0)) @ R(90 * s + 12 * s)
        it.merge(c, M)
        it.add(P["small"], "MAT_Fabric_Terracotta" if s < 0 else "MAT_Linen_Sand", M @ T((.03, -.10, .56)) @ R(62, "X"))
    it.done(50)

    t = Item("SM_Terrace_Table", TE)
    M = T((-.42, -1.06, 0))
    t.add(cyl(.155, .42, .436, seg=36, b=.004), MARBLE, M)
    t.add(cyl(.012, .01, .42, seg=12), BLACK, M)
    t.add(cyl(.11, 0, .012, seg=30), BLACK, M)
    t.add(lathe([(0, 0), (.022, 0), (.034, .02), (.036, .06), (.033, .06), (.02, .012), (0, .01)], 20), "MAT_Ceramic", M @ T((.05, .03, .436)))
    t.add(cyl(.03, 0, .06, seg=20, b=.004), "MAT_Terracotta", M @ T((-.06, -.03, .436)))
    t.done()

    p = Item("SM_Terrace_Planter", TE)
    x0, x1, y0, y1 = .70, 1.37, -1.27, -1.03
    p.add(box(x0, x1, y0, y1, 0, .32, .006, 2), "MAT_Black_Matte")
    p.add(quad((x0 + .012, y0 + .012, .3205), (x1 - .012, y0 + .012, .3205), (x1 - .012, y1 - .012, .3205), (x0 + .012, y1 - .012, .3205)), "MAT_Soil")
    for i in range(190):  # ornamental grass, kept below the rail line
        x, y = p.r.uniform(x0 + .04, x1 - .04), p.r.uniform(y0 + .04, y1 - .04)
        a, h, l = p.r.uniform(0, math.tau), p.r.uniform(.28, .56), p.r.uniform(.05, .16)
        d = Vector((math.cos(a), math.sin(a), 0))
        s = Vector((-d.y, d.x, 0)) * .0032
        b = Vector((x, y, .32))
        q = [b, b + d * l * .25 + Vector((0, 0, h * .55)), b + d * l + Vector((0, 0, h))]
        q = [Vector((max(x0 - .05, min(1.39, v.x)), max(-1.28, v.y), v.z)) for v in q]
        p.add(([q[0] - s, q[0] + s, q[1] + s * .8, q[2], q[1] - s * .8], [(0, 1, 2, 4), (4, 2, 3)]), "MAT_Grass")
    p.done()


# ------------------------------------------------------------------ lights
WARM = (1, .87, .72)


def lights():
    s = Item("SM_Ceiling_Spots", LT)
    spots = {  # room -> positions, watts
        "Living": ([(.35, .75), (1.55, .75), (2.75, .75), (.35, 2.3), (1.6, 2.5), (2.75, 2.3), (.5, 3.9), (1.7, 4.25), (2.45, 4.5), (3.02, 4.5)], 26),
        "Dining": ([(-2.95, .55), (-2.95, 1.35), (-1.35, 1.1), (-2.6, 3.0), (-2.6, 4.2)], 24),
        "Kitchen": ([(-1.5, 3.85), (-.95, 3.85), (-.2, 3.85), (.8, 3.75)], 24),
        "Hall": ([(-2.5, 5.9), (-2.5, 7.2)], 24),
        "Bedroom": ([(.6, 7.55), (1.55, 7.55), (2.5, 7.55), (.7, 5.8), (2.2, 5.8)], 18),
        "Bath": ([(-1.2, 5.56), (-.45, 5.56), (-.8, 6.5), (-1.1, 7.5), (-.4, 7.5)], 17),
    }
    for room, (P, w) in spots.items():
        for i, (x, y) in enumerate(P):
            M = T((x, y, 0))
            s.add(lathe([(.030, H - .0005), (.033, H - .006), (.043, H - .006), (.046, H - .0005)], 24), BLACK, M)
            s.add(([Vector((x + .031 * math.cos(a), y - .031 * math.sin(a), H - .002)) for a in (math.tau * k / 16 for k in range(16))], [tuple(range(16))]), "MAT_Emit_Spot")
            l = bpy.data.lights.new(f"LGT_{room}_{i}", "SPOT")
            l.energy, l.color, l.spot_size, l.spot_blend, l.shadow_soft_size = w, WARM, math.radians(88), .9, .03
            o = bpy.data.objects.new(l.name, l)
            o.location = (x, y, H - .012)
            LT.objects.link(o)
    s.done()

    def area(n, loc, sx, sy, w, rot=(0, 0, 0)):
        l = bpy.data.lights.new(n, "AREA")
        l.shape, l.size, l.size_y, l.energy, l.color = "RECTANGLE", sx, sy, w, WARM
        o = bpy.data.objects.new(n, l)
        o.location, o.rotation_euler = loc, rot
        o.visible_camera = False
        LT.objects.link(o)

    def point(n, loc, w, r=.05):
        l = bpy.data.lights.new(n, "POINT")
        l.energy, l.color, l.shadow_soft_size = w, WARM, r
        o = bpy.data.objects.new(n, l)
        o.location = loc
        o.visible_camera = False
        LT.objects.link(o)

    area("LGT_Pendant_Dining", (-2.46, 1.2, 1.775), 1.05, .02, 14)
    area("LGT_UnderCabinet", (-.95, 4.84, 1.54), 1.7, .02, 9)
    area("LGT_Console", (2.74, 4.66, .085), 1.0, .02, 2.2)
    area("LGT_Vanity", (-1.38, 5.56, .285), .4, .8, 2.5)
    for i, x in enumerate((-1.55, -1.15, -.75)):
        area(f"LGT_Island_{i}", (x, 2.78, 1.985), .03, .03, 5)
    point("LGT_FloorLamp", (3.02, 2.64, 1.28), 9, .08)
    for i, x in enumerate((.42, 2.71)):
        point(f"LGT_Night_{i}", (x, 7.58, .86), 5, .08)
    sun = bpy.data.lights.new("SUN_Showflat", "SUN")
    sun.energy, sun.angle, sun.color = 4.2, math.radians(.8), (1, .90, .77)
    o = bpy.data.objects.new("SUN_Showflat", sun)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((-.52, -.80, .50)).to_track_quat("Z", "Y")
    LT.objects.link(o)


def cameras():
    for n, loc, look, lens in (
        ("CAM_Living", (-1.72, .30, 1.52), (1.62, 3.55, 1.04), 18), ("CAM_Kitchen", (1.75, .95, 1.45), (-1.35, 3.72, 1.08), 20),
        ("CAM_Bedroom", (.36, 5.16, 1.48), (1.95, 7.45, .82), 18), ("CAM_Bathroom", (-.30, 5.13, 1.52), (-1.30, 6.55, 1.12), 15),
        ("CAM_Terrace", (0, 2.3, 1.5), (0, -2, 1.28), 22), ("CAM_Lounge", (-.15, 4.05, 1.5), (2.05, .75, .86), 19)):
        o = bpy.data.objects.get(n)
        if not o:
            o = bpy.data.objects.new(n, bpy.data.cameras.new(n))
            o.data.clip_start = .05
            C["SF_Cams"].objects.link(o)
        o.location = loc
        o.rotation_mode = "XYZ"
        o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        o.data.lens = lens


PIL = {"big": pillow(.80, .50, 24, 6.5, 1), "mid": pillow(.50, .50, 20, 5.5, 2), "small": pillow(.50, .32, 20, 5.5, 3), "bed": pillow(.70, .48, 24, 6.0, 4)}
for n, g in PIL.items():
    print("PILLOW", n, [round(max(v[i] for v in g[0]) - min(v[i] for v in g[0]), 3) for i in range(3)])
shell(), glazing(), curtains(), floors()
living(PIL), dining(PIL), kitchen(), hall(), bedroom(PIL), bathroom(PIL), terrace(PIL), lights(), cameras()

# ------------------------------------------------------------------ contract checks
bpy.context.view_layer.update()
lo, hi, tris = Vector((9, 9, 9)), Vector((-9, -9, -9)), 0
for o in bpy.data.objects:
    if o.type != "MESH":
        continue
    t = sum(len(p.vertices) - 2 for p in o.data.polygons)
    tris += t
    print(f"  {o.name:28s} {t:6d}")
    for v in o.data.vertices:
        for i in range(3):
            lo[i], hi[i] = min(lo[i], v.co[i]), max(hi[i], v.co[i])
print("BBOX", [round(c, 4) for c in lo], [round(c, 4) for c in hi], "TRIS", tris)
assert max(abs(a - b) for a, b in zip((lo.x, hi.x, lo.y, hi.y), BBOX)) < 1e-4, "bounding box contract broken"
bpy.ops.outliner.orphans_purge(do_recursive=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=OUT)
print("SAVED", OUT)
