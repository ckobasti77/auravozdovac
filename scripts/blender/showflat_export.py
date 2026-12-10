"""
Web export of the show flat: bakes the lamp light, then writes the GLB. The .blend is never saved from here.

  blender -b assets/blender/aura_showflat.blend --python scripts/blender/showflat_export.py -- public/sites/auravozdovac/models/aura-showflat.glb [--draft]

Why a bake: the viewer lights everything with one sun and a weak hemisphere and has no environment map, so an
interior stays grey. Here Cycles bakes the lamps (with bounces and contact shadows, without the sun) into
emissive atlases on TEXCOORD_1. Base colours stay on TEXCOORD_0 and still answer to the viewer's live sun.
"""
import math
import os
import sys
import tempfile

import bpy
import numpy as np
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
OUT, DRAFT = os.path.abspath(args[0]), "--draft" in args
SPP = 128 if DRAFT else 2048
EXPOSURE, STRENGTH = 1.9, 1.6  # baked radiance * EXPOSURE (soft shoulder) is stored as tex * STRENGTH
BALANCE = np.array([.91, 1.0, 1.18])  # the lamps are warm; keep whites from turning orange under ACES
s = bpy.context.scene
D = bpy.data

ATLAS = {
    "Floor": ["WALK_Living", "WALK_Kitchen", "WALK_Bedroom", "WALK_Bathroom"],
    "Shell": ["SM_Shell_Walls", "SM_Shell_Ceiling", "SM_Shell_Plaster", "SM_Shell_Skirting", "SM_Shell_Doors", "SM_Bedroom_Wardrobe"],
    "Bath": ["SM_Bath_Tiles", "SM_Bath_Vanity", "SM_Bath_WC", "SM_Bath_TowelRail", "SM_Bath_Mat", "SM_Bath_Shower"],
    "BuiltIn": ["SM_Kitchen_Cabinets", "SM_Kitchen_Stone",
                "SM_Kitchen_Island", "SM_Kitchen_Hob", "SM_Kitchen_Counter_Props", "SM_Living_TVWall", "SM_Hall"],
    "Loose": ["SM_Living_Sofa", "SM_Living_Throw", "SM_Living_Rug", "SM_Living_CoffeeTables", "SM_Living_Curtains", "SM_Living_Art", "SM_Dining_Table",
              "SM_Dining_Chairs", "SM_Kitchen_Stools", "SM_Bedroom_Bed", "SM_Bedroom_Duvet", "SM_Bedroom_Throw", "SM_Bedroom_Rug",
              "SM_Bedroom_Nightstands", "SM_Bedroom_Art", "SM_Terrace_Lounge", "SM_Terrace_Table"],
}
EMISSIVE = {"MAT_Emit_Spot", "MAT_Emit_LED", "MAT_Emit_Shade", "MAT_Glass_Frosted"}

# ------------------------------------------------------------------ cycles, lamps only
s.render.engine = "CYCLES"
p = bpy.context.preferences.addons["cycles"].preferences
p.compute_device_type = "OPTIX"
p.get_devices()
for d in p.devices:
    d.use = d.type == "OPTIX"
s.cycles.device = "GPU"
s.cycles.samples, s.cycles.use_adaptive_sampling = SPP, False
s.cycles.max_bounces = s.cycles.diffuse_bounces = 8
s.cycles.sample_clamp_indirect = 4
s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
D.objects["SUN_Showflat"].hide_render = True
w = D.worlds.new("DIM")
s.world = w
w.use_nodes = True
bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
bg.inputs[0].default_value, bg.inputs[1].default_value = (.80, .90, 1, 1), .45


def bsdf(m):
    return next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)


def ldr(name, px, size):
    """Linear radiance -> packed sRGB 8-bit emissive texture."""
    a = np.ones((size * size, 4), np.float32)
    x = px[:, :3] * BALANCE * EXPOSURE
    lum = x.mean(1, keepdims=True)
    a[:, :3] = srgb(x / (1 + .45 * lum) / STRENGTH)  # keeps detail right under the lamps
    im = D.images.new(name, size, size)
    im.pixels.foreach_set(a.ravel())
    im.filepath_raw = os.path.join(tempfile.gettempdir(), f"{name}_{os.getpid()}.png")
    im.file_format = "PNG"
    im.save()
    f = im.filepath_raw
    D.images.remove(im)
    im = D.images.load(f)
    im.name = name
    im.pack()
    os.remove(f)
    return im


