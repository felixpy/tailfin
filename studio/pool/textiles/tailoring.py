"""Shape the terry pile, woven hems and nested folds in the cloth's material frame."""

from math import cos, pi, sin

import numpy as np

LENGTH = 1.04
WIDTH = 0.56


def unit(v):
    return v / np.maximum(1e-8, np.linalg.norm(v, axis=-1, keepdims=True))


def ramp(t):
    s = np.clip(t, 0, 1)
    return s * s * (3 - 2 * s)


def add_ends(grid, extent, ends):
    return np.unique(np.round(np.r_[grid, ends, extent - np.array(ends)], 7))


def sample_grid(p, grid, axis):
    a = p.swapaxes(0, axis)
    a = np.concatenate([2 * a[:1] - a[1:2], a, 2 * a[-1:] - a[-2:-1]])
    f = grid * (len(a) - 3)
    i = np.minimum(f.astype(int), len(a) - 4)
    w = (f - i)[:, None, None]
    a, b, c, d = a[i], a[i + 1], a[i + 2], a[i + 3]
    value = b + w * 0.5 * (c - a + w * (2 * a - 5 * b + 4 * c - d + w * (3 * b - a - 3 * c + d)))
    return value.swapaxes(0, axis)


def fabric(centre, normal, u, v, loft, folded=False):
    m, n = centre.shape[:2]
    a, b = np.meshgrid(u, v, indexing="ij")
    dye = np.stack((a, b), axis=-1)
    end = np.minimum(a, LENGTH - a)
    side = np.minimum(b, v[-1] - b)
    edge = np.minimum(end, side)
    flat = ramp((0.017 - abs(end - 0.062)) / 0.004)
    taped = ramp((0.009 - edge) / 0.002)
    thread = np.exp(-(((edge - 0.0068) / 0.0013) ** 2))
    half = loft - 0.00081 * flat - 0.0005 * taped - 0.00035 * thread
    half -= 0.0012 * ramp((0.0019 - edge) / 0.0019)
    half += 0.00014 * np.sin(143 * a + 59 * b) * np.cos(117 * b - 23 * a)
    if folded:
        half = np.minimum(half, 0.00594)
    skins = [centre + sign * normal * half[:, :, None] for sign in (1, -1)]
    vertices = [p.reshape(-1, 3) for p in skins]
    uv = [dye.reshape(-1, 2)] * 2
    k = np.arange(m * n).reshape(m, n)
    q = np.column_stack(
        (k[:-1, :-1].ravel(), k[1:, :-1].ravel(), k[1:, 1:].ravel(), k[:-1, 1:].ravel())
    )
    quads = [q, q[:, ::-1] + m * n]
    rim = np.r_[k[:-1, 0], k[-1, :-1], k[:0:-1, -1], k[0, :0:-1]]
    at = centre.reshape(-1, 3)[rim]
    norm = normal.reshape(-1, 3)[rim]
    coord = uv[0][rim]
    out = unit(np.cross(np.roll(at, -1, 0) - np.roll(at, 1, 0), norm))
    delta = np.roll(coord, -1, 0) - np.roll(coord, 1, 0)
    across = unit(np.stack((delta[:, 1], -delta[:, 0]), axis=-1))
    last = rim
    gain = half.ravel()[rim, None]
    for t in [0.72, 0.23, 0, -0.23, -0.72] if folded else [0.0]:
        rounded = (1.0 - t * t) ** 0.5
        extra = 0.00135 * rounded
        if folded:
            closed = ramp((coord[:, 1] - v[-1] + 0.006) / 0.005)
            extra += 0.0018 * closed * rounded
            if t == 0:
                extra -= (1 - closed) * 0.0024
        p = at + norm * gain * t + out * np.broadcast_to(extra, len(rim))[:, None]
        now = np.arange(len(rim)) + sum(map(len, vertices))
        vertices.append(p)
        uv.append(coord + 0.0038 * rounded * across)
        quads.append(np.column_stack((last, now, np.roll(now, -1), np.roll(last, -1))))
        last = now
    other = rim + m * n
    quads.append(np.column_stack((last, other, np.roll(other, -1), np.roll(last, -1))))
    return np.concatenate(vertices), np.concatenate(uv), np.concatenate(quads)


def seat_clearance(p):
    setback = 0.04 * ramp((-p[:, 2] - 0.136) / 0.074)
    q = np.column_stack((0.005 - p[:, 0] + setback, p[:, 2] + 0.005))
    positive = np.maximum(q, 0)
    distance = np.linalg.norm(positive, axis=1) + np.minimum(q.max(axis=1), 0) - 0.005
    normal = unit(positive)
    inside = (q <= 0).all(axis=1)
    normal[inside] = np.eye(2)[q[inside].argmax(axis=1)]
    return distance, normal


