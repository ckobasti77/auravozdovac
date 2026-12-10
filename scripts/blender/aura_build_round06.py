"""
Aura Voždovac — round 06 rebuild of every SM_* object.

  blender -b assets/blender/aura_vozdovac_qwen_backup.blend \
      --python scripts/blender/aura_build_round06.py -- assets/blender/aura_vozdovac_with_units.blend

Always starts from the untouched backup, so it can be re-run. It only replaces SM_* objects, materials,
the world and the sun: the 75 UNIT_*/COMM_* hitboxes and FLOOR_00..07 are snapshotted before and
compared after the build, and nothing is saved if they differ.
Frame: X along the street facade, -Y street, +Y courtyard, Z up, metres (docs/3d/aura-building-spec.json).
"""
import json
import math
import os
import random
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import aura_lib as L  # noqa: E402
from aura_lib import Frame, pieces  # noqa: E402

OUT = os.path.abspath(sys.argv[sys.argv.index("--") + 1])

TRAV, JOINT, PLASTER, ALU, WOOD = "MAT_Travertine", "MAT_Travertine_Joint", "MAT_Anthracite_Plaster", "MAT_Anthracite_Alucobond", "MAT_Wood_Slats"
FRAME, STEEL, LIGHTM = "MAT_Window_Frame", "MAT_Pergola_Metal", "MAT_Metal_Light"
GLASS, BAL, GLOW, DIM, CURT, LAMP = "MAT_Glass_Window", "MAT_Glass_Balustrade", "MAT_Interior_Glow", "MAT_Interior_Dark", "MAT_Curtain", "MAT_Warm_Downlight"
PAVE, TILE, CONC, GRASS, ASPH, BARK, LEAF = "MAT_Concrete_Paving", "MAT_Terrace_Tile", "MAT_Concrete_Light", "MAT_Grass", "MAT_Asphalt", "MAT_Bark", "MAT_Foliage"

BAY, LEN, DEP = 2.85, 34.2, 13.5
FFL = [0, 4.0, 7.05, 10.1, 13.15, 16.2, 19.25, 22.35, 25.55]
SILL, HEAD = .65, 2.60
CORE = 6  # 0-based; x 17.10-19.95, the gap between the unit hitboxes
GAP, BEV = .014, .007

S = Frame((0, 0, 0), (1, 0, 0), (0, -1, 0))
N = Frame((0, DEP, 0), (1, 0, 0), (0, 1, 0))
E = Frame((LEN, 0, 0), (0, 1, 0), (1, 0, 0))
PRS = Frame((0, .25, 0), (1, 0, 0), (0, -1, 0))
PRN = Frame((0, DEP - .25, 0), (1, 0, 0), (0, 1, 0))
PRE = Frame((LEN - .25, 0, 0), (0, 1, 0), (1, 0, 0))
WS = Frame((0, -6, 0), (1, 0, 0), (0, -1, 0))
WW = Frame((-9, 0, 0), (0, 1, 0), (-1, 0, 0))
WE = Frame((0, 0, 0), (0, 1, 0), (1, 0, 0))
S6 = Frame((0, 1.6, 0), (1, 0, 0), (0, -1, 0))
N6 = Frame((0, 11, 0), (1, 0, 0), (0, 1, 0))

before = L.hitbox_snapshot()
assert len(before) == 83, f"expected 75 hitboxes + 8 floors, found {len(before)}"

for o in [o for o in bpy.data.objects if o.name.startswith("SM_")]:
    bpy.data.objects.remove(o, do_unlink=True)
for me in [m for m in bpy.data.meshes if m.users == 0]:
    bpy.data.meshes.remove(me)

mats = L.build_materials(os.path.join(ROOT, "assets/blender/textures"))
b = L.Batch(32)
rnd = random.Random(1132)
rooms = []


# --------------------------------------------------------------------------- building blocks
def wall(fr, u0, u1, v0, v1, d0, d1, ops, mat):
    """Structural wall with openings; only exposed faces."""
    off = b.offset()
    for a, c, e, f, free in pieces(u0, u1, v0, v1, ops):
        b.box(fr, a, c, e, f, d0, d1, mat, skip="".join(k for k in "lrbt" if k not in free), off=off)


def clad(fr, us, vs, d0, d1, ops, mat, floor_of):
    """Large-format cladding: one panel per joint cell, cut around openings, chamfered on free edges."""
    for vi in range(len(vs) - 1):
        b.floor = floor_of(vi)
        for ui in range(len(us) - 1):
            off = b.offset()
            g = GAP / 2
            for a, c, e, f, free in pieces(us[ui] + g, us[ui + 1] - g, vs[vi] + g, vs[vi + 1] - g, ops):
                b.panel(fr, a, c, e, f, d0, d1, mat, free, BEV, off)


def slats(fr, u0, u1, v0, v1, d, pitch=.085, w=.045, t=.045, back=True):
    if back:
        b.box(fr, u0, u1, v0, v1, d - .02, d, JOINT, skip="k")
    n = max(1, int((u1 - u0 + pitch - w) / pitch))
    s = u0 + ((u1 - u0) - ((n - 1) * pitch + w)) / 2
    for i in range(n):
        a = s + i * pitch
        b.box(fr, a, a + w, v0, v1, d, d + t, WOOD, skip="kb")


def pane(fr, u0, u1, v0, v1, d, mat=GLASS, jit=.0025):
    q = [(u0, v0, d + rnd.uniform(-jit, jit)), (u1, v0, d + rnd.uniform(-jit, jit)), (u1, v1, 0), (u0, v1, 0)]
    # keep the pane planar: the 4th corner follows from the other three
    top = rnd.uniform(-jit, jit)
    q[3] = (u0, v1, d + top)
    q[2] = (u1, v1, q[1][2] + q[3][2] - q[0][2])
    b.quad(fr, mat, q, (0, 1))


def bar(fr, u0, u1, v0, v1, d0, d1, mat=FRAME):
    b.box(fr, u0, u1, v0, v1, d0, d1, mat, skip="k")


def curtain(fr, u0, u1, v0, v1, d):
    n = max(4, int((u1 - u0) / .045))
    for i in range(n):
        a, c = u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n
        da, dc = d + (.022 if i % 2 else -.022), d + (-.022 if i % 2 else .022)
        b.quad(fr, CURT, [(a, v0, da), (c, v0, dc), (c, v1, dc), (a, v1, da)], (0, 1))


def liner(fr, u0, u1, v0, v1, d0, d1, mat, sill=True):
    t = .012
    b.box(fr, u0, u0 + t, v0, v1, d0, d1 - .012, mat, skip="klbt")
    b.box(fr, u1 - t, u1, v0, v1, d0, d1 - .012, mat, skip="krbt")
    b.box(fr, u0, u1, v1 - t, v1, d0, d1 - .012, mat, skip="klrt")
    if sill:
        b.box(fr, u0, u1, v0, v0 + .02, d0, d1 + .018, FRAME, skip="k")


def window(fr, u0, u1, v0, v1, df, style="win", shutter=.20, curt=True, keep=None):
    """Aluminium window: roller-shutter box, frame, sashes, lower fixed light. df = frame front plane."""
    fw, dk = .06, df - .07
    top = v1 - shutter
    if shutter:
        bar(fr, u0, u1, top, v1, df - .06, df + .055)
        bar(fr, u0, u1, top - .012, top, df - .06, df + .03, STEEL)
    bar(fr, u0, u0 + fw, v0, top, dk, df)
    bar(fr, u1 - fw, u1, v0, top, dk, df)
    bar(fr, u0 + fw, u1 - fw, v0, v0 + fw, dk, df)
    bar(fr, u0 + fw, u1 - fw, top - fw, top, dk, df)
    a0, a1, lo, hi = u0 + fw, u1 - fw, v0 + fw, top - fw
    if style == "win":
        tr = v0 + .46
        bar(fr, a0, a1, tr, tr + .06, dk, df)
        pane(fr, a0, a1, lo, tr, df - .04)
        lo = tr + .06
    xs = [a0, a1]
    if a1 - a0 > .95:
        m = (u0 + u1) / 2
        bar(fr, m - .045, m + .045, lo, hi, dk, df + .006)
        xs = [a0, m - .045, m + .045, a1]
    for i in range(0, len(xs), 2):
        p, q = xs[i], xs[i + 1]
        r = .034
        bar(fr, p, p + r, lo, hi, dk, df - .016)
        bar(fr, q - r, q, lo, hi, dk, df - .016)
        bar(fr, p + r, q - r, lo, lo + r, dk, df - .016)
        bar(fr, p + r, q - r, hi - r, hi, dk, df - .016)
        pane(fr, p + r, q - r, lo + r, hi - r, df - .045)
    if curt and rnd.random() < .8:
        w = u1 - u0
        for side in (0, 1):
            if rnd.random() < .2:
                continue
            cw = w * rnd.uniform(.16, .30)
            c0, c1 = (u0 + .02, u0 + cw) if side == 0 else (u1 - cw, u1 - .02)
            if keep is not None:  # never hang fabric on the terrace-view axis
                if side == 0:
                    c1 = min(c1, keep - .16) if c0 < keep else c1
                else:
                    c0 = max(c0, keep + .16) if c1 > keep else c0
            if c1 - c0 > .08:
                curtain(fr, c0, c1, v0 + .02, top, df - .17)


