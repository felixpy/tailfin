"""A350-1000 lifting surfaces in cruise, with dropped-hinge flaps and split fairings."""

from math import atan, cos, pi, sin, sqrt

from widebody_bays import cut_wells
from widebody_mesh import TAU, Part, interp, subdivide

WING = [
    (1.61, 23.72, 16.36, -1.42, 0.153, 0.051),
    (3.48, 25.68, 14.27, -1.38, 0.147, 0.05),
    (5, 27.21, 12.735, -1.25, 0.141, 0.046),
    (7.3, 28.97, 10.98, -1.04, 0.134, 0.041),
    (9.62, 30.76, 9.21, -0.795, 0.127, 0.034),
    (10.5, 31.4, 8.6, -0.7, 0.125, 0.03),
    (10.75, 31.583, 8.515, -0.673, 0.124, 0.029),
    (14, 33.96, 7.403, -0.312, 0.115, 0.022),
    (18.2, 37.04, 5.96, 0.286, 0.11, 0.017),
    (20.4, 38.65, 5.22, 0.679, 0.108, 0.014),
    (22.55, 40.225, 4.58, 1.103, 0.105, 0.011),
    (25.02, 42.03, 3.873, 1.672, 0.104, 0.003),
    (27.5, 43.85, 3.153, 2.419, 0.102, -0.009),
    (29.495, 45.31, 2.578, 3.132, 0.096, -0.018),
    (30.28, 45.948, 2.305, 3.445, 0.092, -0.019),
    (30.91, 46.525, 2.03, 3.749, 0.089, -0.019),
    (31.4, 47.061, 1.762, 4.079, 0.086, -0.018),
    (31.75, 47.56, 1.499, 4.414, 0.083, -0.016),
    (32.02, 48.066, 1.227, 4.788, 0.08, -0.014),
    (32.198, 48.56, 1.01, 5.173, 0.077, -0.012),
    (32.299, 49.021, 0.83, 5.51, 0.074, -0.009),
    (32.352, 49.495, 0.703, 5.776, 0.069, -0.005),
    (32.369, 49.89, 0.602, 5.933, 0.036, 0),
    (32.374, 50.107, 0.473, 5.965, 0.014, 0),
]
TAIL = [
    (0.38, 63.96, 6.15, 1.086, 0.128, 0),
    (1.4, 64.895, 5.623, 1.238, 0.12, 0),
    (8.53, 70.786, 2.545, 2.122, 0.104, -0.018),
    (8.91, 71.221, 2.259, 2.166, 0.1, -0.019),
    (9.19, 71.769, 1.821, 2.199, 0.091, -0.019),
    (9.34, 72.455, 1.194, 2.217, 0.079, -0.019),
    (9.395, 73.132, 0.57, 2.224, 0.039, -0.019),
]
FIN = [
    (1.31, 59.75, 9.25, 0, 0.127, 0),
    (2.52, 61.25, 8.21, 0, 0.116, 0),
    (2.85, 61.96, 7.66, 0, 0.11, 0),
    (3.25, 62.54, 7.27, 0, 0.106, 0),
    (3.85, 63.1, 6.99, 0, 0.105, 0),
    (11.64, 70.24, 3.22, 0, 0.093, 0),
    (11.93, 70.53, 3.04, 0, 0.087, 0),
    (12.041, 70.91, 2.68, 0, 0.048, 0),
]

SLATS = (4.44, 9.98, 11.14, 14.28, 17.39, 20.51, 23.6, 26.45, 29.38)
SPOILERS = (6.04, 8.24, 10.5, 12.46, 14.43, 16.42, 18.41, 20.4)


def section(span, foil):
    le, c, h, thick, inc = interp(span, foil)
    lean = 0
    if foil is WING and span > 27.5:
        rise = interp(span + 0.001, foil)[2] - interp(span - 0.001, foil)[2]
        lean = atan(rise / 0.002) * min(1, (span - 27.5) / 2)

    def point(t, side, upper=True):
        camber = 0
        shape = 5 * (0.2969 * sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t**3 - 0.1015 * t**4)
        if foil is WING:
            camber = 0.014 * sin(pi * t) - 0.006 * sin(2 * pi * t)
            shape *= 1 + 0.13 * sin(pi * t) ** 2 * (2 * t - 0.7)
        y = c * ((0.25 - t) * inc + camber + thick * shape * (1 if upper else -1))
        if foil is FIN:
            return y, span, le + c * t
        return side * (span - sin(lean) * y), h + cos(lean) * y, le + c * t

    return point


def skin(span, t, side, foil, upper=True):
    return section(span, foil)(t, side, upper)


def surface(poly):
    port = sum(pt[0] for pt in poly) < 0
    return [
        ((s - 53.0) / 42 if port else 1 - (s - 53.0) / 42, (y - 1.2) / 11.2) for _, y, s in poly
    ]


