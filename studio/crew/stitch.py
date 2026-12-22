"""Pattern pieces which inherit the skin weights of the fabric they sit on."""

from math import cos, pi, sin

from _shared.skinning import TAU, X, Y, Z, blend, color, spline
from hardware import ALLOY, KHAKI, RUBBER, SAGE, STEEL, cord, disc, plate
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform, closest_point_on_tri


def cuts(actor, *names, side=None):
    points, weights, faces = actor.pattern
    selection = [
        (f[0], f[j], f[j + 1])
        for name, f, _ in faces
        if name in names and (side is None or side * points[f[0]].x > 0)
        for j in range(1, len(f) - 1)
    ]
    tree = BVHTree.FromPolygons(points, selection, all_triangles=True)

    def fit(p, direction, lift=0.003):
        hit, normal, index, _ = tree.ray_cast(p + 0.353 * direction, -direction, 0.69)
        if hit is None:
            hit, normal, index, _ = tree.find_nearest(p)
        face = selection[index]
        a, b, c = (points[i] for i in face)
        coords = barycentric_transform(closest_point_on_tri(hit, a, b, c), a, b, c, X, Y, Z)
        joints = {}
        for i, factor in zip(face, coords, strict=True):
            for k, v in weights[i].items():
                joints[k] = joints.get(k, 0) + v * factor
        return hit + normal * lift, joints

    return fit


def web(mesh, path, width, lateral, tint, joint, *, rim=True):
    """Rounded fabric binding, with a taper at both rolled edges."""
    knots = [(i, *p) for i, p in enumerate(path)]
    steps = len(path) * 5

    def at(t):
        return Vector(spline(knots, t * (len(knots) - 1)))

    def vertex(t, v):
        p = at(t)
        axis = (at(t + 0.0003) - at(t - 0.0003)).normalized()
        guide = lateral(t) if callable(lateral) else lateral
        out = axis.cross(guide).normalized()
        x = out.cross(axis)
        h = width * (v - 0.5)
        point = p + x * h + out * (0.0025 * sin(v * pi))
        return (
            point,
            tint * (0.81 + 0.19 * sin(v * pi)),
            joint(t) if callable(joint) else joint,
            (v * 0.21, t * 2.28),
        )

    mesh.grid(steps, 7, vertex)
    if rim:
        for i in [0, 1]:
            line = [vertex(j / steps, i)[0] for j in range(steps + 1)]
            cord(mesh, line, 0.0029, tint * 0.75, joint, sides=5)


def pocket(actor, origin, normal, bone, width, height, depth, tint, *, flap=True, zipper=False):
    x = normal.cross(Z).normalized()
    up = x.cross(normal).normalized()
    axes = x, normal, up
    mesh = actor.webbing
    plate(
        mesh,
        origin - normal * 0.009,
        (width * 0.982, 0.027, height * 0.994),
        tint * 0.726,
        bone,
        basis=axes,
        bevel=0.013,
    )

    def fabric(u, v):
        edge = min(u, 1 - u, v, 1 - v)
        rise = sin(u * pi) ** 0.39 * sin(v * pi) ** 0.39
        fold = 0.0017 * sin(21 * u + 3 * sin(9 * v)) + 0.0018 * sin(34 * v + u * 5)
        z = (u - 0.5) * height
        p = origin + x * (width * (v - 0.5)) + up * z
        lift = (depth * 0.521 + fold) * rise + min(edge * 10, 1) * 0.45 * depth - 0.002
        return (
            p + normal * lift,
            tint * (0.777 + rise * 0.211 + fold * 19),
            bone,
            (v * 0.722, u * 0.881),
        )

    mesh.grid(19, 16, fabric)
    for j in (0, 1):
        cord(
            mesh,
            [fabric(i / 15, 0.019 + 0.962 * j)[0] for i in range(16)],
            0.0023,
            tint * 0.791,
            bone,
        )
    if flap:
        p = origin + up * height * 0.35 + normal * depth * 0.857
        plate(
            mesh,
            p,
            (width * 0.99, 0.012, height * 0.281),
            tint * 1.035,
            bone,
            basis=axes,
            bevel=0.0081,
        )
        cord(
            mesh,
            [p + x * a * width * 0.436 - up * height * 0.105 + normal * 0.006 for a in (-1, 1)],
            0.0014,
            tint * 0.638,
            bone,
        )
        p += normal * 0.007
        disc(actor.metal, p, normal, 0.0054, 0.004, STEEL, bone, 11)
    if zipper:
        line = [fabric(i / 16, 0.42)[0] for i in range(1, 16)]
        cord(actor.seal, line, 0.0036, RUBBER, bone)
        for j in range(1, 14):
            p = line[j]
            plate(
                actor.metal,
                p + normal * 0.003,
                (0.006, 0.002, 0.0024),
                STEEL,
                bone,
                basis=axes,
                steps=2,
            )
        p = line[-2] + normal * 0.005
        plate(actor.metal, p, (0.008, 0.006, 0.014), ALLOY, bone, basis=axes)
        cord(
            mesh,
            [p, p - up * 0.009 + normal * 0.009, p - up * 0.031 + normal * 0.006],
            0.005,
            SAGE,
            bone,
            ref=normal,
            ratio=0.322,
            steps=7,
        )


def piping(actor, fit, guide, direction, tone, r=0.00195):
    pts = [fit(p, direction, 0.0022) for p in guide]

    def get(u):
        t = u * (len(pts) - 1)
        i = min(int(t), len(pts) - 2)
        return blend(pts[i][1], pts[i + 1][1], t - i)

    cord(actor.webbing, [p for p, _ in pts], r, tone, get, sides=5)
    for i, ((p, joint), (q, _)) in enumerate(zip(pts[:-1], pts[1:], strict=True)):
        if i % 2 == 0:
            cord(
                actor.webbing,
                [p + direction * r * 0.92, q + direction * r * 0.92],
                r * 0.42,
                tone.lerp(color("d3cbb1"), 0.34),
                joint,
                sides=4,
            )


def belt(actor, leg, side, height, width, tint):
    p = Vector((0.127 * side, 0.039, height))

    def loop(t, v):
        angle = v * TAU
        axis = Vector((sin(angle), cos(angle), 0))
        mid, b = leg(p + Z * (width * (t - 0.5)), axis, 0.006)
        return mid, tint, b, (v * 2.6, t * 0.196)

    actor.webbing.grid(5, 56, loop, closed=True)
    for j in (0, 1):
        points = [loop(j, i / 56) for i in range(57)]

        def skin(t, points=points):
            return points[round(t * 56)][2]

        cord(actor.webbing, [item[0] for item in points], 0.0018, tint.lerp(KHAKI, 0.45), skin)