def room(fr, u0, u1, v0, v1, d0, depth, kind="flat", cell=None, span=(0, 1)):
    rooms.append(dict(fr=fr, u=(u0, u1), v=(v0, v1), d=(d0, d0 - depth), kind=kind, cell=cell, span=span, floor=b.floor, group=b.group))


def emit_room(r, mat, cell):
    """Five inner faces textured from one interior-atlas cell, so light and colour continue round the corner."""
    cx, cy, cw = cell
    iu, iv = .012 * .25, .05 * .25
    U0, U1 = cx * .25 + iu, (cx + cw) * .25 - iu
    U0, U1 = U0 + (U1 - U0) * r["span"][0], U0 + (U1 - U0) * r["span"][1]
    V1 = 1 - cy * .25 - iv
    V0 = 1 - (cy + 1) * .25 + iv
    (u0, u1), (v0, v1), (d0, d1), fr = r["u"], r["v"], r["d"], r["fr"]
    b.at(r["floor"], r["group"])
    e, h = .004, .004

    def q(c, uv):
        pts = [fr.p(*p) for p in c]
        if fr.flip:
            pts.reverse()
            uv = uv[::-1]
        b.face(mat, pts, uv)

    q([(u0, v0, d1), (u1, v0, d1), (u1, v1, d1), (u0, v1, d1)], [(U0, V0), (U1, V0), (U1, V1), (U0, V1)])
    q([(u0, v0, d0), (u0, v0, d1), (u0, v1, d1), (u0, v1, d0)], [(U0, V0), (U0 + e, V0), (U0 + e, V1), (U0, V1)])
    q([(u1, v0, d1), (u1, v0, d0), (u1, v1, d0), (u1, v1, d1)], [(U1 - e, V0), (U1, V0), (U1, V1), (U1 - e, V1)])
    q([(u0, v1, d1), (u1, v1, d1), (u1, v1, d0), (u0, v1, d0)], [(U0, V1 - h), (U1, V1 - h), (U1, V1), (U0, V1)])
    q([(u0, v0, d0), (u1, v0, d0), (u1, v0, d1), (u0, v0, d1)], [(U0, V0), (U1, V0), (U1, V0 + h), (U0, V0 + h)])


def rail(fr, u0, u1, v0, v1, d, posts=1.425, channel=True):
    """Frameless balustrade: dark base channel, glass panes with open joints, hairline rail and posts."""
    n = max(1, round((u1 - u0) / posts))
    w = (u1 - u0) / n
    for i in range(n):
        pane(fr, u0 + i * w + .006, u0 + (i + 1) * w - .006, v0, v1, d, BAL, 0)
    for i in range(n + 1):
        x = min(max(u0 + i * w, u0 + .006), u1 - .006)
        b.box(fr, x - .006, x + .006, v0, v1, d - .028, d - .010, STEEL, skip="b")
    b.box(fr, u0, u1, v1, v1 + .012, d - .016, d + .012, STEEL)
    if channel:
        b.box(fr, u0, u1, v0 - .03, v0 + .035, d - .028, d + .022, STEEL, skip="b")


def downlight(fr, u, v, d, r=.075):
    b.disc(fr, u, v - .012, d, r + .018, FRAME)
    b.disc(fr, u, v - .016, d, r, LAMP)


def lamp(fr, u, v, d=0.0):
    """Up/down wall light."""
    b.box(fr, u - .05, u + .05, v - .09, v + .09, d, d + .10, FRAME, skip="k")
    b.box(fr, u - .04, u + .04, v + .09, v + .094, d + .01, d + .09, LAMP, skip="kb")
    b.box(fr, u - .04, u + .04, v - .094, v - .09, d + .01, d + .09, LAMP, skip="kt")


def pot(fr, u, v, d, kind=3, s=1.0):
    c = fr.p(u, v, d)
    b.tube(c, c + Vector((0, 0, .42 * s)), .13 * s, .19 * s, CONC, 12)
    shrub(c + Vector((0, 0, .66 * s)), .30 * s, .36 * s, kind, 7)


def lounge(fr, u, v, d):
    """Dark woven armchair with light cushions (terasa2.jpg)."""
    b.box(fr, u - .40, u + .40, v + .04, v + .30, d - .38, d + .38, FRAME, skip="b")
    b.box(fr, u - .40, u + .40, v + .30, v + .68, d - .38, d - .26, FRAME, skip="b")
    for a in (-.40, .30):
        b.box(fr, u + a, u + a + .10, v + .30, v + .54, d - .26, d + .38, FRAME, skip="b")
    b.box(fr, u - .29, u + .29, v + .30, v + .42, d - .25, d + .36, CURT, skip="b")
    b.box(fr, u - .29, u + .29, v + .42, v + .74, d - .25, d - .13, CURT, skip="b")


def leaf_uv(k):
    e = 2 / 1024
    x, y = (k % 2) * .5, 1 - (k // 2 + 1) * .5
    return [(x + e, y + e), (x + .5 - e, y + e), (x + .5 - e, y + .5 - e), (x + e, y + .5 - e)]


def card(c, up, side, w, h, kind, nrm):
    """Alpha-mask leaf card; normals point out of the crown so the whole plant shades as one volume."""
    p = [c - side * w / 2, c + side * w / 2, c + side * w / 2 + up * h, c - side * w / 2 + up * h]
    b.face(LEAF, p, leaf_uv(kind), [nrm(q) for q in p])


def shrub(c, r, h, kind, n):
    c = Vector(c)
    nf = lambda q: ((q - c) + Vector((0, 0, .35 * r))).normalized()
    for i in range(n):
        a = math.tau * i / n + rnd.uniform(-.3, .3)
        e = rnd.uniform(-.1, .9)
        up = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e) + .25)).normalized()
        side = up.cross(Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-.4, 1)))).normalized()
        s = r * rnd.uniform(1.15, 1.5)
        card(c + up * r * .15 - up * s * .35, up, side, s, s, kind, nf)


def tuft(c, h, n=3):
    c = Vector(c)
    a0 = rnd.uniform(0, math.pi)
    for i in range(n):
        a = a0 + math.pi * i / n
        card(c, L.Z, Vector((math.cos(a), math.sin(a), 0)), h * 1.05, h, 2, lambda q: (Vector((q.x - c.x, q.y - c.y, h * .9))).normalized())


# --------------------------------------------------------------------------- floors 1-5: travertine facades
def window_layout(bay, f):
    """Opening split for a window bay: (glass ranges, slat ranges), alternating per floor like ulica.jpg."""
    x = bay * BAY
    k = (bay + 2 * f) % 4
    if k == 0:
        g, s = [(.30, 1.85)], [(1.85, 2.55)]
    elif k == 1:
        g, s = [(.30, 1.00), (1.28, 2.55)], [(1.00, 1.28)]
    elif k == 2:
        g, s = [(1.00, 2.55)], [(.30, 1.00)]
    else:
        g, s = [(.30, 1.57), (1.85, 2.55)], [(1.57, 1.85)]
    return [(x + a, x + c) for a, c in g], [(x + a, x + c) for a, c in s]


def is_loggia(side, bay):
    if side == "S":
        return bay in (0, 2, 4, 8, 10)
    return bay in (1, 3, 5, 7, 9, 11)


SLATTED = {"S": (0, 2, 8, 10), "N": (1, 3, 9, 11)}


