from math import atan2, cos, pi, sin

from widebody_mesh import TAU, Part

SPAN = 10.5
HEIGHT = -3.37
INLET = 25.78
FAN_RADIUS = 118 * 0.0254 / 2

COWL = (
    (1.565, 1.507, 0, "Rubber"),
    (1.504, 1.507, 0, "Seal"),
    (1.48, 1.506, 0, "Vane"),
    (1.27, 1.502, 0, "Seal"),
    (1.258, 1.502, 0, "Rubber"),
    (0.731, 1.474, 0.065, "Seal"),
    (0.519, 1.472, 0.096, "Seal"),
    (0.505, 1.472, 0.097, "Alloy"),
    (0.474, 1.474, 0.099, "Vane"),
    (0.346, 1.482, 0.114, "Titanium"),
    (0.227, 1.512, 0.12, "Titanium"),
    (0.175, 1.544, 0.122, "Titanium"),
    (0.138, 1.591, 0.124, "Titanium"),
    (0.126, 1.642, 0.126, "Titanium"),
    (0.134, 1.689, 0.127, "Titanium"),
    (0.163, 1.735, 0.127, "Titanium"),
    (0.212, 1.774, 0.126, "Titanium"),
    (0.298, 1.817, 0.116, "Titanium"),
    (0.432, 1.858, 0.094, "Titanium"),
    (0.546, 1.883, 0.077, "Titanium"),
    (0.553, 1.884, 0.076, "Seal"),
    (0.605, 1.894, 0.071, "Gold"),
    (0.981, 1.941, 0.046, "Nacelle"),
    (1.646, 1.967, 0, "Nacelle"),
    (1.655, 1.967, 0, "Seal"),
    (2.288, 1.97, 0, "Nacelle"),
    (3.025, 1.961, 0, "Nacelle"),
    (3.862, 1.928, 0, "Nacelle"),
    (3.878, 1.927, 0, "Seal"),
    (4.254, 1.894, 0, "Nacelle"),
    (4.266, 1.893, 0, "Alloy"),
    (4.859, 1.818, 0, "Nacelle"),
    (5.573, 1.692, 0, "Nacelle"),
    (6.232, 1.504, 0, "Nacelle"),
    (6.287, 1.486, 0, "Alloy"),
    (6.31, 1.478, 0, "Titanium"),
    (6.307, 1.468, 0, "Titanium"),
    (6.262, 1.469, 0, "Vane"),
    (5.975, 1.488, 0, "Vane"),
    (5.858, 1.498, 0, "Vane"),
    (4.32, 1.573, 0, "Vane"),
    (3.26, 1.542, 0, "Rubber"),
    (2.38, 1.507, 0, "Seal"),
)

CORE = (
    (2.382, 0.431, "Rubber"),
    (2.54, 0.546, "Seal"),
    (2.6, 0.743, "Rubber"),
    (2.56, 0.777, "Vane"),
    (2.573, 0.804, "Alloy"),
    (2.94, 0.882, "Seal"),
    (3.891, 1.057, "Rubber"),
    (4.89, 1.121, "Seal"),
    (5.269, 1.11, "Vane"),
    (5.295, 1.107, "Seal"),
    (5.837, 1.043, "Thermal"),
    (6.121, 0.972, "Alloy"),
    (6.132, 0.969, "Vane"),
    (6.31, 0.92, "Alloy"),
    (6.332, 0.915, "Vane"),
    (6.334, 0.895, "Seal"),
    (6.386, 0.886, "Rubber"),
    (6.388, 0.901, "Thermal"),
    (6.716, 0.84, "Thermal"),
    (6.73, 0.835, "Titanium"),
    (6.726, 0.819, "Alloy"),
    (6.604, 0.826, "Vane"),
    (6.276, 0.822, "Rubber"),
)

PLUG = (
    (6.217, 0.657, "Rubber"),
    (6.674, 0.654, "Thermal"),
    (6.821, 0.634, "Thermal"),
    (6.887, 0.616, "Vane"),
    (6.899, 0.612, "Seal"),
    (7.041, 0.564, "Alloy"),
    (7.054, 0.559, "Thermal"),
    (7.572, 0.35, "Vane"),
    (8.138, 0.101, "Vane"),
    (8.19, 0.077, "Thermal"),
    (8.19, 0.065, "Alloy"),
    (7.783, 0.065, "Rubber"),
)

