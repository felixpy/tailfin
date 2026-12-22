"""Human scale in metres. Rigid helpers follow the bend bisectors in the runtime rig."""

from _shared.skinning import Z
from mathutils import Vector

SIDES = ((-1, "L"), (1, "R"))
DIGITS = ("Little", "Ring", "Middle", "Index", "Thumb")
HIP = Vector((0.106, 0.002, 0.955))
KNEE = Vector((0.148, 0.021, 0.524))
ANKLE = Vector((0.152, -0.024, 0.107))
SHOULDER = Vector((0.201, -0.005, 1.477))
ELBOW = Vector((0.266, -0.055, 1.173))
WRIST = Vector((0.306, 0.027, 0.908))
NECK = Vector((0, 0.004, 1.537))
TEMPLE = Vector((0, 0.028, 1.711))


def mirror(p, sign):
    x, y, z = p
    return Vector((sign * x, y, z))


def fingers(i):
    if i == 4:
        return [
            WRIST + Vector(p)
            for p in (
                (-0.019, 0.037, -0.036),
                (-0.032, 0.053, -0.045),
                (-0.043, 0.069, -0.066),
                (-0.048, 0.082, -0.081),
            )
        ]
    separation = (i - 1.5) * 0.023
    root = WRIST + Vector((0.001, separation, -(0.083, 0.089, 0.092, 0.086)[i]))
    return [
        root - Z * h
        for h in (
            (0, 0.031, 0.051, 0.066),
            (0, 0.034, 0.060, 0.078),
            (0, 0.036, 0.067, 0.087),
            (0, 0.033, 0.059, 0.078),
        )[i]
    ]


def skeleton(actor):
    actor.joint("Root", (0, 0, 0))
    actor.joint("Pelvis", (0, 0, HIP.z), "Root")
    actor.joint("Spine", (0, -0.012, 1.081), "Pelvis")
    actor.joint("Chest", (0, -0.017, 1.30), "Spine")
    actor.joint("Nape", NECK, "Chest")
    actor.joint("Helmet", (0, 0.013, 1.602), "Nape")
    for sign, side in SIDES:

        def pivot(name, p, parent, sign=sign, side=side):
            return actor.joint(name + side, mirror(p, sign), parent)

        shoulder = SHOULDER.copy()
        if actor.eva:
            shoulder.x += 0.026
        collar = pivot("Clavicle", (0.047, 0.005, 1.453), "Chest")
        arm = pivot("Arm", shoulder, collar)
        arm_fold = pivot("Elbow", ELBOW, arm)
        pivot("ElbowFold", ELBOW, arm)
        pivot("Forearm", ELBOW, arm_fold)
        wrist = pivot("Wrist", WRIST, arm_fold)
        pivot("Palm", WRIST + Vector((-0.033, 0, -0.092)), wrist)
        for i, name in enumerate(DIGITS):
            parent = wrist
            for j, p in enumerate(fingers(i)[:3]):
                parent = pivot(name + str(j + 1), p, parent)
        hip = pivot("Hip", HIP, "Pelvis")
        pivot("SeatFold", HIP, "Pelvis")
        knee = pivot("Knee", KNEE, hip)
        pivot("Kneecap", KNEE, hip)
        ankle = pivot("Ankle", ANKLE, knee)
        pivot("Foot", ANKLE + Vector((0.003, 0.114, -ANKLE.z)), ankle)