def loggia(fr, side, bay, f):
    z, x = FFL[f], bay * BAY
    u0, u1, sv, hv, dk = x + .15, x + BAY - .15, z + SILL, z + HEAD, -1.5
    cen = x + BAY / 2
    b.box(fr, x, u0, z, hv, dk, .04, TRAV, skip="lkbtf")
    b.box(fr, u1, x + BAY, z, hv, dk, .04, TRAV, skip="rkbtf")
    b.box(fr, x, x + BAY, hv, hv + .1, dk, .04, TRAV, skip="lrkft")
    b.box(fr, x, x + BAY, z, z + .03, dk, -.02, TILE, skip="lrkb")
    b.box(fr, u0, u1, z + .03, sv, -.12, .04, TRAV, skip="lrfb")
    b.box(fr, u0, u1, sv - .004, sv + .012, -.14, .112, FRAME, skip="lr")
    rail(fr, u0 + .01, u1 - .01, sv + .04, z + 1.16, -.03, 1.27)
    left = (bay + (side == "N")) % 4 < 2
    w = 1.60
    a = u0 + .12 if left else u1 - .12 - w
    door = (a, a + w, z + .05, hv - .06)
    slat = bay in SLATTED[side]
    wall(fr, x, x + BAY, z, hv + .1, dk - .15, dk, [door], JOINT if slat else TRAV)
    if slat:
        for s0, s1 in ((u0, a - .01), (a + w + .01, u1)):
            if s1 - s0 > .2:
                slats(fr, s0 + .01, s1 - .01, z + .04, hv - .005, dk + .004, back=False)
    window(fr, *door, dk - .02, "door", .20)
    room(fr, x + .05, x + BAY - .05, z + .02, z + 2.62, dk - .15, 1.2)
    downlight(fr, cen, hv, -.72)
    if rnd.random() < .34:
        pot(fr, (u1 - .34) if left else (u0 + .34), z + .03, -.45, rnd.choice((3, 3, 0)), 1.15)


def core_bay(fr, side):
    """Recessed anthracite tract between the two travertine volumes (ulica.jpg)."""
    u0, u1 = CORE * BAY, (CORE + 1) * BAY
    dk, de = -.95, -.28
    for f in range(1, 6):
        z = FFL[f]
        b.at(f, "Street" if side == "S" else "Courtyard")
        top = FFL[f + 1]
        for a, sk in ((u0, "l"), (u1 - .03, "r")):
            b.box(fr, a, a + .03, z - (.45 if f == 1 else 0), top - (.02 if f == 5 else 0), dk, .088, TRAV, skip=sk + "kbt")
            if f == 5:
                b.box(fr, a, a + .03, top - .02, top + .30, -.12, .088, TRAV, skip=sk + "b")
        b.box(fr, u0, u1, z - (.45 if f == 1 else .28), z + .14, dk, de, PLASTER, skip="lrk")
        rail(fr, u0 + .04, u1 - .04, z + .17, z + 1.16, de - .04, 1.38)
        door = (u0 + .55, u1 - .55, z + .14, z + 2.5)
        wall(fr, u0, u1, z + .14, top - .28, dk - .15, dk, [door], PLASTER)
        window(fr, *door, dk - .03, "door", .20)
        room(fr, u0 + .05, u1 - .05, z + .05, z + 2.65, dk - .15, 1.3)
        downlight(fr, (u0 + u1) / 2, top - .28, -.6)
    b.at(6, "Street" if side == "S" else "Courtyard")
    b.box(fr, u0, u1, FFL[6] - .28, FFL[6] - .01, dk, -.10, PLASTER, skip="lrk")
    b.box(fr, u0, u1, FFL[6] - .01, FFL[6] + .30, -.22, -.10, PLASTER, skip="lrb")


def long_facade(fr, side):
    grp = "Street" if side == "S" else "Courtyard"
    ops = [(CORE * BAY, (CORE + 1) * BAY, 0, 30)]
    for f in range(1, 6):
        z = FFL[f]
        for bay in range(12):
            if bay == CORE:
                continue
            x = bay * BAY
            if is_loggia(side, bay):
                ops.append((x + .15, x + BAY - .15, z + SILL, z + HEAD))
            else:
                ops.append((x + .30, x + 2.55, z + SILL, z + HEAD))
    b.at(1, grp)
    us = [i * BAY for i in range(12)] + [LEN + .10]
    vs = [FFL[1] - .45] + [FFL[f] + HEAD for f in range(1, 6)] + [FFL[6] + .30]
    clad(fr, us, vs, .04, .10, ops, TRAV, lambda i: min(i + 1, 6))
    for f in range(1, 6):
        z = FFL[f]
        b.at(f, grp)
        lo, hi = vs[f - 1], vs[f]
        for bay in range(12):
            if bay == CORE:
                continue
            x = bay * BAY
            log = is_loggia(side, bay)
            o = (x + .15, x + BAY - .15, z + SILL, z + HEAD) if log else (x + .30, x + 2.55, z + SILL, z + HEAD)
            # backing behind the open joints; loggia bays only need it up to the parapet
            wall(fr, x, x + BAY, lo, hi, -.02 if log else -.22, .04, [o], JOINT)
            if log:
                loggia(fr, side, bay, f)
                continue
            g, s = window_layout(bay, f)
            liner(fr, *o, -.16, .10, TRAV)
            for a, c in g:
                window(fr, a + .012, c - .012, o[2] + .02, o[3] - .012, -.07, keep=x + BAY / 2)
            for a, c in s:
                slats(fr, a + .012, c - .012, o[2] + .02, o[3] - .012, -.075)
            room(fr, x + .05, x + BAY - .05, z + .02, z + 2.62, -.22, 1.22)
    b.at(6, grp)
    for a, c in ((0, CORE * BAY), ((CORE + 1) * BAY, LEN)):
        b.box(fr, a, c, FFL[5] + HEAD, FFL[6] + .30, -.12, .04, JOINT, skip="k")
        b.box(fr, a, c + (.11 if c == LEN else 0), FFL[6] + .30, FFL[6] + .325, -.14, .115, STEEL)
    # travertine soffit over the recessed ground floor
    b.at(1, grp)
    for a, c in ((0, CORE * BAY), ((CORE + 1) * BAY, LEN)):
        b.box(fr, a, c, FFL[1] - .46, FFL[1] - .40, -.30, .04, PLASTER, skip="kt")
    core_bay(fr, side)


long_facade(S, "S")
long_facade(N, "N")

# East gable: travertine with two oak bands (perspektiva.jpg)
ops = []
for f in range(1, 6):
    for c in (2.45, 6.75, 11.0):
        ops.append((c - .78, c + .78, FFL[f] + SILL, FFL[f] + HEAD))
bands = [(3.95, 5.05), (8.45, 9.55)]
vs = [FFL[1] - .45] + [FFL[f] + HEAD for f in range(1, 6)] + [FFL[6] + .30]
b.at(1, "East")
clad(E, [-.04, bands[0][0]], vs, .04, .10, ops, TRAV, lambda i: min(i + 1, 6))
clad(E, [bands[0][1], bands[1][0]], vs, .04, .10, ops, TRAV, lambda i: min(i + 1, 6))
clad(E, [bands[1][1], DEP + .04], vs, .04, .10, ops, TRAV, lambda i: min(i + 1, 6))
for f in range(1, 6):
    b.at(f, "East")
    wall(E, 0, DEP, vs[f - 1], vs[f], -.14, .04, ops, JOINT)
    for a, c in bands:
        slats(E, a + .02, c - .02, vs[f - 1], vs[f], .042, back=False)
    for c in (2.45, 6.75, 11.0):
        o = (c - .78, c + .78, FFL[f] + SILL, FFL[f] + HEAD)
        liner(E, *o, -.16, .10, TRAV)
        window(E, o[0] + .012, o[1] - .012, o[2] + .02, o[3] - .012, -.07)
        room(E, c - .95, c + .95, FFL[f] + .02, FFL[f] + 2.62, -.22, 1.0, span=(.15, .85))
b.at(6, "East")
b.box(E, 0, DEP, vs[5], vs[6], -.12, .04, JOINT, skip="k")
for a, c in bands:
    slats(E, a + .02, c - .02, vs[5], vs[6], .042, back=False)
