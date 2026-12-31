"""Cut the orange and graphite pieces along shared, skinned seam lines."""

from collections import defaultdict
from math import exp, sin

from _shared.skinning import blend, color, ease
from hardware import cord
from mathutils import Vector, noise
from rig import ANKLE, KNEE, mirror
from trim import DARK, ORANGE, SLATE


def distance(p, panel):
    x, y, z = abs(p.x), p.y, p.z
    if panel in ("sleeve", "arm"):
        return max(0.981 - z, z - 1.406 + 0.445 * y, 0.246 - 0.163 * (z - 1.011) - x)
    line = 0.137 + 0.045 * ease(0.53, 0.87, z)
    line -= ease(0.54, 0.30, z) * 0.036 + 0.019 * ease(0.049, 0.128, y)
    waist = 0.173 - 0.047 * ease(0.92, 1.206, z)
    mix = ease(0.901, 0.987, z)
    return max(x - (line + (waist - line) * mix), 0.318 + 0.254 * y - z, z - 1.452 + 0.212 * x)


def crinkle(p, panel):
    x, y, z = p
    if panel in ("arm", "sleeve"):
        level = 0.74 * ease(0.954, 1.045, z) * ease(1.46, 1.36, z)
    elif panel in ("thigh", "leg"):
        level = ease(0.24, 0.361, z) * ease(0.896, 0.741, z) * ease(0.035, 0.097, abs(x))
    else:
        return 0
    warp = noise.noise(p * 14, noise_basis="PERLIN_ORIGINAL")
    arc = 125 * z + 41 * abs(x) - 16 * y + 3 * warp
    cross = 173 * z - 82 * abs(x) - 31 * y - 4 * warp
    return level * (0.0025 * sin(arc) - 0.0028 * exp(-6 * (0.65 + sin(cross)) ** 2))


def tailor_panels(actor):
    points, weights, faces = actor.pattern
    suit = actor.cloth
    normals = [Vector() for p in points]
    around = [set() for p in points]
    tags = {}
    for panel, face, _ in faces:
        a, b, c, d = (points[i] for i in face)
        axis = (c - a).cross(d - b).normalized()
        for j, i in enumerate(face):
            normals[i] += axis
            around[i].update((face[j - 1], face[(j + 1) % 4]))
            tags[i] = panel

    values = []
    for i, p in enumerate(points):
        p.x *= 1 - 0.18 * ease(1.448, 1.589, p.z) * ease(0.271, 0.122, abs(p.x))
        p.z -= 0.039 * ease(1.416, 1.587, p.z)
        if p.z < 0.271:
            axis = ANKLE.lerp(KNEE, (p.z - ANKLE.z) / (KNEE.z - ANKLE.z))
            p[:] = p.lerp(mirror(axis, 1 if p.x > 0 else -1), 0.49 * ease(0.271, 0.193, p.z))
        if tags[i] == "thigh":
            inset = ease(0.681, 0.75, p.z) * ease(0.867, 0.805, p.z)
            inner = ease(0.004, 0.022, abs(p.x)) * ease(0.083, 0.034, abs(p.x))
            p.x += (0.008 if p.x > 0 else -0.008) * inset * inner
        normals[i].normalize()
        fold = crinkle(p, tags[i])
        p += normals[i] * fold
        suit.points[i] = tuple(p)
        values.append(suit.colors[i][0] / color("69705b").x + 21 * fold)
    field = [distance(p, tags[i]) for i, p in enumerate(points)]
    for _ in range(5):
        field = [
            0.48 * d + 0.52 * sum(field[j] for j in n) / len(n)
            for n, d in zip(around, field, strict=True)
        ]
    pigments = ORANGE, SLATE
    for i, value in enumerate(field):
        suit.colors[i] = (*pigments[value > 0] * values[i], 1.0)

    def cut(i, j, t):
        p = points[i].lerp(points[j], t)
        n = normals[i].lerp(normals[j], t).normalized()
        skin = blend(weights[i], weights[j], t)
        tone = (1 - t) * values[i] + t * values[j]
        ids = [suit.vert(p, shade * tone, skin) for shade in pigments]
        return ids, p + n * 0.0008, skin

    edges = {}
    links = defaultdict(list)
    uvs = suit.corner_uv
    suit.faces = []
    suit.corner_uv = {}

    def emit(ids, uv):
        if len(ids) >= 3:
            suit.corner_uv[len(suit.faces)] = uv
            suit.faces.append(tuple(ids))

    for k, (_, face, _) in enumerate(faces):
        uv = uvs[k]
        if all((field[i] > 0) == (field[face[0]] > 0) for i in face):
            emit(face, uv)
            continue
        groups = [([], []), ([], [])]
        cuts = []
        for m, i in enumerate(face):
            j = face[m - 1]
            tone = field[i] > 0
            if tone != (field[j] > 0):
                edge = (min(i, j), max(i, j))
                t = field[i] / (field[i] - field[j])
                if edge not in edges:
                    edges[edge] = cut(i, j, t)
                for side, (ids, tex) in enumerate(groups):
                    ids.append(edges[edge][0][side])
                    tex.append(uv[m].lerp(uv[m - 1], t))
                cuts.append(edge)
            groups[tone][0].append(i)
            groups[tone][1].append(uv[m])
        for ids, tex in groups:
            emit(ids, tex)
        for a, b in zip(cuts[::2], cuts[1::2], strict=True):
            links[a].append(b)
            links[b].append(a)
    binding(actor, edges, links)


def binding(actor, edges, links):
    while links:
        start = next(iter(links))
        edge = start
        path = []
        while edge in links:
            _, point, skin = edges[edge]
            if not path or (point - path[-1][0]).length > 0.002:
                path.append((point, skin))
            options = links.pop(edge)
            edge = next((item for item in options if item in links), None)
            if edge is None and start in options:
                path.append(path[0])
        if len(path) > 3:
            cord(
                actor.webbing,
                [p for p, _ in path],
                0.0016,
                DARK,
                lambda t, path=path: path[round(t * (len(path) - 1))][1],
                sides=5,
            )
