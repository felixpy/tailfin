"""Settle a gathered 560 × 1040 mm bath sheet over a cedar seat in Blender."""

import sys
from math import cos, pi, sin
from pathlib import Path

import bpy
import numpy as np


def empty():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    scene = bpy.context.scene
    scene.render.fps = 30
    scene.frame_start = 1
    scene.frame_end = 76
    return scene


def seat():
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0.445, 0, -0.09))
    board = bpy.context.object
    board.name = "Seat collision envelope"
    board.dimensions = (0.89, 2.0, 0.18)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    edge = board.modifiers.new("Eased seat edge", "BEVEL")
    edge.width = 0.005
    edge.segments = 4
    bpy.ops.object.modifier_apply(modifier=edge.name)
    board.modifiers.new("Cedar", "COLLISION")
    board.collision.thickness_outer = 0.002
    board.collision.thickness_inner = 0.025
    board.collision.cloth_friction = 25
    board.collision.damping = 0.46


def gathered(n, m, strength):
    rows = []
    for i in range(n + 1):
        v = i / n
        x = 1.04 * v - 0.263
        y, z = 0, 0
        row = []
        for j in range(m + 1):
            u = j / m
            phase = 2 * pi * (3.04 * u + 0.063 * sin(6 * v + 4 * u) + 0.1 * v)
            angle = (sin(phase) + 0.45 * cos(2.34 * phase - 2.2 * v) + 0.1 * sin(7 * v)) * strength
            y += 0.56 / m * cos(angle)
            z += 0.56 / m * sin(angle)
            row.append((x, y, z))
        row = np.array(row)
        row[:, 1] -= row[:, 1].mean()
        row[:, 1] += 0.014 * sin(8 * v)
        row[:, 2] -= row[:, 2].min() - 0.011
        row[:, 2] += 0.014 * sin(10 * v) ** 2
        rows.append(row)
    p = np.stack(rows)
    x, y, z = p.transpose(2, 0, 1).copy()
    a = 0.183
    x, y = x * cos(a) - y * sin(a), y * cos(a) + x * sin(a)
    a = np.clip(-x / 0.115, 0, 1) * 0.82
    p[:, :, 0] = x * np.cos(a) - z * np.sin(a)
    p[:, :, 1] = y
    p[:, :, 2] = z * np.cos(a) + x * np.sin(a)
    return p


def towel(n, m, bend, strength):
    nodes = gathered(n, m, strength).reshape(-1, 3)
    quads = []
    for i in range(n):
        for j in range(m):
            k = i * (m + 1) + j
            quads.append((k, k + m + 1, k + m + 2, k + 1))
    mesh = bpy.data.meshes.new("Double loop terry")
    mesh.from_pydata(nodes.tolist(), [], quads)
    ob = bpy.data.objects.new("Damp guest towel", mesh)
    bpy.context.scene.collection.objects.link(ob)
    cloth = ob.modifiers.new("Settle", "CLOTH")
    s = cloth.settings
    s.quality = 7
    s.mass = 0.22
    s.air_damping = 3
    s.bending_stiffness = bend
    s.bending_damping = 2.6
    s.tension_stiffness = 55
    s.compression_stiffness = 45
    s.shear_stiffness = 36
    s.tension_damping = 12
    s.compression_damping = 12
    s.shear_damping = 9
    c = cloth.collision_settings
    c.distance_min = 0.002
    c.collision_quality = 4
    c.use_self_collision = True
    c.self_distance_min = 0.0048
    c.self_friction = 10
    return ob


def settle(folder, bend=0.125, strength=1.09):
    scene = empty()
    seat()
    n, m = 72, 40
    ob = towel(n, m, bend, strength)
    prev = None
    for step in range(1, scene.frame_end + 1):
        scene.frame_set(step)
        if step % 5 and step != scene.frame_end:
            continue
        result = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
        p = np.empty((n + 1, m + 1, 3), dtype=np.float32)
        result.data.vertices.foreach_get("co", p.ravel())
        print(
            step,
            p.min(axis=(0, 1)).round(3),
            p.max(axis=(0, 1)).round(3),
            round(float(np.abs(p - prev).mean()), 6) if prev is not None else "-",
            flush=True,
        )
        np.save(folder / f"settled-{step}.npy", p)
        prev = p


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :]
    target = Path(args[0])
    target.mkdir(exist_ok=True, parents=True)
    settle(target, *map(float, args[1:]))