def drape(file):
    p = np.load(file).astype(float)
    raw = p.copy()
    for _ in range(2):
        for axis in (0, 1):
            part = p.swapaxes(0, axis)
            part[0] = 0.75 * part[0] + 0.25 * (2 * part[1] - part[2])
            part[-1] = 0.75 * part[-1] + 0.25 * (2 * part[-2] - part[-3])
            part[1:-1] = (part[1:-1] * 2 + part[2:] + part[:-2]) * 0.25
    p += 0.28 * ramp((np.hypot(p[:, :, 0], p[:, :, 2]) - 0.012) / 0.09)[:, :, None] * (raw - p)
    u = add_ends(
        np.linspace(0, LENGTH, 111)[2:-2],
        LENGTH,
        [0, 0.0013, 0.0038, 0.0069, 0.0095, 0.013, 0.043, 0.079],
    )
    v = add_ends(np.linspace(0, WIDTH, 61)[2:-2], WIDTH, [0, 0.0014, 0.004, 0.0069, 0.0095, 0.013])
    p = sample_grid(sample_grid(p, u / LENGTH, 0), v / WIDTH, 1)
    normal = unit(np.cross(np.gradient(p, u, axis=0), np.gradient(p, v, axis=1)))
    s, t = np.meshgrid(u, v, indexing="ij")
    grain = np.sin(72 * s + 22 * t + np.sin(58 * t)) * np.cos(19 * s - 43 * t)
    pull = s - 0.30 + t * 0.23 - 0.045 * np.sin(12 * t)
    pinch = np.exp(-(((pull - 0.081) / 0.02) ** 2)) * np.exp(-(((t - 0.174) / 0.086) ** 2))
    p += normal * (grain * 0.00084 - 0.0023 * pinch)[:, :, None]
    p = np.ascontiguousarray(p)
    flat = p.reshape(-1, 3)
    gap, outward = seat_clearance(flat)
    pressure = ramp((0.009 - gap) / 0.003)
    push = np.maximum(-0.0017 * pressure, 0.00307 - gap)
    flat[:, 0] -= outward[:, 0] * push
    flat[:, 2] += outward[:, 1] * push
    vtx, uv, faces = fabric(p, normal, u, v, 0.00288)
    gap, outward = seat_clearance(vtx)
    rim = np.exp(-((vtx[:, 0] - 0.002) ** 2 + (vtx[:, 2] + 0.002) ** 2) / 0.000102)
    push = np.maximum(0.00009 + 0.0022 * rim - gap, -0.00024 * ramp((0.004 - gap) / 0.004))
    vtx[:, 0] -= outward[:, 0] * push
    vtx[:, 2] += outward[:, 1] * push
    return vtx, uv, faces


def folded(tier):
    r = 0.00643
    length = (LENGTH - 2 * pi * r) / 3
    turn = pi * r
    panel = length + turn
    grid = np.r_[np.linspace(0, length, 25), np.linspace(length, panel, 13)]
    u = add_ends(
        np.r_[grid, panel + grid, np.linspace(panel * 2, LENGTH, 27)],
        LENGTH,
        [0.0016, 0.0044, 0.0069, 0.0093, 0.044, 0.048, 0.076, 0.080],
    )
    v = add_ends(np.linspace(0, 0.272, 23), 0.272, [0.0017, 0.0042, 0.0069, 0.0098])
    a, b = np.meshgrid(u, v, indexing="ij")
    y = b - 0.136
    direction = ramp((a - panel) / length)
    one = np.clip((a - length) / r, 0, pi)
    two = np.clip((a - panel - length) / r, 0, pi)
    x = np.clip(a, 0, length) - np.clip(a - panel, 0, length)
    x += np.clip(a - 2 * panel, 0, length) - length / 2
    x += r * (np.sin(one) - np.sin(two))
    z = r * (3 - np.cos(one) - np.cos(two))
    normal = np.stack((-np.sin(one - two), np.zeros_like(a), np.cos(one - two)), axis=-1)
    phase = 1.47 * tier
    x += 0.0026 * np.sin(15 * y + phase + 4.7 * a) + (direction - 0.5) * y * 0.025
    y += 0.0028 * np.cos(14 * a + phase) + 0.001 * np.sin(33 * a + phase)
    corners = np.exp(-((np.minimum(a, LENGTH - a) / 0.014) ** 2) - ((0.136 - abs(y)) / 0.016) ** 2)
    x -= 0.0044 * np.sign(x) * corners
    y -= 0.0042 * np.sign(y) * corners
    loft = 0.00605 + 0.00023 * np.cos(25 * y + phase) * np.sin(27 * x + phase)
    p, uv, q = fabric(np.stack((x, y, z), axis=-1), normal, u, v, loft, True)
    x, y, z = p.T.copy()
    angle = [-0.008, 0.027, -0.023][tier]
    x, y = (
        x * cos(angle) - y * sin(angle) + [0, 0.003, -0.004][tier],
        x * sin(angle) + y * cos(angle) + [0, -0.003, 0.001][tier],
    )
    step = 4 * r + 0.01232
    local = (z - 3 * r) / step + 0.5
    weight = local + tier
    crown = (1 - np.clip((x / 0.178) ** 4, 0, 1)) * (1 - np.clip((y / 0.149) ** 4, 0, 1))
    buckle = 0.0019 * np.sin(29 * x + 10 * y + weight) + 0.0011 * np.cos(38 * y + 5 * weight)
    tension = 0.0008 * np.sin(69 * x - 37 * y + 1.1 * weight) * np.sin(37 * y + weight)
    z = weight * step + (0.0045 * weight * crown + buckle + tension) * np.minimum(weight, 1)
    p[:, 0] = x
    p[:, 1] = y
    p[:, 2] = np.maximum(z - 0.00016, 0.00009)
    return p, uv, q
