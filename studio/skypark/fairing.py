"""Wraparound shield, carbon chin bar and shell over a close-fitting liner."""

from math import cos, pi, sin

from _shared.skinning import TAU, X, Y, Z, color, ease, lens, spline
from hardware import cord, disc
from mathutils import Vector
from rig import SIDES
from trim import DARK, ICE, MIRROR, NYLON, ORANGE, SLATE, WHITE

HEAD = "Helmet"
PROFILE = [
    (0, 1.576, 0.084, 0.028, 0.109),
    (1, 1.587, 0.099, 0.033, 0.120),
    (2, 1.622, 0.109, 0.032, 0.132),
    (3, 1.671, 0.116, 0.023, 0.141),
    (4, 1.724, 0.119, 0.014, 0.145),
    (5, 1.767, 0.114, 0.008, 0.139),
    (6, 1.806, 0.099, 0.003, 0.121),
    (7, 1.834, 0.072, 0, 0.087),
    (8, 1.851, 0.039, -0.002, 0.047),
    (9, 1.857, 0.001, -0.002, 0.001),
]


def point(t, angle, lift=0):
    level, width, centre, radius = spline(PROFILE, t)
    rear = ease(0.36, -1, cos(angle))
    level += rear * 0.064 * ease(4.6, 0, t)
    x = sin(angle) * (width + lift)
    y = centre + cos(angle) * (radius + lift)
    return Vector((x, y, level))


def shield(actor):
    def glass(u, v):
        f = abs(2 * v - 1)
        a = (v - 0.5) * (2.66 + 0.37 * sin(u * pi) + 0.231 * u)
        lower = 2.11 + 1.326 * f**2.68 + 0.15 * sin(f * pi)
        upper = 5.231 - 0.497 * f**2 - 0.578 * f**6
        lift = 0.004 + 0.007 * sin(pi * u) * cos(f * pi * 0.5)
        p = point(lower + u * (upper - lower), a, lift)
        tone = color("101929").lerp(color("263f58"), ease(0.25, 0.95, u))
        return p, tone, HEAD, (v, u)

    actor.visor.grid(27, 84, glass)
    for i in (0, 1):
        path = [glass(i, j / 84)[0] for j in range(85)]
        cord(actor.seal, path, 0.0043, DARK, HEAD, sides=8)
        path = [glass(j / 24, i)[0] for j in range(25)]
        cord(actor.seal, path, 0.0046, DARK, HEAD, sides=8)
    for s, _ in SIDES:
        p = point(3.854, s * 1.594, 0.004)
        axis = X * s
        for surface, h, r, t, dye in (
            (actor.seal, 0, 0.024, 0.010, DARK),
            (actor.polymer, 0.005, 0.019, 0.006, NYLON),
            (actor.metal, 0.009, 0.009, 0.002, MIRROR),
            (actor.metal, 0.010, 0.006, 0.002, DARK),
            (actor.metal, 0.012, 0.003, 0.002, MIRROR),
        ):
            disc(surface, p + axis * h, axis, r, t, dye, HEAD, 26)
        line = [
            point(2.704 + 0.677 * q, s * (1.347 + 0.299 * q), 0.002)
            for q in (j / 10 for j in range(11))
        ]
        cord(actor.seal, line, 0.006, SLATE, HEAD)
        cord(actor.polymer, [p + axis * 0.005 for p in line], 0.002, ORANGE, HEAD)


def details(actor):
    for s, _ in SIDES:
        for level, angle in ((1.62, 1.496), (1.56, 2.37), (2.12, 2.866)):
            p = point(level, angle * s)
            normal = Vector((sin(angle) * s, cos(angle), -0.12)).normalized()
            disc(actor.metal, p, normal, 0.0046, 0.0038, SLATE, HEAD, 14)
            disc(actor.metal, p + normal * 0.002, normal, 0.0022, 0.002, MIRROR, HEAD, 10)
        pts = [
            point(6.29 - 0.19 * t, pi + s * (0.13 + 0.492 * t), 0.001)
            for t in (j / 17 for j in range(18))
        ]
        cord(actor.seal, pts, 0.0046, SLATE, HEAD, ref=Z, ratio=0.68)
        cord(actor.shell, [p + 0.004 * Z - 0.001 * Y for p in pts], 0.0033, WHITE, HEAD)
        for j in range(3):
            points = [
                point(0.95 + j * 0.321 + 0.095 * t, s * (0.053 + t * 0.325), 0.001)
                for t in (i / 13 for i in range(14))
            ]
            cord(actor.seal, points, 0.0025, SLATE, HEAD)
        crest = [point(2.065, pi, 0.0014), point(1.559, pi + s * 0.126, 0.0014)]
        cord(actor.polymer, crest, 0.003, NYLON, HEAD)
    disc(actor.polymer, point(1.461, pi, 0.0014), -Y, 0.0038, 0.0024, ORANGE, HEAD, 16)


def helmet(actor):
    lens(actor.seal, Vector((0, 0.029, 1.674)), (X, Y, Z), (0.098, 0.110, 0.112), DARK, HEAD, 32)

    def shell(u, v):
        return point(9 * u, TAU * v), WHITE, HEAD, (v, u)

    def lip(u, v):
        a = TAU * v
        p = point(0, a, -0.015 * (1 - u)) - Z * (0.011 * sin(pi * u))
        return p, DARK, HEAD, (v * 2, u * 0.1)

    actor.shell.grid(54, 99, shell, closed=True, caps=True)
    actor.seal.grid(6, 96, lip, closed=True, wrap=2)
    for t, r, dye in ((0, 0.0064, DARK), (0.655, 0.0014, ICE)):
        cord(actor.seal, [point(t, TAU * i / 96) for i in range(97)], r, dye, HEAD)
    shield(actor)
    details(actor)
