"""Bake the three depth planes used by corona-staterooms.ts.

blender -b --factory-startup -P studio/skypark/corona-rooms.py
Requires ImageMagick on PATH. Non-rendered planes still cast shadows and
participate in mirror reflections and indirect light.
"""

import subprocess
from math import cos, pi, sin, tau
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parent.parent / "src/plugins/builtin/skypark/corona-rooms.webp"
W, H = 4.56, 3.8
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
rng = Random(5042)
planes = {}
cx = 0.0
depth = 0


def attach(name, data, pos):
    o = bpy.data.objects.new(name, data)
    scene.collection.objects.link(o)
    o.location = (cx + pos[0], *pos[1:])
    return o


def finish(name, colour, rough=0.6, metal=0, light=0, grain=None):
    m = bpy.data.materials.new(name)
    if not m.use_nodes:
        m.use_nodes = True
    bs = m.node_tree.nodes["Principled BSDF"]
    bs.inputs["Base Color"].default_value = (*colour, 1)
    bs.inputs["Metallic"].default_value = metal
    bs.inputs["Roughness"].default_value = rough
    if light:
        bs.inputs["Emission Color"].default_value = (*colour, 1)
        bs.inputs["Emission Strength"].default_value = light
    if grain:
        graph = m.node_tree
        st = graph.nodes.new("ShaderNodeTexCoord")
        warp = graph.nodes.new("ShaderNodeVectorMath")
        warp.operation = "MULTIPLY"
        warp.inputs[1].default_value = grain
        graph.links.new(st.outputs["Object"], warp.inputs[0])
        n = graph.nodes.new("ShaderNodeTexNoise")
        graph.links.new(warp.outputs[0], n.inputs[0])
        n.inputs["Scale"].default_value = 1.8
        n.inputs["Detail"].default_value = 3.5
        t = graph.nodes.new("ShaderNodeValToRGB")
        graph.links.new(n.outputs[0], t.inputs[0])
        for vertex, v, s in zip(t.color_ramp.elements, (0.28, 0.705), (0.695, 1.183), strict=True):
            vertex.position = v
            vertex.color = (*[c * s for c in colour], 1)
        graph.links.new(t.outputs[0], bs.inputs["Base Color"])
    return m


oak = finish("Waxed oak", (0.27, 0.104, 0.043), grain=(26, 8, 0.65))
ash = finish("Ash", (0.51, 0.245, 0.096), grain=(24, 6, 0.76))
brass = finish("Bronze", (0.78, 0.443, 0.165), 0.27, 0.79)
gold = finish("Pale brass", (0.87, 0.651, 0.334), 0.32, 0.74)
mirror = finish("Smoke", (0.654, 0.71, 0.773), 0.069, 1)
night = finish("Ink", (0.023, 0.037, 0.049), 0.358)
jade = finish("Glaze", (0.093, 0.315, 0.297), 0.186)
teal = finish("Velvet", (0.036, 0.146, 0.143), 0.756, grain=(15, 28, 23))
ocean = finish("Ocean", (0.07, 0.151, 0.294), grain=(12, 24, 17))
clay = finish("Sienna", (0.499, 0.136, 0.035), grain=(12, 14, 17))
parchment = finish("Stone", (0.791, 0.704, 0.58), grain=(3, 3, 3))
flax = finish("Buff", (0.559, 0.403, 0.243), grain=(21, 15, 11))
linen = finish("Linen", (0.9, 0.825, 0.678), grain=(14, 24, 18))
ceramic = finish("Porcelain", (0.812, 0.795, 0.716), 0.224)
cream = finish("Parchment", (1, 0.677, 0.369), 0.56, 0, 0.854)
silk = finish("Warm frosted glass", (1, 0.565, 0.237), 0.298, 0, 3.8)


