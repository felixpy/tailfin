"""Refit the original Meshy rescue diver to the game skeleton in Blender.

blender -b -P studio/crew/fit_cast.py -- <directory with Pilot-rig.glb>
"""

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent), str(HERE)]


def remap(x, knots, *, hold=False):
    for (a, u), (b, v) in zip(knots, knots[1:], strict=False):
        if x <= b:
            return u + (v - u) * (x - a) / (b - a)
    if hold:
        return knots[-1][1]
    return knots[-1][1] + x - knots[-1][0]


def body_frame(p):
    from _shared.skinning import ease
    from mathutils import Vector

    x, y, z = p
    a = abs(x)
    sign = 1 if x > 0 else -1
    attach = ease(0.159, 0.24, a) * ease(1.10, 1.267, z)
    elbow, hand = 0.433, 0.663
    centre = remap(
        a,
        [
            (0.17, 1.432),
            (0.25, 1.4),
            (elbow, 1.373),
            (hand, 1.358),
            (0.842, 1.351),
        ],
        hold=True,
    )
    offset = remap(
        a,
        [
            (0.17, -0.041),
            (elbow, -0.042),
            (hand, -0.033),
            (0.84, -0.032),
        ],
        hold=True,
    )
    arm_x = remap(a, [(0.17, 0.174), (elbow, 0.501), (hand, 0.773), (hand + 0.189, 0.95)])
    sleeve = Vector((sign * arm_x, (y - offset) * 1.09, (z - centre) * 1.055 + 1.477))
    h = remap(
        z,
        [
            (0, 0),
            (0.092, 0.069),
            (0.475, 0.509),
            (0.894, 0.955),
            (1.432, 1.477),
            (1.548, 1.571),
            (1.8, 1.824),
        ],
    )
    offset_y = remap(
        z,
        [(0, 0.053), (0.09, 0.05), (0.45, 0.059), (0.92, 0.008), (1.412, 0.016), (1.8, 0.021)],
    )
    inset = remap(z, [(0, 0.107), (0.09, 0.086), (0.47, 0.047), (0.85, 0), (1.8, 0)])
    foot = ease(0.141, 0.056, z)
    heel = remap(y, [(-0.12, -0.065), (-0.063, -0.012), (0.146, 0.201)])
    body = Vector(
        (sign * (a - inset * ease(0, 0.098, a)), (1 - foot) * (y + offset_y) + foot * heel, h)
    )
    return body.lerp(sleeve, attach)


def influence(p, raw):
    from _shared.skinning import blend, ease

    x, _, z = p
    side = "R" if x > 0 else "L"
    a = abs(x)
    waist = blend("Pelvis", "Spine", ease(1.03, 1.171, z))
    trunk = blend(waist, "Chest", ease(1.15, 1.27, z))
    if z > 1.155 and a > 0.121:
        if a < 0.309:
            lift = ease(1.253, 1.422, z)
            socket = blend(trunk, "Clavicle" + side, ease(0.086, 0.185, a) * lift)
            return blend(socket, "Arm" + side, ease(0.162, 0.267, a) * ease(1.225, 1.36, z))
        if a < 0.501:
            return blend("Arm" + side, "ElbowFold" + side, ease(0.424, 0.505, a))
        if a < 0.702:
            elbow = blend("ElbowFold" + side, "Elbow" + side, ease(0.501, 0.566, a))
            return blend(elbow, "Forearm" + side, ease(0.55, 0.709, a))
        if a < 0.815:
            return blend("Forearm" + side, "Wrist" + side, ease(0.703, 0.794, a))
        weights = {}
        for name, value in raw.items():
            digit = name.partition("Hand")[2].replace("Pinky", "Little")
            key = (digit if digit else "Wrist") + side
            weights[key] = weights.get(key, 0) + value
        return weights or {"Wrist" + side: 1}
    if z < 1.041:
        knee = 0.509
        ankle = 0.069
        if z < knee:
            shin = blend("Ankle" + side, "Knee" + side, ease(ankle - 0.021, ankle + 0.093, z))
            return blend(shin, "Kneecap" + side, ease(knee - 0.085, knee, z))
        if z < 0.83:
            return blend("Kneecap" + side, "Hip" + side, ease(knee, knee + 0.1, z))
        seat = blend("Hip" + side, "SeatFold" + side, ease(0.812, 0.923, z))
        return blend(
            seat, "Pelvis", max(ease(0.897, 1.034, z), ease(0.05, 0.001, a) * ease(0.818, 0.895, z))
        )
    return blend(blend(trunk, "Nape", ease(1.421, 1.552, z)), "Helmet", ease(1.521, 1.606, z))


