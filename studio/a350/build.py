"""Build the cruise-configured widebody GLB."""

import sys
from math import radians
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from _shared.blender import build_args


def render_sheet(directory, deck):
    import bpy
    from mathutils import Vector

    directory.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 6
    scene.cycles.max_bounces = 4
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1360
    scene.render.resolution_y = 765
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.world = bpy.data.worlds.new("Hangar")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.206, 0.302, 0.46, 1)
    bg.inputs["Strength"].default_value = 0.74
    for loc, energy, angle, col in [
        ((-30, 42, 48), 4.7, 12, (1, 0.88, 0.72)),
        ((27, -38, 15), 2.65, 9, (0.65, 0.83, 1)),
    ]:
        bpy.ops.object.light_add(type="SUN", location=loc)
        light = bpy.context.object
        light.data.energy = energy
        light.data.angle = radians(angle)
        light.data.color = col
        light.rotation_euler = (-light.location).to_track_quat("-Z", "Y").to_euler()
    bpy.ops.object.camera_add()
    camera = bpy.context.object
    scene.camera = camera
    for member in deck.children_recursive:
        member.hide_render = True
    for name, loc, target, scale in (
        ("hero", (-74, 92, 35), (0, 0, 1), 0),
        ("side", (-137, 0, 2), (0, 0, 2), 82),
        ("plan", (0, 0, 145), (0, 0, 0), 136),
        ("detail", (-15.5, 24, 1.41), (-9.53, 9, -2.29), 0),
        ("tail", (64, -82, 33), (0, 0, 3), 0),
    ):
        camera.data.type = "ORTHO" if scale else "PERSP"
        camera.data.ortho_scale = max(1, scale)
        camera.data.lens = 51
        camera.location = loc
        camera.rotation_euler = (
            (Vector(target) - camera.location).to_track_quat("-Z", "Y").to_euler()
        )
        scene.render.filepath = str(directory / (name + ".png"))
        bpy.ops.render.render(write_still=True)


def main():
    args = build_args(__file__)

    import bpy
    from _shared.export import export_draco_glb, save_blend_file
    from coords import AIRCRAFT_DIR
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
    path = Path(AIRCRAFT_DIR) / "a350-1000" / "a350-1000.glb"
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
        render_sheet(args.renders, deck)


if __name__ == "__main__":
    main()
