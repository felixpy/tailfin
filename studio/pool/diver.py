"""Streamline suit on Blender Studio's Human Base Meshes 1.4.1 (CC0 1.0)."""

import sys
from collections import defaultdict
from hashlib import sha256
from math import cos, pi, sin
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent), str(HERE.parent / "crew")]


def athlete():
    import bpy
    from _shared.skinning import Figure, X, Y, blend, color, ease, sweep
    from mathutils import Vector
    from retarget import DIGEST, SOURCE, average, projectors
    from rig import HIP, SIDES, WRIST, mirror, skeleton

    if sha256(SOURCE.read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Expected Blender Studio Human Base Meshes 1.4.1")
    with bpy.data.libraries.load(str(SOURCE), link=False) as (_, data):
        data.objects = ["GEO-body_male_realistic"]
    model = data.objects[0]
    mesh = model.data
    source = [Vector((abs(v.co.x), -v.co.y, v.co.z)) for v in mesh.vertices]
    signs = [1 if v.co.x > 0 else -1 for v in mesh.vertices]
    labels = mesh.attributes[".sculpt_face_set"].data
    tags = defaultdict(set)
    edges = defaultdict(set)
    faces = []
    for face in mesh.polygons:
        ring = tuple(reversed(face.vertices[:]))
        faces.append(ring)
        for j, i in enumerate(ring):
            tags[i].add(labels[face.index].value)
            edges[i].update((ring[j - 1], ring[(j + 1) % len(ring)]))
    bpy.data.objects.remove(model, do_unlink=True)
    bpy.data.meshes.remove(mesh)

    actor = Figure("Diver")
    actor.eva = False
    skeleton(actor)
    shoulder = Vector((0.168, 0.025, 1.498))
    elbow = Vector((0.131, 0.049, 1.786))
    wrist = Vector((0.034, 0.07, 2.055))
    knee = Vector((0.076, 0.012, 0.509))
    ankle = Vector((0.057, -0.012, 0.069))
    for sign, side in SIDES:
        for name, pivot in (
            ("Arm", shoulder),
            ("Elbow", elbow),
            ("ElbowFold", elbow),
            ("Forearm", elbow),
            ("Wrist", wrist),
            ("Knee", knee),
            ("Kneecap", knee),
            ("Ankle", ankle),
        ):
            key = name + side
            actor.joint(key, mirror(pivot, sign), actor.joints[key][1])
    for name in list(actor.joints):
        if name.startswith(("Palm", "Foot", "Little", "Ring", "Middle", "Index", "Thumb")):
            del actor.joints[name]

    def segment(start, end, a, b, scale, rotation=0):
        axis = Vector(end) - Vector(start)
        old = axis.normalized()
        new = (b - a).normalized()
        u = (X - old * old.x).normalized()
        v = (X - new * new.x).normalized()

        def mapped(p):
            rel = p - Vector(start)
            t = rel.dot(old) / axis.length
            twist = rotation * (1 - ease(0, 1, t)) if a == elbow else rotation
            cross = v * cos(twist) + new.cross(v) * sin(twist)
            return (
                a.lerp(b, t)
                + (rel.dot(u) * cross + rel.dot(old.cross(u)) * new.cross(cross)) * scale
            )

        return mapped

    sh = (0.175, -0.001, 1.323)
    el = (0.294, 0, 1.091)
    wr = (0.376, 0.063, 0.882)
    kn = (0.139, -0.017, 0.448)
    heel = (0.172, -0.059, 0.064)
    arm = segment(sh, el, shoulder, elbow, 1.01, pi)
    fore = segment(el, wr, elbow, wrist, 1.025, pi)
    grip = projectors(False)
    thigh = segment((0.092, 0.002, 0.862), kn, HIP, knee, 1.04)
    calf = segment(kn, heel, knee, ankle, 1.065)

    def fit(p, tag, side):
        x, y, z = p

        def joint(name):
            return name + side

        if tag in (20, 21):
            return arm(p), blend(joint("Arm"), joint("ElbowFold"), ease(1.164, 1.09, z))
        if tag in (11, 12):
            q = fore(p)
            w = blend(joint("ElbowFold"), joint("Elbow"), ease(1.09, 1.025, z))
            return q, blend(w, joint("Wrist"), ease(0.929, 0.858, z))
        if tag in (9, 10) or tag >= 64:
            finger = "hand"
            if tag >= 64:
                digit = (tag - 64) // 4 % 5
                if tag >= 84:
                    digit = 4 - digit
                finger = (digit, min((tag - 64) % 4, 2))
            local = grip[finger](p) - WRIST
            offset = 0.031 - 0.019 * ease(0, 0.102, -local.z)
            q = Vector((offset + local.x * 0.86, 0.07 - local.y * 0.93, 2.055 - local.z))
            if 80 <= tag <= 87:
                q.x = max(0.006, q.x)
                q.y += 0.013
            q.x = max(0.00006, q.x)
            return q, joint("Wrist")
        if tag in (23, 24):
            q = thigh(p)
            w = blend("Pelvis", joint("Hip"), ease(0.864, 0.735, z))
            return q, blend(w, joint("Kneecap"), ease(0.532, 0.448, z))
        if tag in (15, 16):
            q = calf(p)
            w = blend(joint("Kneecap"), joint("Knee"), ease(0.448, 0.392, z))
            return q, blend(w, joint("Ankle"), ease(0.137, 0.052, z))
        if tag in (13, 14) or tag >= 25:
            u, v = x - heel[0], y - heel[1]
            return ankle + Vector(
                (0.942 * u - 0.335 * v, 0.335 * u + 0.942 * v, z - 0.064)
            ) * 1.055, joint("Ankle")
        lift = ease(0.071, 0.186, x) * ease(1.203, 1.366, z)
        q = Vector((1.054 * x - 0.013 * lift, 1.047 * y, 0.955 + 1.05 * (z - 0.862) + 0.05 * lift))
        core = blend("Pelvis", "Spine", ease(1, 1.14, q.z))
        core = blend(core, "Chest", ease(1.18, 1.344, q.z))
        core = blend(core, joint("Clavicle"), lift)
        core = blend(core, "Nape", ease(1.435, 1.533, q.z))
        return q, blend(core, "Helmet", ease(1.532, 1.598, q.z))

    points = []
    weights = []
    for i, p in enumerate(source):
        sign = signs[i]
        side = "R" if sign > 0 else "L"
        fitments = [fit(p, t, side) for t in sorted(tags[i])]
        q = sum((q for q, _ in fitments), Vector()) / len(fitments)
        points.append(mirror(q, sign))
        weights.append(average([w for _, w in fitments]))

    def strength(i):
        p = source[i]
        if p.x > 0.335 and p.z > 0.707:
            return 0.16
        if p.z > 1.417 or p.z < 0.08:
            return 0.06
        return 0.33 + 0.54 * ease(1.16, 1.3, p.z)

    factors = [strength(i) for i in range(len(points))]
    for k in range(17):
        points = [
            p.lerp(
                sum((points[j] for j in edges[i]), Vector()) / len(edges[i]),
                factors[i]
                if k < 7
                else 0.8 * ease(1.198, 1.274, source[i].z) * ease(1.442, 1.383, source[i].z),
            )
            for i, p in enumerate(points)
        ]
        if k < 2:
            weights = [
                blend(w, average([weights[j] for j in edges[i]]), 0.37)
                for i, w in enumerate(weights)
            ]
    for i, p in enumerate(points):
        x, y, z = source[i]
        if x > 0.083 and 1.17 < z < 1.41:
            m = ease(0.08, 0.153, x) * ease(1.17, 1.266, z) * ease(1.41, 1.365, z)
            p.x += signs[i] * 0.012 * m
            p.z += 0.016 * m
    floor = min(p.z for p in points)
    suit = actor.surface("Streamline", 0.51)
    for i, (p, w) in enumerate(zip(points, weights, strict=True)):
        p.z -= floor * (1 - ease(0.04, 0.15, p.z))
        x, y, z = source[i]
        if tags[i].intersection((9, 10, 11, 12, 20, 21)) or max(tags[i]) >= 64:
            seam = abs(p.x) - (
                0.168 - 0.032 * ease(1.46, 1.79, p.z) - 0.087 * ease(1.79, 2.05, p.z)
            )
            region = (p.z - 2.029) / 0.235
        else:
            seam = abs(p.x) - (
                0.092
                + 0.031 * ease(0.12, 0.51, p.z)
                + 0.021 * ease(0.53, 0.84, p.z)
                + 0.017 * sin((p.z - 0.97) * 6)
            )
            if z < 0.32:
                region = (0.113 - p.z) / 0.265
            else:
                collar = 1.506 - 0.011 * ease(0.02, 0.126, p.y)
                brim = 1.677 + 0.48 * p.y - 0.022 * ease(0.04, 0.086, x)
                region = (p.z - collar) / (brim - collar)
                if x > 0.092 and z < 1.41:
                    region = min(region, -0.18)
        if region >= 1:
            tone = color("224665")
        elif region > 0:
            tone = color("914f40") if 7 in tags[i] and y > 0.135 else color("b47857")
        else:
            tone = color("33526a" if seam > 0 else "192a3b")
        suit.vert(p, tone, w, (0.5 + seam * 2, max(0, min(1, 0.7 - 0.4 * region))))
    suit.faces.extend(faces)

    rim = actor.surface("Seal", 0.43)
    glass = actor.surface("Swim goggles", 0.18, 0.65)
    dark = color("0e1d28")
    for sign, _ in SIDES:
        center = Vector((sign * 0.035, 0.137, 1.699))

        def cover(axial, around, sign=sign, center=center):
            a = around * 2 * pi
            x = sign * 0.032 * cos(a) * axial
            q = Vector((x, 0.012 - 0.014 * axial**2 - 0.26 * sign * x, 0.020 * sin(a) * axial))
            return center + q, color("367f9a"), "Helmet"

        pole = glass.vert(*cover(0, 0))
        for i in range(1, 7):
            first = len(glass.points)
            for j in range(32):
                glass.vert(*cover(i / 6, j / 32))
            for j in range(32):
                a, b = first + j, first + (j + 1) % 32
                face = (pole, b, a) if i == 1 else (a - 32, b - 32, b, a)
                glass.faces.append(face if sign > 0 else face[::-1])
        edge = [cover(1, j / 44)[0] for j in range(45)]
        sweep(rim, edge, [0.0048] * len(edge), dark, "Helmet", steps=44, ref=Y)
        strap = [
            (0.065, 0.124, 1.696),
            (0.081, 0.076, 1.699),
            (0.087, 0.035, 1.702),
            (0.082, -0.006, 1.708),
            (0.055, -0.04, 1.717),
            (0, -0.053, 1.724),
        ]
        sweep(
            rim,
            [mirror(p, sign) for p in strap],
            [0.0034] * len(strap),
            dark,
            "Helmet",
            ratio=2.2,
            steps=40,
        )
    sweep(
        rim,
        [(-0.009, 0.143, 1.704), (0, 0.15, 1.707), (0.009, 0.143, 1.704)],
        [0.003] * 3,
        dark,
        "Helmet",
    )
    return actor.build()


def build(renders):
    import bpy
    from _shared.export import export_draco_glb
    from _shared.transfer import bake_transfer

    bpy.ops.wm.read_factory_settings(use_empty=True)
    rig = athlete()
    rig["source"] = "Blender Studio Human Base Meshes 1.4.1 | CC0 1.0"
    parts = [o for o in bpy.data.objects if o.type == "MESH"]
    body = bpy.data.objects["Streamline"]
    bpy.context.view_layer.objects.active = body
    smooth = body.modifiers.new("Cut", "SUBSURF")
    smooth.levels = 1
    smooth.uv_smooth = "NONE"
    bpy.ops.object.modifier_move_to_index(modifier=smooth.name, index=0)
    bpy.ops.object.modifier_apply(modifier=smooth.name)
    bottom = min(v.co.z for v in body.data.vertices)
    for vertex in body.data.vertices:
        if vertex.co.z < 0.04:
            vertex.co.z -= bottom
    bpy.context.view_layer.update()
    bake_transfer(parts, radius=0.112, samples=40)
    output = HERE.parents[1] / "public/assets/plugins/pool/diver.glb"
    export_draco_glb(
        str(output),
        export_apply=False,
        position_quantization=16,
        texcoord_quantization=14,
        compression_level=7,
        export_extras=True,
    )
    print("Diver", output.stat().st_size, "bytes")
    if renders:
        from _shared.contact_sheet import render_sheet

        for part in parts:
            tree = part.data.materials[0].node_tree
            vertex = tree.nodes.new("ShaderNodeVertexColor")
            tree.links.new(
                vertex.outputs["Color"], tree.nodes.get("Principled BSDF").inputs["Base Color"]
            )
        render_sheet(
            renders,
            [
                ("diver", (0.88, 4.3, 1.4), (0, 0, 1.12), 4.21),
                ("crown", (0.51, 2.4, 1.75), (0, 0, 1.67), 1.31),
                ("profile", (3, 0.2, 1.25), (0, 0, 1.1), 4.21),
            ],
            [],
        )


if __name__ == "__main__":
    from _shared.blender import build_args

    build(build_args(__file__).renders)
