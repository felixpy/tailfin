"""Profiled, rigid skinned parts for the flight robot. Dimensions are in metres."""

from math import copysign, cos, sin

from _shared.skinning import TAU, X, Z, color, lens
from mathutils import Vector

PEARL = "e6e6dd"
PORCELAIN = "f8f5e9"
ASH = "9ba4a9"
INK = "212a34"
SEAL = "101822"
ALLOY = "818c92"
BRASS = "c78d53"
RESCUE = "ed5724"


def loft(surface, joint, start, end, sections, tint, *, ref=X, power=1, sides=16):
    """A section specifies axial fraction, two radii, and optional transverse offset."""
    start, end = Vector(start), Vector(end)
    axis = (end - start).normalized()
    if abs(axis.dot(ref)) > 0.98:
        ref = Z
    x = (ref - axis * ref.dot(axis)).normalized()
    y = x.cross(axis)
    length = (end - start).length
    rows = len(sections) - 1

    def signed(v):
        return copysign(abs(v) ** power, v)

    def point(u, v):
        t, a, b, *offset = sections[round(u * rows)]
        c, s = signed(cos(v * TAU)), signed(sin(v * TAU))
        p = start.lerp(end, t) + x * (a * c) + y * (b * s)
        if offset:
            p += x * offset[0] + y * offset[1]
        tint_here = tint(t, c, s) if callable(tint) else tint
        return p, color(tint_here), joint, (v * 1.5, t * length * 6)

    surface.grid(rows, sides, point, closed=True, caps=True, wrap=1.5)


def ferrule(surface, joint, a, b, radius, tint, *, sides=16, chamfer=0.13):
    r, inset = radius, radius * (1 - chamfer)
    loft(
        surface,
        joint,
        a,
        b,
        [(0, inset, inset), (0.09, r, r), (0.91, r, r), (1, inset, inset)],
        tint,
        sides=sides,
    )


def cap(surface, joint, p, axis, radius, depth, tint, *, sides=16):
    ferrule(
        surface, joint, p - axis * depth * 0.5, p + axis * depth * 0.5, radius, tint, sides=sides
    )


def plate(surface, joint, center, size, tint, *, axis=Z, ref=X, power=0.31, sides=16):
    x, y, z = (dim * 0.5 for dim in size)
    start = Vector(center) - axis * z
    loft(
        surface,
        joint,
        start,
        start + axis * (2 * z),
        [
            (0, x * 0.85, y * 0.85),
            (0.08, x * 0.984, y * 0.984),
            (0.22, x, y),
            (0.78, x, y),
            (0.92, x * 0.984, y * 0.984),
            (1, x * 0.85, y * 0.85),
        ],
        tint,
        ref=ref,
        power=power,
        sides=sides,
    )


def bearing(actor, joint, p, axis, r, length, *, detail=True):
    a = p + axis * length
    ferrule(actor.rubber, joint, p - axis * length, a, r, INK, sides=20)
    for offset, radius, width, surface, tint in (
        (0.02, 0.88, 0.14, actor.metal, ALLOY),
        (0.09, 0.71, 0.09, actor.rubber, SEAL),
        (0.118, 0.58, 0.11, actor.shell, ASH),
        (0.17, 0.32, 0.094, actor.metal, BRASS),
        (0.205, 0.16, 0.06, actor.rubber, INK),
    ):
        cap(surface, joint, a + axis * offset * r, axis, radius * r, width * r, tint)
    if detail:
        guide = axis.orthogonal().normalized()
        for i in range(6):
            angle = TAU * i / 6
            delta = guide * cos(angle) + axis.cross(guide) * sin(angle)
            cap(
                actor.rubber,
                joint,
                a + axis * 0.095 * r + delta * r * 0.782,
                axis,
                0.041 * r,
                0.032 * r,
                INK,
                sides=7,
            )


def ball(surface, joint, p, radius, tint, steps=16):
    lens(surface, Vector(p), (X, Z.cross(X), Z), (radius,) * 3, color(tint), joint, steps)
