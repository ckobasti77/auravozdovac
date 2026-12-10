"""Shared helpers for the Aura round-06 build: mesh batching, facade frames, materials, hitbox guard."""
import hashlib
import math
import os
import random

import bpy
from mathutils import Vector

Z = Vector((0, 0, 1))


# --------------------------------------------------------------------------- hitbox guard
def is_protected(name):
    return name.startswith(("UNIT_F", "COMM_PR_", "FLOOR_0"))


def hitbox_snapshot():
    """name -> (parent, matrix, vertex hash, custom props) for the 75 hitboxes and 8 floor nodes."""
    snap = {}
    for o in bpy.data.objects:
        if not is_protected(o.name):
            continue
        h = ""
        if o.type == "MESH":
            h = hashlib.sha1(repr([tuple(round(c, 5) for c in v.co) for v in o.data.vertices]).encode()).hexdigest()
        snap[o.name] = (
            o.parent.name if o.parent else None,
            tuple(round(x, 5) for row in o.matrix_world for x in row),
            h,
            tuple(sorted((k, str(v)) for k, v in o.items() if not k.startswith("_"))),
        )
    return snap


# --------------------------------------------------------------------------- facade frame
class Frame:
    """Facade-local axes: u along the wall, v up, d outwards."""

    def __init__(self, origin, u, n):
        self.o, self.u, self.n = Vector(origin), Vector(u), Vector(n)
        self.flip = self.u.cross(Z).dot(self.n) < 0

    def p(self, u, v, d):
        return self.o + self.u * u + Z * v + self.n * d


WORLD = Frame((0, 0, 0), (1, 0, 0), (0, -1, 0))  # u = x, v = z, d = -y

# metres per texture tile (u, v) for each textured material
TILE = {
    "MAT_Travertine": (3.0, 3.0),
    "MAT_Wood_Slats": (0.64, 2.56),
    "MAT_Anthracite_Plaster": (1.5, 1.5),
    "MAT_Anthracite_Alucobond": (1.5, 1.5),
    "MAT_Concrete_Paving": (2.4, 2.4),
    "MAT_Terrace_Tile": (2.4, 2.4),
    "MAT_Grass": (2.0, 2.0),
}


TWO_SIDED = {"MAT_Glass_Window", "MAT_Glass_Balustrade", "MAT_Interior_Glow", "MAT_Interior_Dark", "MAT_Curtain", "MAT_Foliage"}