PYLON = (
    (1.52, 0.065, 1.845, 1.948),
    (1.58, 0.184, 1.789, 2.042),
    (1.814, 0.261, 1.739, 2.137),
    (2.426, 0.317, 1.628, 2.319),
    (3.218, 0.345, 1.233, 2.474),
    (4.26, 0.369, 0.962, 2.605),
    (5.41, 0.412, 0.87, 2.755),
    (5.888, 0.444, 0.84, 2.76),
    (6.315, 0.446, 0.8, 2.653),
    (6.749, 0.436, 0.796, 2.55),
    (7.264, 0.391, 0.811, 2.47),
    (8.281, 0.309, 0.906, 2.402),
    (8.668, 0.296, 0.975, 2.392),
    (9.54, 0.269, 1.45, 2.391),
    (10.531, 0.189, 1.932, 2.414),
    (11.203, 0.084, 2.124, 2.451),
    (11.396, 0.025, 2.176, 2.467),
)


def polar(z, r, a):
    return r * cos(a), r * sin(a), z


def ring(z, r, n):
    return [polar(z, r, j * TAU / n) for j in range(n)]


def lathe(part, stations, count):
    part.loft(
        [ring(z, r, count) for z, r, _ in stations],
        lambda i: stations[i + 1][2],
    )


def cowl_uv(poly):
    port = sum(x for x, _, _ in poly) < 0
    return [
        (z / 6.31 if port else 1 - z / 6.31, (0.75 if port else 0.25) + atan2(y, abs(x)) / TAU)
        for x, y, z in poly
    ]


def axial_seam(pod, rows, j, inward):
    previous = None
    for row in rows:
        points = []
        for k in (j - 1, (j + 1) % len(row)):
            x, y, z = (
                0.964 * a + 0.036 * b
                for a, b in zip(pod.vertices[row[j]], pod.vertices[row[k]], strict=True)
            )
            scale = 0.999 if inward else 1.001
            points.append((x * scale, y * scale, z))
        current = pod.row(points)
        if previous:
            pod.bridge(
                previous, current, "Rubber" if inward else "Seal", reverse=inward, closed=False
            )
        previous = current


def nacelle(pod):
    rows = []
    for z, r, rake, mat in COWL:
        row = pod.row(
            [
                (x, y * (1 - 0.124 * max(0, r - 1.62) ** 2), z - rake * y / r)
                for x, y, _ in ring(z, r, 80)
            ]
        )
        if rows:
            pod.bridge(rows[-1], row, mat, mapper=cowl_uv if mat == "Nacelle" else None)
        rows.append(row)
    pod.bridge(rows[-1], rows[0], "Rubber")
    for i in range(0, 80, 10):
        axial_seam(pod, rows[2:7][::-1], i, True)
    for i in (59, 61):
        axial_seam(pod, rows[24:34], i, False)


def guide_vanes(pod):
    for j in range(48):
        a = j * TAU / 48
        pod.loft(
            [
                [
                    polar(z + dz, r, a + twist + da)
                    for dz, da in ((0, 0), (0.19, 0.045), (0.41, 0.05), (0.2, 0.025))
                ]
                for z, r, twist in ((2.523, 0.482, 0.082), (2.615, 1.55, 0))
            ],
            "Alloy",
            cap=False,
        )
    for j in range(36):
        a = j * TAU / 36
        pod.loft(
            [
                [
                    polar(z, r, a + d)
                    for d, r in ((-0.006, radius), (0, radius - 0.026), (0.006, radius))
                ]
                for z, radius in ((4.35, 1.577), (5.882, 1.506), (6.21, 1.484))
            ],
            "Vane",
            cap=False,
            reverse=True,
        )
    for j in range(96):
        a = j * TAU / 96
        pod.loft(
            [
                [polar(z, r, a + d) for z, d in ((6.27, 0), (6.442, 0.039), (6.435, 0.049))]
                for r in (0.644, 0.836)
            ],
            "Seal",
            reverse=True,
            cap=False,
            smooth=False,
        )