def pleated_silk():
    m = finish("Pleated silk", (0.82, 0.557, 0.293), 0.773, 0, 1.07, (41, 35, 0.067))
    g = m.node_tree
    lamp = g.nodes["Principled BSDF"]
    split = g.nodes.new("ShaderNodeSeparateXYZ")
    st = g.nodes.new("ShaderNodeTexCoord")
    g.links.new(st.outputs["Generated"], split.inputs[0])
    ramp = g.nodes.new("ShaderNodeValToRGB")
    values = ramp.color_ramp.elements
    values[0].color = (0.36, 0.153, 0.043, 1)
    values[1].color = (0.307, 0.106, 0.033, 1)
    values.new(0.526).color = (1.967, 1.311, 0.584, 1)
    g.links.new(split.outputs["Z"], ramp.inputs[0])
    g.links.new(ramp.outputs["Color"], lamp.inputs["Emission Color"])
    weight = g.nodes.new("ShaderNodeLayerWeight")
    falloff = g.nodes.new("ShaderNodeMath")
    falloff.operation = "SUBTRACT"
    falloff.inputs[0].default_value = 1.141
    g.links.new(weight.outputs["Facing"], falloff.inputs[1])
    g.links.new(falloff.outputs[0], lamp.inputs["Emission Strength"])
    return m


cloth = pleated_silk()


def prop(mat, pos, verts, faces, radius=0, yaw=0):
    m = bpy.data.meshes.new(mat.name)
    m.from_pydata(verts, [], faces)
    m.materials.append(mat)
    obj = attach(mat.name, m, pos)
    obj.rotation_euler.z = yaw
    planes[obj] = depth
    if radius:
        b = obj.modifiers.new("Rolled edge", "BEVEL")
        b.width = radius
        b.segments = 4
        h = obj.modifiers.new("Face normals", "WEIGHTED_NORMAL")
        h.keep_sharp = True
    return obj


