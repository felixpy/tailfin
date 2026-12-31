"""Cut panels for an unzipped soft kit bag. Local X faces away from the aisle."""

import json
from math import cos, pi, sin
from pathlib import Path

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from tailoring import ramp, unit

DARK, SLATE, ORANGE, TAR, TAPE, LINING, TEETH, ANODIZED, SILVER, WHIP, TERRY, BAND, RUBBER, ICE = (
    range(14)
)
THREAD = 14
MATERIALS = (
    (0x303B45, 0.61, 0, 0),
    (0x414F5B, 0.56, 0, 0),
    (0xF26727, 0.51, 0, 0),
    (0x19212B, 0.41, 0, 0),
    (0x202832, 0.72, 0, 1),
    (0x161B21, 0.9, 0, 0),
    (0x59646C, 0.335, 0.57, 2),
    (0x344047, 0.31, 0.71, 2),
    (0xBCC1BF, 0.26, 0.76, 2),
    (0xFF7D32, 0.61, 0, 1),
    (0xF8F3E7, 0.93, 0, 3),
    (0x557D80, 0.82, 0, 1),
    (0x252930, 0.53, 0, 2),
    (0xA5B4B8, 0.54, 0, 1),
    (0x738089, 0.74, 0, 1),
)


class Pad:
    def __init__(self, directory):
        item = json.loads((Path(directory) / "seat.json").read_text())
        self.centre = np.array(item["centre"])
        p = np.array(item["verts"]) - self.centre
        self.p = p[:, [0, 2, 1]] * [1, -1, 1]
        self.faces = np.array(item["indices"])
        self.bvh = BVHTree.FromPolygons(self.p.tolist(), self.faces.tolist(), all_triangles=True)

    def elevations(self, xy):
        result = []
        for x, y in xy:
            p = self.bvh.ray_cast(Vector((x, y, 1)), Vector((0, 0, -1)), 1.1)[0]
            if p is None:
                raise ValueError(f"Outside seat {x}, {y}")
            result.append(p.z)
        return np.array(result)

    def place(self, p):
        x, y, z = p.reshape((-1, 3)).T
        a = 0.237
        coords = np.column_stack(
            (x * cos(a) + y * sin(a) + 0.031, y * cos(a) - x * sin(a) - 0.036, z)
        )
        coords[:, 2] += self.elevations(coords[:, :2])
        return coords.reshape(p.shape)


class Panels:
    def __init__(self, pad):
        self.pad = pad
        self.parts = []

    def grid(self, tag, p, flip=False, uv=None, local=True):
        m, n, _ = p.shape
        if uv is None:

            def extent(axis):
                d = np.linalg.norm(np.diff(p, axis=axis), axis=-1).mean(axis=1 - axis)
                return np.r_[0, d.cumsum()]

            uv = np.stack(np.meshgrid(extent(0), extent(1), indexing="ij"), axis=-1)
        k = np.arange(n * m).reshape(m, n)
        q = np.stack((k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:]), axis=-1).reshape(-1, 4)
        t = q[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3)
        self.add(tag, p.reshape(-1, 3), uv.reshape(-1, 2), t[:, ::-1] if flip else t, local)

    def add(self, tag, p, uv, triangles, local=True):
        if local:
            p = p.copy()
            p[:, 2] = np.maximum(0.00011, p[:, 2])
            p = self.pad.place(p)
            p[:, 2] += 0.000031
        self.parts.append((tag, p, uv, triangles))

    def mesh(self):
        verts, uv, indices, ids = [], [], [], []
        count = 0
        for tag, p, coords, faces in self.parts:
            verts.append(p)
            uv.append(coords)
            indices.append(faces + count)
            ids.append(np.full(len(p), tag, dtype="u1"))
            count += len(p)
        return np.vstack(verts), np.vstack(uv), np.vstack(indices), np.concatenate(ids)