b.box(E, -.115, DEP + .115, vs[6], vs[6] + .025, -.14, .115, STEEL)

# structural slabs (flat-slab rule: axis-aligned, spec elevations)
for f, (z0, z1) in enumerate([(3.8, 4.0), (6.8, 7.05), (9.85, 10.1), (12.9, 13.15), (16.0, 16.2)]):
    b.at(f, "Slabs")
    b.box(L.WORLD, .25, LEN - .25, z0, z1, -(DEP - .25), -.25, PLASTER)

# --------------------------------------------------------------------------- floors 6-7: setback, terraces, steel fins
b.at(5, "Roof")
b.box(L.WORLD, 0, LEN, 19.0, 19.25, -(DEP - .02), -.02, TILE)
b.at(6, "Roof")
b.box(L.WORLD, .0, LEN - .02, 22.10, 22.35, -(DEP - .35), -.35, TILE)
b.at(7, "Roof")
b.box(L.WORLD, 0, LEN, 25.55, 25.8, -11, -1.6, PLASTER)
for a, c, e, f in ((0, LEN, 1.6, 1.78), (0, LEN, 10.82, 11), (0, .18, 1.78, 10.82), (LEN - .18, LEN, 1.78, 10.82)):
    b.box(L.WORLD, a, c, 25.8, 26.28, -f, -e, PLASTER, skip="b")
    b.box(L.WORLD, a - .02, c + .02, 26.28, 26.30, -f - .02, -e + .02, STEEL)
for x, y, w, d, h in ((15.2, 4.2, 4.6, 3.6, 1.5), (6, 5, 1.6, .9, .9), (8.2, 5, 1.6, .9, .9), (25, 6, 2.4, 1.2, .8)):
    b.box(L.WORLD, x, x + w, 25.8, 25.8 + h, -(y + d), -y, ALU, skip="b")

for f in (6, 7):
    z = FFL[f]
    top = 22.10 if f == 6 else 25.55
    for fr, side in ((S6, "S"), (N6, "N")):
        b.at(f, "Penthouse")
        ops, wins = [], []
        for bay in range(12):
            x = bay * BAY
            if (bay + f) % 3 == 1:
                w = [(x + .38, x + 1.20), (x + 1.65, x + 2.47)]
            else:
                w = [(x + .42, x + 2.43)]
            for a, c in w:
                ops.append((a, c, z + .06, z + 2.48))
                wins.append((a, c))
            if (bay + f) % 3 == 2 and bay not in (CORE,):
                slats(fr, x + 2.50, min(x + BAY + .30, LEN - .02), z + .06, z + 2.48, .004)
            room(fr, x + .05, x + BAY - .05, z + .03, z + 2.63, -.25, 1.3)
            if f == 6:
                downlight(fr, x + BAY / 2, top, .62 if side == "S" else 1.0, .06)
            elif (bay + f) % 3 == 1:
                lamp(fr, x + BAY / 2, z + 2.05)
        wall(fr, 0, LEN, z, top, -.25, 0, ops, PLASTER)
        for a, c in wins:
            window(fr, a, c, z + .06, z + 2.48, -.09, "door", .22)
        # privacy screens on the real unit boundaries, perpendicular to the facade (terasa2.jpg)
        cuts = (5.7, 8.55, 11.4, 14.25, 18.52, 22.8, 25.65, 31.35) if f == 6 else (5.7, 11.4, 14.25, 18.52, 25.65, 31.35)
        for x in cuts:
            b.box(fr, x - .06, x + .06, z, z + 1.95, 0, 1.18, PLASTER, skip="kb")
        # lounge furniture and planters beside, never on, the terrace-view axes
        deep = 1.0 if side == "S" else 1.9
        for k, x in enumerate(cuts):
            if (k + f) % 2 == (side == "N"):
                pot(fr, x + .42, z, deep - .12, rnd.choice((3, 0, 1)), 1.35)
            if side == "N" and x + 2.6 < LEN:
                lounge(fr, x + 2.05, z, .62)
        # cantilevered tapered fins: no posts
        b.at(f, "Pergola")
        reach = (1.6 + 1.15) if side == "S" else (2.5 + 1.15)
        zt = top - .02 if f == 6 else top - .06
        n = 24
        for i in range(n):
            x = (i + .5) * LEN / n
            t, h0, h1 = .035, .30, .09
            c = [(0, zt - h0), (reach, zt - h1), (reach, zt), (0, zt)]
            L0 = [fr.p(x - t, q, d) for d, q in c]
            R0 = [fr.p(x + t, q, d) for d, q in c]
            fl = fr.flip
            for pts in (L0 if not fl else L0[::-1], R0[::-1] if not fl else R0):
                b.face(STEEL, pts, [(0, 0)] * 4)
            for k in range(3):
                pts = [L0[k], R0[k], R0[k + 1], L0[k + 1]]
                b.face(STEEL if k != 1 else FRAME, pts[::-1] if fl else pts, [(0, 0)] * 4)
        b.box(fr, .2, LEN - .2, zt, zt + .045, reach - .75, reach - .70, LIGHTM)
        b.box(fr, .2, LEN - .2, zt, zt + .035, reach - .04, reach, STEEL)
        g0 = (1.28 if side == "S" else 2.18) if f == 6 else .02
        for i in range(12):
            a, c = i * BAY + .01, (i + 1) * BAY - .01
            b.quad(fr, BAL, [(a, zt + .05, reach), (c, zt + .05, reach), (c, zt + .05, g0), (a, zt + .05, g0)], (0, 2))
    # gable ends
    b.at(f, "Penthouse")
    we = [(2.4, 3.9, z + SILL, z + 2.48), (6.8, 8.3, z + SILL, z + 2.48)]
    E6 = Frame((LEN, 1.6, 0), (0, 1, 0), (1, 0, 0))
    wall(E6, 0, 9.4, z, top, -.25, 0, we, PLASTER)
    for o in we:
        window(E6, *o, -.09)
        room(E6, o[0] - .2, o[1] + .2, z + .02, z + 2.62, -.25, 1.0, span=(.15, .85))
    if f == 7:
        W6 = Frame((0, 1.6, 0), (0, 1, 0), (-1, 0, 0))
        wall(W6, 0, 9.4, z, top, -.25, 0, [], PLASTER)

b.at(6, "Balustrade")
z = FFL[6] + .325
rail(S, .02, LEN, z + .03, z + .83, -.02)
rail(N, .02, LEN, z + .03, z + .83, -.02)
rail(E, 0, 1.6, z + .03, z + .83, -.02)
rail(E, 11, DEP, z + .03, z + .83, -.02)
b.at(7, "Balustrade")
S7, N7 = Frame((0, .35, 0), (1, 0, 0), (0, -1, 0)), Frame((0, DEP - .35, 0), (1, 0, 0), (0, 1, 0))
for fr in (S7, N7):
    b.box(fr, 0, LEN, 22.06, 22.62, -.12, .03, PLASTER, skip="")
    b.box(fr, 0, LEN, 22.62, 22.64, -.13, .04, STEEL)
    rail(fr, .02, LEN, 22.67, 23.46, -.03)
for a, c in ((.35, 1.6), (11, DEP - .35)):
    for fr in (E, Frame((0, 0, 0), (0, 1, 0), (-1, 0, 0))):
        b.box(fr, a, c, 22.06, 22.62, -.12, 0, PLASTER)
        rail(fr, a, c, 22.67, 23.46, -.04)

