"""Harness geometry follows the shoulder and hip bends of the crew rig."""

from math import cos, pi, sin

from _shared.skinning import TAU, X, Y, Z, blend, ease, sweep
from container_pack import mount, pack
from hardware import bead, clasp, cord, disc, plate
from mathutils import Vector
from rig import SIDES, mirror
from stitch import cuts, web
from trim import DARK, ICE, MIRROR, NYLON, ORANGE, RED, SLATE, STITCH


def zipper(actor):
    front = cuts(actor, "body")
    points = [front(Vector((0, 0.117, 0.955 + i * 0.009)), Y, 0.003) for i in range(60)]

    def attached(t):
        return points[round(t * (len(points) - 1))][1]

    for x, r, tint in ((0, 0.0067, DARK), (-0.008, 0.0024, RED), (0.008, 0.0024, RED)):
        cord(actor.webbing, [p + X * x for p, _ in points], r, tint, attached)
    cord(actor.metal, [p + Y * 0.006 for p, _ in points], 0.0015, STITCH, attached)
    top, joint = points[-1]
    plate(actor.metal, top + Y * 0.006, (0.015, 0.009, 0.025), MIRROR, joint, bevel=0.005)
    plate(actor.webbing, top + Y * 0.014 - Z * 0.014, (0.011, 0.007, 0.031), DARK, joint)


def shoulder(actor, s):
    path = [
        mirror(p, s)
        for p in (
            (0.177, 0.041, 1.019),
            (0.149, 0.087, 1.103),
            (0.126, 0.113, 1.196),
            (0.112, 0.133, 1.309),
            (0.125, 0.139, 1.397),
            (0.139, 0.125, 1.469),
            (0.141, 0.082, 1.532),
            (0.141, 0, 1.557),
            (0.133, -0.093, 1.531),
            (0.114, -0.137, 1.481),
            (0.071, -0.173, 1.388),
        )
    ]

    def anchor(t):
        base = blend("Pelvis", "Spine", ease(-0.103, 0.085, t))
        return blend(base, "Chest", ease(0.097, 0.291, t))

    sweep(
        actor.webbing,
        path,
        [0.0075, 0.008, 0.008, 0.009, 0.011, 0.012, 0.013, 0.013, 0.013, 0.012, 0.009],
        SLATE,
        anchor,
        ref=X,
        steps=45,
        sides=16,
        flutes=0.048,
        ratio=3.04,
        uv_scale=2.4,
    )
    outside = [
        p + d * 0.012
        for p, d in zip(
            path, (Y, Y, Y, Y, Y, Y + Z * 0.35, Y * 0.7 + Z, Z, -Y * 0.5 + Z, -Y, -Y), strict=True
        )
    ]
    web(actor.webbing, outside, 0.046, X, DARK, anchor)
    cord(actor.webbing, [p + s * X * 0.018 for p in outside], 0.00185, STITCH, anchor, steps=46)
    ring_mount(actor, outside[4], s)
    clasp(actor, outside[2], (X, Y, Z), anchor(0.2), 0.052)
    p = outside[2] + Y * 0.016 + Z * 0.048 - X * s * 0.009
    if s > 0:
        plate(actor.webbing, p, (0.064, 0.021, 0.039), RED, anchor(0.245), bevel=0.012)
    else:
        bead(actor.metal, p, X, Z, 0.031, 0.018, 0.004, MIRROR, anchor(0.245))


def ring_mount(actor, p, s):
    front = Vector((s * 0.34, 0.93, 0.118)).normalized()
    lateral = front.cross(Z).normalized()
    up = lateral.cross(front)
    top = p + front * 0.007 + up * 0.017
    keeper = top + up * 0.022
    for direction in (-1, 1):
        loop = keeper + direction * 0.006 * lateral
        cord(
            actor.webbing,
            [
                loop + up * 0.014 - front * 0.012,
                loop + front * 0.002,
                loop - up * 0.008 - front * 0.009,
            ],
            0.004,
            DARK,
            "Chest",
            steps=8,
            ref=lateral,
            ratio=1.6,
        )
    for h, lift, radius, wire in (
        (0, 0, 0.021, 0.0031),
        (-0.021, 0.004, 0.014, 0.0025),
        (-0.033, 0.007, 0.009, 0.0021),
    ):
        q = top + up * h + front * lift
        bead(actor.metal, q, lateral, up, radius, radius, wire, MIRROR, "Chest", 24)
    plate(
        actor.webbing,
        top - up * 0.048 + front * 0.005,
        (0.026, 0.006, 0.022),
        SLATE,
        "Chest",
        basis=(lateral, front, up),
    )
    disc(actor.metal, top - up * 0.046 + front * 0.009, front, 0.0044, 0.003, MIRROR, "Chest")