def hinge(span, foil):
    _, c, *_ = interp(span, foil)
    if foil is TAIL:
        return 1 - (1.64 - span * 0.097) / c
    if foil is FIN:
        return 1 - (2.66 - span * 0.15) / c
    width = interp(
        span, [(6.35, 1.25), (8.24, 1.35), (10.5, 1.35), (20.4, 1.19), (24.4, 0.89), (29.495, 0.68)]
    )[0]
    return 1 - width / c


def make_part(p, lo, hi, side, foil, mat, *, moving=False, fixed=False):
    wing = foil is WING
    cuts = {lo, hi, *(row[0] for row in foil if lo < row[0] < hi)}
    if wing and not moving:
        cuts.update(x + d for x in SLATS + SPOILERS for d in (-0.009, 0.009) if lo < x + d < hi)
    if lo >= 29.495:
        for a, b in zip(foil, foil[1:], strict=False):
            if a[0] >= lo:
                cuts.update(a[0] + (b[0] - a[0]) * i / 4 for i in (1, 2, 3))
    spans = subdivide([[s] for s in sorted(cuts)], 0.55)
    prev, prior, last = lo, [], None
    for span in spans:
        _, c, *_ = interp(span, foil)
        split = hinge(span, foil)
        edge = 1 if moving or fixed else split - 0.01 / c
        if moving:
            start = split + 0.012 / c
            bevel = 0.012 / c if wing else min(0.075 / c, (1 - start) * 0.045)
            path = [start + (1 - start) * (0.5 + 0.5 * cos(i * pi / 7)) for i in range(7)] + [
                start + bevel,
                start,
            ]
        else:
            rim = min(0.028, (0.115 if wing else 0.047) / c)
            slat = min(0.138, 0.72 / c)
            spoiler = edge - min(0.146, 0.84 / c)
            back = spoiler + 0.017 / c
            if wing and hi <= 29.495:
                front = slat + 0.015 / c
                path = [edge, (edge + back) * 0.5, back, spoiler]
                path += [front + (spoiler - front) * i / 11 for i in range(10, -1, -1)]
                path += [slat, (slat + rim) * 0.5, rim, rim * 0.44, rim * 0.11, 0]
            else:
                path = [rim + (edge - rim) * (0.5 + 0.5 * cos(i * pi / 15)) for i in range(15)] + [
                    rim,
                    rim * 0.44,
                    rim * 0.11,
                    0,
                ]
        point = section(span, foil)
        profile = [point(t, side) for t in path] + [point(t, side, False) for t in path[-2::-1]]
        if moving:
            upper, lower = profile[len(path) - 1], point(path[-1], side, False)
            profile[len(path) - 1] = tuple((a + b) * 0.5 for a, b in zip(upper, lower, strict=True))
        if moving and wing and hi < 10.5 and span == hi:
            trailing = profile[0][2]
            profile = [(x - side * (0.018 + 0.077 * (trailing - z)), h, z) for x, h, z in profile]
        row = p.row(profile)
        reverse = side > 0 and foil is not FIN
        if last is None:
            p.face(row, "Alloy", False, reverse=not reverse)
        else:
            n = len(path) - 1
            x = (prev + span) * 0.5
            for i in range(len(row)):
                j = (i + 1) % len(row)
                indices = [last[i], last[j], row[j], row[i]]
                near = min(i, 2 * n - i)
                far = min(j, 2 * n - j)
                t = (path[near] + path[far]) * 0.5
                finish = mat
                if j == 0:
                    finish = "Seal" if not moving and not fixed else "Alloy"
                elif not moving:
                    if t < rim and hi <= 29.495:
                        finish = "Titanium"
                    if wing and hi <= 29.495:
                        if (
                            SLATS[0] < x < SLATS[1] or SLATS[2] < x < SLATS[-1]
                        ) and slat < t < slat + 0.015 / c:
                            finish = "Alloy"
                        if t < slat and any(abs(x - k) < 0.009 for k in SLATS):
                            finish = "Alloy"
                        if (
                            i < n
                            and not fixed
                            and x < SPOILERS[-1]
                            and t > spoiler
                            and (
                                t < spoiler + 0.017 / c or any(abs(x - k) < 0.009 for k in SPOILERS)
                            )
                        ):
                            finish = "Alloy"
                elif j == n or i == n:
                    finish = "Seal"
                uv = None
                if foil is FIN:
                    uv = surface([p.vertices[k] for k in indices])
                elif wing:
                    uv = [
                        (prev / 32.5, 1 - prior[near]),
                        (prev / 32.5, 1 - prior[far]),
                        (span / 32.5, 1 - path[far]),
                        (span / 32.5, 1 - path[near]),
                    ]
                p.face(indices, finish, j != 0 and not (moving and (j == n or i == n)), uv, reverse)
        prev, prior, last = span, path, row
    p.face(last, "Alloy", False, reverse=reverse)


