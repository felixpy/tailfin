"""Settle loose linen on a two-metre berth. Z is up until runtime import."""

import gzip
import sys
from pathlib import Path

import bpy
import numpy as np


def contact(o):
    o.modifiers.new("Contact", "COLLISION")
    o.collision.thickness_outer = 0.003
    o.collision.thickness_inner = 0.026
    o.collision.cloth_friction = 21
    o.collision.damping = 0.56


def reset():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    scene = bpy.context.scene
    scene.render.fps = 30
    scene.frame_end = 76
    scene.frame_set(1)
    return scene


def mattress():
    for xyz, size, r in [
        ((0, -0.37, -0.106), (1.455, 2.096, 0.212), 0.08),
        ((-0.054, -0.481, -0.318), (1.605, 2.327, 0.314), 0.034),
        ((-0.86, -0.481, 0.05), (0.07, 2.5, 0.9), 0.015),
    ]:
        bpy.ops.mesh.primitive_cube_add(size=1, location=xyz)
        ob = bpy.context.object
        ob.dimensions = size
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        edge = ob.modifiers.new("Radiused binding", "BEVEL")
        edge.width = r
        edge.segments = 5
        bpy.ops.object.modifier_apply(modifier=edge.name)
        contact(ob)


def textile(p):
    k = np.arange(p.shape[0] * p.shape[1]).reshape(p.shape[:2])
    q = np.stack([k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:]], axis=-1).reshape(-1, 4)
    data = bpy.data.meshes.new("Panel")
    data.from_pydata(p.reshape(-1, 3).tolist(), [], q.tolist())
    data.update()
    obj = bpy.data.objects.new("Flax", data)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def drape(scene, throw):
    scene.frame_set(1)
    n, m = (123, 47) if throw else (103, 95)
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m), indexing="ij")
    x = -0.72 + u * (1.84 if throw else 1.705)
    y = (
        (0.044 + 0.494 * v + 0.032 * np.sin(3.55 * u + 0.4) + 0.026 * u)
        if throw
        else (-0.842 + v * 1.623 + 0.045 * np.sin(u * 7.24 + v))
    )
    x = x + 0.018 * np.sin(y * 10.36 + 3.1 * x)
    if throw:
        z = (
            0.205
            + 0.009 * np.sin(34 * x + 6 * y)
            + 0.009 * np.sin(41 * y + 5 * x)
            + 0.011 * np.cos(17 * x - 21 * y)
            + 0.003 * np.sin(66 * x - 18 * y)
        )
    else:
        z = (
            0.13
            + 0.009 * np.sin(23 * x + 4 * y + np.sin(15 * y))
            + 0.009 * np.cos(10 * x - 29 * y)
            + 0.005 * np.sin(35 * x + 14 * y)
        )
        z += 0.025 * np.exp(-(((y + 0.65 + 0.086 * np.sin(x * 5)) / 0.108) ** 2))
    obj = textile(np.stack([x, y, z], axis=-1))
    pins = obj.vertex_groups.new(name="Tucked selvage")
    start = (
        np.where(((u < 0.026) & (v < 0.86)) | ((v < 0.019) & (u < 0.82)))
        if not throw
        else np.where(u < 0.014)
    )
    ids = np.ravel_multi_index(start, u.shape)
    for i, j in zip(*start, strict=True):
        z[i, j] = (
            0.081 + 0.017 * np.sin(v[i, j] * 8)
            if throw
            else 0.037 + 0.007 * np.sin(u[i, j] * 25 + v[i, j] * 23)
        )
    obj.data.vertices.foreach_set("co", np.stack([x, y, z], axis=-1).astype("f").ravel())
    pins.add(ids.tolist(), 1, "REPLACE")
    cloth = obj.modifiers.new("Settled wool" if throw else "Eiderdown", "CLOTH")
    s = cloth.settings
    s.vertex_group_mass = pins.name
    s.mass = 0.174 if throw else 0.112
    s.air_damping = 4
    s.quality = 8
    s.time_scale = 0.56
    s.bending_stiffness = 0.024 if throw else 0.089
    s.bending_damping = 0.49
    s.tension_stiffness = 43
    s.compression_stiffness = 35
    s.shear_stiffness = 27
    s.tension_damping = s.compression_damping = 9
    c = cloth.collision_settings
    c.distance_min = 0.005 if throw else 0.007
    c.impulse_clamp = 1.1
    c.self_impulse_clamp = 2
    c.collision_quality = 3
    c.use_self_collision = False
    c.self_distance_min = 0.009
    c.self_friction = 12
    for step in range(1, 64):
        scene.frame_set(step)
        if step % 10 == 0:
            print("settling", n, m, step, flush=True)
    g = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    p = np.empty((n, m, 3), dtype="f")
    g.vertices.foreach_get("co", p.ravel())
    bpy.data.objects.remove(obj, do_unlink=True)
    return p