# ------------------------------------------------------------------ mirror: one honest reflection, as a picture
def mirror():
    o = D.objects["SM_Bath_MirrorGlass"]
    c = sum((v.co for v in o.data.vertices), Vector()) / len(o.data.vertices)
    size = 2 * max((v.co - c).length for v in o.data.vertices)
    eye = Vector((-.72, 5.80, 1.62))
    dist = eye.x - c.x
    cam = D.objects.new("CAM_Reflection", D.cameras.new("CAM_Reflection"))
    s.collection.objects.link(cam)
    cam.location = (2 * c.x - eye.x, eye.y, eye.z)
    cam.rotation_euler = (math.pi / 2, 0, -math.pi / 2)  # looks along +x, image right = -y
    k = cam.data
    k.sensor_width, k.lens, k.clip_start = 36, 36 * dist / size, dist + .02
    k.shift_x, k.shift_y = (eye.y - c.y) / size, (c.z - eye.z) / size
    n = 512
    s.render.resolution_x = s.render.resolution_y = n
    s.render.resolution_percentage = 100
    s.camera = cam
    s.cycles.use_denoising = True
    s.cycles.samples = 256
    s.render.image_settings.file_format = "OPEN_EXR"
    s.render.filepath = os.path.join(tempfile.gettempdir(), f"mirror_{os.getpid()}.exr")
    bpy.ops.render.render(write_still=True)
    im = D.images.load(s.render.filepath)
    px = np.empty(n * n * 4, np.float32)
    im.pixels.foreach_get(px)
    D.images.remove(im)
    os.remove(s.render.filepath)
    s.cycles.use_denoising, s.cycles.samples = False, SPP
    lay = o.data.uv_layers.active.data
    for l in o.data.loops:
        v = o.data.vertices[l.vertex_index].co
        lay[l.index].uv = (.5 - (v.y - c.y) / size, .5 + (v.z - c.z) / size)
    m = D.materials["MAT_Mirror"]
    b = bsdf(m)
    t = m.node_tree.nodes.new("ShaderNodeTexImage")
    t.image = ldr("T_SF_Mirror", px.reshape(-1, 4) * .92, n)
    m.node_tree.links.new(t.outputs[0], b.inputs["Emission Color"])
    b.inputs["Emission Strength"].default_value = STRENGTH
    b.inputs["Base Color"].default_value = (.02, .02, .02, 1)
    b.inputs["Metallic"].default_value, b.inputs["Roughness"].default_value = 0, .05
    D.objects.remove(cam)


mirror()
for m in D.materials:  # without an environment map a true metal renders black
    if m.name == "MAT_Brass":
        bsdf(m).inputs["Metallic"].default_value = 0

# ------------------------------------------------------------------ atlases
def select(objs):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


groups = {}
for name, members in ATLAS.items():
    objs = [D.objects[n] for n in members]
    if name != "Floor":
        select(objs)
        bpy.ops.object.join()
        objs = [bpy.context.view_layer.objects.active]
        objs[0].name = f"SM_{name}"
    for o in objs:
        lay = o.data.uv_layers.new(name="Bake")
        o.data.uv_layers.active = lay
        lay.active_render = False
        o.data.uv_layers["UVMap"].active_render = True
        if name == "Floor":  # plan projection, 8 m across the atlas
            for l in o.data.loops:
                v = o.data.vertices[l.vertex_index].co
                lay.data[l.index].uv = ((v.x + 3.3) / 8, v.y / 8)
    if name != "Floor":
        select(objs)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.0012, area_weight=0, correct_aspect=True, scale_to_bounds=False)
        bpy.ops.object.mode_set(mode="OBJECT")
    groups[name] = objs

