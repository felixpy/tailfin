"""Build the cruise-configured widebody GLB."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from _shared.blender import build_args

SHOTS = (
    ("hero", (-74, 92, 35), (0, 0, 1), 0),
    ("side", (-137, 0, 2), (0, 0, 2), 82),
    ("plan", (0, 0, 145), (0, 0, 0), 136),
    ("detail", (-15.5, 24, 1.41), (-10.5, 9.3, -3.37), 0),
    ("tail", (64, -82, 33), (0, 0, 3), 0),
)


def main():
    args = build_args(__file__)

    import bpy
    from _shared.export import export_draco_glb, save_blend_file
    from widebody_deck import flight_deck
    from widebody_engine import engine
    from widebody_hull import fuselage
    from widebody_mesh import empty
    from widebody_wing import wings

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    exterior = empty("Airframe")
    fuselage(exterior)
    wings(exterior)
    engine(-1, exterior)
    engine(1, exterior)
    deck = empty("FlightDeck")
    flight_deck(deck)
    bpy.context.view_layer.update()
    meshes = [obj.data for obj in scene.objects if obj.type == "MESH"]
    tris = sum(len(m.loop_triangles) for m in meshes)
    print(f"Widebody {len(meshes)} meshes, {tris:,} triangles", flush=True)
    if tris > 320000:
        raise ValueError("Unexpected geometry budget")
    bpy.context.preferences.filepaths.save_version = 0
    save_blend_file(str(Path(__file__).with_name("a350-1000.blend")))
    path = Path(__file__).resolve().parents[2] / "public/assets/aircraft/a350-1000/a350-1000.glb"
    export_draco_glb(
        str(path),
        position_quantization=16,
        normal_quantization=12,
        texcoord_quantization=14,
        export_cameras=False,
        export_lights=False,
        export_extras=True,
    )
    print(f"Draco {path.stat().st_size / 1024:.1f} KiB", flush=True)
    if args.renders:
        from _shared.contact_sheet import render_sheet

        render_sheet(args.renders, SHOTS, deck.children_recursive)


if __name__ == "__main__":
    main()