# --------------------------------------------------------------------------- west wing
PASS = (-7.9, -2.1, -1.2, 2.70)  # drive-through to the garage ramp
wops_x = [(-7.5, -6.0), (-3.0, -1.5)]
vs = [-1.2, 4.0 - .45] + [FFL[f] + HEAD for f in range(1, 7)] + [22.85]
fl = lambda i: min(i, 6)
for fr, tag, u0, u1, cols, us in (
    (WS, "S", -9, 0, wops_x, [-9.03, -6.75 + 2.25 * 0, -4.5, -2.25, 0.0]),
    (N, "N", -9, 0, wops_x, [-9.03, -6.75, -4.5, -2.25, -.02]),
    (WW, "W", -6, DEP, [(-3.6, -2.1), (-.4, .75), (6.0, 7.5), (10.2, 11.35)], [-6.03, -2.85 - 1.2, -1.0, 2.2, 4.0, 8.5, DEP + .03]),
):
    ops = [(a, c, FFL[f] + .80, FFL[f] + 2.55) for f in range(1, 7) for a, c in cols]
    if tag != "W":
        ops.append(PASS)
    b.at(0, "Wing")
    cells = us
    if tag == "W":
        clad(fr, [us[0], us[1], us[2], us[3]], vs, 0, .03, ops, ALU, fl)
        clad(fr, [us[4], us[5], us[6]], vs, 0, .03, ops, ALU, fl)
    else:
        clad(fr, cells, vs, 0, .03, ops, ALU, fl)
    for i in range(len(vs) - 1):
        b.at(fl(i), "Wing")
        wall(fr, u0, u1, vs[i], vs[i + 1], -.30, 0, ops, JOINT if tag != "W" else JOINT)
        if tag == "W":  # full-height oak band between the window columns
            slats(fr, us[3] + .02, us[4] - .02, vs[i], vs[i + 1], .002, back=False)
    for f in range(1, 7):
        b.at(f, "Wing")
        for a, c in cols:
            o = (a, c, FFL[f] + .80, FFL[f] + 2.55)
            liner(fr, *o, -.20, .03, FRAME)
            window(fr, a + .012, c - .012, o[2] + .02, o[3] - .012, -.12)
            m = (a + c) / 2
            room(fr, m - 1.0, m + 1.0, FFL[f] + .02, FFL[f] + 2.62, -.30, 1.0, span=(.15, .85))
b.at(6, "Wing")
b.box(L.WORLD, -9, 0, 22.10, 22.35, -DEP, 6, PLASTER, skip="")
for a, c, e, g in ((-9.04, .02, -6.04, -5.8), (-9.04, .02, DEP - .2, DEP + .04), (-9.04, -8.8, -5.8, DEP - .2), (-.2, .02, -5.8, DEP - .2)):
    b.box(L.WORLD, a, c, 22.85, 22.875, -g, -e, STEEL)
b.box(WW, -6, DEP, 22.35, 22.85, -.30, -.28, PLASTER)
# east return towards the street: oak cladding over the full height (ulica / perspektiva)
for i in range(len(vs) - 1):
    b.at(fl(i), "Wing")
    b.box(WE, -6, 0, vs[i], vs[i + 1], -.30, 0, JOINT, skip="")
    if i == 0:
        clad(WE, [-6.03, -3, -.02], [vs[0], vs[1]], 0, .03, [], ALU, lambda i: 0)
    else:
        slats(WE, -6.0, -.02, vs[i] + .004, vs[i + 1] - .004, .002, back=False)

# drive-through passage
b.at(0, "Garage")
px0, px1, pz0, pz1 = PASS
PW = Frame((0, 0, 0), (0, 1, 0), (1, 0, 0))
b.quad(PW, PLASTER, [(-5.7, pz0, px0), (DEP - .3, pz0, px0), (DEP - .3, pz1, px0), (-5.7, pz1, px0)], (0, 1))
b.quad(PW, PLASTER, [(DEP - .3, pz0, px1), (-5.7, pz0, px1), (-5.7, pz1, px1), (DEP - .3, pz1, px1)], (0, 1))
b.box(L.WORLD, px0, px1, pz1, pz1 + .05, -(DEP - .3), 5.7, PLASTER, skip="t")
for y in (-4.2, -.8, 2.6, 6.0, 9.4, 12.2):
    b.box(L.WORLD, px0 + .9, px1 - .9, pz1 - .05, pz1, -(y + .10), -y, LAMP, skip="t")
for x in (px0 + .03, px1 - .10):  # wall bumper rails
    b.box(L.WORLD, x, x + .07, -.75, -.60, -(DEP - .4), 5.6, CONC)
for fr in (WS, N):
    for a, c in ((px0 - .12, px0), (px1, px1 + .12)):
        b.box(fr, a, c, -1.2, pz1 + .12, -.3, .06, FRAME, skip="k")
    b.box(fr, px0, px1, pz1, pz1 + .12, -.3, .06, FRAME, skip="k")
su, sw, sz, sh = -6.2, 2.4, 2.89, .60  # board keeps the 4:1 texture aspect
b.box(WS, su - .03, su + sw + .03, sz - .03, sz + sh + .03, .03, .10, FRAME, skip="k")
b.face("MAT_Garage_Sign", [WS.p(su, sz, .102), WS.p(su + sw, sz, .102), WS.p(su + sw, sz + sh, .102), WS.p(su, sz + sh, .102)], [(0, 0), (1, 0), (1, 1), (0, 1)])

# --------------------------------------------------------------------------- ground floor
SF = (.06, 3.05)


def storefront(fr, u0, u1, cell, span=(0, 1), door=None, depth=3.0, kind="shop"):
    """Full-height shop glazing: thin anthracite mullions, transom light, glazed door leaf."""
    v0, v1 = SF
    df = -.10
    fw, dk = .05, df - .08
    liner(fr, u0, u1, v0, v1, -.22, 0, FRAME, sill=False)
    bar(fr, u0, u1, v0, v0 + .07, dk, df)
    bar(fr, u0, u1, v1 - .09, v1, dk, df)
    n = max(2, round((u1 - u0) / .98))
    w = (u1 - u0) / n
    for i in range(n + 1):
        x = min(max(u0 + i * w, u0 + fw / 2), u1 - fw / 2)
        bar(fr, x - fw / 2, x + fw / 2, v0 + .07, v1 - .09, dk, df + .015)
    bar(fr, u0, u1, 2.42, 2.46, dk, df)
    for i in range(n):
        a, c = u0 + i * w + fw / 2, u0 + (i + 1) * w - fw / 2
        if door is not None and i == door:
            r = .05
            for p in ((a, a + r, v0 + .02, 2.42), (c - r, c, v0 + .02, 2.42), (a + r, c - r, v0 + .02, v0 + .14), (a + r, c - r, 2.36, 2.42)):
                bar(fr, *p, dk, df - .01)
            b.box(fr, c - .13, c - .10, .75, 1.85, df + .01, df + .04, LIGHTM)
            pane(fr, a + r, c - r, v0 + .14, 2.36, df - .04)
        else:
            pane(fr, a, c, v0 + .07, 2.42, df - .04)
        pane(fr, a, c, 2.46, v1 - .09, df - .04)
    room(fr, u0 - .15, u1 + .15, .05, 3.25, -.25, depth, kind, cell, span)


def portal(fr, u0, u1, cell):
    """Main entrance: projecting anthracite surround, lit canopy, double glass doors, lobby."""
    v1 = SF[1]
    for a, c in ((u0 - .20, u0), (u1, u1 + .20)):
        b.box(fr, a, c, .0, v1 + .26, -.05, .72, FRAME, skip="kb")
    b.box(fr, u0, u1, v1, v1 + .26, -.05, .72, FRAME, skip="klr")
    b.box(fr, u0 + .12, u1 - .12, v1 - .004, v1, .30, .36, LAMP, skip="t")
    df, dk = -.12, -.20
    m = (u0 + u1) / 2
    side = .42
    xs = [u0, u0 + side, m, u1 - side, u1]
    bar(fr, u0, u1, v1 - .07, v1, dk, df)
    bar(fr, u0, u1, 2.45, 2.51, dk, df)
    for x in (u0 + .025, xs[1], xs[3], u1 - .025):
        bar(fr, x - .03, x + .03, .06, v1 - .07, dk, df + .02)
    for a, c in ((xs[1] + .03, m - .004), (m + .004, xs[3] - .03)):
        for p in ((a, a + .05, .08, 2.45), (c - .05, c, .08, 2.45), (a + .05, c - .05, .08, .20), (a + .05, c - .05, 2.38, 2.45)):
            bar(fr, *p, dk, df)
        pane(fr, a + .05, c - .05, .20, 2.38, df - .04)
    for x in (m - .12, m + .09):
        b.box(fr, x, x + .03, .70, 1.95, df + .03, df + .06, LIGHTM)
    for a, c in ((xs[0] + .05, xs[1] - .03), (xs[3] + .03, xs[4] - .05)):
        pane(fr, a, c, .08, 2.45, df - .04)
    pane(fr, u0 + .05, u1 - .05, 2.51, v1 - .07, df - .04)
    for x in (u0 - .42, u1 + .42):
        lamp(fr, x, 2.2)
    room(fr, u0 - .3, u1 + .3, .05, 3.25, -.25, 3.2, "lobby", (2, 3, 2), (.22, .78))