def leg_pad(actor, thigh, side):
    count = 72

    def surface(t, v):
        a = v * TAU
        axis = Vector((sin(a), cos(a), 0))
        inside = (1 - side * axis.x) / 2
        pad = ease(0.58, -0.51, axis.y)
        width = 0.044 + pad * 0.028
        height = 0.817 - 0.051 * inside + (t - 0.5) * width
        origin = Vector((0.127 * side, 0.029, height))
        edge = sin(t * pi)
        loft = 0.003 + (0.0013 + pad * 0.005) * edge * (1 - inside**3)
        point, bind = thigh(origin, axis, loft)
        tone = DARK.lerp(NYLON, 0.32 + pad * 0.64) * (0.82 + 0.18 * edge)
        return point, tone, bind, (v * 2.6, t * 0.196)

    actor.webbing.grid(8, count, surface, closed=True)
    for edge in (0, 1):
        samples = [surface(edge, j / count) for j in range(count + 1)]

        def binding(t, samples=samples):
            return samples[round(t * count)][2]

        cord(actor.webbing, [pt[0] for pt in samples], 0.0015, SLATE, binding, sides=5)


def leg_strap(actor, s):
    thigh = cuts(actor, "thigh", side=s)
    leg_pad(actor, thigh, s)
    p, joint = thigh(mirror((0.124, 0.029, 0.817), s), s * X, 0.012)
    clasp(actor, p, (Z, s * X, -s * Y), joint, 0.054)
    bridge = mirror((0.177, 0.034, 1.02), s)

    hip = cuts(actor, "body", "thigh", side=s)
    strap = [(p, joint)]
    for z in (0.858, 0.899, 0.938, 0.977):
        strap.append(hip(mirror((0.135, 0.032, z), s), s * X, 0.006))
    strap.append((bridge, "Pelvis"))

    def attach(t):
        scale = t * (len(strap) - 1)
        i = min(int(scale), len(strap) - 2)
        return blend(strap[i][1], strap[i + 1][1], scale - i)

    web(
        actor.webbing,
        [point for point, _ in strap],
        0.041,
        -s * Y,
        SLATE,
        attach,
    )
    bead(actor.metal, bridge + X * s * 0.006, Y, Z, 0.026, 0.024, 0.0049, MIRROR, "Pelvis", 23)
    web(
        actor.webbing,
        [
            bridge - Z * 0.009,
            mirror((0.182, -0.014, 1.025), s),
            mirror((0.152, -0.092, 1.069), s),
            mirror((0.142, -0.143, 1.128), s),
        ],
        0.046,
        -s * Z,
        DARK,
        lambda t: blend("Pelvis", mount(2.27), t),
    )
    ring = mirror((0.154, -0.120, 1.093), s)
    bead(actor.metal, ring, Y, Z, 0.014, 0.028, 0.0032, MIRROR, mount(1.4), 20)
    plate(
        actor.webbing, bridge - Y * 0.008, (0.016, 0.016, 0.034), ORANGE, "Pelvis", basis=(Y, X, Z)
    )


def harness(actor):
    zipper(actor)
    pack(actor)
    for s, _ in SIDES:
        shoulder(actor, s)
        leg_strap(actor, s)
    line = [Vector((x, 0.152 + (0.121 - abs(x)) * 0.038, 1.305)) for x in (-0.122, 0, 0.122)]
    web(actor.webbing, line, 0.037, -Z, DARK, "Chest")
    clasp(actor, line[1] + Y * 0.006, (Z, Y, -X), "Chest", 0.038)
    for s in (-1, 1):
        plate(
            actor.webbing, line[1] + X * s * 0.085 + Y * 0.002, (0.011, 0.008, 0.041), ICE, "Chest"
        )
