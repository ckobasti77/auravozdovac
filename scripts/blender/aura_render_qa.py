"""
QA renders of the Aura model (Cycles, AgX).

  blender -b assets/blender/aura_vozdovac_with_units.blend --python scripts/blender/aura_render_qa.py -- <outdir> [--draft] [CAM ...]

Hitboxes are hidden for the render only; the .blend is never saved from here.
"""
import json
import math
import os
import re
import sys

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
out = os.path.abspath(args[0])
draft = "--draft" in args
cams = [a for a in args[1:] if a.startswith("CAM_")] or [
    "CAM_Street_Front", "CAM_Courtyard_Front", "CAM_Corner_34", "CAM_Penthouse_Closeup",
    "CAM_Ref_Ulica", "CAM_Ref_Dvoriste", "CAM_Ref_Terasa"]
COURTYARD = {"CAM_Courtyard_Front", "CAM_Corner_34", "CAM_Penthouse_Closeup", "CAM_Ref_Dvoriste"}

s = bpy.context.scene
s.render.engine = "CYCLES"
p = bpy.context.preferences.addons["cycles"].preferences
p.compute_device_type = "OPTIX"
p.get_devices()
for d in p.devices:
    d.use = d.type == "OPTIX"
s.cycles.device = "GPU"
s.cycles.samples = 96 if draft else 512
s.cycles.use_denoising = True
s.cycles.max_bounces = 10
s.cycles.transparent_max_bounces = 24
s.cycles.sample_clamp_indirect = 6
s.render.resolution_x, s.render.resolution_y = (1280, 720) if draft else (1920, 1080)
s.render.resolution_percentage = 100
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"
s.view_settings.exposure = .1
s.render.image_settings.file_format = "PNG"
for o in bpy.data.objects:
    if o.name.startswith(("UNIT_", "COMM_")):
        o.hide_render = True
os.makedirs(out, exist_ok=True)


def context():
    """Render-only surroundings: the baked OSM neighbourhood as plain light volumes, like the client's renders."""
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    data = json.load(open(os.path.join(root, "public/sites/auravozdovac/models/trosarina-context.json")))
    cfg = open(os.path.join(root, "src/lib/aura3d/site-config.ts")).read()
    th = math.radians(float(re.search(r"buildingRotationDeg: ([-\d.]+)", cfg).group(1)))
    ax, az = map(float, re.search(r"auraModelAnchor: \{ x: ([-\d.]+), z: ([-\d.]+)", cfg).groups())
    V, F = [], []
    for bd in data["buildings"]:
        P = []
        for x, z in bd["footprint"]:
            dx, dz = x - ax, z - az
            P.append((dx * math.cos(th) - dz * math.sin(th), -(dx * math.sin(th) + dz * math.cos(th))))
        if P[0] == P[-1]:
            P = P[:-1]
        # keep the plot and both camera sides open
        near = min(math.hypot(x - 17, y - 6) for x, y in P)
        if len(P) < 3 or near < 105 or (near < 260 and bd["heightM"] > 22):
            continue
        n, k = len(P), len(V)
        V += [(x, y, -1.3) for x, y in P] + [(x, y, bd["heightM"] - 1.2) for x, y in P]
        F += [(k + i, k + (i + 1) % n, k + n + (i + 1) % n, k + n + i) for i in range(n)] + [tuple(range(k + n, k + 2 * n))]
    G = [(sx * 3000, sy * 3000, -1.26) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    G += [(x, y, -1.26) for x, y in ((-45, -35), (60, -35), (60, 60), (-45, 60))]  # open under the modelled site
    for name, v, f, col in (("CTX_Buildings", V, F, (.60, .56, .50, 1)),
                            ("CTX_Ground", G, [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)], (.10, .115, .07, 1))):
        me = bpy.data.meshes.new(name)
        me.from_pydata(v, [], f)
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        q = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        q.inputs["Base Color"].default_value = col
        q.inputs["Roughness"].default_value = .95
        me.materials.append(m)
        s.collection.objects.link(bpy.data.objects.new(name, me))
    print("CONTEXT buildings", len(F))


context()
for c in cams:
    cy = c in COURTYARD
    bpy.data.objects["SUN_Golden"].hide_render = cy
    bpy.data.objects["LGT_Sun_Courtyard"].hide_render = not cy
    s.camera = bpy.data.objects[c]
    # the terrace close-up looks west, so its sun comes from the north-east instead of the north-west
    k = bpy.data.objects["LGT_Sun_Courtyard"]
    az, el = math.radians(62 if c == "CAM_Penthouse_Closeup" else 118), math.radians(34)
    k.rotation_quaternion = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el))).to_track_quat("Z", "Y")
    s.view_settings.exposure = {"CAM_Penthouse_Closeup": .30, "CAM_Ref_Terasa": .45}.get(c, .30)
    s.render.filepath = os.path.join(out, c + ".png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED", c)
