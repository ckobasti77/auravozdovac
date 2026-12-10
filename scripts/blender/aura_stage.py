"""Render staging, executed by aura_build_round06.py: sky with clouds, one sun per facade, reference cameras."""
lc = bpy.data.collections["Aura_Lighting_Cameras"]


def sun(name, az, el, energy, col):
    """az = compass-like angle of the direction the light comes FROM, degrees from +X, counter-clockwise."""
    o = bpy.data.objects.get(name)
    if not o:
        o = bpy.data.objects.new(name, bpy.data.lights.new(name, "SUN"))
        lc.objects.link(o)
    a, e = math.radians(az), math.radians(el)
    src = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = src.to_track_quat("Z", "Y")
    o.data.energy, o.data.color, o.data.angle = energy, col, math.radians(.9)
    return o


sun("SUN_Golden", -54, 30, 3.9, (1.0, .82, .62))
sun("LGT_Sun_Courtyard", 118, 34, 3.9, (1.0, .84, .66)).hide_render = True


def camera(name, pos, target, lens, shift_y=0.0, level=False):
    o = bpy.data.objects.get(name)
    if not o:
        o = bpy.data.objects.new(name, bpy.data.cameras.new(name))
        lc.objects.link(o)
    o.location = pos
    d = Vector(target) - Vector(pos)
    if level:
        d.z = 0
    o.rotation_mode = "XYZ"
    o.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    o.data.lens, o.data.shift_y, o.data.clip_end = lens, shift_y, 2000
    return o


camera("CAM_Ref_Ulica", (-17, -33, 1.3), (12, 0, 10), 25, .17, True)
camera("CAM_Ref_Dvoriste", (-15, 41, 23), (11.5, 19, 1.5), 34)
camera("CAM_Ref_Terasa", (30.5, -7.5, 25.2), (15, 1.2, 20.6), 34)

w = bpy.context.scene.world
w.use_nodes = True
nt = w.node_tree
nt.nodes.clear()
A, K = nt.nodes.new, nt.links.new
out_, bg_ = A("ShaderNodeOutputWorld"), A("ShaderNodeBackground")
geo, sep = A("ShaderNodeTexCoord"), A("ShaderNodeSeparateXYZ")
K(geo.outputs["Generated"], sep.inputs[0])
grad = A("ShaderNodeValToRGB")
cr = grad.color_ramp
cr.elements[0].position, cr.elements[0].color = 0.0, (.055, .052, .046, 1)
cr.elements[1].position, cr.elements[1].color = 1.0, (.13, .25, .52, 1)
for p, c in ((.485, (.42, .39, .35, 1)), (.505, (.80, .70, .58, 1)), (.56, (.56, .64, .76, 1)), (.70, (.27, .42, .68, 1))):
    e_ = cr.elements.new(p)
    e_.color = c
mr = A("ShaderNodeMapRange")
mr.inputs[1].default_value, mr.inputs[2].default_value = -1, 1
K(sep.outputs[2], mr.inputs[0])
K(mr.outputs[0], grad.inputs[0])
# clouds projected on a plane overhead: (x, y) / (z + k)
add = A("ShaderNodeMath"); add.operation = "ADD"; add.inputs[1].default_value = .16
K(sep.outputs[2], add.inputs[0])
dx, dy = A("ShaderNodeMath"), A("ShaderNodeMath")
for n_, s_ in ((dx, 0), (dy, 1)):
    n_.operation = "DIVIDE"
    K(sep.outputs[s_], n_.inputs[0])
    K(add.outputs[0], n_.inputs[1])
com = A("ShaderNodeCombineXYZ")
K(dx.outputs[0], com.inputs[0]); K(dy.outputs[0], com.inputs[1])
ns = A("ShaderNodeTexNoise")
ns.inputs["Scale"].default_value, ns.inputs["Detail"].default_value, ns.inputs["Roughness"].default_value = 1.15, 9, .56
ns.inputs["Distortion"].default_value = .35
K(com.outputs[0], ns.inputs["Vector"])
cov = A("ShaderNodeMapRange")
cov.interpolation_type = "SMOOTHSTEP"
cov.inputs[1].default_value, cov.inputs[2].default_value = .47, .72
K(ns.outputs[0], cov.inputs[0])
hor = A("ShaderNodeMapRange")
hor.inputs[1].default_value, hor.inputs[2].default_value, hor.inputs[4].default_value = .0, .16, .85
K(sep.outputs[2], hor.inputs[0])
mul = A("ShaderNodeMath"); mul.operation = "MULTIPLY"
K(cov.outputs[0], mul.inputs[0]); K(hor.outputs[0], mul.inputs[1])
mx_ = A("ShaderNodeMix"); mx_.data_type = "RGBA"
K(mul.outputs[0], mx_.inputs[0]); K(grad.outputs[0], mx_.inputs[6])
mx_.inputs[7].default_value = (.95, .91, .87, 1)
K(mx_.outputs[2], bg_.inputs[0])
bg_.inputs[1].default_value = 1.0
K(bg_.outputs[0], out_.inputs[0])
