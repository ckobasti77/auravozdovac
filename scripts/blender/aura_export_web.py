"""
Web export of the Aura model.

  blender -b assets/blender/aura_vozdovac_with_units.blend --python scripts/blender/aura_export_web.py -- public/sites/auravozdovac/models/aura-vozdovac.glb

Joins SM_* meshes per floor and material in memory (the .blend is never saved), so the viewer draws
~200 meshes instead of thousands. Hitboxes, FLOOR_XX nodes and instanced trees are exported untouched.
"""
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import aura_lib as L  # noqa: E402

OUT = os.path.abspath(sys.argv[sys.argv.index("--") + 1])
before = L.hitbox_snapshot()

groups = {}
for o in bpy.data.objects:
    if o.name.startswith("SM_") and not o.name.startswith("SM_Tree_"):
        groups.setdefault((o.parent.name if o.parent else None, o.data.materials[0].name), []).append(o)
for (floor, mat), objs in groups.items():
    custom = any(o.data.has_custom_normals for o in objs)
    if len(objs) > 1:
        if custom:  # joining mixes flat and custom-normal meshes: make the flat ones explicit first
            for o in objs:
                if not o.data.has_custom_normals:
                    o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
                    nv = [None] * len(o.data.vertices)
                    for p in o.data.polygons:
                        for v in p.vertices:
                            nv[v] = p.normal[:]
                    o.data.normals_split_custom_set_from_vertices(nv)
        with bpy.context.temp_override(active_object=objs[0], object=objs[0], selected_objects=objs, selected_editable_objects=objs):
            bpy.ops.object.join()
    objs[0].name = f"SM_{(floor or 'Site').replace('FLOOR_', 'F')}_{mat.replace('MAT_', '')}"



def two_faced(me):
    """Give every leaf card a reversed twin with the SAME normals and make the material single-sided.

    three.js negates normals on the back of double-sided faces, which turns half of the cards black.
    """
    V = [v.co[:] for v in me.vertices]
    F = [tuple(p.vertices) for p in me.polygons]
    uv = [tuple(d.uv) for d in me.uv_layers.active.data]
    nl = [tuple(c.vector) for c in me.corner_normals]
    loops = [tuple(p.loop_indices) for p in me.polygons]
    k = len(V)
    me.clear_geometry()
    me.from_pydata(V + V, [], F + [tuple(k + i for i in reversed(f)) for f in F])
    order = [i for l in loops for i in l] + [i for l in loops for i in reversed(l)]
    lay = me.uv_layers.active or me.uv_layers.new(name="UVMap")
    lay.data.foreach_set("uv", [c for i in order for c in uv[i]])
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.normals_split_custom_set([nl[i] for i in order])
    me.update()


done = set()
for o in bpy.data.objects:
    if o.type == "MESH" and o.name.startswith("SM_") and o.data.materials[0].name == "MAT_Foliage" and o.data.name not in done:
        two_faced(o.data)
        done.add(o.data.name)
bpy.data.materials["MAT_Foliage"].use_backface_culling = True

assert L.hitbox_snapshot() == before
bpy.ops.object.select_all(action="DESELECT")
for o in bpy.data.objects:
    if o.name.startswith("SM_") or L.is_protected(o.name):
        o.hide_set(False)
        o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=OUT, export_format="GLB", use_selection=True, export_yup=True, export_apply=False,
    export_extras=True, export_cameras=False, export_lights=False, export_animations=False,
    export_skins=False, export_morph=False, export_vertex_color="NONE",
    export_image_format="WEBP", export_image_quality=90,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
    export_draco_position_quantization=16, export_draco_normal_quantization=10, export_draco_texcoord_quantization=14)
print("EXPORTED", OUT, os.path.getsize(OUT), "meshes", len([o for o in bpy.data.objects if o.type == "MESH" and o.select_get()]))
