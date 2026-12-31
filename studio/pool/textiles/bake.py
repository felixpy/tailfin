"""Bake the settled cloth, contact receivers and fine terry height field."""

import gzip
import struct
import sys
from pathlib import Path

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
from tailoring import drape, folded, ramp, seat_clearance, unit
from yarn import swatch


def stack():
    sheets = [folded(tier) for tier in range(3)]
    points, uv, faces = zip(*sheets, strict=True)
    return (
        np.concatenate(points),
        np.concatenate(uv),
        np.concatenate([q + i * len(points[0]) for i, q in enumerate(faces)]),
    )


def tree(p, quads):
    triangles = quads[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3)
    a, b, c = p[triangles].transpose(1, 0, 2)
    direction = np.cross(b - a, c - a)
    normals = np.zeros_like(p)
    for i in range(3):
        np.add.at(normals, triangles[:, i], direction)
    return BVHTree.FromPolygons(p.tolist(), triangles.tolist(), all_triangles=True), unit(normals)


def visibility(bvh, pts, normals, reach, amount, seat=False):
    seed = np.zeros_like(normals)
    seed[:, 1] = np.abs(normals[:, 0]) > 0.8
    seed[:, 0] = 1 - seed[:, 1]
    tangent = unit(np.cross(normals, seed))
    bitangent = np.cross(normals, tangent)
    origin = [Vector(x) for x in pts + normals * 0.00018]
    blocked = np.zeros(len(pts))
    for i in range(amount):
        radius = np.sqrt((i + 0.5) / amount)
        a = i * 2.39996323
        rays = tangent * (radius * np.cos(a)) + bitangent * (radius * np.sin(a))
        rays += normals * np.sqrt(1 - radius * radius)
        hit = np.fromiter(
            (
                bvh.ray_cast(at, Vector(ray), reach)[3] or reach
                for at, ray in zip(origin, rays, strict=True)
            ),
            float,
            len(pts),
        )
        if seat:
            x, z = pts[:, 0], pts[:, 2]
            dx, dz = rays[:, 0], rays[:, 2]
            top = -z / np.minimum(dz, -1e-8)
            front = -x / np.maximum(dx, 1e-8)
            mask = (top > 0) & (x + top * dx > 0)
            hit[mask] = np.minimum(hit[mask], top[mask])
            mask = (front > 0) & (z + front * dz < 0) & (z + front * dz > -0.11)
            hit[mask] = np.minimum(hit[mask], front[mask])
        blocked += (1 - hit / reach) ** 2 / amount
    return blocked


def contact(bvh, hanging):
    height, width = 192, 192
    j, i = np.mgrid[:height, :width]
    x = (i + 0.5) / width
    y = (j + 0.5) / height
    if hanging:
        x = x * 0.9 - 0.095
        y = y * 0.7 - 0.289
        vertical = x < 0
        z = np.minimum(0, x)
        x = np.maximum(x, 0)
    else:
        x = x * 0.526 - 0.263
        y = y * 0.442 - 0.221
        z = x * 0
        vertical = np.zeros_like(x, dtype=bool)
    p = np.column_stack([t.ravel() for t in (x, y, z)])
    n = np.zeros_like(p)
    n[:, 0] = -vertical.ravel().astype(float)
    n[:, 2] = 1 - vertical.ravel()
    coverage = visibility(bvh, p, n, 0.145, 24).reshape(height, width)
    blur = coverage
    for _ in range(3):
        blur = (4 * blur + sum(np.roll(blur, d, k) for d in (-1, 1) for k in range(2))) / 8
    margin = np.minimum.reduce([i, j, width - i - 1, height - j - 1])
    alpha = (coverage * 0.19 + blur * 0.59) * ramp(margin / 8)
    return np.rint(alpha * 255).astype("u1").tobytes()


def humidity(uv):
    u, v = uv.T
    mood = np.exp(-(((u - 0.281) / 0.135) ** 2) - ((v - 0.18) / 0.24) ** 2)
    mood += 0.86 * np.exp(-(((u - 0.695) / 0.16) ** 2) - ((v - 0.38) / 0.084) ** 2)
    mood += 0.73 * np.exp(-(((u - 0.121) / 0.12) ** 2) - ((v - 0.519) / 0.17) ** 2)
    mottling = 0.14 * np.cos(49 * u + 36 * v) + 0.06 * np.sin(131 * v - 21 * u)
    return np.rint(255 * ramp(mood * (0.88 + mottling))).astype("u1")


def deltas(values):
    delta = np.diff(values, axis=0, prepend=np.zeros_like(values[:1])).astype("<u2")
    return delta.view("u1").reshape(len(values), -1).T.copy().tobytes()


def pack(mesh, hanging):
    p, uv, q = mesh
    position = np.rint(p * 32768)
    coords = np.rint(uv * 54000 + 256)
    assert abs(position).max() < 32768 and coords.min() >= 0 and coords.max() < 65536
    p = position / 32768
    gap = seat_clearance(p)[0] if hanging else p[:, 2]
    assert 0 <= gap.min() <= 0.00015
    assert len(p) < 65535 and q.max() < len(p)
    print("Contact", round(gap.min() * 1000, 4), "mm;", len(p), "vertices", flush=True)
    bvh, normals = tree(p, q)
    check(p, q, bvh, hanging)
    blocked = visibility(bvh, p, normals, 0.113, 32, hanging)
    edges = np.column_stack((q.ravel(), np.roll(q, -1, axis=1).ravel()))
    edges = np.concatenate([edges, edges[:, ::-1]])
    count = np.bincount(edges[:, 0], minlength=len(p))
    for _ in range(2):
        average = np.bincount(edges[:, 0], weights=blocked[edges[:, 1]], minlength=len(p)) / count
        blocked = 0.57 * blocked + 0.43 * average
    ao = np.rint((1 - 0.84 * blocked) * 255).astype("u1")
    damp = humidity(uv) if hanging else np.zeros(len(p), dtype="u1")
    print("AO", ao.min(), ao.max(), "damp", damp.max(), flush=True)
    return b"".join(
        [
            struct.pack("<HH", len(p), len(q)),
            deltas(np.c_[position, coords]),
            deltas(q),
            ao.tobytes(),
            damp.tobytes(),
            contact(bvh, hanging),
        ]
    )


def check(p, q, bvh, hanging):
    triangles = q[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3)
    for i, j in bvh.overlap(bvh):
        if i < j and not set(triangles[i]).intersection(triangles[j]):
            raise ValueError(f"Intersecting cloth triangles {i}, {j}")
    if hanging:
        a, b, c = p[triangles].transpose(1, 0, 2)
        samples = np.concatenate([(a + b) * 0.5, (b + c) * 0.5, (c + a) * 0.5, (a + b + c) / 3])
        assert seat_clearance(samples)[0].min() >= 0, "Cloth crosses the cedar roundover"


def bake(source, output):
    body = b"TFT1" + swatch().tobytes() + pack(drape(source), True) + pack(stack(), False)
    packed = gzip.compress(body, compresslevel=9, mtime=0)
    assert len(packed) < 512 * 1024
    print("Baked", len(body), "bytes, compressed", len(packed), flush=True)
    Path(output).write_bytes(packed)


if __name__ == "__main__":
    bake(*sys.argv[sys.argv.index("--") + 1 :])