def normals(p):
    n = np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1))
    return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-8)


def finish(p, throw):
    n, m = p.shape[:2]
    a, b = np.meshgrid(np.arange(n), np.arange(m), indexing="ij")
    dist = np.minimum.reduce([a, n - 1 - a, b, m - 1 - b])
    for _ in range(3):
        p[1:-1, 1:-1] = 0.5 * p[1:-1, 1:-1] + 0.125 * (
            p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]
        )
    normal = normals(p)
    if throw:
        thickness = (
            0.008
            + 0.0037 * np.sin(0.65 * a + 1.2 * b + np.sin(0.31 * b))
            + 0.0017 * np.sin(2.2 * a - b)
        )
        thickness += 0.003 * (dist == 1)
    else:
        down = 0.5 + 0.5 * np.cos(0.304 * a + 0.19 * np.sin(0.36 * b)) * np.cos(0.333 * b)
        thickness = (
            0.032
            + 0.017 * down
            + 0.0023 * np.sin(1.17 * a + 0.21 * b) * np.cos(0.33 * b - 0.71 * a)
        )
        thickness *= 0.18 + 0.82 * np.minimum(dist / 3, 1)
        thickness += 0.006 * np.exp(-(((dist - 1) / 0.8) ** 2))
    return p + thickness[:, :, None] * normal


def pillow():
    scene = reset()
    mattress()
    n, m = 56, 40
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m), indexing="ij")
    edge = np.minimum.reduce([u, 1 - u, v, 1 - v])
    x = 0.718 * (u - 0.5) + 0.006 * np.sin(9 * v + 8 * u)
    y = 0.521 * (v - 0.5) - 0.938 + 0.011 * np.sin(10 * u + 4 * v)
    loft = np.sqrt(np.sin(np.pi * u) * np.sin(np.pi * v)) * 0.104 + 0.003
    wrinkle = 0.005 * np.sin(91 * u + 6 * v) * np.cos(40 * v - u) * np.exp(-edge * 12)
    center = 0.149 + 0.013 * np.sin(13 * u + 7 * v) + wrinkle
    sheet = np.array(
        [np.stack([x, y, center + loft], axis=-1), np.stack([x, y, center - loft], axis=-1)]
    )
    k = np.arange(n * m).reshape(n, m)
    q = np.stack([k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:]], axis=-1).reshape(-1, 4)
    rim = np.r_[k[:-1, 0], k[-1, :-1], k[:0:-1, -1], k[0, :0:-1]]
    rim2 = np.roll(rim, -1)
    hem = np.stack([rim, rim + n * m, rim2 + n * m, rim2], axis=-1)
    data = bpy.data.meshes.new("Pillow ticking")
    data.from_pydata(
        sheet.reshape(-1, 3).tolist(), [], np.concatenate([q, q[:, ::-1] + n * m, hem]).tolist()
    )
    data.update()
    obj = bpy.data.objects.new("Down", data)
    bpy.context.scene.collection.objects.link(obj)
    cloth = obj.modifiers.new("Loft", "CLOTH")
    s = cloth.settings
    s.mass = 0.084
    s.quality = 8
    s.air_damping = 3.2
    s.time_scale = 0.59
    s.bending_stiffness = 0.053
    s.use_pressure = True
    s.uniform_pressure_force = 2.3
    s.pressure_factor = 1.7
    s.tension_stiffness = 46
    s.compression_stiffness = 46
    s.shear_stiffness = 33
    c = cloth.collision_settings
    c.distance_min = 0.003
    c.impulse_clamp = 1
    c.collision_quality = 3
    for step in range(1, 43):
        scene.frame_set(step)
    g = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    p = np.empty_like(sheet, dtype="f")
    g.vertices.foreach_get("co", p.ravel())
    p -= (p.max(axis=(0, 1, 2)) + p.min(axis=(0, 1, 2))) / 2
    p *= np.array([0.666, 0.495, 0.198]) / (p.max(axis=(0, 1, 2)) - p.min(axis=(0, 1, 2)))
    return p


def pack(p, style):
    print("bounds", style, p.min(axis=(0, 1)), p.max(axis=(0, 1)), flush=True)
    assert np.isfinite(p).all() and np.max(np.abs(p)) < 1.6
    return (
        np.array([style, *p.shape[:2]], "<i2").tobytes()
        + np.rint(p * 10000).astype("<i2").tobytes()
    )


def main(dst):
    scene = reset()
    mattress()
    linen = finish(drape(scene, False), False)
    contact(textile(linen))
    wool = finish(drape(scene, True), True)
    a, b = pillow()
    layers = [pack(linen, 1), pack(wool, 2), pack(a, 3), pack(b, 4)]
    dst.write_bytes(gzip.compress(b"".join(layers), mtime=0))


if __name__ == "__main__":
    main(Path(sys.argv[-1]))
