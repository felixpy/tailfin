"""Build both independent, fully dressed crew assets from the same anatomical source."""

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

from _shared.blender import build_args


def dress(eva):
    import bpy
    from _shared.export import export_draco_glb, save_blend_file
    from _shared.skinning import Figure
    from _shared.transfer import bake_transfer
    from fabric import tailor
    from hardware import boots
    from helmets import helmet
    from materials import finish
    from outfit import equipment
    from rig import skeleton

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    asset = "astronaut" if eva else "pilot"
    actor = Figure("Crew")
    actor.eva = eva
    actor.cloth = actor.surface("Suit", 0.81, 0, True)
    actor.gloves = actor.surface("Gloves", 0.73, 0, True)
    actor.boots = actor.surface("Boots", 0.624, 0, True)
    actor.webbing = actor.surface("Harness", 0.82, 0, True)
    actor.polymer = actor.surface("Shell", 0.392, 0, True)
    actor.metal = actor.surface("Hardware", 0.405, 0.694, True)
    actor.seal = actor.surface("Gasket", 0.671, 0, True)
    actor.visor = actor.surface("Visor", 0.28, 0.58)
    skeleton(actor)
    tailor(actor)
    tailor(actor, gloves=True)
    boots(actor)
    equipment(actor)
    helmet(actor)
    finish(actor)
    actor.build()
    parts = [o for o in bpy.context.scene.objects if o.type == "MESH" and o.name != "Visor"]
    bake_transfer(parts, radius=0.096, samples=48)
    save_blend_file(str(HERE / (asset + ".blend")))
    directory = "plugins/astronaut" if eva else "riders/pilot"
    output = HERE.parents[1] / "public/assets" / directory / (asset + ".glb")
    export_draco_glb(
        str(output),
        export_apply=False,
        position_quantization=16,
        texcoord_quantization=15,
        compression_level=7,
        export_image_format="JPEG",
    )
    print(asset, output.stat().st_size, "bytes")


if __name__ == "__main__":
    build_args(__file__)
    for eva in (False, True):
        dress(eva)
