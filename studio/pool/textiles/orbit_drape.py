"""Settle a wet hand towel through the open zip and onto the lounger."""

import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from orbit_pattern import DARK, Pad, Panels, skin, spline
from settle import empty
from tailoring import ramp


def object_mesh(name, p, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(p.tolist(), [], faces.tolist())
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def collide(obj):
    obj.modifiers.new("Cloth contact", "COLLISION")
    obj.collision.thickness_outer = 0.0018
    obj.collision.thickness_inner = 0.009
    obj.collision.cloth_friction = 12
    obj.collision.damping = 0.54


def hanging(n, m):
    u, v = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(-0.5, 0.5, m + 1), indexing="ij")
    path = spline(
        [
            [0.016, 0.089, 0.152],
            [-0.009, 0.089, 0.194],
            [-0.049, 0.10, 0.215],
            [-0.109, 0.104, 0.224],
            [-0.161, 0.129, 0.192],
            [-0.201, 0.157, 0.147],
            [-0.22, 0.176, 0.104],
            [-0.244, 0.185, 0.084],
            [-0.27, 0.195, 0.047],
            [-0.31, 0.208, 0.027],
            [-0.344, 0.225, 0.021],
        ],
        5,
    )
    x, y, z = path[:, None, :].transpose(2, 0, 1)
    width = (0.096 + 0.083 * ramp(u / 0.36)) * v
    slope = 0.013 * np.sin(15.2 * v + 2.6 * u) + 0.0038 * np.cos(37 * v - 5 * u)
    front = ramp((u - 0.23) / 0.28) * ramp((0.91 - u) / 0.25)
    return np.dstack(
        [x - front * slope - 0.038 * v * ramp((u - 0.25) / 0.4), y + width, z + slope * (1 - front)]
    )


def settle(directory):
    scene = empty()
    pad = Pad(directory)
    collide(object_mesh("Lounger linen", pad.p, pad.faces))
    mesh = Panels(pad)
    mesh.grid(
        DARK,
        skin(np.linspace(-np.pi, np.pi, 73)[None, :], np.linspace(0.01, 1, 19)[:, None], 0.004),
    )
    p, _, faces, _ = mesh.mesh()
    collide(object_mesh("Soft nylon gussets", p, faces))
    n, m = 50, 21
    p = hanging(n, m)
    x, y, z = p.reshape(-1, 3).T
    a = 0.237
    p = np.column_stack(
        (x * np.cos(a) + y * np.sin(a) + 0.031, y * np.cos(a) - x * np.sin(a) - 0.036, z)
    )
    k = np.arange((n + 1) * (m + 1)).reshape(n + 1, m + 1)
    q = np.stack((k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:]), axis=-1).reshape(-1, 4)
    ob = object_mesh("Hand towel", p, q)
    tucked = ob.vertex_groups.new(name="Tucked under the lining")
    tucked.add(list(range((m + 1) * 14)), 1, "REPLACE")
    cloth = ob.modifiers.new("Wet terry", "CLOTH")
    s = cloth.settings
    s.vertex_group_mass = tucked.name
    s.mass = 0.20
    s.quality = 7
    s.air_damping = 3
    s.bending_stiffness = 0.0004
    s.time_scale = 0.56
    s.bending_damping = 0.15
    s.tension_stiffness = 49
    s.compression_stiffness = 43
    s.shear_stiffness = 32
    s.tension_damping = 12
    s.compression_damping = 12
    s.shear_damping = 10
    c = cloth.collision_settings
    c.distance_min = 0.003
    c.impulse_clamp = 1.5
    c.self_impulse_clamp = 1.5
    c.collision_quality = 4
    c.use_self_collision = True
    c.self_distance_min = 0.0048
    c.self_friction = 11
    scene.frame_end = 10
    for step in range(1, scene.frame_end + 1):
        scene.frame_set(step)
        if step != scene.frame_end:
            continue
        result = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
        p = np.empty((n + 1, m + 1, 3), dtype="f")
        result.data.vertices.foreach_get("co", p.ravel())
        print(step, p.min(axis=(0, 1)), p.max(axis=(0, 1)), flush=True)
        np.save(directory / f"towel-{step}.npy", p)


if __name__ == "__main__":
    settle(Path(sys.argv[-1]))