def skin(a, s, relief=0):
    a, s = np.broadcast_arrays(a, s)
    u, v = -np.cos(a), np.sin(a)
    shoulder = ramp((s - 0.64) / 0.36)
    inflation = 1 - np.exp(-28 * s)
    exponent = 3.94 - 1.8 * shoulder
    r = (abs(u) ** exponent + abs(v) ** exponent) ** (-1 / exponent)
    u, v = u * r, v * r
    top = 0.192 + 0.031 * v**2 + 0.006 * np.sin(4 * a + 0.7) - 0.013 * np.cos(a - 0.18)
    tension = 0.03 * np.sin(2 * a + 0.4) + 0.066 * np.cos(3 * a - s * 4.2)
    fold = 0.008 * np.sin(7 * a + 2.1 * s + 0.79 * np.cos(6 * s - 4 * a))
    fold += 0.0048 * np.sin(12 * a - 2.3 * s) * np.cos(3 * a + 6 * s)
    fold += 0.0037 * np.cos(28 * (s + tension) + 3 * a) * np.exp(-(((s - 0.25) / 0.24) ** 2))
    fold -= 0.004 * np.exp(-(((s - 0.57 - tension) / 0.043) ** 2))
    fold += 0.0021 * np.cos(21 * a + 4.2 * np.sin(5 * s + a))
    d = fold * np.sin(np.pi * s * 0.9) ** 0.9
    x = 0.107 + 0.019 * inflation + 0.007 * np.sin(s * pi) - 0.054 * shoulder
    y = 0.201 + 0.026 * inflation + 0.005 * np.sin(s * pi) - 0.037 * shoulder
    q = 0.013 * np.sin(v * 3.8 + 0.45) * s**1.6 + 0.007 * s
    return np.stack(
        (
            (x + d + relief) * u + q,
            (y + d + relief) * v - 0.012 * s,
            s * top + 0.00019 + 0.0016 * np.sin(a * 7 + 1.1) * np.exp(-12 * s) ** 2,
        ),
        axis=-1,
    )


def tangents(p):
    return unit(np.gradient(p, axis=0))


def outward(a, s):
    return unit(
        np.cross(
            skin(a, s + 0.0001) - skin(a, s - 0.0001), skin(a + 0.0001, s) - skin(a - 0.0001, s)
        )
    )


def strip(mesh, points, up, tag, width, thick=0.001, closed=False, rib=False):
    tangent = tangents(points)
    across = unit(np.cross(up, tangent))
    normal = unit(np.cross(tangent, across))
    profile = [(-0.5, 0), (-0.484, 0.68), (-0.427, 1), (0.427, 1), (0.484, 0.68), (0.5, 0)]
    if rib:
        profile[3:3] = [(-0.394, 0.66), (-0.361, 1), (0.361, 1), (0.394, 0.66)]
    if closed:
        profile.extend([(0.46, -0.73), (0.4, -1), (-0.4, -1), (-0.46, -0.73), (-0.5, 0)])
    surface = np.stack(
        [points + across * (v * width) + normal * (z * thick) for v, z in profile], axis=1
    )
    mesh.grid(tag, surface)
    return across, normal


def stitches(mesh, path, up):
    distance = np.r_[0, np.linalg.norm(np.diff(path, axis=0), axis=1).cumsum()]
    centers = np.arange(0.002, distance[-1] - 0.001, 0.0032)
    if not len(centers):
        return
    d = centers[:, None] + np.array([-0.0011, 0.0011, 0.0011, -0.0011])
    positions = np.stack([np.interp(d, distance, p) for p in path.T], axis=-1)
    across = unit(np.cross(up, tangents(path)))
    side = np.stack([np.interp(d, distance, p) for p in across.T], axis=-1)
    w = np.array([-0.00021, -0.00021, 0.00021, 0.00021])
    positions += side * w[None, :, None]
    uv = np.stack((d, np.broadcast_to(w, d.shape)), axis=-1)
    faces = np.arange(len(centers))[:, None] * 4 + np.array([0, 1, 2, 0, 2, 3])
    mesh.add(THREAD, positions.reshape(-1, 3), uv.reshape(-1, 2), faces.reshape(-1, 3))