SIZE = 1024 if DRAFT else 2048
for name, objs in groups.items():
    im = D.images.new(f"BAKE_{name}", SIZE, SIZE, float_buffer=True, is_data=True)
    for o in objs:  # every atlas owns its material copies
        for i, m in enumerate(o.data.materials):
            c = D.materials.get(f"{m.name}_{name}") or m.copy()
            c.name = f"{m.name}_{name}"
            o.data.materials[i] = c
            t = c.node_tree.nodes.get("BAKE") or c.node_tree.nodes.new("ShaderNodeTexImage")
            t.name, t.image = "BAKE", im
            c.node_tree.nodes.active = t
    select(objs)
    s.render.bake.margin = 5
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT", "COLOR"}, use_clear=True, margin=5)
    px = np.empty(SIZE * SIZE * 4, np.float32)
    im.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    lum = px[:, :3].mean(1)
    print("BAKED", name, "median", round(float(np.median(lum[lum > .003])), 3), "p95", round(float(np.percentile(lum[lum > .003], 95)), 3))
    tex = ldr(f"T_SF_Light_{name}", px, SIZE)
    for m in {m for o in objs for m in o.data.materials}:
        nt, b = m.node_tree, bsdf(m)
        t = nt.nodes["BAKE"]
        if any(m.name.startswith(e) for e in EMISSIVE):
            nt.nodes.remove(t)
            continue
        t.image = tex
        u = nt.nodes.new("ShaderNodeUVMap")
        u.uv_map = "Bake"
        nt.links.new(u.outputs[0], t.inputs[0])
        nt.links.new(t.outputs[0], b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = STRENGTH
    D.images.remove(im)

# ------------------------------------------------------------------ everything that is not baked
for m in D.materials:
    if not m.node_tree:
        continue
    b = bsdf(m)
    if m.name in ("MAT_Leaf", "MAT_Deck"):  # constant lamp light on foliage, spill on the terrace
        src = b.inputs["Base Color"].links[0].from_socket
        m.node_tree.links.new(src, b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = .30 if m.name == "MAT_Leaf" else .16
    k = {"MAT_Grass": .18, "MAT_Curtain_Sheer": .34, "MAT_Brass": .28, "MAT_Stoneware": .26, "MAT_Terracotta": .26, "MAT_Soil": .2, "MAT_Wall_Ext": .0}.get(m.name)
    if k:
        b.inputs["Emission Color"].default_value = b.inputs["Base Color"].default_value
        b.inputs["Emission Strength"].default_value = k
    if m.name.startswith("MAT_Brass"):
        b.inputs["Metallic"].default_value = .35
    if m.name.startswith("MAT_Emit"):  # bright enough to read as light, without clipping to a flat disc
        b.inputs["Emission Strength"].default_value = {"MAT_Emit_Spot": 5, "MAT_Emit_LED": 4}.get(m.name[:13].rstrip("_"), 1.6)

LIMIT = {"T_FloorChevron_BC": 1024, "T_Oak_BC": 1024, "T_Art_A": 512, "T_Art_B": 512, "T_Art_C": 512, "T_Art_D": 512, "T_Art_E": 512,
         "T_Marble_BC": 512, "T_Plaster_BC": 512, "T_BathTile_BC": 512, "T_Rug_BC": 512, "T_Linen_BC": 256, "T_Boucle_BC": 256}
for n, px in LIMIT.items():
    im = D.images.get(n)
    if im and im.size[0] > px:
        im.scale(px, px)
        im.pack()

ex = [o for o in D.objects if o.type == "MESH"]
rest = {}
for o in ex:  # few draw calls: merge what is left per material set
    if o.name.startswith("SM_") and o.name not in {f"SM_{a}" for a in ATLAS}:
        rest.setdefault(tuple(m.name for m in o.data.materials), []).append(o)
for k, objs in rest.items():
    if len(objs) > 1:
        select(objs)
        bpy.ops.object.join()
ex = [o for o in D.objects if o.type == "MESH"]
for o in ex:
    if o.data.uv_layers.get("Bake"):
        o.data.uv_layers.active = o.data.uv_layers["UVMap"]
select(ex)
bpy.ops.export_scene.gltf(
    filepath=OUT, export_format="GLB", use_selection=True, export_yup=True, export_apply=False, export_extras=False,
    export_cameras=False, export_lights=False, export_animations=False, export_skins=False, export_morph=False,
    export_vertex_color="NONE", export_image_format="WEBP", export_image_quality=84,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
    export_draco_position_quantization=15, export_draco_normal_quantization=10, export_draco_texcoord_quantization=13)
print("EXPORTED", OUT, round(os.path.getsize(OUT) / 1e6, 2), "MB", "objects", len(ex))