SHOPS = [(0, 2, 2), (2, 2, 2), (0, 3, 2)]
b.at(0, "GroundStreet")
st = {"L-01": (.35, 5.35), "L-03": (11.65, 14.00), "L-02": (23.05, 25.40)}
pw = [(9.15, 10.75), (20.60, 22.20), (26.30, 27.90), (29.15, 30.75), (32.0, 33.6)]
pdoor = (17.95, 19.10, .06, 2.45)
pS = (14.60, 16.75)
ops = [(*v, *SF) for v in st.values()] + [(*pS, *SF)] + [(*w, .62, 3.05) for w in pw] + [pdoor]
wall(PRS, 0, LEN, -1.2, 3.56, -.25, 0, ops, PLASTER)
storefront(PRS, *st["L-01"], SHOPS[0], (0, 1), door=2)
storefront(PRS, *st["L-03"], SHOPS[1], (.45, 1), door=0)
storefront(PRS, *st["L-02"], SHOPS[2], (0, .55), door=1)
portal(PRS, *pS, None)
for w in pw:
    liner(PRS, *w, .62, 3.05, -.22, 0, FRAME)
    window(PRS, w[0] + .012, w[1] - .012, .64, 3.04, -.12)
    room(PRS, w[0] - .4, w[1] + .4, .1, 3.2, -.25, 1.4)
liner(PRS, *pdoor, -.22, 0, FRAME, sill=False)
bar(PRS, pdoor[0], pdoor[1], pdoor[2], pdoor[3], -.16, -.12, FRAME)
for i in range(20):
    v = .35 + i * .10
    b.box(PRS, pdoor[0] + .1, pdoor[1] - .1, v, v + .05, -.12, -.10, STEEL, skip="k")
for u in (6.3, 7.95, 11.2, 19.55, 25.95, 28.5, 31.4):
    lamp(PRS, u, 2.2)