class Batch:
    """Accumulates faces per (floor, group, material) and writes one mesh object for each."""

    def __init__(self, seed=32):
        self.d = {}
        self.r = random.Random(seed)
        self.floor = None
        self.group = "Main"

    def at(self, floor, group):
        self.floor, self.group = floor, group
        return self

    def _slot(self, mat):
        return self.d.setdefault((self.floor, self.group, mat), ([], [], [], []))

    def offset(self):
        return (self.r.random(), self.r.random())

    def face(self, mat, pts, uvs, normals=None):
        V, F, U, N = self._slot(mat)
        i = len(V)
        V.extend(pts)
        F.append(tuple(range(i, i + len(pts))))
        U.extend(uvs)
        N.extend(normals or [None] * len(pts))

    def quad(self, fr, mat, c, proj, off=(0, 0), grain="v", outward=None):
        """c: 4 (u,v,d) corners, counter-clockwise seen from outside in a right-handed frame."""
        tu, tv = TILE.get(mat, (1.0, 1.0))
        uv = []
        for q in c:
            a, b = q[proj[0]], q[proj[1]]
            if grain == "u":
                a, b = b, a
            uv.append((a / tu + off[0], b / tv + off[1]))
        pts = [fr.p(*q) for q in c]
        if fr.flip:
            pts.reverse()
            uv.reverse()
        self.face(mat, pts, uv)

    def box(self, fr, u0, u1, v0, v1, d0, d1, mat, skip="", off=None, grain="v"):
        """Axis-aligned box. skip: any of l r b t f k (left right bottom top front back)."""
        off = off or self.offset()
        a = dict(off=off, grain=grain)
        if "f" not in skip:
            self.quad(fr, mat, [(u0, v0, d1), (u1, v0, d1), (u1, v1, d1), (u0, v1, d1)], (0, 1), **a)
        if "k" not in skip:
            self.quad(fr, mat, [(u1, v0, d0), (u0, v0, d0), (u0, v1, d0), (u1, v1, d0)], (0, 1), **a)
        if "l" not in skip:
            self.quad(fr, mat, [(u0, v0, d0), (u0, v0, d1), (u0, v1, d1), (u0, v1, d0)], (2, 1), **a)
        if "r" not in skip:
            self.quad(fr, mat, [(u1, v0, d1), (u1, v0, d0), (u1, v1, d0), (u1, v1, d1)], (2, 1), **a)
        if "t" not in skip:
            self.quad(fr, mat, [(u0, v1, d1), (u1, v1, d1), (u1, v1, d0), (u0, v1, d0)], (0, 2), **a)
        if "b" not in skip:
            self.quad(fr, mat, [(u0, v0, d0), (u1, v0, d0), (u1, v0, d1), (u0, v0, d1)], (0, 2), **a)

    def panel(self, fr, u0, u1, v0, v1, d0, d1, mat, free, bev, off):
        """Cladding piece: chamfered only on its free edges (l, r, b, t), no back face."""
        l, r, b, t = (bev if k in free else 0 for k in "lrbt")
        U0, U1, V0, V1, dm = u0 + l, u1 - r, v0 + b, v1 - t, d1 - bev
        q = self.quad
        q(fr, mat, [(U0, V0, d1), (U1, V0, d1), (U1, V1, d1), (U0, V1, d1)], (0, 1), off)
        if l:
            q(fr, mat, [(u0, v0, dm), (U0, V0, d1), (U0, V1, d1), (u0, v1, dm)], (0, 1), off)
            q(fr, mat, [(u0, v0, d0), (u0, v0, dm), (u0, v1, dm), (u0, v1, d0)], (2, 1), off)
        if r:
            q(fr, mat, [(U1, V0, d1), (u1, v0, dm), (u1, v1, dm), (U1, V1, d1)], (0, 1), off)
            q(fr, mat, [(u1, v0, dm), (u1, v0, d0), (u1, v1, d0), (u1, v1, dm)], (2, 1), off)
        if t:
            q(fr, mat, [(U0, V1, d1), (U1, V1, d1), (u1, v1, dm), (u0, v1, dm)], (0, 1), off)
            q(fr, mat, [(u0, v1, dm), (u1, v1, dm), (u1, v1, d0), (u0, v1, d0)], (0, 2), off)
        if b:
            q(fr, mat, [(u0, v0, dm), (u1, v0, dm), (U1, V0, d1), (U0, V0, d1)], (0, 1), off)
            q(fr, mat, [(u0, v0, d0), (u1, v0, d0), (u1, v0, dm), (u0, v0, dm)], (0, 2), off)

    def disc(self, fr, u, v, d, rad, mat, seg=14):
        """Horizontal disc facing down (recessed downlight)."""
        pts = [fr.p(u + rad * math.cos(i * math.tau / seg), v, d + rad * math.sin(i * math.tau / seg)) for i in range(seg)]
        n = (pts[1] - pts[0]).cross(pts[2] - pts[1])
        if n.z > 0:
            pts.reverse()
        self.face(mat, pts, [(0, 0)] * seg)

    def tube(self, a, b, r0, r1, mat, seg=8, cap=True):
        a, b = Vector(a), Vector(b)
        w = (b - a).normalized()
        s = w.orthogonal().normalized()
        t = w.cross(s)
        ring = lambda c, r: [c + (s * math.cos(i * math.tau / seg) + t * math.sin(i * math.tau / seg)) * r for i in range(seg)]
        A, B = ring(a, r0), ring(b, r1)
        L = (b - a).length
        for i in range(seg):
            j = (i + 1) % seg
            n = [(p - c).normalized() for p, c in ((A[i], a), (A[j], a), (B[j], b), (B[i], b))]
            self.face(mat, [A[i], A[j], B[j], B[i]], [(i / seg, 0), ((i + 1) / seg, 0), ((i + 1) / seg, L), (i / seg, L)], n)
        if cap:
            self.face(mat, B, [(0, 0)] * seg)

    def flush(self, coll, mats, parents):
        made = []
        for (floor, group, mat), (V, F, U, N) in sorted(self.d.items(), key=lambda kv: str(kv[0])):
            tag = f"F{floor:02d}" if floor is not None else "Site"
            name = f"SM_{tag}_{group}_{mat.replace('MAT_', '')}"
            me = bpy.data.meshes.new(name)
            me.from_pydata(V, [], F)
            uv = me.uv_layers.new(name="UVMap")
            uv.data.foreach_set("uv", [c for q in U for c in q])
            me.materials.append(mats[mat])
            if any(n is not None for n in N):
                # no shared vertices, so flat faces simply carry their own face normal
                for f in F:
                    if N[f[0]] is None:
                        fn = (V[f[1]] - V[f[0]]).cross(V[f[2]] - V[f[0]]).normalized()
                        for i in f:
                            N[i] = fn
                me.polygons.foreach_set("use_smooth", [True] * len(F))
                me.normals_split_custom_set_from_vertices(N)
            me.update()
            o = bpy.data.objects.new(name, me)
            coll[group if group in coll else "Structure"].objects.link(o)
            if floor is not None:
                o.parent = parents[floor]
            made.append(o)
        self.d = {}
        return made


