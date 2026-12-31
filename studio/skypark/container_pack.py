"""Reserve and main containers, closing flaps, binding and pilot-chute pouch."""

from math import asin, atan2, cos, pi, sin

from _shared.skinning import TAU, X, Y, Z, blend, ease, spline, sweep
from hardware import bead, cord, disc, soft
from mathutils import Vector
from rig import SIDES
from trim import DARK, ICE, MIRROR, NYLON, ORANGE, SLATE, STITCH, WHITE

PROFILE = [
    (0, 1.027, 0.109, -0.155, 0.048),
    (1, 1.050, 0.144, -0.161, 0.079),
    (2, 1.097, 0.156, -0.167, 0.094),
    (3, 1.203, 0.155, -0.171, 0.101),
    (4, 1.278, 0.154, -0.177, 0.090),
    (5, 1.337, 0.161, -0.181, 0.096),
    (6, 1.421, 0.154, -0.184, 0.086),
    (7, 1.477, 0.140, -0.180, 0.073),
    (8, 1.498, 0.112, -0.165, 0.054),
    (9, 1.500, 0.091, -0.138, 0.035),
]


def mount(t):
    return blend("Spine", "Chest", 0.28 + 0.72 * ease(0.9, 4.9, t))


def skin(t, angle, extra=0):
    z, w, mid, r = spline(PROFILE, t)
    fold = 0.0015 * sin(17 * angle + 1.7 * t) * sin(2.2 * t - 7 * angle)
    fold += 0.0013 * cos(6.1 * t + 1.25 * sin(5 * angle))
    fold += 0.0016 * sin(6.8 * t + 3 * sin(1.88 * t + 5 * angle)) * sin(3 * angle)
    x = (w + fold + extra) * soft(sin(angle), 0.505)
    y = mid + (r + fold + extra + 0.021 * ease(0, 1, cos(angle))) * soft(cos(angle), 0.536)
    point = Vector((x, y, z))
    shade = (0.891 + 31.5 * fold) * (0.91 + 0.09 * cos(5 * angle))
    return point, shade


def flap(actor):
    def body(u, v):
        t = 9 * u
        theta = TAU * v
        a = atan2(soft(sin(theta), 1.98), soft(cos(theta), 1.86))
        p, val = skin(t, a)
        tint = NYLON.lerp(SLATE, ease(0.12, 0.28, abs(v - 0.5)))
        return p, tint * val, mount(t), (v * 3, u * 2.6)

    actor.webbing.grid(61, 92, body, closed=True, caps=True, wrap=3)
    for level, bend, radius in ((1.63, -0.12, 0.0035), (3.78, 0.419, 0.0039), (6.1, 0.37, 0.0034)):

        def seam(v, level=level, bend=bend):
            return level + bend * (sin(v * pi) ** 2 - 0.5)

        for offset, lift, r, dye in ((0, 0.001, radius, DARK), (0.076, 0.002, 0.0014, STITCH)):
            arc = [
                skin(seam(v) + offset, pi + (v - 0.5) * 3.2, lift)[0]
                for v in (i / 73 for i in range(74))
            ]
            cord(actor.webbing, arc, r, dye, lambda v, seam=seam: mount(seam(v)))

    for s, _ in SIDES:

        def binding(u, v, s=s):
            t = 0.703 + 7.65 * u
            _, half, _, _ = spline(PROFILE, t)
            x = 0.076 + 0.014 * ease(7, 1, t) + (v - 0.5) * 0.019
            a = pi - s * asin((x / half) ** (1 / 0.505))
            p, shade = skin(t, a)
            up = skin(t + 0.003, a)[0] - p
            across = skin(t, a + 0.003)[0] - p
            normal = up.cross(across).normalized()
            lift = (0.0047 + 0.0019 * sin(pi * v)) * ease(0, 0.024, min(u, 1 - u))
            return p + normal * lift, ORANGE * (shade + 0.14), mount(t), (v * 0.15, u * 2.28)

        actor.webbing.grid(69, 7, binding, flip=s > 0)
        for v in (0, 1):
            line = [binding(i / 69, v)[0] for i in range(70)]
            cord(actor.webbing, line, 0.002, ORANGE * 0.58, lambda u: mount(0.703 + 7.65 * u))
        for h in (0.166, 0.191, 0.816):
            line = [binding(h, i / 7)[0] - Y * 0.0013 for i in range(8)]
            cord(actor.webbing, line, 0.00155, ICE, mount(0.703 + 7.65 * h), sides=4)
        for h in (0.126, 0.67):
            p, _, bone, _ = binding(h, 0.5)
            disc(actor.metal, p, -Y, 0.0049, 0.004, MIRROR, bone, 14)
        outer = [skin(t, pi - s * 1.117, 0.0022)[0] for t in (1.56 + i * 0.095 for i in range(65))]
        cord(actor.webbing, outer, 0.0031, DARK, lambda u: mount(1.56 + 6.08 * u))

        for height, dye in ((6.988, WHITE), (6.764, ICE)):
            crest = [
                skin(height - v * 0.36, pi + s * v * v * 0.056, 0.004)[0]
                for v in (i / 14 for i in range(15))
            ]
            cord(actor.webbing, crest, 0.0038, dye, "Chest")


def pouch(actor):
    joint = mount(0.75)
    points = [
        Vector((0.14 * k, -0.209 - 0.023 * (1 - k * k), 1.041)) for k in (-1, -0.85, 0, 0.85, 1)
    ]
    sweep(
        actor.webbing,
        points,
        [0.026, 0.032, 0.032, 0.032, 0.028],
        SLATE,
        joint,
        steps=34,
        sides=25,
        flutes=0.058,
        ratio=1.255,
        uv_scale=2,
    )
    for s, _ in SIDES:
        p = points[0 if s < 0 else -1]
        bead(actor.webbing, p, Y, Z, 0.027, 0.035, 0.004, NYLON, joint)
    endcap = points[-1] + 0.017 * X
    disc(actor.polymer, endcap, X, 0.019, 0.044, DARK, joint, 26)
    disc(actor.polymer, endcap + X * 0.024, X, 0.017, 0.012, ORANGE, joint, 26)


def pack(actor):
    sweep(
        actor.webbing,
        [
            (0, -0.104, 1.014),
            (0, -0.099, 1.061),
            (0, -0.109, 1.201),
            (0, -0.124, 1.311),
            (0, -0.133, 1.439),
            (0, -0.132, 1.465),
        ],
        [0.045, 0.064, 0.068, 0.066, 0.065, 0.051],
        DARK,
        lambda t: blend("Spine", "Chest", ease(0.213, 0.67, t)),
        ref=X,
        ratio=2.18,
        steps=29,
        sides=37,
        flutes=0.021,
        uv_scale=3,
    )
    flap(actor)
    pouch(actor)
