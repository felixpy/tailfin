"""A350-1000 exterior. Distances run aft along the cabin centreline."""

from math import cos, pi, sin, sqrt

from widebody_bays import cut_wells, wheel_wells
from widebody_mesh import TAU, Part, interp, subdivide
from widebody_wing import WING, skin

PROFILE = [
    (0, 0.012, -1.448, -1.472),
    (0.006, 0.069, -1.383, -1.533),
    (0.021, 0.131, -1.311, -1.599),
    (0.052, 0.211, -1.215, -1.688),
    (0.118, 0.317, -1.078, -1.809),
    (0.25, 0.455, -0.897, -1.954),
    (0.48, 0.638, -0.66, -2.126),
    (0.82, 0.851, -0.373, -2.286),
    (1.23, 1.073, -0.06, -2.416),
    (1.72, 1.309, 0.302, -2.553),
    (2.13, 1.487, 0.653, -2.656),
    (2.72, 1.71, 1.246, -2.776),
    (3.12, 1.85, 1.566, -2.835),
    (3.82, 2.052, 1.943, -2.913),
    (4.55, 2.238, 2.218, -2.966),
    (5.36, 2.409, 2.462, -3.001),
    (6.34, 2.596, 2.689, -3.022),
    (7.48, 2.775, 2.855, -3.037),
    (9.5, 2.954, 3.022, -3.045),
    (12, 2.98, 3.045, -3.045),
    (53, 2.98, 3.045, -3.045),
    (55.44, 2.979, 3.037, -3.022),
    (57.46, 2.924, 3.017, -2.91),
    (59.35, 2.78, 2.956, -2.491),
    (61.2, 2.54, 2.85, -1.808),
    (63.5, 2.15, 2.658, -1.038),
    (66.6, 1.544, 2.436, -0.032),
    (69.4, 0.983, 2.203, 0.714),
    (71.61, 0.566, 2.012, 1.17),
    (73.26, 0.315, 1.904, 1.421),
    (73.79, 0.214, 1.861, 1.562),
]


def section(s):
    w, top, base = interp(s, PROFILE)
    return w, (top + base) / 2, (top - base) / 2


def map_skin(poly):
    port = sum(p[0] for p in poly) < 0
    return [
        (s / 73.79 if port else 1 - s / 73.79, (0.5 if port else 0) + (y + 3.4) / 13.6)
        for x, y, s in poly
    ]


def side_point(sign, y, s, depth):
    rx, cy, ry = section(s)
    return (sign * (rx * sqrt(max(0, 1 - ((y - cy) / ry) ** 2)) + depth), y, s)


def rounded(cx, cy, w, h, r, steps=4):
    for i in range(4):
        sx, sy = (1 if i in (0, 3) else -1), (1 if i in (0, 1) else -1)
        for j in range(steps + 1):
            a = (i + j / steps) * pi / 2
            yield cx + sx * (w - r) + r * cos(a), cy + sy * (h - r) + r * sin(a)


def cabin_port(part, side, station, door=False):
    rows = []
    k = 0.59 if door else 1.0
    for w, h, rad, depth in (
        (0.175, 0.242, 0.156, 0.002),
        (0.158, 0.223, 0.14, 0.018),
        (0.144, 0.209, 0.13, 0.019),
        (0.133, 0.196, 0.122, 0.01),
    ):
        rows.append(
            part.row(
                [
                    side_point(side, y, s, depth)
                    for s, y in rounded(station, 0.69, k * w, k * h, k * rad)
                ]
            )
        )
    for a, b, mat in zip(rows[:-1], rows[1:], ("Inlay", "Titanium", "Seal"), strict=True):
        part.bridge(a, b, mat, False, side > 0)
    part.face(rows[-1], "Glass", False, reverse=side > 0)


def door_fittings(part, side, station):
    cabin_port(part, side, station + 0.018, True)
    for h, w, half, depth, material in (
        (1.835, 0.355, 0.012, 0.018, "Alloy"),
        (0.32, 0.234, 0.054, 0.01, "Seal"),
        (0.323, 0.212, 0.04, 0.017, "Inlay"),
        (0.33, 0.178, 0.019, 0.025, "Titanium"),
    ):
        row = part.row(
            [side_point(side, y, s, depth) for s, y in rounded(station, h, w, half, half * 0.74, 2)]
        )
        part.face(row, material, False, reverse=side > 0)


def radome(part):
    def point(a, s, d):
        w, y, h = section(s)
        return ((w + d) * cos(a), y + (h + d) * sin(a), s)

    rows = [part.row([point(i * TAU / 112, s, 0.004) for i in range(112)]) for s in (1.186, 1.193)]
    part.bridge(*rows, "Alloy")
    for j in range(8):
        a = (j + 0.5) * TAU / 8
        rows = [part.row([point(a + i * 0.012, s, 0.006) for i in (-1, 1)]) for s in (1.065, 1.164)]
        part.bridge(*rows, "Titanium", False, closed=False)