def shell(mesh):
    levels = np.r_[
        0, 0.008, 0.026, 0.063, 0.104, 0.139, 0.153, 0.18, np.linspace(0.22, 0.92, 19), 0.956, 1
    ]
    for a0, a1, material, segs in [
        (-2.28, -0.863, ORANGE, 27),
        (-0.863, 0.88, DARK, 37),
        (0.88, 2.27, SLATE, 27),
        (2.27, 2 * pi - 2.28, DARK, 36),
    ]:
        a = np.linspace(a0, a1, segs)
        lo = 6
        mesh.grid(TAR, skin(a[None, :], levels[: lo + 1, None]))
        mesh.grid(material, skin(a[None, :], levels[lo:, None]))
        s = levels[lo:]
        strip(mesh, skin(a0, s), outward(a0, s), TAR, 0.0052, 0.00135)
    track = np.linspace(-pi, pi, 137)
    base = skin(track, 0)
    base[:, 2] = 0.00012
    floor = base[None, :, :] * np.linspace(0.043, 1, 5)[:, None, None]
    floor[:, :, 2] = 0.00016
    mesh.grid(TAR, floor)
    cap = np.vstack(([0, 0, 0.00016], floor[0]))
    run = np.arange(1, len(cap) - 1)
    mesh.add(TAR, cap, cap[:, :2] + 0.02, np.column_stack((np.zeros_like(run), run, run + 1)))
    e = np.linspace(0, 1, 9)[:, None]
    lining = skin(track[None, :], 1 - e * 0.83, -0.0035 - 0.013 * e)
    mesh.grid(LINING, lining)
    hem = skin(track, 0.154, 0.0005)
    strip(mesh, hem, outward(track, 0.154), TAPE, 0.006, 0.0011)
    trim = skin(track, 0.964, 0.0002)
    strip(mesh, trim, outward(track, 0.964), TAPE, 0.013, 0.00124)
    face = np.linspace(-0.79, 0.73, 72)
    for s in (0.182, 0.917):
        n = outward(face, s)
        stitches(mesh, skin(face, s) + 0.00085 * n, n)
    a = np.linspace(-pi, pi, 181)
    n = outward(a, 0.982)
    rim = skin(a, 0.993)
    strip(mesh, rim, n, ORANGE, 0.0048, 0.00175, True)


def spline(p, subdiv=5):
    key = np.asarray(p)
    ext = np.vstack([2 * key[0] - key[1], key, 2 * key[-1] - key[-2]])
    t = np.linspace(0, len(key) - 1, (len(key) - 1) * subdiv + 1)
    i = np.minimum(t.astype(int), len(key) - 2)
    t = (t - i)[:, None]
    a, b, c, d = ext[i], ext[i + 1], ext[i + 2], ext[i + 3]
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * b - a - 3 * c + d)))


