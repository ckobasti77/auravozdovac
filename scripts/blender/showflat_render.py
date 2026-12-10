"""
Cycles renders of the show flat.

  blender -b assets/blender/aura_showflat.blend --python scripts/blender/showflat_render.py -- docs/3d/renders/showflat-claude [--draft] [CAM_...]

The neighbourhood behind the windows is the same OSM bake the web viewer uses, placed as seen from A-504.
The .blend is never saved from here.
"""
import json
import math
import os
import re
import struct
import sys

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
out, draft = os.path.abspath(args[0]), "--draft" in args
cams = [a for a in args[1:] if a.startswith("CAM_")] or ["CAM_Living", "CAM_Kitchen", "CAM_Bedroom", "CAM_Bathroom"]
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
M = os.path.join(ROOT, "public/sites/auravozdovac/models")
s = bpy.context.scene


def flat_mat(name, col, rough=.9):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value, b.inputs["Roughness"].default_value = (*col, 1), rough
    return m


def context():
    d = open(os.path.join(M, "aura-vozdovac.glb"), "rb").read()
    j = json.loads(d[20:20 + struct.unpack("<I", d[12:16])[0]])
    unit = next(u for u in json.load(open(os.path.join(ROOT, "src/data/aura-units.json")))["units"] if u["id"] == "A-504")
    parent = {c: i for i, n in enumerate(j["nodes"]) for c in n.get("children", [])}
    i = next(i for i, n in enumerate(j["nodes"]) if n.get("name") == unit["meshName"])
    acc = j["accessors"][j["meshes"][j["nodes"][i]["mesh"]]["primitives"][0]["attributes"]["POSITION"]]
    t = [0, 0, 0]
    while i is not None:
        t = [a + b for a, b in zip(t, j["nodes"][i].get("translation", (0, 0, 0)))]
        i = parent.get(i)
    lo, hi = ([a + b for a, b in zip(acc[k], t)] for k in ("min", "max"))
    ax, ay, floor = (lo[0] + hi[0]) / 2, -(lo[2] + hi[2]) / 2 - (8.24 - 1.33) / 2, lo[1]
    cfg = open(os.path.join(ROOT, "src/lib/aura3d/site-config.ts")).read()
    th = math.radians(float(re.search(r"buildingRotationDeg: ([-\d.]+)", cfg).group(1)))
    mx, mz = map(float, re.search(r"auraModelAnchor: \{ x: ([-\d.]+), z: ([-\d.]+)", cfg).groups())
    V, F = [], []
    for b in json.load(open(os.path.join(M, "trosarina-context.json")))["buildings"]:
        P = []
        for x, z in b["footprint"]:
            dx, dz = x - mx, z - mz
            P.append((dx * math.cos(th) - dz * math.sin(th) - ax, -(dx * math.sin(th) + dz * math.cos(th)) - ay))
        P = P[:-1] if P[0] == P[-1] else P
        if len(P) < 3 or min(math.hypot(*p) for p in P) < 40:
            continue
        n, k = len(P), len(V)
        V += [(x, y, -floor) for x, y in P] + [(x, y, b["heightM"] - floor) for x, y in P]
        F += [(k + i, k + (i + 1) % n, k + n + (i + 1) % n, k + n + i) for i in range(n)] + [tuple(range(k + n, k + 2 * n))]
    g = 4000
    for name, v, f, col in (("CTX_Buildings", V, F, (.36, .32, .28)), ("CTX_Ground", [(-g, -g, -floor), (g, -g, -floor), (g, g, -floor), (-g, g, -floor)], [(0, 1, 2, 3)], (.16, .17, .12))):
        me = bpy.data.meshes.new(name)
        me.from_pydata(v, [], f)
        me.materials.append(flat_mat(name, col))
        s.collection.objects.link(bpy.data.objects.new(name, me))
    print("CONTEXT", len(V), "floor", round(floor, 2), "anchor", round(ax, 2), round(ay, 2))


def world():
    w = bpy.data.worlds.new("SKY")
    s.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    o, b, g, r, tc = (nt.nodes.new(n) for n in ("ShaderNodeOutputWorld", "ShaderNodeBackground", "ShaderNodeSeparateXYZ", "ShaderNodeValToRGB", "ShaderNodeTexCoord"))
    nt.links.new(tc.outputs["Generated"], g.inputs[0])
    nt.links.new(g.outputs[2], r.inputs[0])
    nt.links.new(r.outputs[0], b.inputs[0])
    nt.links.new(b.outputs[0], o.inputs[0])
    e = r.color_ramp.elements
    e[0].position, e[0].color = 0, (.95, .84, .72, 1)
    e[1].position, e[1].color = .55, (.30, .47, .74, 1)
    q = e.new(.12)
    q.color = (.72, .79, .88, 1)
    b.inputs[1].default_value = 1.7


context()
world()
s.render.engine = "CYCLES"
p = bpy.context.preferences.addons["cycles"].preferences
p.compute_device_type = "OPTIX"
p.get_devices()
for d in p.devices:
    d.use = d.type == "OPTIX"
s.cycles.device = "GPU"
s.cycles.samples = 160 if draft else 1500
s.cycles.use_denoising = True
s.cycles.max_bounces, s.cycles.diffuse_bounces, s.cycles.transparent_max_bounces = 12, 8, 24
s.cycles.sample_clamp_indirect = 5
s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = (1280, 720, 100) if draft else (1920, 1080, 100)
s.view_settings.view_transform, s.view_settings.look = "AgX", "AgX - Medium High Contrast"
s.render.image_settings.file_format = "PNG"
# interior rooms have no daylight: balance the lamps the way a photographer would
WB = {"CAM_Bedroom": 5300, "CAM_Bathroom": 5600, "CAM_Living": 6000, "CAM_Kitchen": 5800}
EXPO = {"CAM_Living": .55, "CAM_Kitchen": .6, "CAM_Bedroom": 1.15, "CAM_Bathroom": 1.0, "CAM_Terrace": .2}
os.makedirs(out, exist_ok=True)
for c in cams:
    s.camera = bpy.data.objects[c]
    s.view_settings.exposure = EXPO.get(c, .5)
    s.view_settings.use_white_balance = c in WB
    s.view_settings.white_balance_temperature = WB.get(c, 6500)
    s.render.filepath = os.path.join(out, c + ".png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED", c)
