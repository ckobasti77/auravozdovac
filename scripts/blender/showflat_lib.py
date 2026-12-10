"""Helpers for the Aura show flat: geometry primitives, cloth-simulated textiles, materials."""
import math
import os
import random

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

T = Matrix.Translation


def R(deg, axis="Z"):
    return Matrix.Rotation(math.radians(deg), 4, axis)


# --------------------------------------------------------------------------- primitives -> (verts, faces)
def from_bm(bm):
    bm.verts.index_update()
    g = [v.co.copy() for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    return g


def box(x0, x1, y0, y1, z0, z1, r=0.0, seg=2, skip=""):
    """Bevelled box. skip drops faces: any of x X y Y z Z (lower = min side)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector(((x0 + x1) / 2 + v.co.x * (x1 - x0), (y0 + y1) / 2 + v.co.y * (y1 - y0), (z0 + z1) / 2 + v.co.z * (z1 - z0)))
    if skip:
        n = {"x": (-1, 0, 0), "X": (1, 0, 0), "y": (0, -1, 0), "Y": (0, 1, 0), "z": (0, 0, -1), "Z": (0, 0, 1)}
        bm.normal_update()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if any(f.normal.dot(Vector(n[k])) > .9 for k in skip)], context="FACES")
    if r:
        r = min(r, .49 * min(x1 - x0, y1 - y0, z1 - z0))
        ed = [e for e in bm.edges if len(e.link_faces) == 2]
        bmesh.ops.bevel(bm, geom=ed, offset=r, segments=seg, profile=.5, affect="EDGES", clamp_overlap=True)
    return from_bm(bm)


def soft(x0, x1, y0, y1, z0, z1, r=.05, puff=(0, 0, .02), n=10, wr=0.0, seed=0, power=1.0):
    """Upholstery: rounded box whose faces crown by puff, with optional low-frequency wrinkling."""
    h = Vector((x1 - x0, y1 - y0, z1 - z0)) / 2
    c = Vector((x0 + x1, y0 + y1, z0 + z1)) / 2
    r = min(r, min(h) * .98)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=n - 1, use_grid_fill=True)
    off = Vector((seed * 3.1, seed * 1.7, seed * .9))
    for v in bm.verts:
        # cluster samples in the rounded border so the fillet stays smooth
        p = Vector()
        for i in range(3):
            t = v.co[i]
            k = 1 - r / h[i]
            a = abs(t)
            e = .6
            p[i] = math.copysign(a / e * k if a < e else k + (a - e) / (1 - e) * (1 - k), t) * h[i]
        q = Vector([max(-(h[i] - r), min(h[i] - r, p[i])) for i in range(3)])
        d = p - q
        nrm = d.normalized() if d.length > 1e-9 else Vector((0, 0, 1))
        s = q + nrm * r
        f = [max(0, 1 - (abs(s[i]) / h[i]) ** 2) ** power for i in range(3)]
        s.x += math.copysign(puff[0] * f[1] * f[2], s.x) if abs(nrm.x) > .5 else 0
        s.y += math.copysign(puff[1] * f[0] * f[2], s.y) if abs(nrm.y) > .5 else 0
        s.z += math.copysign(puff[2] * f[0] * f[1], s.z) if abs(nrm.z) > .5 else 0
        if wr:
            s += nrm * wr * noise.noise((s + off) * 7)
        v.co = c + s
    return from_bm(bm)


def lathe(profile, seg=28, cx=0.0, cy=0.0, sx=1.0, sy=1.0, pw=1.0):
    """Surface of revolution; pw < 1 squares the plan (superellipse)."""
    V, F = [], []
    ring = []
    for r, z in profile:
        if r < 1e-6:
            ring.append([len(V)] * seg)
            V.append(Vector((cx, cy, z)))
            continue
        ring.append(list(range(len(V), len(V) + seg)))
        for i in range(seg):
            a = math.tau * i / seg
            c, s = math.cos(a), math.sin(a)
            V.append(Vector((cx + math.copysign(abs(c) ** pw, c) * r * sx, cy + math.copysign(abs(s) ** pw, s) * r * sy, z)))
    for a, b in zip(ring, ring[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            q = list(dict.fromkeys((a[i], a[j], b[j], b[i])))
            if len(q) > 2:
                F.append(tuple(q))
    return V, F


def cyl(r, z0, z1, cx=0.0, cy=0.0, seg=20, b=.002, r1=None):
    r1 = r if r1 is None else r1
    return lathe([(0, z0), (r - b, z0), (r, z0 + b), (r1, z1 - b), (r1 - b, z1), (0, z1)], seg, cx, cy)


def catmull(P, n=6, closed=False):
    P = [Vector(p) for p in P]
    k = len(P)
    out = []
    for i in range(k if closed else k - 1):
        g = (lambda j: P[j % k]) if closed else (lambda j: P[max(0, min(k - 1, j))])
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for s in range(n):
            t = s / n
            out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed:
        out.append(P[-1])
    return out


def tube(P, r, seg=8, closed=False, r1=None):
    """Round tube along a polyline (parallel-transported frame)."""
    P = [Vector(p) for p in P]
    k = len(P)
    V, F = [], []
    prev = None
    for i, p in enumerate(P):
        t = (P[(i + 1) % k] - P[i - 1]) if closed else (P[min(k - 1, i + 1)] - P[max(0, i - 1)])
        t.normalize()
        s = t.orthogonal().normalized() if prev is None else (prev - t * prev.dot(t)).normalized()
        prev = s
        u = t.cross(s)
        rr = r if r1 is None else r + (r1 - r) * i / (k - 1)
        V += [p + (s * math.cos(a) + u * math.sin(a)) * rr for a in (math.tau * j / seg for j in range(seg))]
    for i in range(k if closed else k - 1):
        a, b = i * seg, ((i + 1) % k) * seg
        F += [(a + j, a + (j + 1) % seg, b + (j + 1) % seg, b + j) for j in range(seg)]
    if not closed:
        F += [tuple(reversed(range(seg))), tuple(range((k - 1) * seg, k * seg))]
    return V, F


def rrect(w, h, r, seg=4):
    """Rounded-rectangle outline centred on the origin, counter-clockwise."""
    r = min(r, w / 2, h / 2)
    out = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        out += [(cx + r * math.cos(math.radians(a0 + 90 * i / seg)), cy + r * math.sin(math.radians(a0 + 90 * i / seg))) for i in range(seg + 1)]
    return out


def sweep(path, sec, closed=False):
    """Sweep a (normal, z) section along a horizontal path; the normal points left of travel."""
    P = [Vector(p) for p in path]
    k, m = len(P), len(sec)
    V, F = [], []
    for i, p in enumerate(P):
        t = (P[(i + 1) % k] - P[i - 1]) if closed else (P[min(k - 1, i + 1)] - P[max(0, i - 1)])
        t.z = 0
        t.normalize()
        n = Vector((-t.y, t.x, 0))
        V += [p + n * a + Vector((0, 0, b)) for a, b in sec]
    for i in range(k if closed else k - 1):
        a, b = i * m, ((i + 1) % k) * m
        F += [(a + (j + 1) % m, a + j, b + j, b + (j + 1) % m) for j in range(m)]
    if not closed:
        F += [tuple(range(m)), tuple(reversed(range((k - 1) * m, k * m)))]
    return V, F


def arc(r, a0, a1, n, z=0.0, cx=0.0, cy=0.0, sy=1.0):
    return [Vector((cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + sy * r * math.sin(math.radians(a0 + (a1 - a0) * i / n)), z)) for i in range(n + 1)]


def prism(outline, z0, z1, b=.004):
    """Extruded outline with a chamfered top and bottom rim."""
    c = Vector((sum(p[0] for p in outline) / len(outline), sum(p[1] for p in outline) / len(outline)))
    m = len(outline)
    V = []
    for s, z in ((b, z0), (0, z0 + b), (0, z1 - b), (b, z1)):
        for p in outline:
            d = Vector(p) - c
            q = c + d * (1 - s / max(d.length, 1e-6))
            V.append(Vector((q.x, q.y, z)))
    F = [tuple(reversed(range(m))), tuple(range(3 * m, 4 * m))]
    for k in range(3):
        F += [(k * m + i, k * m + (i + 1) % m, (k + 1) * m + (i + 1) % m, (k + 1) * m + i) for i in range(m)]
    return V, F


def quad(a, b, c, d):
    return [Vector(p) for p in (a, b, c, d)], [(0, 1, 2, 3)]


def curtain(a, b, z0, z1, waves, amp=.035, seed=0, nz=7):
    """Pleated drape hanging from a to b (2D points)."""
    r = random.Random(seed)
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    n = Vector((-d.y, d.x))
    nx = waves * 8
    ph = [r.uniform(-.5, .5) for _ in range(waves + 1)]
    am = [r.uniform(.7, 1.2) for _ in range(waves + 1)]
    V = []
    for j in range(nz + 1):
        v = j / nz
        for i in range(nx + 1):
            t = i / 8
            k = min(waves, int(t))
            f = t - k
            w = am[k] * (1 - f) + am[min(waves, k + 1)] * f
            o = math.sin(math.tau * t + ph[k] * (1 - v) * .8) * amp * w * (1.0 - .35 * v)
            p = a.lerp(b, i / nx) + n * o + d * math.sin(math.tau * t * 2) * amp * .18
            V.append(Vector((p.x, p.y, z0 + (z1 - z0) * v)))
    m = nx + 1
    return V, [(j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i) for j in range(nz) for i in range(nx)]


# --------------------------------------------------------------------------- cloth
def _sim(me, frames, colliders=(), pressure=0.0, shrink=0.0, gravity=1.0, mass=.3, bend=.5, stiff=15, selfcol=True, dist=.006):
    s = bpy.context.scene
    o = bpy.data.objects.new("SIM", me)
    s.collection.objects.link(o)
    cols = []
    for g in colliders:
        cm = bpy.data.meshes.new("COL")
        cm.from_pydata(g[0], [], g[1])
        c = bpy.data.objects.new("COL", cm)
        s.collection.objects.link(c)
        m = c.modifiers.new("c", "COLLISION")
        c.collision.thickness_outer = .012
        c.collision.cloth_friction = 12
        cols.append(c)
    m = o.modifiers.new("cloth", "CLOTH")
    q = m.settings
    q.quality = 8
    q.mass = mass
    q.tension_stiffness = q.compression_stiffness = stiff
    q.shear_stiffness = stiff * .5
    q.bending_stiffness = bend
    q.air_damping = 2
    q.effector_weights.gravity = gravity
    q.shrink_min = shrink
    if pressure:
        q.use_pressure = True
        q.uniform_pressure_force = pressure
    m.collision_settings.distance_min = dist
    m.collision_settings.collision_quality = 4
    m.collision_settings.use_self_collision = selfcol
    m.collision_settings.self_distance_min = dist
    m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    s.frame_start, s.frame_end = 1, frames
    for f in range(1, frames + 1):
        s.frame_set(f)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    g = [v.co.copy() for v in e.vertices], [tuple(p.vertices) for p in e.polygons]
    s.frame_set(1)
    for x in (o, *cols):
        d = x.data
        bpy.data.objects.remove(x)
        bpy.data.meshes.remove(d)
    return g


def pillow(w, h, n=22, pressure=5.0, seed=0):
    """Inflated two-panel cushion lying in the XY plane, with natural corner ears and seam wrinkles."""
    r = random.Random(seed)
    m = max(8, round(n * h / w))
    V, F, idx = [], [], {}
    for s in (1, -1):
        for j in range(m + 1):
            for i in range(n + 1):
                rim = i in (0, n) or j in (0, m)
                if rim and s == -1:
                    idx[s, i, j] = idx[1, i, j]
                    continue
                idx[s, i, j] = len(V)
                z = 0 if rim else s * (.012 + r.uniform(0, .004))
                V.append(Vector(((i / n - .5) * w, (j / m - .5) * h, z)))
        for j in range(m):
            for i in range(n):
                q = (idx[s, i, j], idx[s, i + 1, j], idx[s, i + 1, j + 1], idx[s, i, j + 1])
                F.append(q if s == 1 else tuple(reversed(q)))
    me = bpy.data.meshes.new("pillow")
    me.from_pydata(V, [], F)
    return _sim(me, 34, pressure=pressure, shrink=-.06, gravity=0, mass=.25, bend=.15, stiff=22, selfcol=False)


def drape(x0, x1, y0, y1, z, step, colliders, frames=60, seed=0, rot=0.0, bend=.6, thick=.012, crumple=.01, **kw):
    """Drop a cloth sheet over colliders, then give it thickness."""
    nx, ny = round((x1 - x0) / step), round((y1 - y0) / step)
    c = Vector(((x0 + x1) / 2, (y0 + y1) / 2, 0))
    M = T(c) @ R(rot) @ T(-c)
    V = []
    for j in range(ny + 1):
        for i in range(nx + 1):
            p = M @ Vector((x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny, z))
            p.z += crumple * noise.noise(Vector((p.x * 4 + seed * 7, p.y * 4, seed)))
            V.append(p)
    m = nx + 1
    F = [(j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i) for j in range(ny) for i in range(nx)]
    me = bpy.data.meshes.new("drape")
    me.from_pydata(V, [], F)
    V, F = _sim(me, frames, colliders, bend=bend, **kw)
    if thick:
        me = bpy.data.meshes.new("t")
        me.from_pydata(V, [], F)
        o = bpy.data.objects.new("t", me)
        bpy.context.scene.collection.objects.link(o)
        s = o.modifiers.new("s", "SOLIDIFY")
        s.thickness, s.offset = thick, 1
        e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
        V, F = [v.co.copy() for v in e.vertices], [tuple(p.vertices) for p in e.polygons]
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(me)
    return V, F


# --------------------------------------------------------------------------- items
TILE = {  # metres per texture repeat (u, v)
    "MAT_Floor_Chevron": (2, 2), "MAT_Oak": (1, 1), "MAT_Oak_Smoked": (1, 1), "MAT_Deck": (1, 1), "MAT_Marble": (1.6, 1.6),
    "MAT_Plaster": (2.5, 2.5), "MAT_BathTile": (2.4, 2.4), "MAT_Fabric_Cream": (.3, .3), "MAT_Fabric_Sofa": (.3, .3),
    "MAT_Fabric_Terracotta": (.25, .25), "MAT_Fabric_Taupe": (.25, .25), "MAT_Linen_White": (.25, .25), "MAT_Linen_Sand": (.25, .25),
    "MAT_Curtain_Linen": (.25, .25),
}


def outward(V, F):
    """Closed parts must face outwards: three.js culls back faces, Cycles hides the mistake."""
    n = {}
    for f in F:
        for i in range(len(f)):
            e = (f[i], f[(i + 1) % len(f)])
            n[e] = n.get(e, 0) + 1
    if any(c != 1 or (b, a) not in n for (a, b), c in n.items()):
        return F  # open surface: orientation is the author's choice
    c = sum(V, Vector()) / len(V)
    vol = sum((V[f[0]] - c).dot((V[f[i]] - c).cross(V[f[i + 1]] - c)) for f in F for i in range(1, len(f) - 1))
    return F if vol >= 0 else [tuple(reversed(f)) for f in F]


class Item:
    """One furniture piece: many parts, several material slots, a single object."""

    def __init__(self, name, coll, seed=None):
        self.name, self.coll = name, coll
        self.V, self.F, self.UV, self.MI, self.mats = [], [], [], [], []
        self.r = random.Random(seed if seed is not None else name)

    def add(self, geo, mat, M=None, grain="z", uv=None, off=None):
        """uv: None = box projection in metres; "unit:ax,ay" = 0..1 over bounds; list = per-vertex uv."""
        V, F = geo
        F = outward(V, F)
        k = len(self.V)
        if mat not in self.mats:
            self.mats.append(mat)
        mi = self.mats.index(mat)
        tu, tv = TILE.get(mat, (1, 1))
        off = off or (self.r.random(), self.r.random())
        g = "xyz".index(grain)
        if isinstance(uv, str):
            a, b = ("xyz".index(c.strip("-")) for c in uv[5:].split(","))
            fl = uv[5:].split(",")[0].startswith("-")
            lo = [min(v[i] for v in V) for i in range(3)]
            hi = [max(v[i] for v in V) for i in range(3)]
            pv = [((v[a] - lo[a]) / (hi[a] - lo[a]), (v[b] - lo[b]) / (hi[b] - lo[b])) for v in V]
            uv = [(1 - p[0], p[1]) if fl else p for p in pv]
        for f in F:
            if uv:
                self.UV += [uv[i] for i in f]
            else:
                n = Vector()
                for i in range(len(f)):  # Newell
                    a, b = V[f[i]], V[f[(i + 1) % len(f)]]
                    n += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
                d = max(range(3), key=lambda i: abs(n[i]))
                ax = [i for i in range(3) if i != d]
                vv = g if g in ax else ax[1]
                uu = ax[0] if ax[1] == vv else ax[1]
                self.UV += [(V[i][uu] / tu + off[0], V[i][vv] / tv + off[1]) for i in f]
            self.F.append(tuple(i + k for i in f))
            self.MI.append(mi)
        self.V += [M @ v for v in V] if M else [v.copy() for v in V]
        return self

    def merge(self, other, M):
        """Place a copy of another item."""
        k = len(self.V)
        self.V += [M @ v for v in other.V]
        self.F += [tuple(i + k for i in f) for f in other.F]
        self.UV += other.UV
        for m in other.mats:
            if m not in self.mats:
                self.mats.append(m)
        self.MI += [self.mats.index(other.mats[i]) for i in other.MI]
        return self

    def done(self, angle=38, weighted=True):
        me = bpy.data.meshes.new(self.name)
        me.from_pydata(self.V, [], self.F)
        me.uv_layers.new(name="UVMap").data.foreach_set("uv", [c for q in self.UV for c in q])
        for m in self.mats:
            me.materials.append(bpy.data.materials[m])
        me.polygons.foreach_set("material_index", self.MI)
        me.polygons.foreach_set("use_smooth", [True] * len(self.F))
        me.set_sharp_from_angle(angle=math.radians(angle))
        me.update()
        o = bpy.data.objects.new(self.name, me)
        self.coll.objects.link(o)
        if weighted:
            w = o.modifiers.new("w", "WEIGHTED_NORMAL")
            w.keep_sharp, w.weight = True, 60
            new = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
            o.modifiers.clear()
            o.data = new
            new.name = self.name
            bpy.data.meshes.remove(me)
        return o


# --------------------------------------------------------------------------- materials
def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


TWO_SIDED = {"MAT_Curtain_Sheer", "MAT_Curtain_Linen", "MAT_Leaf", "MAT_Grass", "MAT_Glass_Shower"}


def build_materials(texdir):
    def make(name, color="#ffffff", rough=.6, metal=0.0, alpha=1.0, bc=None, nrm=None, nstr=1.0, emis=None, estr=0.0, sheen=0.0, spec=.5):
        m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        N, L = nt.nodes.new, nt.links.new
        o, b = N("ShaderNodeOutputMaterial"), N("ShaderNodeBsdfPrincipled")
        o.location = (300, 0)
        L(b.outputs[0], o.inputs[0])
        I = b.inputs
        I["Base Color"].default_value = (*srgb(color), 1)
        I["Roughness"].default_value, I["Metallic"].default_value = rough, metal
        I["Alpha"].default_value, I["Specular IOR Level"].default_value = alpha, spec

        def tex(n, y, data=False):
            im = bpy.data.images.get(n) or bpy.data.images.load(os.path.join(texdir, n + ".png"))
            im.name = n
            im.colorspace_settings.name = "Non-Color" if data else "sRGB"
            if not im.packed_file:
                im.pack()
            t = N("ShaderNodeTexImage")
            t.image, t.location = im, (-700, y)
            return t

        if bc:
            t = tex(bc, 200)
            if color != "#ffffff":
                x = N("ShaderNodeMix")
                x.data_type, x.blend_type = "RGBA", "MULTIPLY"
                x.inputs[0].default_value = 1
                x.inputs[7].default_value = (*srgb(color), 1)
                x.location = (-300, 200)
                L(t.outputs[0], x.inputs[6])
                L(x.outputs[2], I["Base Color"])
            else:
                L(t.outputs[0], I["Base Color"])
        if nrm:
            t = tex(nrm, -300, True)
            nm = N("ShaderNodeNormalMap")
            nm.inputs[0].default_value = nstr
            nm.location = (-300, -300)
            L(t.outputs[0], nm.inputs[1])
            L(nm.outputs[0], I["Normal"])
        if emis:
            I["Emission Color"].default_value = (*srgb(emis), 1)
            I["Emission Strength"].default_value = estr
        if alpha < 1:
            m.surface_render_method = "BLENDED"
        m.use_backface_culling = name not in TWO_SIDED
        m.diffuse_color = (*srgb(color), alpha)

    make("MAT_Floor_Chevron", rough=.36, bc="T_FloorChevron_BC")
    make("MAT_Oak", rough=.48, bc="T_Oak_BC")
    make("MAT_Oak_Smoked", "#8f7a68", rough=.5, bc="T_Oak_BC")
    make("MAT_Deck", "#d8c4ae", rough=.7, bc="T_Oak_BC")
    make("MAT_Marble", rough=.16, bc="T_Marble_BC")
    make("MAT_Plaster", rough=.8, bc="T_Plaster_BC")
    make("MAT_BathTile", rough=.42, bc="T_BathTile_BC")
    make("MAT_Wall", "#e9e2d6", .9)
    make("MAT_Wall_Ext", "#ded5c6", .9)
    make("MAT_Ceiling", "#f1ede5", .95)
    make("MAT_Lacquer_Taupe", "#b3a08c", .42)
    make("MAT_Lacquer_Cream", "#ded3c3", .45)
    make("MAT_Black_Matte", "#1b1b1c", .42)
    make("MAT_Black_Gloss", "#08090a", .08)
    make("MAT_Print_Grey", "#77736d", .4)
    make("MAT_Brass", "#c4a67e", .28, metal=1)
    make("MAT_Ceramic", "#f3f1ec", .14)
    make("MAT_Stoneware", "#8c7a68", .75)
    make("MAT_Terracotta", "#9c6c5a", .7)
    make("MAT_Soil", "#2e241c", .95)
    make("MAT_Paper", "#e8e1d4", .8)
    make("MAT_Fabric_Cream", "#efe5d5", .95, bc="T_Boucle_BC", nrm="T_Boucle_N", nstr=.7)
    make("MAT_Fabric_Sofa", "#e2d4bf", .95, bc="T_Boucle_BC", nrm="T_Boucle_N", nstr=.45)
    make("MAT_Fabric_Terracotta", "#9f6c58", .95, bc="T_Linen_BC", nrm="T_Linen_N", nstr=.6)
    make("MAT_Fabric_Taupe", "#9d8a76", .95, bc="T_Linen_BC", nrm="T_Linen_N", nstr=.6)
    make("MAT_Linen_White", "#f4efe6", .95, bc="T_Linen_BC", nrm="T_Linen_N", nstr=.35)
    make("MAT_Linen_Sand", "#d3bfa4", .95, bc="T_Linen_BC", nrm="T_Linen_N", nstr=.5)
    make("MAT_Curtain_Linen", "#cdbfac", .95, bc="T_Linen_BC")
    make("MAT_Curtain_Sheer", "#fbf7f0", .95, alpha=.42)
    make("MAT_Rug", rough=1, bc="T_Rug_BC")
    for k in "ABCDE":
        make(f"MAT_Art_{k}", rough=.8, bc=f"T_Art_{k}")
    make("MAT_Leaf", rough=.5, bc="T_Leaf_BC")
    make("MAT_Grass", "#7d8a52", .8)
    make("MAT_Citrus", "#d19a48", .5)
    make("MAT_Glass", "#dfe9ea", .03, alpha=.07)
    make("MAT_Glass_Shower", "#dbe6e6", .03, alpha=.10)
    make("MAT_Glass_Frosted", "#eef1ee", .6, emis="#e8eef2", estr=.8)
    make("MAT_Glass_Amber", "#7c4526", .08)
    make("MAT_Mirror", "#e6e7e7", .02, metal=1)
    make("MAT_Emit_Spot", "#ffffff", .5, emis="#ffe2bf", estr=9)
    make("MAT_Emit_LED", "#ffffff", .5, emis="#ffdcb2", estr=8)
    make("MAT_Emit_Shade", "#fff4e2", .7, emis="#ffe0b8", estr=1.7)