def handles(mesh):
    for sign in (-1, 1):
        angles = np.array([-0.652, 0.359]) if sign < 0 else np.array([pi + 0.641, pi - 0.62])
        anchors = []
        for a in angles:
            s = np.linspace(0.079, 0.737, 27)
            normal = outward(a, s)
            p = skin(a, s) + 0.0025 * normal
            across, _ = strip(mesh, p, normal, TAPE, 0.028, 0.00183, True, True)
            for v in [-0.011, 0.011]:
                strip(mesh, p + across * v + 0.0018 * normal, normal, SLATE, 0.00062, 0.00028)
            anchors.append(p[-1] + 0.0007 * normal[-1])
            for row in (-4, -6):
                t = np.linspace(-0.012, 0.012, 8)[:, None]
                strip(
                    mesh,
                    p[row] + t * across[row] + normal[row] * 0.0019,
                    normal[row],
                    WHIP,
                    0.00155,
                    0.00049,
                )
        x = 0.271 if sign < 0 else 0.246
        head, tail = anchors

        def roll(anchor, sign=sign):
            return [
                anchor,
                anchor + [sign * 0.004, 0, 0.006],
                anchor + [sign * 0.012, 0, 0.008],
                anchor + [sign * 0.021, 0, 0.004],
                anchor + [sign * 0.028, 0, -0.009],
            ]

        path = spline(
            [
                *roll(head),
                [sign * (x - 0.068), -0.132, 0.079],
                [sign * (x - 0.026), -0.134, 0.028],
                [sign * x, -0.111, 0.006],
                [sign * (x + 0.015), -0.068, 0.002],
                [sign * (x + 0.025), 0.005, 0.002],
                [sign * (x + 0.009), 0.045, 0.002],
                [sign * (x - 0.01), 0.069, 0.008],
                [sign * (x - 0.041), 0.061, 0.033],
                [sign * (x - 0.067), 0.057, 0.084],
                *roll(tail)[::-1],
            ],
            4,
        )
        path[:, 2] = np.maximum(path[:, 2], 0.00172)
        gradient = tangents(path)
        axis = unit(np.column_stack((-gradient[:, 1], gradient[:, 0], np.zeros(len(path)))))
        for j in range(1, len(axis)):
            if axis[j] @ axis[j - 1] < 0:
                axis[j] *= -1
        n = unit(np.cross(gradient, axis))
        across, up = strip(mesh, path, n, TAPE, 0.027, 0.00142, True, True)
        for side in (-1, 1):
            strip(mesh, path + 0.00148 * up + side * 0.0116 * across, up, SLATE, 0.00085, 0.00033)


def slider(mesh, at, direction, normal, long=False):
    forward = unit(np.asarray(direction))
    width = unit(np.cross(normal, forward))
    up = unit(np.cross(forward, width))
    a = np.linspace(0, 2 * pi, 25)

    def contour(length, wide):
        c = np.cos(a)
        s = np.sin(a)
        exponent = (abs(c) ** 4 + abs(s) ** 4) ** (-0.25)
        return np.outer(length * c * exponent, forward) + np.outer(wide * s * exponent, width)

    def oval(offset, tag, rings):
        body = np.stack(
            [at + forward * offset + contour(length, w) + up * h for length, w, h in rings]
        )
        mesh.grid(tag, body)

    oval(
        0,
        ANODIZED,
        [
            (0.001, 0.001, 0.001),
            (0.008, 0.0052, 0.001),
            (0.0077, 0.0051, 0.004),
            (0.0064, 0.0043, 0.0053),
            (0.0002, 0.0002, 0.0054),
        ],
    )
    oval(
        0.004,
        SILVER,
        [
            (0.002, 0.0031, 0.004),
            (0.004, 0.0041, 0.0052),
            (0.0031, 0.004, 0.0071),
            (0.0002, 0.0002, 0.0072),
        ],
    )
    oval(
        0.015,
        TEETH,
        [
            (0.0061, 0.00215, 0.0072),
            (0.0066, 0.0026, 0.0078),
            (0.011, 0.0044, 0.0078),
            (0.0117, 0.0046, 0.0072),
            (0.011, 0.0044, 0.0063),
            (0.0061, 0.0022, 0.0063),
            (0.0061, 0.00215, 0.0072),
        ],
    )
    if long:
        p = (
            at
            + np.array([0.019, 0.022, 0.028, 0.05, 0.062])[:, None] * forward
            + np.array([0.007, 0.009, 0.008, 0.005, 0.004])[:, None] * up
        )
        strip(mesh, p, up, WHIP, 0.0052, 0.0012, True)
        strip(mesh, p[-3:], up, RUBBER, 0.008, 0.0017, True)


