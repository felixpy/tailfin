"""Review the assembled bag with Cycles, using the actual lounger top."""

import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from orbit_pattern import MATERIALS, kit, nylon
from preview import area, board, image, look, shader
from yarn import swatch


def linear(hexcode):
    rgb = np.array([hexcode >> 16, (hexcode >> 8) & 255, hexcode & 255]) / 255
    return tuple(((rgb + 0.055) / 1.055) ** 2.4)


def palette():
    textures = []
    for name, height in [("Technical nylon", nylon()), ("Terry pile", swatch() / 255)]:
        textures.append(
            image(np.stack([height, height, height, np.ones_like(height)], axis=-1), name)
        )
    mats = []
    for i, (pigment, roughness, metal, kind) in enumerate(MATERIALS):
        mat, bsdf = shader(str(i), linear(pigment))
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metal
        mats.append(mat)
        if kind == 2:
            continue
        bsdf.inputs["Sheen Weight"].default_value = 0.25 if kind == 3 else 0.08
        new, link = mat.node_tree.nodes.new, mat.node_tree.links.new
        field = new("ShaderNodeTexImage")
        field.image = textures[int(kind == 3)]
        scale = new("ShaderNodeVectorMath")
        scale.operation = "SCALE"
        scale.inputs["Scale"].default_value = 25 if kind == 3 else 31.25
        link(new("ShaderNodeTexCoord").outputs["UV"], scale.inputs[0])
        link(scale.outputs[0], field.inputs[0])
        color = new("ShaderNodeMixRGB")
        color.blend_type = "MULTIPLY"
        color.inputs[0].default_value = 0.45 if kind == 3 else 0.51
        color.inputs[1].default_value = (*linear(pigment), 1)
        link(field.outputs[0], color.inputs[2])
        link(color.outputs[0], bsdf.inputs["Base Color"])
        bump = new("ShaderNodeBump")
        bump.inputs["Distance"].default_value = 0.00046 if kind == 3 else 0.00018
        bump.inputs["Strength"].default_value = 0.7
        link(field.outputs[0], bump.inputs["Height"])
        link(bump.outputs[0], bsdf.inputs["Normal"])
    return mats


def part(p, t, materials, uv=None, ids=None):
    geo = bpy.data.meshes.new("Soft goods")
    geo.from_pydata(p.tolist(), [], t.tolist())
    geo.update()
    for mat in materials:
        geo.materials.append(mat)
    if ids is not None:
        geo.polygons.foreach_set("material_index", ids.astype("i"))
    if uv is not None:
        layer = geo.uv_layers.new(name="Metric")
        layer.data.foreach_set("uv", uv[t.ravel()].astype("f").ravel())
    geo.polygons.foreach_set("use_smooth", np.ones(len(t), dtype=bool))
    obj = bpy.data.objects.new("Orbit swim bag", geo)
    bpy.context.scene.collection.objects.link(obj)


def render(directory, frame, output, shot="standard", width="900", samples="7"):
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
    scene.world.color = (0.146, 0.185, 0.258)
    mesh = kit(directory, frame)
    p, uv, faces, ids = mesh.mesh()
    print("cloth", len(p), len(faces), p.min(0), p.max(0), flush=True)
    part(p, faces, palette(), uv, ids[faces[:, 0]])
    seat, _ = shader("Cushion", linear(0xE2D3B7))
    part(mesh.pad.p, mesh.pad.faces, [seat])
    board((0, 0, -0.073), (0.806, 1.196, 0.12), linear(0xE2D3B7), 0.032)
    board((0, -0.425, -0.199), (0.914, 2.24, 0.132), linear(0x694634), 0.011)
    board((0, 0, -0.46), (6, 6, 0.026), linear(0xBFAF9C), 0.004)
    area((-1.43, 0.56, 1.71), (0.89, 0.94, 1), 128, 1.6)
    area((0.43, -1.25, 1.21), (1, 0.775, 0.544), 73, 0.94)
    pos, at, lens = {
        "standard": ((-0.836, -0.682, 0.748), (0, 0, 0.085), 61),
        "profile": ((-0.77, 0.225, 0.251), (-0.014, 0.023, 0.105), 41),
        "top": ((-0.11, -0.01, 1.4), (0, 0, 0.09), 66),
        "close": ((-0.418, -0.28, 0.336), (-0.091, -0.16, 0.121), 50),
        "distance": ((-1.38, -1.08, 1.048), (0, 0.019, 0.097), 50),
    }[shot]
    bpy.ops.object.camera_add(location=pos)
    scene.camera = bpy.context.object
    scene.camera.data.lens = lens
    look(scene.camera, at)
    scene.render.filepath = output
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    render(*sys.argv[sys.argv.index("--") + 1 :])