def bind():
    from _shared.skinning import Figure
    from mathutils import Vector
    from rig import DIGITS, SIDES, WRIST, fingers, mirror, skeleton

    actor = Figure("Rescue")
    actor.eva = False
    skeleton(actor)
    for s, side in SIDES:

        def move(name, p, s=s, side=side):
            key = name + side
            actor.joint(key, mirror(p, s), actor.joints[key][1])

        move("Arm", (0.195, 0, 1.477))
        for name in ("Elbow", "Forearm", "ElbowFold"):
            move(name, (0.501, 0, 1.477))
        move("Wrist", (0.773, 0, 1.477))

        def fingertip(p):
            x, y, z = p - WRIST
            return Vector((0.773 - z, y, 1.477 + x))

        move("Palm", fingertip(WRIST + Vector((-0.033, 0, -0.092))))
        for i, digit in enumerate(DIGITS):
            for j, point in enumerate(fingers(i)[:3]):
                move(digit + str(j + 1), fingertip(point))
        for name in ("Knee", "Kneecap"):
            move(name, (0.076, 0.012, 0.509))
        move("Ankle", (0.057, -0.012, 0.069))
        move("Foot", (0.061, 0.102, 0))
    return actor.build()


def repair_bridges(bm, scale):
    import bmesh

    broken = [e for e in bm.edges if e.calc_length() * scale > 0.22]
    if not broken:
        return
    links = {f for e in broken for f in e.link_faces}
    rim = {e for f in links for e in f.edges if e not in broken}
    bmesh.ops.delete(bm, geom=list(links), context="FACES")
    border = [e for e in rim if e.is_valid and e.is_boundary]
    gap = set(border)
    for _ in range(10):
        gap.update(
            {
                edge
                for rim_edge in list(gap)
                for vertex in rim_edge.verts
                for edge in vertex.link_edges
                if edge.is_boundary
            }
        )
    patch = bmesh.ops.holes_fill(bm, edges=list(gap), sides=12)["faces"]
    uv = bm.loops.layers.uv.active
    if uv:
        for face in patch:
            for loop in face.loops:
                src = next((x for x in loop.vert.link_loops if x.face not in patch), None)
                if src is not None:
                    loop[uv].uv = src[uv].uv
    if any(e.is_valid and e.is_boundary for e in border):
        raise ValueError("Unresolved scan edge")
    print("Repaired", len(broken), "cross-limb edges")


def build(source):
    import bmesh
    import bpy
    from _shared.export import export_draco_glb
    from _shared.skinning import skin
    from fit_surface import fit_surface
    from mathutils import Vector

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source))
    body = next(o for o in bpy.context.scene.objects if o.type == "MESH")
    old = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    scale = 1.8 / body.dimensions.z
    mesh = body.data
    model = "Pilot"
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.000005)
    repair_bridges(bm, scale)
    bm.to_mesh(mesh)
    bm.free()
    if mesh.has_custom_normals:
        bpy.context.view_layer.objects.active = body
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    weights = []
    for v in mesh.vertices:
        x, y, z = v.co * scale
        p = body_frame(Vector((-x, -y, z)))
        raw = {body.vertex_groups[g.group].name: g.weight for g in v.groups}
        v.co = p
        weights.append(skin(influence(p, raw)))
    weights = fit_surface(mesh, weights)
    for f in mesh.polygons:
        f.use_smooth = True
    body.modifiers.clear()
    body.vertex_groups.clear()
    body.parent = None
    bpy.data.objects.remove(old, do_unlink=True)
    frame = bind()
    body.name = mesh.name = "Streamline"
    body.parent = frame
    groups = {b.name: body.vertex_groups.new(name=b.name) for b in frame.data.bones}
    for i, w in enumerate(weights):
        for name, weight in w:
            groups[name].add([i], weight, "REPLACE")
    skin_mod = body.modifiers.new(name="Field rig", type="ARMATURE")
    skin_mod.object = frame
    surface = body.data.materials[0]
    surface.name = model
    shader = surface.node_tree.nodes.get("Principled BSDF")
    if shader:
        shader.inputs["Roughness"].default_value = 0.57
        shader.inputs["Metallic"].default_value = 0.015
    mesh.update()
    bpy.context.view_layer.update()
    bpy.context.preferences.filepaths.save_version = 0
    bpy.context.preferences.filepaths.file_preview_type = "NONE"
    bpy.ops.wm.save_as_mainfile(
        filepath=str(source.parent.parent / (model + ".blend")), compress=True
    )
    output = source.parent / "rescue.glb"
    export_draco_glb(
        str(output),
        export_image_format="JPEG",
        compression_level=7,
        position_quantization=15,
        texcoord_quantization=15,
    )
    print(model, len(mesh.vertices), len(mesh.polygons), body.dimensions, output.stat().st_size)


if __name__ == "__main__":
    work = Path(sys.argv[sys.argv.index("--") + 1])
    build(work / "Pilot-rig.glb")