def mount(pod, side):
    section = (
        (1, 0.58),
        (0.994, 0.78),
        (0.899, 0.911),
        (0.666, 0.981),
        (0.324, 1),
        (-0.324, 1),
        (-0.666, 0.981),
        (-0.899, 0.911),
        (-0.994, 0.78),
        (-1, 0.58),
        (-0.93, 0.25),
        (-0.859, 0.143),
        (-0.767, 0.046),
        (-0.645, 0.011),
        (-0.51, 0),
        (0.51, 0),
        (0.645, 0.011),
        (0.767, 0.046),
        (0.859, 0.143),
        (0.93, 0.25),
    )

    def section_at(z, w, low, high):
        return [(u * w, low + v * (high - low), z) for u, v in section]

    def shield(j):
        return "Thermal" if 11 <= j < 18 else "Porcelain"

    rings = [section_at(*PYLON[0])]
    finishes = []
    for i, station in enumerate(PYLON[1:], start=1):
        finishes.append("Porcelain" if i < 7 else shield if i < 14 else "Alloy")
        if i in (4, 5, 6, 8, 10, 12, 14):
            previous = PYLON[i - 1]
            t = 0.008 / (station[0] - previous[0])
            joint = [b + t * (a - b) for a, b in zip(previous, station, strict=True)]
            rings.append(section_at(*joint))
            finishes.append("Alloy" if i < 10 else "Vane")
        rings.append(section_at(*station))
    pod.loft(rings, lambda i: finishes[i])
    for sign in (-1, 1):
        pod.loft(
            [
                [(sign * w, y, z) for w, y in ((root, h), (tip, h - 0.01), (root, h + 0.034))]
                for z, root, tip, h in (
                    (6.38, 0.387, 0.435, 1.672),
                    (6.85, 0.39, 0.549, 1.668),
                    (7.722, 0.311, 0.498, 1.643),
                    (8.416, 0.264, 0.333, 1.609),
                )
            ],
            "Alloy",
            reverse=sign < 0,
            smooth=False,
        )

    for angle, chine in (
        (
            pi / 2 + side * 0.76,
            (
                (1.892, 1.91, 1.416),
                (2.12, 2.058, 1.16),
                (2.456, 2.236, 0.683),
                (2.633, 2.289, 0.326),
            ),
        ),
        (
            pi / 2 - side * 0.75,
            (
                (2.426, 1.926, 0.794),
                (2.531, 2.015, 0.704),
                (2.748, 2.135, 0.518),
                (2.896, 2.184, 0.371),
            ),
        ),
    ):
        pod.loft(
            [
                [
                    polar(z + chord * fraction, radius, angle + da)
                    for fraction, da in ((0, 0), (0.26, -0.008), (1, 0), (0.26, 0.008))
                ]
                for z, radius, chord in chine
            ],
            "Porcelain",
            reverse=True,
        )
    pod.tube((0, -1.912, 3.456), (0, -2.018, 3.575), 0.069, "Alloy", 10, 0.038)
    pod.tube((0, -2.008, 3.568), (0, -2.087, 3.65), 0.038, "Vane", 10, 0.029)


def spinner(fan):
    def nose(r):
        return 1.016 + 2.446 * r**2 + 7.2 * r**4

    rings = [
        (nose(r), r, "Seal")
        for r in (0.004, 0.049, 0.09, 0.13, 0.17, 0.21, 0.25, 0.29, 0.33, 0.36, 0.381)
    ]
    lathe(
        fan,
        [
            *rings,
            (1.654, 0.389, "Seal"),
            (1.669, 0.391, "Vane"),
            (1.828, 0.399, "Seal"),
            (2.374, 0.429, "Seal"),
        ],
        56,
    )
    last = None
    for i in range(105):
        t = i / 104
        angle = 2.534 - t * 1.575 * TAU
        radius = 0.015 + t * 0.297
        width = 0.0096 * min(1, 0.075 + 5.7 * t)
        row = fan.row([polar(nose(r) - 0.002, r, angle) for r in (radius - width, radius + width)])
        if last is not None:
            fan.bridge(last, row, "Porcelain", closed=False)
        last = row


def blades(fan):
    profile = (
        (0, 0),
        (0.02, 0.39),
        (0.155, 0.845),
        (0.366, 1),
        (0.64, 0.743),
        (0.921, 0.199),
        (1, 0),
        (0.69, -0.619),
        (0.38, -1),
        (0.133, -0.832),
        (0.018, -0.416),
    )

    def finish(i):
        if i < 0:
            return "Seal"
        return lambda j: "Alloy" if j in (0, 10) else "Vane"

    for i in range(22):
        rings = []
        for j in range(14):
            t = j / 13
            radius = 0.378 + (FAN_RADIUS - 0.378) * t
            lead = i * TAU / 22 + 0.057 * sin(TAU * (t - 0.116)) - 0.007 * t
            z = 1.835 + 0.138 * sin(pi * t) - 0.183 * t - 0.058 * sin(TAU * t)
            depth = 0.427 - 0.181 * t
            width = 0.15 + 0.185 * sin(1.68 * t)
            thickness = 0.022 - 0.014 * t
            rings.append(
                [
                    polar(
                        z + depth * u - 0.062 * sin(pi * u) + thick * thickness * t,
                        radius,
                        lead - width * u + thick * thickness * (1 - 0.77 * t) / radius,
                    )
                    for u, thick in profile
                ]
            )
        fan.loft(rings, finish)


def engine(side, parent):
    label = "R" if side == 1 else "L"
    pod = Part("Trent_" + label, (0, 0, 0))
    nacelle(pod)
    lathe(pod, CORE, 60)
    lathe(pod, PLUG, 52)
    guide_vanes(pod)
    mount(pod, side)
    fan = Part("Rotor_" + label, (0, 0, 1.93))
    spinner(fan)
    blades(fan)
    for part in (pod, fan):
        part.build(parent).location = side * SPAN, Part.centre - INLET - part.pivot[2], HEIGHT
