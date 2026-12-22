"""Small-scale weave, abrasion, and distinct stitched, painted and cast finishes."""

import numpy as np
from _shared.patina import Field, pbr, smooth


def finish(actor):
    field = Field(768, 710)
    x, y = field.x, field.y
    a = field.noise(7) + 0.38 * field.noise(17)
    b = field.noise(39, 25) + 0.51 * field.noise(74)
    grain = field.noise(269)
    x = x + 0.0015 * b + 0.004 * a
    y = y + 0.001 * grain + 0.006 * field.noise(11)

    def twill(t, k):
        return np.cos(t * k * np.pi * 2)

    thread = twill(x, 142) * twill(y, 142)
    nap = thread * 0.088 + 0.041 * twill(x + y, 97) + 0.066 * grain
    seam = smooth(0.75, 1, twill(x, 15)) * smooth(0.63, 1, twill(y, 15))
    crush = field.noise(13, 54, x=x + 0.033 * a, y=y + 0.029 * b)
    height = nap - 0.024 * seam + 0.081 * b + 0.097 * crush
    stain = smooth(-0.46, -0.856, a + 0.27 * b)
    dye = (
        0.958
        - 0.021 * stain
        + 0.014 * a
        + 0.017 * b
        + 0.014 * crush
        + 0.019 * grain
        + 0.028 * thread
    )
    pbr(
        [actor.cloth, actor.webbing],
        "Ballistic nylon" if not actor.eva else "Thermal textile",
        dye,
        height,
        0.69,
        0.807 + 0.064 * b + 0.061 * grain - 0.027 * a,
    )
    field = Field(384, 481)
    grind = field.noise(82, 24) + 0.436 * field.noise(151)
    wear = field.noise(9) + 0.401 * field.noise(35)
    grain = field.noise(161)
    cracks = smooth(0.635, 0.79, grind + 0.338 * wear)
    pbr(
        [actor.boots, actor.gloves, actor.seal],
        "Grained leather",
        0.878 + 0.12 * wear - 0.065 * grind + 0.055 * grain,
        0.127 * grain + 0.083 * grind - 0.1 * cracks,
        1.06,
        0.583 + 0.126 * wear + 0.07 * grind,
    )
    pbr(
        [actor.polymer, actor.metal],
        "Matte lacquer",
        0.944 + 0.028 * grain - 0.068 * cracks + 0.048 * wear,
        0.038 * grain - 0.074 * cracks,
        0.82,
        0.377 + 0.068 * grain + 0.087 * wear + 0.173 * cracks,
    )
