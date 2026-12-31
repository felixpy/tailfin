"""A periodic 40 mm swatch of cut-resistant terry loops, in the towel UV frame."""

import numpy as np


def swatch():
    rng = np.random.default_rng(580)
    size = 256
    tile = np.zeros((size, size))
    sy, sx = np.mgrid[-10:11, -10:11]
    for layer in range(2):
        for j in range(28):
            for i in range(31):
                x = round((i + rng.normal(0, 0.18) + 0.46 * layer) * size / 31)
                y = round((j + rng.normal(0, 0.19) + 0.53 * layer) * size / 28)
                tilt = rng.normal(0, 0.8) + 0.48 * np.cos(j * 4 * np.pi / 28)
                u = sx * np.cos(tilt) + sy * np.sin(tilt)
                v = sy * np.cos(tilt) - sx * np.sin(tilt)
                a, b = rng.uniform(1.7, 2.5), rng.uniform(3.3, 5.7)
                distance = (np.sqrt((u / a) ** 2 + (v / b) ** 2) - 1) * a
                curl = np.exp(-((distance / 1.13) ** 2))
                rise = np.clip(0.79 + 0.35 * v / b, 0.23, 1)
                height = rng.uniform(0.68, 1) * rise * (0.29 + 0.71 * curl)
                height *= np.clip(2.05 - np.abs(v / b), 0, 1) * np.clip(2.5 - abs(u / a), 0, 1)
                pos = (sy + y) % size, (sx + x) % size
                tile[pos] = np.maximum(tile[pos], height)
    tile = 0.76 * tile + 0.06 * sum(np.roll(tile, k, axis) for k in (-1, 1) for axis in (0, 1))
    tile += rng.normal(0, 0.042, tile.shape)
    return np.rint(np.clip(tile, 0, 1) * 255).astype(np.uint8)
