"""Offline path-traced review of the actual surfaces and their slatted receiver."""

import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from bake import humidity
from tailoring import drape, folded
from yarn import swatch


def shader(name, color):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = 0.57
    return mat, bsdf


def image(data, name):
    h, w = data.shape[:2]
    img = bpy.data.images.new(name, width=w, height=h, float_buffer=True)
    img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(data.astype("f").ravel())
    return img


def terry():
    mat, fibres = shader("Looped hotel cotton", (0.82, 0.792, 0.742))
    fibres.inputs["Sheen Weight"].default_value = 0.26
    fibres.inputs["Roughness"].default_value = 0.91
    new, link = mat.node_tree.nodes.new, mat.node_tree.links.new
    uv = new("ShaderNodeTexCoord").outputs["UV"]
    s = np.arange(2048) * (1.04 / 2048)
    d = np.minimum(s, 1.04 - s)
    a = np.ones((2, 2048, 4))
    a[..., :3] = [0.86, 0.842, 0.799]
    band = (d > 0.045) & (d < 0.079)
    a[:, band, :3] *= (0.939 - 0.028 * np.cos(d[band] * 2800))[None, :, None]
    a[:, (d < 0.009), :3] *= 0.87
    a[:, (abs(d - 0.007) < 0.00038) | (abs(d - 0.004) < 0.00035), :3] *= 0.82
    a[:, (abs(d - 0.055) < 0.002) | (abs(d - 0.068) < 0.001375), :3] = [0.105, 0.235, 0.249]
    dye = new("ShaderNodeTexImage")
    dye.image = image(a, "Dobby header")

    def vector(scale):
        n = new("ShaderNodeVectorMath")
        n.operation = "SCALE"
        link(uv, n.inputs[0])
        n.inputs["Scale"].default_value = scale
        return n.outputs[0]

    link(vector(1 / 1.04), dye.inputs[0])
    height = new("ShaderNodeTexImage")
    h = swatch() / 255
    height.image = image(np.stack([h, h, h, np.ones_like(h)], axis=-1), "Terry pile")
    link(vector(25), height.inputs[0])
    detail = new("ShaderNodeTexImage")
    paint = 175 / 255 + 0.46 * h
    detail.image = image(np.stack([paint, paint, paint, np.ones_like(h)], axis=-1), "Twisted yarn")
    link(vector(25), detail.inputs[0])
    damp = new("ShaderNodeAttribute")
    damp.attribute_name = "Moisture"
    tint = new("ShaderNodeMixRGB")
    tint.blend_type = "MULTIPLY"
    link(damp.outputs["Fac"], tint.inputs[0])
    link(dye.outputs[0], tint.inputs[1])
    tint.inputs[2].default_value = (0.724, 0.798, 0.823, 1)
    colored = new("ShaderNodeMixRGB")
    colored.blend_type = "MULTIPLY"
    colored.inputs[0].default_value = 1
    link(tint.outputs[0], colored.inputs[1])
    link(detail.outputs[0], colored.inputs[2])
    link(colored.outputs[0], fibres.inputs["Base Color"])
    relief = new("ShaderNodeBump")
    relief.inputs["Distance"].default_value = 0.00044
    relief.inputs["Strength"].default_value = 0.62
    link(height.outputs[0], relief.inputs["Height"])
    link(relief.outputs[0], fibres.inputs["Normal"])
    return mat


def textile(material, data, offset=(0, 0, 0)):
    p, uv, quads = data
    geo = bpy.data.meshes.new("Terry")
    geo.from_pydata(p.tolist(), [], quads.tolist())
    geo.update()
    moisture = geo.attributes.new(name="Moisture", type="FLOAT", domain="POINT")
    if offset == (0, 0, 0):
        moisture.data.foreach_set("value", (humidity(uv) / 255).astype("f"))
    layer = geo.uv_layers.new(name="Metric")
    layer.data.foreach_set("uv", uv[quads.ravel()].astype("f").ravel())
    geo.materials.append(material)
    geo.polygons.foreach_set("use_smooth", np.ones(len(quads), dtype=bool))
    cloth = bpy.data.objects.new("Guest towel", geo)
    cloth.location = offset
    bpy.context.scene.collection.objects.link(cloth)
    print(len(p), len(quads), p.min(axis=0), p.max(axis=0), flush=True)


def look(ob, at):
    ob.rotation_euler = (Vector(at) - ob.location).to_track_quat("-Z", "Y").to_euler()


def board(at, size, color, radius):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    ob = bpy.context.object
    ob.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mat, _ = shader("Timber", color)
    ob.data.materials.append(mat)
    edge = ob.modifiers.new("Eased edge", "BEVEL")
    edge.width = radius
    edge.segments = 4
    ob.modifiers.new("Normals", "WEIGHTED_NORMAL")


def area(at, color, power, width):
    bpy.ops.object.light_add(type="AREA", location=at)
    light = bpy.context.object
    light.data.energy = power
    light.data.color = color
    light.data.shape = "DISK"
    light.data.size = width
    look(light, (0.2, 0, 0))


def render(source, output, shot="pair", width=920, samples=5):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = int(samples)
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.render.resolution_x = int(width)
    scene.render.resolution_y = int(width) * 2 // 3
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.world.color = (0.135, 0.156, 0.21)
    mat = terry()
    textile(mat, drape(source))
    for i in range(3):
        textile(mat, folded(i), (0.33, -0.44, 0))
    for i in range(9):
        board((0.054 + 0.114 * i, 0, -0.0275), (0.108, 3, 0.055), (0.252, 0.13, 0.063), 0.005)
    board((0.49, 0, -0.092), (0.97, 3, 0.074), (0.16, 0.077, 0.043), 0.006)
    board((0.725, 0, -0.259), (0.925, 3, 0.32), (0.127, 0.077, 0.037), 0.009)
    board((0.913, 0, 0.48), (0.085, 3, 1), (0.234, 0.107, 0.062), 0.012)
    board((0, 0, -0.4525), (6, 6, 0.04), (0.391, 0.341, 0.267), 0.002)
    area((-1.76, 0.97, 1.59), (0.80, 0.916, 1), 129, 1.39)
    area((0.67, -0.8, 1.32), (1, 0.792, 0.61), 49, 0.76)
    pos, target, lens = {
        "pair": ((-1.21, -1.12, 0.91), (0.17, -0.117, -0.028), 49),
        "drop": ((-0.963, -0.352, 0.18), (0.015, 0.026, -0.116), 57),
        "stack": ((0.84, -1.163, 0.338), (0.318, -0.44, 0.038), 95),
        "top": ((-0.15, 0.48, 1.35), (0.245, 0.04, -0.095), 61),
        "band": ((-0.338, -0.077, -0.163), (-0.048, 0.012, -0.208), 67),
    }[shot]
    bpy.ops.object.camera_add(location=pos)
    scene.camera = bpy.context.object
    scene.camera.data.lens = lens
    look(scene.camera, target)
    scene.render.filepath = output
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    render(*sys.argv[sys.argv.index("--") + 1 :])
