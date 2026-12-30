"""Colour blocking, stretch yoke, gloves, altimeter and non-slip boot tread."""

from collections import Counter
from math import atan2, cos, pi, sin
from types import SimpleNamespace

from _shared.skinning import TAU, X, Y, Z, blend, ease
from fabric import tailor
from footwear import footwear
from hardware import bead, cord, disc
from mathutils import Vector
from panels import tailor_panels
from rig import SIDES, WRIST, mirror
from stitch import cuts, piping
from trim import DARK, ICE, MIRROR, NYLON, ORANGE, RED, SLATE, WHITE


def shoulders(actor):
    tailor_panels(actor)
    points, weights, faces = actor.pattern
    suit = actor.cloth
    edges = Counter(
        tuple(sorted((a, b)))
        for _, face, _ in faces
        for a, b in zip(face, (*face[1:], face[0]), strict=True)
    )
    rim = {i for (i, _), count in edges.items() if count == 1 and points[i].z > 1.40}
    rim.update(j for (_, j), count in edges.items() if count == 1 and points[j].z > 1.40)
    rim = sorted(rim, key=lambda i: atan2(points[i].x, points[i].y))
    count = len(rim)

    def collar(u, v):
        i = rim[round(v * count) % count]
        p = points[i]
        theta = atan2(p.x, p.y)
        t = sin(pi * u)
        q = Vector((0.086 * sin(theta), 0.084 * cos(theta) + 0.009, 1.568))
        h = p.lerp(q, u) + Z * (0.006 * t)
        return h, SLATE * (0.82 + 0.2 * t), blend(weights[i], "Nape", u), (v * 2, u * 0.2)

    suit.grid(7, count, collar, closed=True, wrap=2)
    bead(actor.seal, Vector((0, 0.009, 1.568)), X, Y, 0.086, 0.084, 0.007, DARK, "Nape", 51)

    def gaiter(u, v):
        a = TAU * v
        r = 0.079 - 0.011 * sin(pi * u) + 0.002 * cos(28 * u + 3 * a)
        p = Vector((sin(a) * r, 0.011 + cos(a) * r, 1.543 + 0.126 * u))
        return p, DARK, blend("Nape", "Helmet", u), (v * 2, u * 0.5)

    actor.seal.grid(18, 40, gaiter, closed=True, wrap=2)


def markings(actor, s):
    sleeve = cuts(actor, "sleeve", "arm", side=s)
    leg = cuts(actor, "leg", "thigh", side=s)

    def beneath_band(p, direction, lift):
        centre, weights = leg(p, direction, lift)
        return centre - direction * (0.00365 * ease(0.778, 0.792, p.z)), weights

    piping(
        actor,
        beneath_band,
        [
            mirror((0.19, 0.045 - 0.052 * sin(5.5 * u), 0.29 + 0.58 * u), s)
            for u in (j / 64 for j in range(57))
        ],
        s * X,
        NYLON,
    )
    piping(
        actor,
        sleeve,
        [mirror((0.28, -0.034 + 0.023 * cos(j * 0.14), 0.981 + 0.0082 * j), s) for j in range(54)],
        s * X,
        RED,
    )

    def flash(u, v):
        angle = -1.02 + 2.078 * v
        normal = X * (s * cos(angle)) + Y * sin(angle)
        z = 1.449 - 0.042 * sin(angle) - 0.016 * abs(2 * v - 1) + 0.022 * u
        p, w = sleeve(mirror((0.214, -0.012, z), s), normal, 0.00145)
        return p, ICE, w, (v * 0.76, u * 0.16)

    actor.webbing.grid(7, 49, flash, flip=s > 0)


def guards(actor):
    gloves = actor.gloves
    weights = [{} for _ in gloves.points]
    for name, groups in gloves.groups.items():
        for amount, ids in groups.items():
            for i in ids:
                weights[i][name] = amount / 1024
    points = [Vector(p) for p in gloves.points]
    surface = SimpleNamespace(pattern=(points, weights, [("glove", f, ()) for f in gloves.faces]))
    for i, rgba in enumerate(gloves.colors):
        gloves.colors[i] = (*SLATE * (0.53 + 15 * rgba[0]), 1.0)

    for s, side in SIDES:
        wrist = mirror(WRIST, s)
        fit = cuts(surface, "glove", side=s)
        axis = s * X

        def knuckles(u, v, fit=fit, wrist=wrist, axis=axis):
            lateral = (v - 0.5) * (0.065 - 0.009 * u)
            z = -0.079 + 0.040 * u + 0.005 * abs(2 * v - 1)
            edge = min(u, 1 - u, v, 1 - v)
            rib = 0.003 * sin(v * 4 * pi) ** 2 * ease(0.5, 0.14, u)
            lift = 0.0004 + (0.0031 + rib) * ease(0, 0.107, edge)
            p, w = fit(wrist + Y * lateral + Z * z, axis, lift)
            tint = DARK.lerp(NYLON, ease(0, 0.149, edge))
            return p, tint, w, (v * 0.25, u * 0.22)

        actor.seal.grid(15, 26, knuckles, flip=s > 0)
        for height, dye in ((0.482, ICE), (0.679, ORANGE)):
            stripe = [knuckles(height + 0.092 * abs(j) / 7, 0.50 + 0.041 * j) for j in range(-7, 8)]
            cord(
                actor.gloves,
                [p + axis * 0.001 for p, *_ in stripe],
                0.0017,
                dye,
                lambda t, stripe=stripe: stripe[round(t * 14)][2],
                sides=5,
            )
        bead(actor.gloves, wrist - Z * 0.032, X, Y, 0.0375, 0.0437, 0.0028, DARK, "Wrist" + side)


def dial(actor):
    s = -1
    p = mirror(WRIST, s) - X * 0.045 - Y * 0.011 + Z * 0.048
    b = "ForearmL"
    for mesh, h, r, dye in (
        (actor.polymer, 0.002, 0.035, DARK),
        (actor.metal, 0.007, 0.032, MIRROR),
        (actor.polymer, 0.010, 0.030, DARK),
        (actor.polymer, 0.011, 0.028, WHITE),
    ):
        disc(mesh, p - X * h, -X, r, 0.005, dye, b, 36)
    for i in range(24):
        q = i / 24 * TAU
        axis = Y * sin(q) + Z * cos(q)
        a = p - X * 0.014 + axis * 0.025
        cord(
            actor.polymer,
            [a, a - axis * (0.006 if i % 2 else 0.003)],
            0.0011,
            RED if i < 5 else DARK,
            b,
            sides=4,
        )
    a = p - X * 0.015
    cord(actor.polymer, [a + Y * 0.003, a - Y * 0.015 - Z * 0.013], 0.0015, DARK, b)
    disc(actor.metal, a, -X, 0.003, 0.004, RED, b, 10)


def dress(actor):
    tailor(actor)
    shoulders(actor)
    tailor(actor, gloves=True)
    guards(actor)
    footwear(actor)
    dial(actor)
    for s, _ in SIDES:
        markings(actor, s)
