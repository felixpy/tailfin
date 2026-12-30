"""Athletic outsole and toe spring on the shared crew boot last."""

from math import sin

from _shared.skinning import Z, ease
from hardware import boots
from mathutils import Vector
from rig import ANKLE, SIDES, WRIST, mirror
from trim import DARK, ICE, NYLON, ORANGE, SLATE, STITCH


def spring(y):
    return 0.015 * ease(0.14, 0.22, y)


def footprint(x, y, height):
    level = (y - 0.068) / 0.139
    half = 0.065 * (1 - abs(level) ** (2 / 0.674)) ** (0.793 * 0.5)
    return Vector((x * half * (0.931 + 0.15 * level), y, height + spring(y)))


def outsole(mesh, origin, bone, s):
    def base(t, v):
        y = -0.0708 + t * 0.2776
        x = (2 * v - 1) * 0.983
        edge = max(abs(x), abs(2 * t - 1))
        h = 0.005 + 0.0066 * ease(0.877, 1.0, edge)
        return origin + footprint(x, y, h), SLATE, bone, (x * 0.44, y * 7)

    mesh.grid(38, 17, base)

    def tread(i, band, dye):
        steps = (0, 0.07, 0.14, 0.34, 0.66, 0.86, 0.93, 1)
        spans = ((-0.956, -0.442), (-0.393, -0.024), (0.024, 0.393), (0.442, 0.956))
        start, stop = spans[band]

        def lug(u, v):
            along = steps[round(u * 7)]
            across = steps[round(v * 7)]
            x = start + across * (stop - start)
            y = -0.066 + 0.0191 * i + 0.0174 * along
            x += (0.77 - abs(x)) * sin(y * 61) * 0.093 * s
            y += (abs(x) - 0.5) * 0.019 * sin(11.3 * y - 0.965) * ease(0, 2, i) * ease(13, 11, i)
            joint = min(along, 1 - along, across, 1 - across)
            h = 0.0071 * ease(0.141, -0.006, joint)
            if 4 <= i <= 6 and band in (1, 2):
                h += 0.0031
            tone = dye * (0.612 + 0.388 * ease(0, 0.145, joint))
            return origin + footprint(x, y, h), tone, bone, (x * 0.44, y * 7)

        mesh.grid(7, 7, lug)

    for i in range(14):
        for band in range(4):
            dye = STITCH if band in (0, 3) else NYLON
            if (i in (1, 2, 3) and band in (1, 2)) or (
                i in (7, 8, 9) and band == (3 if s > 0 else 0)
            ):
                dye = ORANGE
            if i in (4, 5, 6) and band == (0 if s > 0 else 3):
                dye = ICE
            tread(i, band, dye)


def footwear(actor):
    cuff = len(actor.gloves.points)
    boots(actor)
    for i in range(cuff, len(actor.gloves.points)):
        x, y, z = actor.gloves.points[i]
        flare = ease(0.011, -0.032, z - WRIST.z)
        y += (y - WRIST.y) * 0.228 * flare
        actor.gloves.points[i] = (x, y, z)
        actor.gloves.colors[i] = (*SLATE * (0.84 + 0.24 * flare), 1.0)
    for i, (x, y, z) in enumerate(actor.boots.points):
        midsole = z - spring(y - ANKLE.y)
        if midsole < 0.024:
            dye = SLATE
        elif midsole < 0.035:
            dye = ICE
        elif midsole < 0.045:
            dye = ORANGE
        elif z > 0.206 or y > 0.122:
            dye = DARK
        else:
            dye = NYLON if abs(x) > ANKLE.x else SLATE
        actor.boots.colors[i] = (*dye, 1.0)
    for i, (_, _, z) in enumerate(actor.webbing.points):
        if z < 0.26:
            actor.webbing.colors[i] = (*DARK, 1.0)
    for i, (x, y, z) in enumerate(actor.seal.points):
        if z < 0.015:
            centre = ANKLE.x if x > 0 else -ANKLE.x
            actor.seal.points[i] = (
                centre + (x - centre) * 0.72,
                y,
                z + 0.008 + spring(y - ANKLE.y),
            )
    for s, side in SIDES:
        outsole(actor.seal, mirror(ANKLE, s) - Z * ANKLE.z, "Ankle" + side, s)