def probes(part, side):
    def mount(s, h, r, mat):
        for radius, depth, finish in ((r, 0.006, mat), (r * 0.56, 0.011, "Panel")):
            row = part.row(
                [
                    side_point(
                        side, h + radius * sin(i * TAU / 18), s + radius * cos(i * TAU / 18), depth
                    )
                    for i in range(18)
                ]
            )
            part.face(row, finish, False, reverse=side > 0)

    mount(3.48, -0.139, 0.117, "Titanium")
    for s, h, r in (
        (2.505, -0.595, 0.065),
        (2.509, -0.941, 0.114),
        (2.516, -1.43, 0.105),
        (2.53, -1.82, 0.057),
    ):
        mount(s, h, r, "Seal" if r < 0.1 else "Inlay")
        x, y, _ = side_point(side, h, s, 0.01)
        stem = (x + side * 0.12, y, s - 0.054)
        part.tube((x, y, s), stem, 0.028 if r > 0.1 else 0.015, "Vane", 10, 0.015)
        part.tube(stem, (stem[0] + side * 0.004, y, s - 0.169), 0.015, "Titanium", 10, 0.011)


def escape_hatch(part):
    def loop(w, h):
        out = []
        outline = list(rounded(0.826, 4.12, w, h, 0.068))
        for (x, s), (nx, ns) in zip(outline, outline[1:] + outline[:1], strict=True):
            for i in range(4 if max(abs(x - nx), abs(s - ns)) > 0.1 else 1):
                u = x + (nx - x) * i / 4
                v = s + (ns - s) * i / 4
                rx, cy, ry = section(v)
                out.append((u, cy + ry * sqrt(1 - (u / rx) ** 2) + 0.006, v))
        return part.row(out)

    part.bridge(loop(0.237, 0.26), loop(0.224, 0.247), "Alloy", False, True)


def visor(part, side):
    profile = [
        (0, 0, 0.237, 0, 1.006),
        (0.11, 0.235, 0.252, 0.18, 1.028),
        (0.35, 0.75, 0.366, 0.58, 1.128),
        (0.49, 1.031, 0.391, 0.805, 1.162),
        (0.60, 1.241, 0.35, 0.98, 1.166),
        (0.78, 1.689, 0.217, 1.222, 1.137),
        (0.9, 1.863, 0.191, 1.398, 1.071),
        (1, 1.932, 0.254, 1.588, 0.917),
    ]

    def p(u, v, depth):
        lower, sill, upper, brow = interp(u, profile)
        x = lower + (upper - lower) * v + (0.09 * u + 0.109 * u**6) * v * (1 - v)
        y = sill + (brow - sill) * v
        a, b = 1.25, 4.8
        for _ in range(19):
            s = (a + b) / 2
            rx, cy, ry = section(s)
            if (x / rx) ** 2 + ((y - cy) / ry) ** 2 > 1:
                a = s
            else:
                b = s
        return side * x, y, s - depth

    def sheet(lo, hi, low, high, depth, mat, steps):
        outer = lo == 0
        last = None
        for v in (
            0,
            0.012,
            0.035,
            0.077,
            0.132,
            0.218,
            0.36,
            0.5,
            0.64,
            0.782,
            0.868,
            0.923,
            0.965,
            0.988,
            1,
        ):
            t = max(0, 1 - min(v, 1 - v) / (0.39 if hi > 0.9 else 0.178))
            fillet = 1 - sqrt(1 - t * t)
            left = lo + (0 if outer else (0.028 if hi > 0.9 else 0.042) * fillet)
            right = hi - (0.078 if hi > 0.9 else 0.045) * fillet
            row = part.row(
                [
                    p(left + (right - left) * i / steps, low + (high - low) * v, depth)
                    for i in range(steps + 1)
                ]
            )
            if last:
                part.bridge(last, row, mat, reverse=side > 0, closed=False)
            last = row

    sheet(0, 1, 0, 1, 0.011, "Rubber", 44)
    for a, b, steps in ((0.018, 0.48, 15), (0.508, 0.77, 10), (0.793, 0.96, 10)):
        sheet(a, b, 0.09, 0.919, 0.021, "Seal" if a < 0.1 else "Titanium", steps)
        sheet(a + 0.004, b - 0.004, 0.104, 0.907, 0.026, "Skylight", steps)

    fasteners = [(0.079 + 0.034 * i, v) for i in range(11) for v in (0.056, 0.953)]
    fasteners.extend((0.493, 0.185 + i * 0.092) for i in range(8))
    for u, v in fasteners:
        ring = part.row(
            [p(u + 0.003 * cos(i * TAU / 7), v + 0.006 * sin(i * TAU / 7), 0.015) for i in range(7)]
        )
        part.face(ring, "Vane", False, reverse=side > 0)

    pivot = p(0.083, -0.012, 0.045)
    part.tube(p(0.083, -0.012, -0.01), pivot, 0.022, "Seal", 12)
    part.tube(pivot, p(0.017, 0.086, 0.051), 0.012, "Vane", 8)
    part.tube(p(0.017, 0.086, 0.051), p(0.024, 0.59, 0.06), 0.011, "Seal", 8)
    part.tube(p(0.024, 0.59, 0.06), p(0.033, 0.59, 0.045), 0.017, "Vane", 8)
    for v in (0.23, 0.44, 0.65):
        part.tube(p(0.033, v, 0.045), p(0.033, v + 0.21, 0.045), 0.009, "Rubber", 7)