b.at(0, "GroundCourtyard")
cs = {"a": (.55, 2.55), "b": (3.2, 5.5), "L-04a": (14.50, 16.90), "L-04b": (17.30, 19.75), "L-04c": (20.15, 22.60), "L-04d": (23.0, 25.40), "c": (28.6, 31.1)}
pN = (8.90, 11.05)
wn = (32.0, 33.6)
ops = [(*v, *SF) for v in cs.values()] + [(*pN, *SF), (*wn, .62, 3.05)]
wall(PRN, 0, LEN, -.25, 3.56, -.25, 0, ops, PLASTER)
for i, (k, v) in enumerate(cs.items()):
    half = (0, .5) if i % 2 == 0 else (.5, 1)
    storefront(PRN, *v, SHOPS[(i // 2) % 3], half, door={"L-04b": 1, "a": 0, "c": 1}.get(k), depth=2.6, kind="shop" if k.startswith("L-04") else "shopdim")
portal(PRN, *pN, None)
liner(PRN, *wn, .62, 3.05, -.22, 0, FRAME)
window(PRN, wn[0] + .012, wn[1] - .012, .64, 3.04, -.12)
room(PRN, wn[0] - .4, wn[1] + .4, .1, 3.2, -.25, 1.4)
for u in (6.3, 13.4, 26.3, 27.8):
    lamp(PRN, u, 2.2)

b.at(0, "GroundEast")
ops = [(2.2, 3.9, .62, 3.05), (9.6, 11.3, .62, 3.05)]
wall(PRE, .25, DEP - .25, -1.2, 3.56, -.25, 0, ops, PLASTER)
b.box(E, 0, DEP, 3.54, 3.60, -.30, .04, PLASTER, skip="kt")
for o in ops:
    liner(PRE, *o, -.22, 0, FRAME)
    window(PRE, o[0] + .012, o[1] - .012, .64, 3.04, -.12)
    room(PRE, o[0] - .3, o[1] + .3, .1, 3.2, -.25, 1.2)

# --------------------------------------------------------------------------- interiors: 27.5 % of flats lit
flats = [r for r in rooms if r["kind"] == "flat"]
order = list(range(len(flats)))
random.Random(2026).shuffle(order)
lit = set(order[: round(len(flats) * .275)])
for i, r in enumerate(flats):
    emit_room(r, GLOW if i in lit else DIM, (rnd.randrange(4), 0 if i in lit else 1, 1))
for r in rooms:
    if r["kind"] != "flat":
        emit_room(r, DIM if r["kind"] == "shopdim" else GLOW, r["cell"])
print(f"ROOMS flats={len(flats)} lit={len(lit)} ({100 * len(lit) / len(flats):.1f} %) ground={len(rooms) - len(flats)}")

# --------------------------------------------------------------------------- site
W = L.WORLD
b.at(None, "Site")


def slab(x0, x1, y0, y1, z0, z1, mat, skip="b", **k):
    b.box(W, x0, x1, z0, z1, -y1, -y0, mat, skip=skip, **k)


def ground(x0, x1, y0, y1, z, mat, holes=()):
    off = b.offset()
    for a, c, e, f, _ in pieces(x0, x1, y0, y1, [(h[0], h[1], h[2], h[3]) for h in holes]):
        b.quad(W, mat, [(a, z, -e), (c, z, -e), (c, z, -f), (a, z, -f)], (0, 2), off)


TX0, TX1, TY1 = -8.0, -2.0, 24.6  # ramp trench
ground(-45, 60, -35, 60, -1.2, GRASS, [(-45, 60, -16.5, -2.5), (-9, LEN, -6, DEP + 15.5)])
ground(-45, 60, -15.0, -7.5, -1.19, ASPH)
for y0, y1 in ((-7.5, -2.5), (-16.5, -15.0)):
    ground(-45, 60, y0, y1, -1.05, PAVE, [(-9, 0, -6, 0), (px0, px1, -7.5, -5.9)] if y0 == -7.5 else [])
slab(-45, px0, -7.62, -7.5, -1.2, -1.04, CONC)
slab(px1, 60, -7.62, -7.5, -1.2, -1.04, CONC)
slab(-45, 60, -15.0, -14.88, -1.2, -1.04, CONC)
for i in range(16):
    slab(-40 + i * 6, -37 + i * 6, -11.3, -11.18, -1.19, -1.185, CONC)
ground(px0, px1, -7.6, DEP, -1.185, ASPH)
# ramp down from the passage to the garage door
b.quad(W, ASPH, [(TX0, -1.185, -DEP), (TX1, -1.185, -DEP), (TX1, -2.75, -TY1), (TX0, -2.75, -TY1)], (0, 2))
for x, sk in ((TX0 - .2, "l"), (TX1, "r")):
    slab(x, x + .2, DEP, TY1 + .2, -2.8, .42, CONC, skip="b")
slab(TX0, TX1, TY1, TY1 + .2, -.35, .42, CONC, skip="")
slab(TX0, TX1, TY1 + .15, TY1 + .2, -2.8, -.35, FRAME, skip="")
slab(TX0 + .6, TX1 - .6, TY1 - .06, TY1, -.5, -.44, LAMP)
# oak portal frames over the ramp (dvoriste.jpg)
for i in range(19):
    y = DEP + .55 + i * .56
    for x in (TX0 - .16, TX1 + .04):
        slab(x, x + .12, y, y + .13, .42, 1.72, WOOD)
    b.box(W, TX0 - .16, TX1 + .16, 1.72, 1.94, -(y + .13), -y, WOOD, grain="u")
for i in (3, 9, 15):
    y = DEP + .55 + i * .56
    slab(-6.2, -3.8, y + .03, y + .10, 1.705, 1.72, LAMP, skip="t")

# courtyard podium
PY1 = 29.0
slab(TX1 + .2, LEN, DEP - .25, PY1, -.25, .0, CONC, skip="b")
slab(-9, TX0 - .2, DEP, PY1, -.25, .0, CONC, skip="b")
slab(TX0 - .2, TX1 + .2, TY1 + .2, PY1, -.25, .0, CONC, skip="b")
for a in ((-9, LEN, PY1 - .22, PY1), (LEN - .22, LEN, DEP, PY1), (-9, -8.78, DEP, PY1)):
    slab(*a, -1.3, .10, CONC)
lawns = [(16.6, 23.4, 19.0, 23.2), (2.1, 4.3, 22.3, 24.5), (6.5, 8.7, 22.3, 24.5), (10.9, 13.1, 22.3, 24.5), (-1.2, 27.2, 26.5, 28.75), (28.9, 33.9, 19.0, 21.4)]
pav = (28.6, 32.8, 23.4, 27.6)
holes = [*lawns, pav]
ground(TX1 + .2, LEN - .22, DEP - .25, PY1 - .22, .05, PAVE, holes)
ground(TX0 - .2, TX1 + .2, TY1 + .2, PY1 - .22, .05, PAVE, holes)
ground(-8.78, TX0 - .2, DEP, PY1 - .22, .05, PAVE)
for x0, x1, y0, y1 in lawns:
    k, h = .12, .17
    for a in ((x0, x1, y0, y0 + k), (x0, x1, y1 - k, y1), (x0, x0 + k, y0 + k, y1 - k), (x1 - k, x1, y0 + k, y1 - k)):
        slab(*a, 0, h, CONC)
    ground(x0 + k, x1 - k, y0 + k, y1 - k, .13, GRASS)
PN = Frame((0, PY1, 0), (1, 0, 0), (0, 1, 0))
rail(PN, -9, LEN, .13, 1.10, -.11, 1.55)
rail(E, DEP + .1, PY1 - .1, .13, 1.10, -.11, 1.55)
rail(Frame((-9, 0, 0), (0, 1, 0), (-1, 0, 0)), DEP + .1, PY1 - .1, .13, 1.10, -.11, 1.55)
rail(Frame((TX1 + .2, 0, 0), (0, 1, 0), (-1, 0, 0)), DEP + .05, TY1 + .2, .45, 1.15, .06, 1.55)


def bench(x, y, flip=1, ln=1.9):
    """Slatted oak bench with backrest on cast legs (gallery-aura-eksterijer.jpg)."""
    for dx in (.18, ln - .24):
        slab(x + dx, x + dx + .06, y - .22, y + .22, .05, .42, FRAME)
        fr = Frame((x + dx, y, 0), (1, 0, 0), (0, -flip, 0))
        b.box(fr, 0, .06, .42, .88, -.27, -.22, FRAME)
    for i in range(5):
        a = y - .22 + i * .092
        b.box(W, x, x + ln, .42, .46, -(a + .075), -a, WOOD, grain="u")
    fr = Frame((x, y, 0), (1, 0, 0), (0, -flip, 0))
    for i in range(3):
        b.box(fr, 0, ln, .55 + i * .12, .64 + i * .12, -.215, -.18, WOOD, grain="u")


def light_column(x, y):
    """Tall courtyard lantern: luminous head, perforated shaft."""
    r = .10
    slab(x - r, x + r, y - r, y + r, .05, 2.62, FRAME)
    slab(x - r - .004, x + r + .004, y - r - .004, y + r + .004, 1.86, 2.50, LAMP, skip="tb")
    for k in range(7):
        for j in range(2):
            if (k + j) % 2 == 0:
                a = x - .085 + j * .09
                slab(a, a + .08, y - r - .004, y + r + .004, .78 + k * .14, .89 + k * .14, LAMP, skip="lrtb")
                a = y - .085 + j * .09
                slab(x - r - .004, x + r + .004, a, a + .08, .78 + k * .14, .89 + k * .14, LAMP, skip="fktb")


def bollard(x, y, z=.05, h=.85):
    b.tube((x, y, z), (x, y, z + h - .12), .05, .05, FRAME, 10, False)
    b.tube((x, y, z + h - .12), (x, y, z + h - .04), .042, .042, LAMP, 10, False)
    b.tube((x, y, z + h - .04), (x, y, z + h), .055, .055, FRAME, 10)


def lamp_post(x, y, dx):
    b.box(W, x - .05, x + .05, .05, 3.6, -(y + .05), -(y - .05), FRAME, skip="b")
    b.box(W, min(x, x + dx), max(x, x + dx), 3.55, 3.65, -(y + .05), -(y - .05), FRAME)
    c = x + dx * .72
    b.box(W, c - .22, c + .22, 3.54, 3.55, -(y + .035), -(y - .035), LAMP, skip="t")


for x in (3.2, 9.2):
    bench(x, 18.55, 1)
    bench(x, 19.12, -1)
for x in (2.2, 7.2, 13.2):
    light_column(x, 18.85)
for x, y in ((14.4, 25.5), (19.6, 25.5)):
    bench(x, y, -1)
for x, dx in ((4.0, -.9), (12.6, -.9), (22.6, -.9)):
    lamp_post(x, 26.15, dx)
for x, y in ((16.3, 18.7), (19.9, 18.7), (23.7, 18.7), (23.7, 23.5), (19.9, 23.5), (16.3, 23.5), (28.5, 18.7), (28.5, 21.7)):
    bollard(x, y)

# glazed pavilion
x0, x1, y0, y1 = pav
slab(x0, x1, y0, y1, 0, .10, CONC)
slab(x0 - .15, x1 + .15, y0 - .15, y1 + .15, 2.72, 3.02, CONC, skip="")
slab(x1 - .22, x1, y0, y1, .10, 2.72, CONC, skip="bt")
for px, py in ((x0, y0), (x0, y1 - .16), (x1 - .22, y0)):
    slab(px, px + .16, py, py + .16, .10, 2.72, CONC, skip="bt")
PV = Frame((x0, y0, 0), (1, 0, 0), (0, -1, 0))
PVN = Frame((x0, y1, 0), (1, 0, 0), (0, 1, 0))
PVW = Frame((x0, y0, 0), (0, 1, 0), (-1, 0, 0))
for fr, w, gap in ((PV, 4.0, True), (PVN, 4.0, False), (PVW, 4.2, False)):
    n = 4
    s = (w - .3) / n
    for i in range(n + 1):
        u = .16 + i * s
        bar(fr, u - .02, u + .02, .10, 2.72, -.10, -.05)
        if i < n and not (gap and i == 1):
            pane(fr, u + .02, u + s - .02, .14, 2.68, -.08, BAL, 0)
    b.box(fr, .16, w - .1, 2.66, 2.72, -.10, -.05, FRAME)
bench(x0 + 1.0, y1 - .75, -1, 2.2)
downlight(W, (x0 + x1) / 2, 2.72, -(y0 + y1) / 2, .09)

# street terrace: raised walkway, stone planters and entrance steps (ulica.jpg)
ground(0, LEN, -1.55, .25, .06, PAVE)
for a, c in ((0, 13.9), (17.45, LEN)):
    P = Frame((0, -2.5, 0), (1, 0, 0), (0, -1, 0))
    k = round((c - a) / BAY)
    clad(P, [a + (c - a) * i / k for i in range(k + 1)], [-1.06, .42], -.06, 0, [], TRAV, lambda i: None)
    slab(a, c, -2.44, -2.36, -1.05, .41, JOINT)
    slab(a, c, -1.67, -1.55, -.2, .42, TRAV)
    for e, f in ((a, a + .12), (c - .12, c)):
        slab(e, f, -2.5, -1.55, -1.05, .42, TRAV)
    slab(a, c, -2.52, -2.36, .42, .44, CONC)
    ground(a + .12, c - .12, -2.36, -1.67, .34, GRASS)
for i in range(6):
    slab(13.9, 17.45, -2.5 - i * .32, -1.55 if i == 0 else -2.5 - (i - 1) * .32, -1.05, .06 - i * .185 - (.0 if i else .0), CONC)
rail(E, -1.5, .2, .10, 1.10, -.05)
for x in (1.0, 6.0, 11.0, 20.5, 25.5, 30.5, 35.5, 40.5):
    b.tube((x, -7.15, -1.05), (x, -7.15, -.25), .055, .055, FRAME, 10)
    b.tube((x, -7.15, -.50), (x, -7.15, -.36), .058, .058, LIGHTM, 10, False)

# low planting
for a, c in ((.5, 13.5), (17.9, 33.8)):
    x = a
    while x < c:
        k = rnd.random()
        y = rnd.uniform(-2.2, -1.85)
        if k < .52:
            tuft((x, y, .33), rnd.uniform(.5, .85))
        elif k < .78:
            shrub((x, y, .52), rnd.uniform(.22, .32), .3, 3, 9)
        else:
            shrub((x, y, .50), rnd.uniform(.22, .30), .3, 1, 9)
        x += rnd.uniform(.35, .75)
for _ in range(11):
    tuft((rnd.uniform(17, 23), rnd.choice((rnd.uniform(19.3, 19.9), rnd.uniform(22.3, 22.9))), .12), rnd.uniform(.45, .8))
for i in range(50):
    x = -.7 + i * .555
    shrub((x, 28.3 + rnd.uniform(-.12, .12), .42), rnd.uniform(.36, .48), .5, 1 if i % 9 in (3, 4) else 3, 12)
for _ in range(26):
    tuft((rnd.uniform(-.8, 26.8), rnd.uniform(27.0, 27.6), .12), rnd.uniform(.4, .75))
for x in (29.6, 30.6, 31.7, 32.8, 33.3):
    (tuft((x, rnd.uniform(19.5, 20.9), .12), .7) if rnd.random() < .5 else shrub((x, rnd.uniform(19.6, 20.8), .36), .36, .4, rnd.choice((1, 3)), 10))

cols = {k: bpy.data.collections[v] for k, v in {
    "Structure": "Aura_Structure", "Street": "Aura_Windows_Loggias", "Courtyard": "Aura_Windows_Loggias", "East": "Aura_Windows_Loggias",
    "Wing": "Aura_Structure", "Site": "Aura_Courtyard_Base"}.items()}
floors = [bpy.data.objects[f"FLOOR_{i:02d}"] for i in range(8)]
made = b.flush(cols, mats, floors)


# --------------------------------------------------------------------------- trees
def tree(name, seed, trunk, R, squash, lobes, per, kind, size):
    """Layered crown: limbs to 10-14 lobes, each lobe carrying crossed leaf sprays with crown normals."""
    global rnd
    rnd = random.Random(seed)
    c = Vector((0, 0, trunk + R * squash * .82))
    lean = Vector((rnd.uniform(-.08, .08), rnd.uniform(-.08, .08), 0))
    fork = Vector((0, 0, trunk)) + lean
    b.at(None, name)
    b.tube((0, 0, 0), fork * .5 + lean * .3, .075, .062, BARK, 9, False)
    b.tube(fork * .5 + lean * .3, fork, .062, .05, BARK, 9, False)
    g = math.pi * (3 - math.sqrt(5))
    for i in range(lobes):
        t = (i + .5) / lobes
        h = 1 - 1.75 * t
        q = math.sqrt(max(0, 1 - h * h))
        a = i * g + rnd.uniform(-.25, .25)
        rad = rnd.uniform(.52, .70)
        lc = c + Vector((math.cos(a) * q * R * rad, math.sin(a) * q * R * rad, h * R * squash * rad))
        mid = fork.lerp(lc, .5) + Vector((rnd.uniform(-.1, .1), rnd.uniform(-.1, .1), .10))
        b.tube(fork, mid, .034, .022, BARK, 6, False)
        b.tube(mid, lc, .022, .010, BARK, 5, False)
        lr = R * rnd.uniform(.36, .50)

        def nf(p, lc=lc):
            return ((p - c).normalized() * .65 + (p - lc).normalized() * .45 + Vector((0, 0, .15))).normalized()

        for _ in range(per):
            v = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(.15, .8))).normalized()
            p = lc + v * lr * rnd.uniform(.25, .95)
            up = (v + (p - c).normalized() * .6 + Vector((0, 0, .35))).normalized()
            s = size * rnd.uniform(.75, 1.2)
            side = up.cross(Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)))).normalized()
            if rnd.random() < .4:
                b.tube(lc, p, .007, .004, BARK, 3, False)
            # most sprays lie across the view (face outwards); a few stand radially to break the outline
            if rnd.random() < .78:
                tilt = (up + Vector((rnd.gauss(0, .38), rnd.gauss(0, .38), rnd.gauss(0, .38)))).normalized()
                ax = tilt.cross(side).normalized()
                card(p - ax * s * .5, ax, ax.cross(tilt).normalized(), s, s, kind, nf)
            else:
                card(p - up * s * .4, up, side, s * .85, s * .85, kind, nf)
    return b.flush({"Structure": bpy.data.collections["Aura_Courtyard_Base"]}, mats, floors)


