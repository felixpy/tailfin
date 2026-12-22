"""Retracted haunches, hocks, tendon shields and opposing raptorial toes."""

from math import cos, sin

from _shared.skinning import X, Z, blend, ease, sweep
from form import BASALT, IRON, PEARL, PLATE, RIDGE, horn, scute
from mathutils import Vector
from wings import limb


def leg(drake, sign):
    def p(x, y, z):
        return Vector((x * sign, y, z))

    side = "R" if sign > 0 else "L"
    hip = p(0.927, -2.324, -0.237)
    knee = p(1.427, -1.405, -1.756)
    ankle = p(1.382, -4.468, -1.666)
    palm = p(1.173, -5.401, -2.412)
    femur = drake.joint("Haunch" + side, hip, "Chest")
    shin = drake.joint("Tibia" + side, knee, femur)
    foot = drake.joint("Hock" + side, ankle, shin)
    claws = drake.joint("Claws" + side, palm, foot)

    def thigh(t):
        return blend(blend("Chest", femur, ease(0, 0.34, t)), shin, ease(0.77, 1.11, t))

    def calf(t):
        return blend(blend(femur, shin, ease(-0.09, 0.151, t)), foot, ease(0.902, 1.08, t))

    def hock(t):
        return blend(blend(shin, foot, ease(-0.089, 0.163, t)), claws, ease(0.819, 1.07, t))

    limb(
        drake,
        [
            (p(0.701, -2.731, 0.29), 0.411, 0.72),
            (hip, 0.614, 1.135),
            (p(1.204, -1.987, -0.791), 0.647, 1.19),
            (p(1.298, -1.845, -1.317), 0.513, 0.935),
            (knee, 0.354, 0.44),
            (knee - p(0.006, 0.074, 0.261), 0.051, 0.068),
        ],
        lambda t: thigh(t * 1.25),
        ref=X,
    )
    limb(
        drake,
        [
            (knee + p(0.006, 0.327, 0.032), 0.051, 0.052),
            (knee, 0.294, 0.382),
            (p(1.435, -2.211, -1.683), 0.416, 0.48),
            (p(1.438, -3.212, -1.617), 0.265, 0.353),
            (p(1.398, -4.065, -1.596), 0.146, 0.156),
            (ankle, 0.199, 0.206),
            (p(1.399, -4.572, -1.733), 0.046, 0.066),
        ],
        lambda t: calf((t * 6 - 1) / 4),
        ref=X,
    )
    limb(
        drake,
        [
            (ankle, 0.212, 0.174),
            (p(1.321, -4.88, -1.966), 0.161, 0.139),
            (p(1.227, -5.256, -2.267), 0.252, 0.168),
            (palm, 0.314, 0.211),
            (palm - p(0, 0.168, 0.041), 0.16, 0.056),
        ],
        lambda t: hock(t * 4 / 3),
        ref=X,
        steps=16,
    )
    for i in range(4):
        t = 0.134 + 0.161 * i
        for j in range(5):
            a = (j - 2) * 0.416
            out = p(cos(a), sin(a), 0.161)
            start = hip.lerp(knee, t) + p(0.748 * cos(a), 0.882 * sin(a) - 0.136, 0.04)
            scute(drake.scales, start, p(-0.033, -0.349, -0.49), out, 0.235, thigh(t), PLATE)
    for i in range(11):
        t = 0.202 + i * 0.071
        pos = knee.lerp(ankle, t) + p(0.478 - 0.38 * t, 0, -0.024)
        scute(drake.scales, pos, p(-0.028, -0.386, -0.17), p(1, 0, -0.16), 0.167, calf(t), RIDGE)
    for i in range(5):
        t = i * 0.156
        start = ankle.lerp(palm, t) + p(0.035, 0.113, -0.11)
        scute(drake.scales, start, p(0, -0.29, -0.1), p(0, 0.5, -1), 0.182, hock(t), RIDGE)
    horn(
        drake,
        [ankle, ankle + p(0.11, -0.227, 0.082), ankle + p(0.124, -0.591, 0.191)],
        [0.166, 0.115, 0.002],
        foot,
        tip=PEARL,
    )
    for i in (-1, 0, 1, 2):
        if i == 2:
            start = palm + p(-0.218, 0.217, 0.194)
            axis = p(-0.248, 0.208, -0.22)
            curve = p(0.006, -0.26, -0.279)
        else:
            start = palm + p(0.187 * i, 0.048, 0.072)
            axis = p(0.221 * i, -0.812 + abs(i) * 0.147, -0.072 + abs(i) * 0.06)
            curve = p(0.026 * i, 0.073, -0.423)
        toe = start + axis
        sweep(
            drake.hide,
            [start, start + axis * 0.36 + Z * 0.047, start + axis * 0.628 + Z * 0.049, toe],
            [0.157, 0.117, 0.091, 0.123],
            BASALT,
            claws,
            sides=13,
            steps=15,
        )
        for j in range(4):
            b = start + axis * (0.307 + j * 0.191) + Z * 0.142
            scute(drake.scales, b, axis * 0.24, Z, 0.113, claws, RIDGE)
        horn(
            drake,
            [
                toe - axis * 0.158,
                toe + axis * 0.139,
                toe + axis * 0.296 + curve * 0.341,
                toe + axis * 0.315 + curve * 0.737,
                toe + axis * 0.151 + curve * 1.167,
            ],
            [0.115, 0.111, 0.085, 0.053, 0.003],
            claws,
            0.763,
            root=IRON,
            tip=PEARL,
            ref=X,
            steps=16,
            sides=12,
        )
