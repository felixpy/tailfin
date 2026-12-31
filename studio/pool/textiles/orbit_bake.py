"""Bake indexed luggage panels, fittings, fabric relief and a cushion-space shadow."""

import gzip
import struct
import sys
from pathlib import Path

import numpy as np
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
from bake import deltas, visibility
from orbit_pattern import MATERIALS, TERRY, kit, nylon
from tailoring import ramp, unit
from yarn import swatch


def tree(p, t):
    return BVHTree.FromPolygons(p.tolist(), t.tolist(), all_triangles=True)


def check(p, uv, t, ids, pad):
    assert len(t) < 65536 and len(p) < 65536 and t.max() < len(p)
    assert uv.min() >= 0 and uv.max() < 65536
    a, b, c = p[t].transpose(1, 0, 2)
    samples = np.concatenate([p, (a + b) / 2, (b + c) / 2, (a + c) / 2, (a + b + c) / 3])
    near = samples[samples[:, 2] < 0.005]
    gap = near[:, 2] - pad.elevations(near[:, :2])
    assert 0 <= gap.min() < 0.0002
    seam = np.unique(p, axis=0, return_inverse=True)[1]
    cloth = t[t[:, 0] >= np.where(ids == TERRY)[0].min()]
    body = t[t[:, 0] < np.where(ids == TERRY)[0].min()]
    fabric = tree(p, cloth)
    assert not fabric.overlap(tree(p, body)), "Towel crosses the zipper or straps"
    for i, j in fabric.overlap(fabric):
        if i < j and not set(seam[cloth[i]]).intersection(seam[cloth[j]]):
            raise ValueError("Self-intersecting towel fold")
    print(
        "Seat gap",
        round(1000 * gap.min(), 4),
        "mm;",
        len(p),
        "vertices;",
        len(t),
        "triangles",
        flush=True,
    )


def occlusion(p, t, pad):
    a, b, c = p[t].transpose(1, 0, 2)
    normals = np.zeros_like(p)
    direction = np.cross(b - a, c - a)
    for i in range(3):
        np.add.at(normals, t[:, i], direction)
    assert np.all(np.linalg.norm(normals, axis=1) > 1e-12), "Collapsed vertex normal"
    normals = unit(normals)
    room = tree(np.vstack([p, pad.p]), np.vstack([t, pad.faces + len(p)]))
    blocked = visibility(room, p, normals, 0.118, 36)
    links = np.column_stack([t.ravel(), np.roll(t, -1, axis=1).ravel()])
    links = np.vstack([links, links[:, ::-1]])
    counts = np.bincount(links[:, 0], minlength=len(p))
    blurred = np.bincount(links[:, 0], weights=blocked[links[:, 1]], minlength=len(p)) / np.maximum(
        counts, 1
    )
    return np.rint(255 * (1 - 0.86 * (0.68 * blocked + 0.32 * blurred))).astype("u1")


def stamp(p, t, pad):
    j, i = np.mgrid[:224, :192]
    x = (i + 0.5) * 0.004 - 0.384
    y = (j + 0.5) * 0.004 - 0.448
    uv = np.column_stack([x.ravel(), y.ravel()])
    height = pad.elevations(np.clip(uv, [-0.326, -0.44], [0.326, 0.44]))
    pos = np.column_stack([uv, height])
    normal = np.zeros_like(pos)
    normal[:, 2] = 1
    cover = visibility(tree(p, t), pos, normal, 0.148, 32).reshape(j.shape)
    soft = cover
    for _ in range(3):
        soft = (4 * soft + sum(np.roll(soft, d, k) for d in [-1, 1] for k in [0, 1])) / 8
    edge = np.minimum.reduce([i, j, 191 - i, 223 - j])
    return np.rint(255 * (0.21 * cover + 0.6 * soft) * ramp(edge / 7)).astype("u1")


def bake(directory, output):
    mesh = kit(directory, 10)
    pad = mesh.pad
    p, uv, tri, ids = mesh.mesh()
    pos = np.rint(p * 32768)
    tex = np.rint(uv * 50000 + 256)
    p = pos / 32768
    check(p, tex, tri, ids, pad)
    shade = occlusion(p, tri, pad)
    shadow = stamp(p, tri, pad)
    header = struct.pack(
        "<4s5H3f",
        b"TFB1",
        len(p),
        len(tri),
        len(pad.p),
        len(pad.faces),
        len(MATERIALS),
        *pad.centre,
    )
    palette = bytes(
        v
        for rgb, r, m, k in MATERIALS
        for v in (rgb >> 16, rgb >> 8 & 255, rgb & 255, round(r * 255), round(m * 255), k)
    )
    raw = b"".join(
        [
            header,
            palette,
            deltas(np.c_[pos, tex]),
            deltas(tri),
            ids.tobytes(),
            shade.tobytes(),
            pad.p.astype("<f4").tobytes(),
            pad.faces.astype("<u2").tobytes(),
            shadow.tobytes(),
            swatch().tobytes(),
            np.rint(nylon() * 255).astype("u1").tobytes(),
        ]
    )
    data = gzip.compress(raw, compresslevel=9, mtime=0)
    print("Packed", len(raw), "as", len(data), "bytes", flush=True)
    assert len(data) <= 350000
    Path(output).write_bytes(data)


if __name__ == "__main__":
    bake(*sys.argv[sys.argv.index("--") + 1 :])