def place(parts, tag, spots):
    """Instances share mesh data, so the GLB stores each tree species once."""
    for i, (x, y, z, rot, sc) in enumerate(spots):
        for p in parts:
            o = p if i == 0 else p.copy()
            if i:
                bpy.data.collections["Aura_Courtyard_Base"].objects.link(o)
            o.name = f"SM_Tree_{tag}_{i + 1:02d}_{p.data.materials[0].name.replace('MAT_', '')}"
            o.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rot, 4, "Z") @ Matrix.Scale(sc, 4)


pink = tree("TreePink", 4, 1.45, 1.25, .84, 14, 26, 1, .50)
place(pink, "Pink", [(3.2, 23.4, .12, .3, 1.15), (7.6, 23.4, .12, 2.2, 1.25), (12.0, 23.4, .12, 4.4, 1.1)])
green = tree("TreeGreen", 9, 1.75, 1.45, 1.15, 16, 28, 0, .62)
place(green, "Green", [(18.0, 21.1, .12, 1.0, 1.15), (21.8, 21.2, .12, 3.4, 1.02), (25.6, 27.6, .12, 5.2, 1.0)])

# --------------------------------------------------------------------------- checks
bpy.context.view_layer.update()
after = L.hitbox_snapshot()
assert after == before, "hitbox / floor hierarchy changed"
units = json.load(open(os.path.join(ROOT, "src/data/aura-units.json")))["units"]
assert all(u["meshName"] in after for u in units) and len(units) == 75

V, F, own = [], [], []
for o in bpy.data.objects:
    if o.type != "MESH" or not o.name.startswith("SM_") or "Glass" in o.data.materials[0].name:
        continue
    k = len(V)
    V += [o.matrix_world @ v.co for v in o.data.vertices]
    for p in o.data.polygons:
        F.append([k + i for i in p.vertices])
        own.append(o.name)
bvh = BVHTree.FromPolygons(V, F)
blocked = []
for u in units:
    if u["terraceCameraPos"]:
        p, t = Vector(u["terraceCameraPos"]), Vector(u["terraceCameraTarget"])
        hit = bvh.ray_cast(p, (t - p).normalized(), (t - p).length)
        if hit[0]:
            blocked.append((u["id"], own[hit[2]], round(hit[3], 2)))
print(f"TERRACE VIEWS blocked {len(blocked)} / 71", blocked)
# every single-sided face must be seen from its front: shoot rays from around the site and check the first hit
sides = {m.name for m in bpy.data.materials} - L.TWO_SIDED
wrong, shots = {}, 0
eyes = [(17, -60, 25), (-25, -45, 4), (60, -30, 12), (17, 65, 20), (-30, 48, 19), (55, 45, 9), (-60, 5, 15), (70, 6, 14), (20, -15, 75), (15, 27, 2), (12, -9, 1), (-5, -14, .6), (8, 20, 1.7), (24, 12.3, 23.8), (30, -7, 25)]
for e in eyes:
    r2 = random.Random(1)
    for _ in range(6000):
        t = Vector((r2.uniform(-9, 34.2), r2.uniform(-6, 29), r2.uniform(-1, 27)))
        d = (t - Vector(e)).normalized()
        h = bvh.ray_cast(Vector(e), d, 200)
        if h[0] is None:
            continue
        shots += 1
        nm = bpy.data.objects[own[h[2]]].data.materials[0].name
        if nm in sides and h[1].dot(d) > 1e-4:
            q = wrong.setdefault(own[h[2]], [0, tuple(round(c, 2) for c in h[0])])
            q[0] += 1
print(f"FACING wrong {sum(v[0] for v in wrong.values())} / {shots}", sorted(wrong.items(), key=lambda kv: -kv[1][0])[:25])
tri = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
sm = [o for o in bpy.data.objects if o.name.startswith("SM_")]
print(f"OBJECTS SM={len(sm)} tris={sum(map(tri, sm))} protected={len(after)} materials={len([m for m in bpy.data.materials if m.users])}")
for m in [m for m in bpy.data.materials if m.users == 0]:
    bpy.data.materials.remove(m)

exec(open(os.path.join(HERE, "aura_stage.py")).read())
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True, copy=False)
print("SAVED", OUT, os.path.getsize(OUT))
