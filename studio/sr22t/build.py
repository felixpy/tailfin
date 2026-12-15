"""Build the Cirrus SR22T and its optional texture pack."""

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from _shared.blender import build_args


def main() -> None:
    args = build_args(__file__, textures=True)

    from _shared.export import export_draco_glb, save_blend_file
    from coords import CIRRUS_BLEND_PATH, CIRRUS_GLB_PATH
    from preview import print_scene_stats, render_cirrus_beauty_shots, verify_tire_contact_plane
    from textures_cockpit import generate_all_textures

    from aircraft import build_cirrus_sr22t

    if not args.skip_textures:
        generate_all_textures()

    cirrus_nodes = build_cirrus_sr22t(enable_preview_textures=bool(args.renders))
    print_scene_stats("CIRRUS")
    verify_tire_contact_plane(cirrus_nodes)

    prop_mats = [m.name for m in cirrus_nodes["Prop_Hub"].data.materials]
    if prop_mats != ["Mat_ChromeMetal", "Mat_PropBlade"]:
        print(
            f"[ERROR] Prop_Hub materials must be ['Mat_ChromeMetal', 'Mat_PropBlade'], got {prop_mats}",
            file=sys.stderr,
        )
        sys.exit(1)

    save_blend_file(CIRRUS_BLEND_PATH)
    export_draco_glb(
        CIRRUS_GLB_PATH,
        export_image_format="NONE",
        export_tangents=False,
        export_lights=False,
        export_cameras=False,
    )
    print(f"[EXPORT] Wrote {CIRRUS_GLB_PATH} ({os.path.getsize(CIRRUS_GLB_PATH) / 1024:.1f} KB)")

    if args.renders:
        render_cirrus_beauty_shots(cirrus_nodes, str(args.renders))


if __name__ == "__main__":
    main()