def actuator(base, panel, x, side):
    le, c, *_ = interp(x, WING)
    split = hinge(x, WING)
    z = le + c * split
    y = skin(x, split, side, WING, False)[1]
    r = 0.323 - 0.004 * x
    tail = 1.0 + c * (1 - split)
    rows = []
    for u, depth, scale in [
        (-2.27, 0.14, 0.05),
        (-1.96, 0.195, 0.53),
        (-1.55, 0.24, 0.86),
        (-0.89, 0.29, 1),
        (-0.23, 0.39, 1),
        (-0.055, 0.415, 0.992),
        (0.055, 0.42, 0.986),
        (0.26 * tail, 0.445, 0.9),
        (0.55 * tail, 0.475, 0.69),
        (0.77 * tail, 0.478, 0.41),
        (0.94 * tail, 0.49, 0.16),
        (tail, 0.49, 0.04),
    ]:
        sweep = 0.41 * side * max(0, 1 - abs(u)) if x > 10.5 else 0
        ring = []
        for a in range(16):
            dx = r * scale * cos(a * TAU / 16)
            dy = r * (scale * 1.29 * sin(a * TAU / 16) - depth)
            ring.append((x * side + dx, y + dy, z + u + sweep * dx))
        rows.append(ring)
    base.loft(rows[:6], lambda i: "Seal" if i < 0 else "Porcelain")
    panel.loft(rows[6:], lambda i: "Seal" if i < 0 else "Porcelain")
    base.tube(
        (x * side, y - r * 0.42, z - 0.22), (x * side, y - r * 0.42, z + 0.25), r * 0.91, "Seal", 16
    )


def control(
    root, base, name, side, foil, low, high, tracks=(), wicks=(), *, root_gap=0.011, tip_gap=0.011
):
    def pivot(span):
        t = hinge(span, foil)
        x, y, s = skin(span, t, side, foil)
        bx, by, _ = skin(span, t, side, foil, False)
        return (x + bx) * 0.5, by - 0.38 if tracks else (y + by) * 0.5, s

    axis = pivot(low)
    panel = Part(name, axis)
    mat = "Wing" if foil is WING else "Fin" if foil is FIN else "Porcelain"
    make_part(base, low, high, side, foil, mat)
    make_part(panel, low + root_gap, high - tip_gap, side, foil, mat, moving=True)
    for x in tracks:
        actuator(base, panel, x, side)
    for x in wicks:
        start = skin(x, 0.995, side, foil)
        panel.tube(start, (start[0], start[1], start[2] + 0.25), 0.012, "Seal", 6, 0.005)
    obj = panel.build(root)
    obj["hinge"] = [b - a for a, b in zip(axis, pivot(high), strict=True)]


def wings(root):
    base = Part("WingBox")
    for side, label in ((1, "R"), (-1, "L")):
        make_part(base, 1.61, 6.35, side, WING, "Wing", fixed=True)
        control(root, base, "JetFlap" + label + "1", side, WING, 6.35, 10.5, (7.86,))
        control(root, base, "JetFlap" + label + "2", side, WING, 10.5, 20.4, (12.75, 17.02))
        control(
            root,
            base,
            "JetRoll" + label + "3",
            side,
            WING,
            20.4,
            24.4,
            wicks=(23.92,),
            root_gap=0.045,
        )
        control(
            root,
            base,
            "JetRoll" + label + "4",
            side,
            WING,
            24.4,
            29.495,
            wicks=(26.37, 28.11, 28.75, 29.32),
        )
        make_part(base, 29.495, 32.374, side, WING, "Wing", fixed=True)
        base.loft(
            [
                [
                    (side * x, h + rh * cos(i * TAU / 12), z + rz * sin(i * TAU / 12))
                    for i in range(12)
                ]
                for x, h, z, rh, rz in [
                    (29.31, 3.048, 45.248, 0.033, 0.052),
                    (29.42, 3.092, 45.32, 0.057, 0.107),
                    (29.59, 3.158, 45.438, 0.063, 0.126),
                    (29.76, 3.228, 45.567, 0.055, 0.098),
                    (29.88, 3.274, 45.672, 0.027, 0.039),
                ]
            ],
            "Seal",
            reverse=side < 0,
        )
        base.ellipsoid(
            (side * 29.495, 3.12, 45.31),
            (0.088, 0.046, 0.072),
            "Mat_NavGreen" if side > 0 else "Mat_NavRed",
            16,
        )
        base.ellipsoid((side * 29.71, 3.192, 45.468), (0.071, 0.041, 0.054), "Mat_NavWhite", 16)
        make_part(base, 0.38, 1.4, side, TAIL, "Porcelain", fixed=True)
        control(
            root,
            base,
            "JetPitch" + label,
            side,
            TAIL,
            1.4,
            8.53,
            wicks=(7.08, 7.76, 8.42),
            root_gap=0.030,
            tip_gap=0.016,
        )
        make_part(base, 8.53, 9.395, side, TAIL, "Porcelain", fixed=True)
    make_part(base, 1.31, 2.52, 1, FIN, "Fin", fixed=True)
    control(root, base, "JetYaw", 1, FIN, 2.52, 11.93, wicks=(10.73, 11.36, 11.81), root_gap=0.038)
    make_part(base, 11.93, 12.041, 1, FIN, "Fin", fixed=True)
    cut_wells(base)
    base.build(root)