def fuselage(root):
    hull = Part("Fuselage")
    stations = [0]
    for a, b in zip(PROFILE[:-1], PROFILE[1:], strict=True):
        step = 0.092 if a[0] < 6.34 else 1.15 if 12 <= a[0] < 53 else 0.395
        stations.extend(subdivide((a, b), step)[1:])
    circles = []
    for s in stations:
        rx, y, ry = section(s)
        circles.append(
            [(rx * cos(a * TAU / 112), y + ry * sin(a * TAU / 112), s) for a in range(112)]
        )
    hull.loft(
        circles,
        lambda i: "Porcelain" if i == -1 else "Skin" if stations[i] < 73.24 else "Thermal",
        mapper=map_skin,
    )
    cut_wells(hull, nose=True)
    hull.build(root)
    trim = Part("Doors_windows_and_ports")
    radome(trim)
    escape_hatch(trim)
    for side in (-1, 1):
        visor(trim, side)
        probes(trim, side)
        for start, last, count in (
            (8.34, 21.75, 22),
            (24.91, 40.76, 26),
            (43.92, 58.04, 23),
        ):
            for i in range(count):
                cabin_port(trim, side, start + (last - start) * i / (count - 1))
        for s in (6.82, 23.30, 42.38, 59.53):
            door_fittings(trim, side, s)
    trim.ellipsoid((0, 3.005, 21.1), (0.59, 0.247, 1.14), "Porcelain", 32, 12)
    trim.ellipsoid((0, 3.028, 21.1), (0.645, 0.083, 1.194), "Alloy", 32, 8)
    for s in [10.15, 14.45, 46, 49.85, 54.22]:
        trim.loft(
            [
                [
                    (x, h, s + z)
                    for x, z in [
                        (-w, -half_length),
                        (w, -half_length),
                        (w, half_length),
                        (-w, half_length),
                    ]
                ]
                for w, h, half_length, s in (
                    (0.048, 2.977, 0.26, s),
                    (0.03, 3.105, 0.18, s + 0.053),
                    (0.018, 3.419, 0.085, s + 0.175),
                )
            ],
            "Porcelain",
            True,
        )
    trim.ellipsoid((0, 3.042, 26.16), (0.13, 0.099, 0.189), "Beacon")
    trim.ellipsoid((0, -3.499, 34.24), (0.123, 0.09, 0.181), "Beacon")
    trim.tube((0, 1.708, 73.78), (0, 1.708, 73.797), 0.133, "Rubber", 36)
    trim.tube((0, 2.011, 72.06), (0, 2.026, 72.16), 0.068, "Mat_NavWhite", 12)
    trim.build(root)
    belly = Part("Belly")
    profile = [
        (20.72, 1.23, -1.92, 0.72),
        (23.83, 2.64, -2.017, 0.93),
        (26.08, 3.56, -1.963, 1.208),
        (30, 4.032, -1.73, 1.7),
        (34, 4.081, -1.71, 1.81),
        (38.2, 3.91, -1.78, 1.72),
        (40.2, 3.78, -1.86, 1.47),
        (43.85, 3.37, -1.95, 1.216),
        (47, 2.76, -2, 0.978),
        (50.4, 1.847, -2.029, 0.79),
    ]
    rings = []
    for s in subdivide(profile, 0.48):
        w, y, h = interp(s, profile)
        rings.append([(w * cos(j * TAU / 56), y + h * sin(j * TAU / 56), s) for j in range(56)])
    belly.loft(rings, "Ink")
    cut_wells(belly)
    belly.build(root)

    def underside(x, s):
        w, cy, h = interp(s, profile)
        belly_y = cy - h * sqrt(max(0, 1 - (x / w) ** 2))
        if x < WING[0][0]:
            return belly_y
        leading, chord, *_ = interp(x, WING)
        t = (s - leading) / chord
        if t >= 1:
            return belly_y
        wing_y = skin(x, t, 1, WING, False)[1]
        return min(belly_y, wing_y) if x < w else wing_y

    wheel_wells(root, section, map_skin, underside)
