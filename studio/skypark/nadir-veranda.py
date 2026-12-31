"""Bake a five-metre oak and mohair bay for Nadir's two pressure-window lounges.

Run Blender in background mode with --factory-startup -P studio/skypark/nadir-veranda.py.
The patch above the ceiling is the upholstery swatch used on seat returns.
"""

from math import cos, pi, sin
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
target = Path(__file__).resolve().parents[2] / "src/plugins/builtin/skypark/nadir-veranda.webp"


def finish(name, tint, roughness=0.54, metal=0, power=0, grain=None):
    material = bpy.data.materials.new(name)
    if not material.use_nodes:
        material.use_nodes = True
    graph = material.node_tree
    shader = graph.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*tint, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metal
    if power:
        shader.inputs["Emission Color"].default_value = (*tint, 1)
        shader.inputs["Emission Strength"].default_value = power
    if grain:
        scale = graph.nodes.new("ShaderNodeVectorMath")
        scale.operation = "MULTIPLY"
        scale.inputs[1].default_value = grain
        tex = graph.nodes.new("ShaderNodeTexNoise")
        tex.inputs["Detail"].default_value = 5
        tex.inputs["Roughness"].default_value = 0.62
        adjust = graph.nodes.new("ShaderNodeValToRGB")
        for index, gain in enumerate([0.52, 1.35]):
            mark = adjust.color_ramp.elements[index]
            mark.position = [0.32, 0.68][index]
            mark.color = (*[c * gain for c in tint], 1)
        coords = graph.nodes.new("ShaderNodeTexCoord")
        graph.links.new(coords.outputs["Object"], scale.inputs[0])
        graph.links.new(scale.outputs[0], tex.inputs["Vector"])
        graph.links.new(tex.outputs[0], adjust.inputs[0])
        graph.links.new(adjust.outputs[0], shader.inputs["Base Color"])
    return material


def panel(mat, centre, size, fillet=0.004):
    bpy.ops.mesh.primitive_cube_add(size=1, location=centre)
    p = bpy.context.object
    p.name = mat.name
    p.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    p.data.materials.append(mat)
    if fillet:
        b = p.modifiers.new("Chamfer", "BEVEL")
        b.width = min(fillet, min(size) * 0.47)
        b.segments = 5
        p.modifiers.new("Face normals", "WEIGHTED_NORMAL")
    return p


def area(centre, aim, watts, size, tint=(1, 0.594, 0.317)):
    bpy.ops.object.light_add(type="AREA", location=centre)
    lamp = bpy.context.object
    lamp.rotation_euler = (Vector(aim) - lamp.location).to_track_quat("-Z", "Y").to_euler()
    lamp.data.color = tint
    lamp.data.shape = "RECTANGLE"
    lamp.data.size, lamp.data.size_y = size
    lamp.data.energy = watts


teak = finish("Oiled teak", (0.265, 0.102, 0.047), grain=(18, 5, 0.4))
oak = finish("Anigre", (0.415, 0.208, 0.109), grain=(9.2, 2, 0.306))
brass = finish("Brushed brass", (0.797, 0.473, 0.162), 0.268, 0.756, grain=(1, 2.1, 23))
enamel = finish("Night enamel", (0.021, 0.04, 0.043), 0.31)
velvet = finish("Peacock mohair", (0.032, 0.184, 0.202), 0.857, grain=(12, 19, 15))
rope = finish("Sea glass piping", (0.097, 0.278, 0.277), 0.73)
light = finish("Silk shade", (1, 0.672, 0.348), 0.35, 0, 5)
jade = finish("Overglaze", (0.088, 0.217, 0.23), 0.224, grain=(0.4, 0.421, 0.625))
sun = finish("Etched gold", (0.916, 0.611, 0.248), 0.446, 0.388, 0.184)
plaster = finish("Ceiling", (0.51, 0.467, 0.371))

panel(enamel, (0, 0.131, 2.65), (5.2, 0.168, 5.39))
panel(plaster, (0, -1.05, -0.08), (6.4, 3.2, 0.154))
panel(teak, (0, -0.806, 4.093), (5.21, 1.701, 2.632))
for i in range(6):
    panel(oak if i % 3 else teak, ((i - 2.5) * 0.781, -1.731, 4.18), (0.76, 0.113, 2.246))