def box(mat, x, y, z, w, d, h, radius=0.005, yaw=0):
    coords = [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
    verts = [(u, v, a * h / 2) for a in (-1, 1) for u, v in coords]
    faces = [(3, 2, 1, 0), (4, 5, 6, 7)]
    for i in range(4):
        j = (i + 1) % 4
        faces.append((i, j, j + 4, i + 4))
    return prop(mat, (x, y, z), verts, faces, min(radius, min(w, d, h) * 0.48), yaw)


def turned(mat, x, y, z, profile, horizontal=False, n=48):
    angles = [(cos(tau * k / n), sin(tau * k / n)) for k in range(n)]
    verts = [(a * r, b * r, h) for r, h in profile for a, b in angles]
    faces = []
    for i in range(len(profile) - 1):
        for k in range(n):
            u = i * n + k
            v = i * n + (k + 1) % n
            faces.append((u, v, v + n, u + n))
    top = n * (len(profile) - 1)
    faces.extend([tuple(reversed(range(n))), tuple(range(top, top + n))])
    obj = prop(mat, (x, y, z), verts, faces)
    for f in obj.data.polygons[:-2]:
        f.use_smooth = True
    if horizontal:
        obj.rotation_euler.x = pi / 2


def ring(mat, x, y, z, r, h, flat=False):
    turned(mat, x, y, z, [(r, 0), (r, h)], flat, 48 if r > 0.05 else 16)


def glow(x, y, z, watts, area, target=None, colour=(1, 0.583, 0.31)):
    source = bpy.data.lights.new("Softbox", "AREA" if target else "POINT")
    source.color = colour
    source.energy = watts
    if target:
        source.shape = "RECTANGLE"
        source.size, source.size_y = area
        o = attach("Softbox", source, (x, y, z))
        o.rotation_euler = (Vector(target) - Vector((x, y, z))).to_track_quat("-Z", "Y").to_euler()
    else:
        source.shadow_soft_size = area
        attach("Filament", source, (x, y, z))


def vessel(mat, x, y, z, h, s):
    silhouette = [
        (0.61, 0),
        (0.86, 0.054),
        (1, 0.24),
        (0.93, 0.53),
        (0.76, 0.68),
        (0.46, 0.789),
        (0.39, 0.86),
        (0.46, 1),
    ]
    turned(mat, x, y, z, [(a * s, b * h) for a, b in silhouette])
    ring(brass, x, y, z + h - 0.016, s * 0.47, 0.017)
    ring(night, x, y, z + h, s * 0.354, 0.002)


def shade(x, y, z):
    ring(brass, x, y, z, 0.143, 0.036)
    ring(night, x, y, z + 0.036, 0.114, 0.015)
    ring(brass, x, y, z + 0.049, 0.021, 0.52)
    vessel(jade, x, y, z + 0.058, 0.287, 0.134)
    turned(cloth, x, y, z, [(0.237, 0.442), (0.225, 0.476), (0.167, 0.778)])
    ring(brass, x, y, z + 0.439, 0.24, 0.017)
    ring(brass, x, y, z + 0.772, 0.172, 0.012)
    ring(silk, x, y, z + 0.423, 0.191, 0.016)
    glow(x, y, z + 0.386, 17, 0.151)
    glow(x, y, z + 0.817, 18, 0.154)


def pendant(x, y, z, r, cone):
    ring(night, x, y, z, 0.009, H - z)
    ring(brass, x, y, H - 0.069, 0.092, 0.073)
    ring(brass, x, y, z, 0.043, 0.348)
    ring(gold, x, y, z, 0.075, 0.082)
    if cone:
        turned(brass, x, y, z, [(r * 1.12, -0.173), (r, -0.118), (0.065, 0.018)])
        ring(silk, x, y, z - 0.188, r, 0.026)
        glow(x, y, z - 0.235, 16, r)
    else:
        turned(
            cream,
            x,
            y,
            z,
            [
                (0.038, -r * 2),
                (r * 0.58, -r * 1.82),
                (r, -r * 1.42),
                (r * 1.043, -r * 0.97),
                (r * 0.93, -r * 0.63),
                (r * 0.311, 0.015),
            ],
        )
        for k in (0.674, 1.19):
            ring(gold, x, y, z - k * r, 1.051 * r, 0.015)
        ring(silk, x, y, z - 2 * r, 0.048, 0.029)
        glow(x, y, z - r * 2.27, 12, r)


def shelves(x, w):
    y = 3.188
    for s in (-1, 1):
        box(oak, x + s * w / 2, y, 1.781, 0.071, 0.46, 2.875)
    for row in range(6):
        z = 0.74 + row * 0.489
        box(oak, x, y, z, w, 0.401, 0.049)
        box(brass, x, y - 0.202, z, w, 0.015, 0.012)
        if row:
            glow(x, y, z - 0.052, w * 3, (w * 0.85, 0.05), (x, 3.337, z - 0.383))
        if row == 5:
            break
        a = x - w / 2 + 0.057
        if row % 2:
            vessel(jade if row == 3 else ceramic, a + 0.222, y, z + 0.025, 0.351, 0.119)
            a += 0.448
        else:
            vessel(brass, x + w / 2 - 0.241, y, z + 0.025, 0.27, 0.132)
        end = x + w / 2 - (0.081 if row % 2 else 0.537)
        while a < end - 0.08:
            b = rng.uniform(0.039, 0.083)
            h = rng.uniform(0.225, 0.385)
            mat = rng.choice((clay, teal, night, flax, linen, ash, ocean))
            offset = rng.uniform(-0.03, 0.053)
            box(mat, a + b / 2, y + offset, z + 0.025 + h / 2, b, 0.246, h, 0.012)
            if rng.random() < 0.727:
                box(gold, a + b / 2, y + offset - 0.124, z + h * 0.8, b - 0.014, 0.005, 0.012)
            a += b + 0.004


def map_print(x, w, z, h):
    box(oak, x, 3.337, z, w, 0.107, h)
    box(gold, x, 3.275, z, w - 0.033, 0.026, h - 0.033)
    box(linen, x, 3.252, z, w - 0.072, 0.024, h - 0.072)
    box(ocean, x, 3.232, z, w - 0.223, 0.015, h - 0.223)
    ring(gold, x + 0.121 * w, 3.21, z + h * 0.125, 0.135 * h, 0.013, True)
    for k, material in enumerate((flax, ash, teal, night)):
        coords = []
        for i in range(65):
            t = i / 64
            ridge = (
                sin(t * 11.44 + k * 9.365) * 0.063
                + cos(t * 20 + k * 43.2) * 0.039
                + rng.random() * 0.013
            )
            v = (0.041 - k * 0.101 + ridge) * h
            coords.append(((w - 0.221) * (t - 0.5), 0, max(v, -h / 2 + 0.114)))
        seq = [
            (-(w - 0.221) / 2, 0, -h / 2 + 0.111),
            ((w - 0.221) / 2, 0, -h / 2 + 0.111),
            *reversed(coords),
        ]
        prop(material, (x, 3.207 - k * 0.003, z), seq, [tuple(range(len(seq)))])


def cushion(mat, x, y, z, w, h, d, roll, yaw):
    count = 34
    verts, faces = [], []
    bias = rng.uniform(0, 5)
    for side in (-1, 1):
        for j in range(count + 1):
            v = j * 2 / count - 1
            for i in range(count + 1):
                u = i * 2 / count - 1
                fall = max(0, (1 - v * v) * (1 - u * u)) ** 0.384
                hem = min(1 - abs(u), 1 - abs(v))
                fold = sin((u + v) * 31 + bias) * sin((u - v) * 11 + 0.67 * bias)
                bulge = (0.465 + fold * 0.184 / (1 + hem * 14) + 0.079 * v) * fall
                px = u * w * 0.5 * (0.938 + 0.082 * v * v)
                pz = h * v * 0.5 * (0.916 + 0.086 * u * u) + u * 0.015
                py = side * d * (0.011 + bulge)
                verts.append((px, py, pz))
                if j and i:
                    a = len(verts) - 1
                    face = (a - count - 2, a - count - 1, a, a - 1)
                    faces.append(face if side < 0 else tuple(reversed(face)))
    n = count + 1
    for k in range(count):
        for a, b in (
            (k + 1, k),
            (n * (k + 2) - 1, n * (k + 1) - 1),
            (n * k, n * (k + 1)),
            (n * n - k - 2, n * n - k - 1),
        ):
            faces.append((a, b, b + n * n, a + n * n))
    o = prop(mat, (x, y, z), verts, faces, yaw=yaw)
    o.rotation_euler.y = roll
    o.rotation_euler.x = -0.24
    for f in o.data.polygons:
        f.use_smooth = True


def dresser(x, y, w, n):
    box(night, x, y, 0.086, w - 0.12, 0.545, 0.172)
    box(oak, x, y, 0.456, w, 0.654, 0.624, 0.022)
    box(brass, x, y, 0.775, w + 0.055, 0.7, 0.03, 0.012)
    box(parchment, x, y, 0.81, w + 0.069, 0.717, 0.056, 0.019)
    for k in range(n):
        x0 = x + (k + 0.5 - n * 0.5) * w / n
        box(ash, x0, y - 0.342, 0.449, w / n - 0.024, 0.045, 0.557, 0.012)
        box(gold, x0, y - 0.379, 0.578, 0.143, 0.057, 0.027)


def chair(x, y, fabric, yaw):
    def part(mat, u, v, z, w, d, h, r):
        return box(
            mat,
            x + u * cos(yaw) - v * sin(yaw),
            y + u * sin(yaw) + v * cos(yaw),
            z,
            w,
            d,
            h,
            r,
            yaw,
        )

    for u in (-0.327, 0.327):
        for v in (-0.29, 0.29):
            part(oak, u, v, 0.228, 0.059, 0.059, 0.455, 0.009)
        part(brass, u, 0, 0.168, 0.025, 0.576, 0.031, 0.009)
        part(fabric, u, 0, 0.572, 0.128, 0.708, 0.298, 0.061)
    part(fabric, 0, 0, 0.414, 0.72, 0.766, 0.169, 0.079)
    part(fabric, 0, 0.306, 0.713, 0.75, 0.189, 0.657, 0.093).rotation_euler.x = -0.16
    part(gold, 0, 0, 0.328, 0.69, 0.704, 0.025, 0.009)


def coffee(x, y, h):
    ring(brass, x, y, 0, 0.291, 0.04)
    ring(oak, x, y, 0.04, 0.113, h - 0.08)
    ring(gold, x, y, h - 0.046, 0.493, 0.029)
    ring(parchment, x, y, h - 0.017, 0.488, 0.034)
    vessel(jade, x - 0.093, y, h + 0.017, 0.307, 0.106)
    box(ocean, x + 0.176, y - 0.021, h + 0.054, 0.224, 0.294, 0.074, 0.01, 0.1)
    box(linen, x + 0.195, y - 0.034, h + 0.112, 0.192, 0.255, 0.042, 0.008, -0.183)


def stage(index):
    global cx, depth
    cx = (index - 2.5) * W
    depth = 0
    sleeping = index in (2, 4)
    study = index == 1
    mat = [parchment, oak, teal, ash, linen, night][index]
    box(mat, 0, 3.487, H * 0.5, W + 0.001, 0.172, H + 0.14)
    box(oak, 0, 3.35, 0.114, W, 0.11, 0.23)
    box(ash, 0, 3.348, H - 0.32, W, 0.136, 0.21)
    box(oak, 0, 3.11, H - 0.15, W, 0.762, 0.319, 0.032)
    box(silk, 0, 3.089, H - 0.329, W - 0.039, 0.061, 0.04, 0.011)
    box(parchment, 0, 1.76, H + 0.056, W, 3.535, 0.117)
    box(oak, 0, 1.74, -0.067, W, 3.47, 0.134)
    for side in (-1, 1):
        box(ash, side * W / 2, 1.7, H / 2, 0.09, 3.54, H)
        for k in range(9 if index != 3 else 14):
            box(
                oak if index % 2 else ash,
                side * (2.199 - k * 0.074),
                3.357,
                1.705,
                0.048,
                0.064,
                3.447,
                0.012,
            )
        box(gold, side * 2.221, 3.131, 1.74, 0.032, 0.047, 3.46)
    glow(0, 2.977, H - 0.351, 48, (W - 0.34, 0.103), (0, 3.34, 2.78))
    glow(-0.78, 0.13, 2.57, 54, (3.94, 2.54), (0, 3, 1.41), (0.692, 0.81, 1))
    glow(1.03, 1.69, 3.63, 19, (1.632, 0.71), (0.36, 3.32, 1.36))
    if study:
        shelves(0.61, 2.762)
        box(ash, -1.385, 3.297, 2.188, 0.933, 0.123, 1.413)
        box(teal, -1.385, 3.212, 2.188, 0.881, 0.054, 1.352)
        for j in range(3):
            ring(gold, -1.388, 3.206, 2.571 - j * 0.389, 0.169, 0.039, True)
            if j != 1:
                ring(teal, -1.388 + (1 - j) * 0.097, 3.177, 2.571 - j * 0.389, 0.156, 0.027, True)
    elif index == 3:
        ring(gold, 0, 3.394, 1.979, 0.897, 0.213, True)
        ring(night, 0, 3.182, 1.979, 0.863, 0.054, True)
        ring(mirror, 0, 3.132, 1.979, 0.832, 0.054, True)
        depth = -1
        box(ocean, 0, -0.67, 1.67, 4.05, 0.04, 3.211, 0, -0.184)
        for i in range(8):
            box(ash, i * 0.118 - 0.063, -0.21, 1.66, 0.074, 0.042, 3.08, 0.007)
        box(silk, -0.38, -0.221, 2.55, 1.68, 0.04, 0.055)
        box(gold, -0.711, -0.214, 1.66, 0.034, 0.041, 3.07)
        depth = 0
    elif index == 5:
        for k in (-1, 0, 1):
            x = k * 0.959
            box(ash, x, 3.337, 2.161, 0.899, 0.094, 1.552)
            box(night, x, 3.283, 2.161, 0.827, 0.045, 1.48)
            for i in range(16):
                u = i * 0.049 - 0.361
                h = 0.93 + 0.28 * sin(3.44 * (x + u))
                box(
                    gold if i % 3 == 0 else jade,
                    x + u,
                    3.232,
                    2.168 + 0.091 * cos((x + u) * 7),
                    0.038,
                    0.076,
                    h,
                    0.008,
                )
    elif index == 4:
        ring(gold, -0.624, 3.398, 2.45, 0.633, 0.085, True)
        ring(ocean, -0.624, 3.322, 2.45, 0.601, 0.057, True)
        ring(gold, -0.573, 3.273, 2.484, 0.244, 0.04, True)
        for k in range(36):
            angle = k * tau / 36
            ray = box(
                brass if k % 2 else gold,
                -0.624 + 0.437 * sin(angle),
                3.248,
                2.45 + 0.437 * cos(angle),
                0.029,
                0.054,
                0.202 + 0.068 * sin(angle * 3),
                0.011,
            )
            ray.rotation_euler.y = angle
        for i in range(11):
            box(
                teal,
                0.451 + i * 0.099,
                3.338,
                2.241,
                0.046,
                0.097,
                1.85 - abs(i - 4) * 0.101,
                0.018,
            )
    elif index == 0:
        map_print(0, 2.817, 2.183, 1.263)
    else:
        for j in (-1, 1):
            x = 0.624 * j
            box(brass, x, 3.323, 2.518, 1.172, 0.123, 1.134)
            box(parchment, x, 3.226, 2.518, 1.123, 0.081, 1.073)
            for k in range(42):
                u = (k - 20.5) / 42
                angle = sin((u + x) * 5.22)
                v = 0.177 * angle - 0.022 * cos(11 * u)
                h = 0.472 + 0.143 * cos((u + x) * 10 + 0.2)
                box(teal if k % 5 else gold, x + u, 3.173, 2.518 + v, 0.019, 0.032, h, 0.007)
    if sleeping:
        box(oak, 0, 3.104, 1.045, 2.82, 0.203, 1.659, 0.091)
        for i in range(10):
            box(
                flax if index == 2 else teal,
                (i - 4.5) * 0.269,
                2.956,
                1.056,
                0.268,
                0.151,
                1.506,
                0.067,
            )
    depth = 1
    if sleeping:
        for side in (-1, 1):
            dresser(side * 1.754, 2.932, 0.737, 1)
        box(oak, 0, 2.154, 0.282, 2.51, 1.664, 0.343, 0.07)
        box(linen, 0, 2.147, 0.537, 2.565, 1.68, 0.264, 0.121)
        for side in (-1, 1):
            tilt = rng.uniform(0.021, 0.083) * side
            cushion(linen, side * 0.604, 2.644, 1.012, 1.126, 0.777, 0.276, tilt, side * 0.078)
            cushion(
                flax if index == 2 else ocean,
                side * 0.54,
                2.327,
                0.911,
                0.778,
                0.569,
                0.216,
                -tilt,
                side * 0.024,
            )
            if index == 2:
                shade(side * 1.754, 2.876, 0.838)
            else:
                pendant(side * 1.74, 2.704, 2.02 + side * 0.16, 0.206, True)
                vessel(ceramic, side * 1.724, 2.821, 0.838, 0.372, 0.127)
        cushion(clay if index == 2 else flax, 0.049, 2.048, 0.839, 0.751, 0.348, 0.19, 0.023, 0)
    else:
        dresser(0, 2.784, 4.154, 6)
        if index == 3:
            for k in range(3):
                pendant(-1.234 - k * 0.335, 2.456, 2.256 + k * 0.389, 0.169, k == 1)
        elif index == 5:
            for side in (-1, 1):
                x = 1.772 * side
                ring(brass, x, 3.131, 1.58, 0.082, 1.177)
                ring(cream, x, 3.121, 1.662, 0.103, 1.033)
                glow(x + side * 0.126, 3.097, 2.18, 11, 0.176)
        elif study:
            vessel(jade, -1.521, 2.741, 0.838, 0.514, 0.184)
            vessel(ceramic, -1.119, 2.756, 0.838, 0.308, 0.136)
            box(ocean, 0.526, 2.729, 0.887, 0.346, 0.273, 0.098, 0.009, 0.161)
            box(linen, 0.504, 2.757, 0.957, 0.344, 0.258, 0.047, 0.005, 0.024)
        else:
            pendant(1.454, 2.454, 2.782, 0.229, False)
            pendant(1.797, 2.44, 2.236, 0.146, False)
        side = -1 if index == 0 else 1
        for j in range(3):
            anchor = 0.333 if index == 5 else 1.627
            vessel(
                [jade, ceramic, brass][j],
                side * (anchor - 0.256 * j),
                2.747 + 0.053 * j,
                0.838,
                [0.551, 0.346, 0.234][j],
                [0.132, 0.115, 0.095][j],
            )
    depth = 2
    if sleeping:
        box(oak, 0, 1.104, 0.274, 2.51, 0.956, 0.363, 0.07)
        box(linen, 0, 1.105, 0.538, 2.565, 0.965, 0.264, 0.121)
        box(teal if index == 2 else clay, 0, 1.066, 0.633, 2.636, 0.939, 0.204, 0.101)
        for j in range(7):
            box(oak, 0.29 * (j - 3), 0.463, 0.227, 0.118, 0.33, 0.444, 0.047)
        box(flax, 0, 0.408, 0.458, 2.181, 0.422, 0.144, 0.069)
    elif study:
        box(ash, -0.202, 1.249, 0.767, 2.39, 0.718, 0.077, 0.031)
        for side in (-1, 1):
            box(oak, -0.202 + 0.992 * side, 1.255, 0.37, 0.131, 0.608, 0.738)
        chair(0.24, 0.487, teal, 2.798)
        shade(-1.097, 1.322, 0.806)
    else:
        chair(-1.156, 1.37, (teal if index != 3 else ocean), -0.31)
        chair(1.156, 1.24, (clay if index == 5 else teal), 0.554)
        coffee(0, 0.825, 0.466 if index % 2 else 0.568)
        if index == 3:
            shade_height = 0.061
            ring(night, 1.888, 1.742, 0, 0.24, shade_height)
            ring(brass, 1.888, 1.742, shade_height, 0.022, 1.138)
            shade(1.888, 1.742, 1.196)


def bake():
    global cx
    for k in range(6):
        stage(k)
    cx = 0
    camera = bpy.data.cameras.new("Joinery")
    camera.type = "ORTHO"
    camera.ortho_scale = W * 6
    scene.camera = attach("Camera", camera, (0, -8, H / 2))
    scene.camera.rotation_euler = (pi / 2, 0, 0)
    scene.render.engine = "CYCLES"
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.file_format = "PNG"
    scene.render.resolution_x = 384 * 6
    scene.render.resolution_y = 320
    scene.render.resolution_percentage = 200
    scene.cycles.samples = 19
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.cycles.sample_clamp_indirect = 5
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = 0.2
    with TemporaryDirectory() as tmp:
        images = []
        for i in range(3):
            for obj, layer in planes.items():
                obj.visible_camera = layer == i
            frame = str(Path(tmp) / f"{i}.png")
            scene.render.filepath = frame
            bpy.ops.render.render(write_still=True)
            images.append(frame)
        subprocess.run(
            [
                "magick",
                *images,
                "-append",
                "-filter",
                "Lanczos",
                "-resize",
                "50%",
                "-quality",
                "94",
                "-define",
                "webp:method=5",
                str(OUTPUT),
            ],
            check=True,
        )


bake()
