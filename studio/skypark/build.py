"""Build the Skypark jumper from Blender Studio's CC0 human mesh and the shared crew rig."""

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent), str(HERE.parent / "crew")]

from _shared.blender import build_args


def jumper():
    import bpy
    from _shared.skinning import Figure
    from equipment import harness
    from fairing import helmet
    from materials import finish
    from rig import skeleton
    from suit import dress

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    actor = Figure("Crew")
    actor.eva = False
    actor.cloth = actor.surface("Suit", 0.79, 0, True)
    actor.gloves = actor.surface("Gloves", 0.73, 0, True)
    actor.boots = actor.surface("Boots", 0.62, 0, True)
    actor.webbing = actor.surface("Harness", 0.82, 0, True)
    actor.polymer = actor.surface("Hardware covers", 0.36, 0, True)
    actor.metal = actor.surface("Hardware", 0.39, 0.76, True)
    actor.seal = actor.surface("Gasket", 0.67, 0, True)
    actor.shell = actor.surface("Shell", 0.205)
    actor.visor = actor.surface("Visor", 0.139, 0.64)
    skeleton(actor)
    dress(actor)
    harness(actor)
    helmet(actor)
    finish(actor)
    return actor.build()


def build(renders):
    import bpy
    from _shared.export import export_draco_glb
    from _shared.transfer import bake_transfer

    jumper()
    parts = [obj for obj in bpy.context.scene.objects if obj.type == "MESH" and obj.name != "Visor"]
    bake_transfer(parts, radius=0.096, samples=48)
    output = HERE.parents[1] / "public/assets/plugins/skypark/jumper.glb"
    export_draco_glb(
        str(output),
        export_apply=False,
        position_quantization=16,
        texcoord_quantization=15,
        compression_level=7,
        export_image_format="JPEG",
    )
    print("Jumper", output.stat().st_size, "bytes")
    if renders:
        from _shared.contact_sheet import render_sheet

        for mat in bpy.data.materials:
            if not mat.node_tree:
                continue
            tree = mat.node_tree
            bsdf = tree.nodes.get("Principled BSDF")
            if bsdf:
                pigment = tree.nodes.new("ShaderNodeVertexColor")
                paint = bsdf.inputs["Base Color"]
                if paint.links:
                    modulate = tree.nodes.new("ShaderNodeMixRGB")
                    modulate.blend_type = "MULTIPLY"
                    modulate.inputs[0].default_value = 1
                    tree.links.new(paint.links[0].from_socket, modulate.inputs[1])
                    tree.links.new(pigment.outputs["Color"], modulate.inputs[2])
                    pigment = modulate
                tree.links.new(pigment.outputs["Color"], paint)
        render_sheet(
            renders,
            [
                ("jumper", (1.0, 4.3, 1.34), (0, 0, 0.938), 3.679),
                ("container", (0.65, -1.3, 1.67), (0, 0, 1.395), 1.864),
                ("helmet", (0.714, 0.943, 1.797), (0, 0.012, 1.705), 0),
            ],
            [],
        )


if __name__ == "__main__":
    build(build_args(__file__).renders)
