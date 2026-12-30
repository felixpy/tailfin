"""Build the segmented retaining race on the Selene probe. Run with Python and Blender."""

import sys
from math import cos, sin, tau
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from _shared.blender import build_args


def build(renders):
    import bpy
    from _shared.bpy_utils import clear_scene, create_empty, set_mesh_smooth, three_to_bl
    from _shared.export import export_draco_glb
    from _shared.materials import create_pbr_mat

    clear_scene()
    root = create_empty("CaptureCollar")
    vertices = []
    faces = []
    slots = []

    def race(slot, center, arc, radius, width, back, front, bevel, steps):
        inner, outer = radius - width * 0.5, radius + width * 0.5
        section = [
            (front, inner + bevel),
            (front, outer - bevel),
            (front + bevel, outer),
            (back - bevel, outer),
            (back, outer - bevel),
            (back, inner + bevel),
            (back - bevel, inner),
            (front + bevel, inner),
        ]
        first = len(vertices)
        for i in range(steps + 1):
            a = center + arc * (i / steps - 0.5)
            start = len(vertices)
            for z, r in section:
                vertices.append(three_to_bl(cos(a) * r, sin(a) * r, z))
            if i:
                for j in range(8):
                    a0 = start + j
                    a1 = start + (j + 1) % 8
                    faces.append((a0 - 8, a0, a1, a1 - 8))
                    slots.append(slot)
        faces.append(tuple(first + j for j in range(8)))
        faces.append(tuple(first + steps * 8 + j for j in reversed(range(8))))
        slots.extend((slot, slot))

    for k in range(4):
        a = (k + 0.875) * tau / 4
        race(0, a, 1.24, 332, 34, 0, -15, 2.3, 24)
        race(1, a, 1.19, 332, 27, -14, -24, 1.8, 24)
        for sign in (-1, 1):
            race(2, a, 1.14, 332 + sign * 10, 4, -23, -28, 0.7, 24)
            race(0, a + sign * 0.47, 0.122, 332, 17, -22, -28, 1, 4)
            race(1, a + sign * 0.47, 0.066, 332, 11, -27, -30, 0.7, 4)
        for j in range(-3, 4):
            race(0, a + j * 0.103, 0.087, 332, 14, -23, -26, 0.7, 4)
            race(2 if not j else 1, a + j * 0.103, 0.064, 332, 9, -25, -29, 0.8, 4)

    mesh = bpy.data.meshes.new("Retaining race")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    set_mesh_smooth(mesh, 29)
    for name, color, rough, metal in [
        ("Carbon", (0.022, 0.029, 0.038, 1), 0.49, 0.25),
        ("Titanium", (0.48, 0.49, 0.48, 1), 0.33, 0.56),
        ("Bronze", (0.53, 0.31, 0.114, 1), 0.3, 0.59),
    ]:
        mesh.materials.append(create_pbr_mat(name, color, rough, metal))
    for face, slot in zip(mesh.polygons, slots, strict=True):
        face.material_index = slot
    part = bpy.data.objects.new("Retaining race", mesh)
    bpy.context.scene.collection.objects.link(part)
    part.parent = root
    output = HERE.parents[1] / "public/assets/plugins/selene/capture-collar.glb"
    export_draco_glb(
        str(output), position_quantization=16, compression_level=8, export_texcoords=False
    )
    print(output, len(mesh.loop_triangles), output.stat().st_size)
    if renders:
        from _shared.contact_sheet import render_sheet

        render_sheet(renders, [("collar", (110, 524, 155), (0, 0, 0), 1330)], [])


if __name__ == "__main__":
    build(build_args(__file__).renders)