def pieces(u0, u1, v0, v1, openings):
    """Split a rectangle around openings. Yields (u0,u1,v0,v1,free) with free = exposed edges."""
    eps = 1e-5
    op = [(max(a, u0), min(b, u1), max(c, v0), min(d, v1)) for a, b, c, d in openings
          if a < u1 - eps and b > u0 + eps and c < v1 - eps and d > v0 + eps]
    us = sorted({u0, u1, *[x for o in op for x in o[:2]]})
    vs = sorted({v0, v1, *[x for o in op for x in o[2:]]})

    def hole(i, j):
        if not (0 <= i < len(us) - 1 and 0 <= j < len(vs) - 1):
            return True
        cu, cv = (us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2
        return any(a < cu < b and c < cv < d for a, b, c, d in op)

    for i in range(len(us) - 1):
        for j in range(len(vs) - 1):
            if hole(i, j):
                continue
            free = "".join(k for k, h in zip("lrbt", (hole(i - 1, j), hole(i + 1, j), hole(i, j - 1), hole(i, j + 1))) if h)
            yield us[i], us[i + 1], vs[j], vs[j + 1], free


# --------------------------------------------------------------------------- materials
def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


def build_materials(texdir):
    """(Re)create every render material in place so glTF keeps the existing MAT_* names."""
    def img(name, data=False):
        path = os.path.join(texdir, name + ".png")
        im = bpy.data.images.get(name) or bpy.data.images.load(path)
        im.name = name
        im.colorspace_settings.name = "Non-Color" if data else "sRGB"
        if not im.packed_file:
            im.pack()
        return im

    out = {}

    def make(name, color="#808080", rough=.6, metal=0.0, ior=1.5, alpha=1.0, bc=None, tint=None, nrm=None,
             nstr=1.0, orm=None, emis=None, estr=0.0, etex=None, clip=False):
        m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        N, L = nt.nodes.new, nt.links.new
        o = N("ShaderNodeOutputMaterial")
        b = N("ShaderNodeBsdfPrincipled")
        o.location = (400, 0)
        L(b.outputs[0], o.inputs[0])
        I = b.inputs
        I["Base Color"].default_value = (*srgb(color), 1)
        I["Roughness"].default_value = rough
        I["Metallic"].default_value = metal
        I["IOR"].default_value = ior
        if ior != 1.5:  # the glTF exporter drops IOR unless KHR_materials_specular is written too
            I["Specular IOR Level"].default_value = .49
        I["Alpha"].default_value = alpha

        def tex(im, y):
            t = N("ShaderNodeTexImage")
            t.image = im
            t.location = (-700, y)
            return t

        if bc:
            t = tex(img(bc), 200)
            if tint:
                mx = N("ShaderNodeMix")
                mx.data_type = "RGBA"
                mx.blend_type = "MULTIPLY"
                mx.inputs[0].default_value = 1
                L(t.outputs[0], mx.inputs[6])
                mx.inputs[7].default_value = (*tint, 1)
                L(mx.outputs[2], I["Base Color"])
            else:
                L(t.outputs[0], I["Base Color"])
            if clip:
                g = N("ShaderNodeMath")
                g.operation = "GREATER_THAN"
                g.inputs[1].default_value = 0.45
                L(t.outputs[1], g.inputs[0])
                L(g.outputs[0], I["Alpha"])
        if nrm:
            t = tex(img(nrm, True), -400)
            nm = N("ShaderNodeNormalMap")
            nm.inputs[0].default_value = nstr
            L(t.outputs[0], nm.inputs[1])
            L(nm.outputs[0], I["Normal"])
        if orm:
            t = tex(img(orm, True), -100)
            s = N("ShaderNodeSeparateColor")
            L(t.outputs[0], s.inputs[0])
            L(s.outputs[1], I["Roughness"])
            L(s.outputs[2], I["Metallic"])
        if etex:
            t = tex(img(etex), 500)
            L(t.outputs[0], I["Emission Color"])
            I["Emission Strength"].default_value = estr
        elif emis:
            I["Emission Color"].default_value = (*srgb(emis), 1)
            I["Emission Strength"].default_value = estr
        m.surface_render_method = "BLENDED" if alpha < 1 else "DITHERED"
        # single-sided -> glTF doubleSided:false; three.js then casts shadows from back faces only, which removes
        # the self-shadowing pattern a 15 cm shadow texel otherwise leaves on every lit wall
        m.use_backface_culling = name not in TWO_SIDED
        m.diffuse_color = (*srgb(color), alpha)
        out[name] = m

    make("MAT_Travertine", "#d9c8aa", .7, bc="T_Travertine_BC", nrm="T_Travertine_N", nstr=.8, orm="T_Travertine_ORM")
    make("MAT_Travertine_Joint", "#4a3f32", .95)
    make("MAT_Anthracite_Plaster", "#333235", .82, nrm="T_Plaster_N", nstr=.3)
    make("MAT_Anthracite_Alucobond", "#2a2a2d", .6, metal=.0, nrm="T_Plaster_N", nstr=.15)
    make("MAT_Wood_Slats", "#b9895b", .55, bc="T_Wood_BC")
    make("MAT_Window_Frame", "#1d1f22", .42, metal=.2)
    make("MAT_Pergola_Metal", "#1b1c1f", .40, metal=.3)
    make("MAT_Metal_Light", "#c9cbcc", .35, metal=.6)
    make("MAT_Glass_Window", "#10171b", .06, ior=2.0, alpha=.46)
    make("MAT_Glass_Balustrade", "#c3d0d2", .04, ior=1.7, alpha=.10)
    make("MAT_Interior_Glow", "#000000", .9, etex="T_Interior_Atlas", estr=1.5)
    make("MAT_Interior_Dark", "#000000", .9, etex="T_Interior_Atlas", estr=.16)
    make("MAT_Curtain", "#cfcac1", .95)
    make("MAT_Warm_Downlight", "#000000", .6, emis="#ffd9a8", estr=7.0)
    make("MAT_Concrete_Paving", "#bcb2a0", .78, bc="T_Paving_BC", nrm="T_Paving_N", nstr=.7)
    make("MAT_Terrace_Tile", "#6a6763", .6, bc="T_Paving_BC", tint=(.38, .37, .37), nrm="T_Paving_N", nstr=.5)
    make("MAT_Concrete_Light", "#d4cfc6", .75)
    make("MAT_Grass", "#5c6c38", .95, bc="T_Grass_BC")
    make("MAT_Asphalt", "#3b3b3d", .92)
    make("MAT_Bark", "#5b4a3b", .95)
    make("MAT_Foliage", "#5c7a3a", .75, bc="T_Foliage_Atlas", clip=True)
    make("MAT_Garage_Sign", "#e9ebee", .5, bc="T_Garage_Sign")
    return out