panel(brass, (0, -1.816, 3.069), (5.087, 0.05, 0.047))
panel(teak, (0, -1.714, 2.847), (5.12, 0.126, 0.144))
panel(light, (0, -1.776, 2.893), (4.56, 0.027, 0.036))
panel(jade, (0, 0.023, 1.72), (3.359, 0.056, 1.919))
for side in (-1, 1):
    panel(brass, (0, -0.052, 1.82 + side * 0.791), (3.396, 0.046, 0.024))
    panel(brass, (side * 1.692, -0.052, 1.82), (0.035, 0.046, 1.599))
    for i in range(10):
        panel(teak, (side * (1.763 + i * 0.059), -0.036, 1.55), (0.037, 0.137, 2.817))
    panel(enamel, (side * 1.967, -0.113, 1.845), (0.203, 0.066, 1.123))
    panel(brass, (side * 1.967, -0.15, 1.845), (0.159, 0.084, 1.088))
    panel(light, (side * 1.967, -0.201, 1.845), (0.088, 0.129, 0.896), 0.041)
    area((side * 1.938, -0.299, 1.83), (side * 1.938, 0.318, 1.831), 13, (0.114, 0.923))

bpy.ops.mesh.primitive_cylinder_add(
    vertices=64, radius=0.251, depth=0.022, location=(0.51, -0.02, 2.101), rotation=(pi / 2, 0, 0)
)
bpy.context.object.data.materials.append(sun)
for j in range(19):
    path = bpy.data.curves.new("Tide", "CURVE")
    path.dimensions = "3D"
    path.bevel_resolution = 1
    path.bevel_depth = 0.0047 if j % 4 else 0.009
    curve = path.splines.new("POLY")
    curve.points.add(96)
    for k, p in enumerate(curve.points):
        t = k / 96
        v = 1.216 + 0.0252 * j + (0.089 + 0.0093 * j) * cos(8.38 * t + 0.038 * j)
        v += 0.048 * sin(18.5 * t - 0.19 * j)
        p.co = (3.359 * (t - 0.5), -0.042, v, 1)
    path.materials.append(sun)
    scene.collection.objects.link(bpy.data.objects.new("Inlay", path))

panel(enamel, (0, -0.395, 0.156), (4.36, 0.783, 0.31))
panel(light, (0, -0.812, 0.176), (4.323, 0.024, 0.029))
panel(teak, (0, -0.447, 0.276), (4.463, 0.918, 0.156), 0.025)
panel(brass, (0, -0.917, 0.296), (4.462, 0.019, 0.019))
for side in (-1, 1):
    panel(teak, (side * 2.235, -0.431, 0.368), (0.114, 0.964, 0.704), 0.026)
    panel(brass, (side * 2.235, -0.431, 0.728), (0.116, 0.968, 0.03))
for i in range(4):
    x = (i - 1.5) * 1.083
    panel(velvet, (x, -0.52, 0.418), (1.072, 0.836, 0.165), 0.066)
    panel(rope, (x, -0.932, 0.418), (1.035, 0.02, 0.013))
    panel(velvet, (x, -0.205, 0.798), (1.069, 0.248, 0.617), 0.097).rotation_euler.x = -0.154

panel(velvet, (0, -1.47, 5.781), (5.12, 0.12, 0.794), 0.057)
area((0, -2.204, 5.67), (0, -1.424, 5.919), 35, (5, 0.625), (0.627, 0.891, 1))
area((0, -5.86, 3.42), (0, 0, 1.187), 475, (6.77, 3.411), (0.56, 0.736, 1))
area((0, -1.84, 2.996), (0, -1.67, 4.35), 73, (4.217, 0.153))
area((0, -1.17, 2.727), (0, 0, 1.184), 86, (4.423, 0.656))
area((0, -1.423, 0.16), (0, -0.974, 0.066), 6, (4.235, 0.124))
bpy.ops.object.camera_add(location=(0, -7, 3.075), rotation=(pi / 2, 0, 0))
scene.camera = bpy.context.object
scene.camera.data.type = "ORTHO"
scene.camera.data.ortho_scale = 6.25
scene.render.engine = "CYCLES"
scene.render.resolution_x = 1024
scene.render.resolution_y = 1280
scene.render.resolution_percentage = 100
scene.cycles.samples = 18
scene.cycles.max_bounces = 4
scene.cycles.use_denoising = True
scene.view_settings.view_transform = "AgX"
scene.view_settings.exposure = 0.24
with TemporaryDirectory() as tmp:
    frame = str(Path(tmp) / "veranda.png")
    scene.render.filepath = frame
    bpy.ops.render.render(write_still=True)
    run(["magick", frame, "-resize", "50%", "-quality", "94", str(target)], check=True)
