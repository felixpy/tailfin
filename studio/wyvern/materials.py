"""Baked micro-scales, keratin striae and weathered, veined wing tissue."""

import numpy as np
from _shared.patina import Field, pbr, smooth
from membrane import wing


def pebble(drake):
    f = Field(768, 284)
    grit = f.noise(364)
    grain = f.noise(132)
    foam = f.noise(46) + f.noise(112) * 0.38
    u = f.x + f.noise(8, 7) * 0.012 + foam * 0.0015
    v = f.y + f.noise(8, 7) * 0.013 + f.noise(19) * 0.004 + grain * 0.00061
    d, other, patch = f.cells(u, v, 22, 29, 0.71)
    edge = other - d
    bead = smooth(0.008, 0.18, edge)
    lip = smooth(0.253, 0.092, edge) * bead
    ridged = bead * (1.21 - 0.67 * d) + lip * 0.105
    weather = 0.244 * foam + 0.287 * grain + 0.25 * grit
    pits = smooth(0.51, 0.789, weather + 0.244 * patch + 0.218 * f.noise(148))
    flake = 0.193 * smooth(0.656, 0.277, d) * np.sin((v + 0.0023 * foam) * np.pi * 148)
    height = ridged + 0.4 * flake + 0.189 * weather + 0.08 * patch - 0.159 * pits
    shade = (
        0.564
        + 0.372 * bead
        + 0.244 * lip
        + 0.199 * weather
        + 0.387 * patch
        + 0.218 * flake
        - 0.241 * pits
    )
    color = np.stack((shade + 0.126 * patch, shade, shade - 0.177 * patch), axis=-1)
    pbr(
        [drake.hide],
        "Pebbled hide",
        color,
        height,
        0.938,
        0.704 - 0.127 * bead + 0.161 * weather + 0.082 * patch,
    )


def keratin(drake):
    f = Field(512, 74)
    wear = f.noise(7, 11)
    grain = f.noise(85, 11) + f.noise(176, 64) * 0.46
    pores = f.noise(241)
    x = f.x + 0.019 * f.noise(6, 3) + 0.0021 * grain
    y = f.y + 0.016 * wear
    ridge = np.sin(np.pi * 2 * (x * 96 + y * 6 + wear * 0.47))
    crack = smooth(0.671, 0.826, f.noise(81, 13, x=x, y=y) + grain * 0.186)
    buff = grain * 0.249 + pores * 0.216 + wear * 0.321 + ridge * 0.089
    coat = 0.866 + 0.337 * buff - 0.36 * crack
    pbr(
        [drake.horn],
        "Keratin",
        coat,
        0.23 * buff - 0.226 * crack + 0.041 * ridge,
        1.06,
        0.548 + 0.163 * buff + 0.174 * crack,
    )


def armor(drake):
    f = Field(768, 1984)
    marble = f.noise(7, 9) + f.noise(21, 39) * 0.37
    fine = f.noise(117, 51) + 0.24 * f.noise(327)
    u = f.x + 0.015 * f.noise(8, 11) + 0.0018 * fine
    v = f.y + 0.008 * f.noise(17, 12)
    d, e, patch = f.cells(u, v, 33, 24, 0.875)
    seams = smooth(0.145, 0.012, e - d)
    ridge = smooth(0.086, 0.19, e - d) * smooth(0.49, 0.26, e - d)
    ring = np.cos((d + 0.04 * fine) * np.pi * 4)
    stripe = f.noise(159, 17, x=u, y=v)
    scar = smooth(0.716, 0.937, f.noise(131, 22, x=u, y=v) + 0.251 * fine)
    rough = 0.581 + 0.149 * seams + 0.062 * fine - 0.113 * scar + 0.124 * patch + 0.108 * marble
    relief = (
        0.171 * d
        - 0.273 * seams
        + 0.084 * ridge
        + 0.073 * stripe
        + 0.038 * fine
        + 0.043 * ring
        - 0.167 * scar
    )
    shade = (
        0.808
        + 0.167 * marble
        + 0.127 * stripe
        + 0.103 * fine
        + 0.18 * patch
        - 0.194 * seams
        + 0.22 * scar
        + 0.086 * ring
    )
    color = np.stack(
        (shade + 0.214 * scar + 0.138 * patch, shade, shade - 0.147 * patch - 0.105 * scar), axis=-1
    )
    pbr([drake.scales], "Scutes", color, relief, 1.327, rough)


def hide(drake):
    f = Field(512, 83)
    mottling = f.noise(8) + 0.48 * f.noise(41)
    u = f.x + 0.037 * f.noise(11)
    v = f.y + 0.024 * f.noise(9)
    d, other, patch = f.cells(u, v, 68, 56)
    wrinkles = smooth(0.217, 0.015, other - d)
    pores = f.noise(201)
    shade = 0.882 + 0.19 * mottling + 0.083 * patch - 0.11 * wrinkles + 0.132 * pores
    pbr(
        [drake.leather],
        "Grain leather",
        shade,
        0.038 * pores - 0.084 * wrinkles,
        0.964,
        0.556 + 0.124 * pores,
    )


def finish(drake):
    pebble(drake)
    keratin(drake)
    armor(drake)
    hide(drake)
    wing(drake)