def coils(mesh, path, normal, width):
    d = np.r_[0, np.linalg.norm(np.diff(path, axis=0), axis=1).cumsum()]
    pitch = np.linspace(0, d[-1], round(d[-1] / 0.0031) * 4 + 1)
    p = np.stack([np.interp(pitch, d, v) for v in path.T], axis=-1)
    n = unit(np.stack([np.interp(pitch, d, v) for v in normal.T], axis=-1))
    side = unit(np.cross(n, tangents(p)))
    peak = (1 - np.cos(np.arange(len(pitch)) * pi / 2)) * 0.5
    p = p + n * (0.0005 + 0.00069 * peak)[:, None]
    span = side * (width * (0.62 + 0.38 * peak))[:, None]
    mesh.grid(TEETH, np.stack([p - span, p + 0.0006 * n, p + span], axis=1))


def access(mesh):
    a = np.linspace(-pi, pi, 161)
    n = unit(outward(a, 0.999) + [0, 0, 0.68])
    rim = skin(a, 0.997) + [0, 0, 0.0014]
    coils(mesh, rim, n, 0.0019)
    for angle, offset in [(-1.24, -1), (-1.87, 1)]:
        centre = skin(angle, 0.994) + [0, 0, 0.00146]
        down = unit(skin(angle + 0.14 * offset, 0.81) - centre)
        slider(mesh, centre, down, outward(angle, 0.953), True)
    a = np.linspace(-0.503, 0.325, 52)
    s = 0.657 + 0.074 * a + 0.023 * np.cos(a * 5)
    normal = outward(a, s)
    p = skin(a, s) + normal * 0.002
    across, n = strip(mesh, p, normal, RUBBER, 0.0137, 0.00168)
    for w in (-0.0058, 0.0058):
        strip(mesh, p + w * across + 0.00124 * n, n, SLATE, 0.001, 0.00039)
        stitches(mesh, p + w * across + 0.00189 * n, n)
    coils(mesh, p + 0.00083 * n, n, 0.00198)
    slider(mesh, p[5] + 0.0008 * n[5], across[5] * 0.83 + tangents(p)[5] * 0.43, n[5])
    a = np.linspace(-1.99, -1.14, 39)
    s = 0.578 + 0.037 * np.sin(3 * a)
    normal = outward(a, s)
    lift = 0.0024 + 0.019 * ramp((a + 1.89) / 0.18) * ramp((-1.23 - a) / 0.18)
    p = skin(a, s) + lift[:, None] * normal
    y, n = strip(mesh, p, normal, TAPE, 0.023, 0.002, True, True)
    for idx in (3, 5, -4, -6):
        x = np.linspace(-0.0095, 0.0095, 6)
        strip(mesh, p[idx] + x[:, None] * y[idx] + n[idx] * 0.002, n[idx], SLATE, 0.0016, 0.00058)
    for s in (0.281, 0.308, 0.335):
        a = np.linspace(-1.68, -1.51, 9)
        n = outward(a, s)
        strip(mesh, skin(a, s) + 0.0007 * n, n, TAR, 0.0023, 0.00072)
    a = np.linspace(-0.82, -0.71, 9)
    n = outward(a, 0.329)
    strip(mesh, skin(a, 0.329) + 0.001 * n, n, ICE, 0.0081, 0.0007)


def contents(mesh):
    s, t = np.meshgrid(np.linspace(-1, 1, 36), np.linspace(-1, 1, 30), indexing="ij")
    z = 0.12 + 0.025 * np.cos(t * 5.4 + s * 3.1) ** 2 + 0.008 * np.sin(7 * t + 5 * s)
    z += 0.009 * np.sin(t * 16 + 0.9 * np.sin(6 * s))
    z -= 0.032 * (abs(t) ** 5 + abs(s) ** 6)
    x = t * 0.071 * (1 - 0.225 * s**4) + 0.009 + 0.007 * np.sin(s * 4)
    y = s * 0.137 - 0.032 + 0.008 * np.sin(8 * t + 1.4 * s)
    p = np.stack((x, y, z), axis=-1)
    mesh.grid(BAND, p, True)
    for j in (2, 4):
        strip(mesh, p[j], np.array([0, 0, 1]), TAPE, 0.003, 0.0015)


def laundry(mesh, file):
    from tailoring import fabric, sample_grid

    p = np.load(file)[::-1, ::-1].astype(float)
    for _ in range(3):
        for axis in (0, 1):
            part = p.swapaxes(0, axis)
            part[0] = 0.74 * part[0] + 0.26 * (2 * part[1] - part[2])
            part[-1] = 0.74 * part[-1] + 0.26 * (2 * part[-2] - part[-3])
            part[1:-1] = (part[:-2] + part[2:] + part[1:-1] * 2) * 0.25
    p = p[2:-1]
    u = np.r_[
        0,
        0.0016,
        0.004,
        0.006,
        0.009,
        0.014,
        0.022,
        0.031,
        0.04,
        0.045,
        0.05,
        0.054,
        0.062,
        0.065,
        0.072,
        np.linspace(0.08, 0.536, 46),
        0.541,
        0.544,
        0.547,
    ]
    v = np.r_[0, 0.0018, 0.005, 0.009, np.linspace(0.015, 0.183, 23), 0.189, 0.193, 0.196, 0.198]
    p = sample_grid(sample_grid(p, u / 0.547, 0), v / 0.198, 1)
    p[:, :, 1] += 0.0085 * ramp((0.18 - p[:, :, 2]) / 0.065)
    p[:, :, 2] -= 0.006 * ramp((u[:, None] - 0.483) / 0.064)
    edge = mesh.pad.place(skin(np.linspace(-np.pi, np.pi, 162), 1))
    nearest = np.argmin(np.linalg.norm(p[:, :, None, :2] - edge[None, None, :, :2], axis=3), axis=2)
    gap = p[:, :, 2] - edge[nearest, 2]
    reach = np.linalg.norm(p[:, :, :2] - edge[nearest, :2], axis=2)
    p[:, :, 2] -= np.maximum(0, gap - 0.0078) * np.exp(-((reach / 0.041) ** 2))
    p[:, :, 2] -= 0.0048 * ramp((0.048 - p[:, :, 2]) / 0.032)
    p[1:-1] = 0.65 * p[1:-1] + 0.175 * (p[2:] + p[:-2])
    n = unit(np.cross(np.gradient(p, u, axis=0), np.gradient(p, v, axis=1)))
    points, uv, q = fabric(p, n, u, v, 0.00285)
    t = q[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3)
    points[:, 2] = np.maximum(points[:, 2], mesh.pad.elevations(points[:, :2]) + 0.0001)
    d = uv[t, 0].mean(axis=1)
    tape = ((d > 0.05) & (d < 0.054)) | ((d > 0.062) & (d < 0.065))
    for tag, active in ((TERRY, ~tape), (BAND, tape)):
        idx, new = np.unique(t[active].ravel(), return_inverse=True)
        mesh.add(tag, points[idx], uv[idx], new.reshape(-1, 3), False)


def kit(directory, frame):
    mesh = Panels(Pad(directory))
    shell(mesh)
    handles(mesh)
    access(mesh)
    contents(mesh)
    laundry(mesh, Path(directory) / f"towel-{frame}.npy")
    return mesh


def nylon():
    rng = np.random.default_rng(419)
    y, x = np.mgrid[:256, :256] * 2 * np.pi / 256
    crossing = 0.13 * np.cos(x * 64) * np.sin(y * 64)
    ridges = 0.12 * np.cos(96 * x + np.cos(y * 8)) + 0.09 * np.sin(y * 96)
    grid = 0.23 * np.exp(-((np.sin(4 * x) / 0.16) ** 2)) + 0.19 * np.exp(
        -((np.sin(4 * y) / 0.16) ** 2)
    )
    h = 0.45 + crossing + ridges + grid + rng.normal(0, 0.055, x.shape)
    return np.clip(h, 0, 1)
