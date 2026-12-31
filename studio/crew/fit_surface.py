"""Repair the scan edges and refine the fitted swimmer before skin export."""

from collections import Counter, defaultdict
from math import atan2, dist, tau


def _edges(triangle):
    a, b, c = triangle
    return ((a, b), (b, c), (c, a))


def _loop(links, start):
    loop = [start]
    while (next_vertex := links[loop[-1]]) != start:
        if len(loop) > len(links):
            raise ValueError("Branched edge in swim suit")
        loop.append(next_vertex)
    return loop


def _openings(edges, p):
    links = {a: b for (a, b) in edges if (b, a) not in edges}
    remaining = set(links)
    groups = defaultdict(list)
    while remaining:
        start = min(remaining)
        try:
            loop = _loop(links, start)
        except (KeyError, ValueError):
            remaining.remove(start)
            continue
        remaining.difference_update(loop)
        if len(loop) < 10:
            continue
        x, _, z = (sum(p[i][k] for i in loop) / len(loop) for k in range(3))
        side = 1 if x > 0 else -1
        if abs(x) > 0.3:
            region = ("sleeve", side)
        elif z < 0.9:
            region = ("leg", side)
        else:
            region = ("collar", 0)
        groups[region].append(loop)
    return groups


def _profile(region, side, p):
    x, y, z = p
    if region == "sleeve":
        return side * x, atan2(z - 1.473, y)
    if region == "leg":
        return -z, atan2(y - 0.032, x - side * 0.083)
    return z, atan2(y, x)


def _zip(p, outer, inner):
    i, j = min(
        ((i, j) for i in range(len(outer)) for j in range(len(inner))),
        key=lambda ij: dist(p[outer[ij[0]]], p[inner[ij[1]]]),
    )
    outer = outer[i:] + outer[: i + 1]
    inner = [inner[j - k] for k in range(len(inner) + 1)]
    cost = {(0, 0): 0}
    path = {}
    for i, a in enumerate(outer):
        for j, b in enumerate(inner):
            if not i + j:
                continue
            prev = (
                (i - 1, j)
                if cost.get((i - 1, j), float("inf")) < cost.get((i, j - 1), float("inf"))
                else (i, j - 1)
            )
            cost[i, j] = cost[prev] + dist(p[a], p[b]) ** 2
            tri = (outer[i - 1], a, b) if prev[0] < i else (a, b, inner[j - 1])
            path[i, j] = prev, tri
    key = (len(outer) - 1, len(inner) - 1)
    while key in path:
        key, tri = path[key]
        yield tri


def _hems(p, triangles):
    edges = {(b, a): fi for fi, tri in enumerate(triangles) for a, b in _edges(tri)}
    groups = _openings(edges, p)
    if any(len(q) != 2 for q in groups.values()):
        raise ValueError("Expected paired neck, sleeve and short hems")
    discard = set()
    strips = []
    for (part, side), loops in groups.items():
        border, cloth, gone = _hem(p, triangles, edges, part, side, loops)
        strips.append((part, side, border, cloth, list(_zip(p, cloth, border))))
        discard.update(gone)
    return discard, strips


def _hem(p, triangles, edges, part, side, loops):
    def point(i):
        return _profile(part, side, p[i])

    skin, cloth = sorted(loops, key=lambda loop: sum(point(i)[0] for i in loop) / len(loop))
    profile = sorted((point(i)[1], point(i)[0]) for i in cloth)
    profile = [
        (profile[-1][0] - tau, profile[-1][1]),
        *profile,
        (profile[0][0] + tau, profile[0][1]),
    ]

    def trim(i):
        axial, angle = point(i)
        for (a, u), (b, w) in zip(profile, profile[1:], strict=False):
            if angle <= b:
                return axial < u + (angle - a) * (w - u) / (b - a) + (
                    0.005 if part == "sleeve" else 0.002
                )
        raise ValueError("Missing rim")

    queue = [edges[a, b] for a, b in zip(skin, skin[1:] + skin[:1], strict=True)]
    gone = set(queue)
    for face in queue:
        for edge in _edges(triangles[face]):
            nxt = edges.get(edge)
            if nxt is not None and nxt not in gone and any(trim(i) for i in triangles[nxt]):
                gone.add(nxt)
                queue.append(nxt)
        if len(gone) > 320:
            raise ValueError(f"Unexpected garment overlap at {part}")
    links = {
        a: b
        for face in gone
        for a, b in _edges(triangles[face])
        if (a, b) in edges and edges[a, b] not in gone
    }
    border = _loop(links, min(links))
    if len(border) != len(links):
        raise ValueError("Discontinuous inner seam")
    if part == "collar":
        for k in cloth:
            x, y, z = p[k]
            p[k] = (x, y, z + 0.001)
    return border, cloth, gone


def _forks(p, triangles, touch):
    counts = Counter(tuple(sorted(e)) for t in triangles for e in _edges(t))
    for (a, b), degree in counts.items():
        if degree != 4:
            continue
        cut = touch[a] | touch[b]
        edges = {e for i in cut for e in _edges(triangles[i])}
        rim = sorted((u, v) for u, v in edges if (v, u) not in edges)
        p[a] = _average([p[a], p[b]])
        yield cut, [(u, v, a) for u, v in rim]


def _voids(triangles):
    owners = defaultdict(list)
    for fi, tri in enumerate(triangles):
        for a, b in _edges(tri):
            owners[min(a, b), max(a, b)].append(fi)
    loose = {e for e, v in owners.items() if len(v) == 1}
    extras = [e for e, v in owners.items() if len(v) == 3]
    if len(extras) == 2:
        (b,) = set(extras[0]).intersection(extras[1])
        for pair in extras:
            a = next(i for i in pair if i != b)
            c = next(i for e in extras for i in e if i not in (a, b))

            for fi in owners[pair]:
                tri = triangles[fi]
                d = next(i for i in tri if i not in (a, b))
                if (a, b) not in _edges(tri) or tuple(sorted((a, d))) not in loose:
                    continue
                for second in owners[tuple(sorted((b, c)))]:
                    if (b, c) not in _edges(triangles[second]):
                        continue
                    f = next(i for i in triangles[second] if i not in (b, c))
                    for third in owners[tuple(sorted((b, f)))]:
                        if set(triangles[third]) == {b, f, d}:
                            yield {fi, second, third}, (c, f, d)
    links = {
        b: a
        for k in loose
        for fi in owners[k]
        for a, b in _edges(triangles[fi])
        if {a, b} == set(k)
    }
    for a, b in links.items():
        c = links.get(b)
        if c is not None and links.get(c) == a and a == min(a, b, c):
            yield set(), (a, b, c)


def _texel(p, uvs, tri, i):
    if i in tri:
        return uvs[tri.index(i)]
    coeff = [1 / max(1e-12, dist(p[j], p[i]) ** 2) for j in tri]
    return tuple(
        sum(c * t[k] for c, t in zip(coeff, uvs, strict=True)) / sum(coeff) for k in range(2)
    )


def _collar_uv(p, triangles, uvs, touch, gone):
    charts = defaultdict(set)
    for fi, tri in enumerate(triangles):
        if fi not in gone and all(_neck(p[i]) for i in tri):
            for uv in uvs[fi]:
                charts[uv].add(fi)
    tiny = {
        fi
        for group in charts.values()
        for fi in group
        if len(set.union(*(charts[uv] for uv in uvs[fi]))) <= 2
    }
    for fi in sorted(tiny):
        tri = triangles[fi]
        near = [touch[i] - tiny - gone for i in tri]
        if not all(near):
            continue
        ref = min(
            set.union(*near),
            key=lambda f: (-len(set(tri).intersection(triangles[f])), f),
        )
        anchor = _average(uvs[ref])
        row = []
        for i, faces in zip(tri, near, strict=True):
            uv = min(
                (uvs[f][triangles[f].index(i)] for f in sorted(faces)),
                key=lambda q: dist(q, anchor),
            )
            row.append(uv if dist(uv, anchor) < 0.02 else _texel(p, uvs[ref], triangles[ref], i))
        uvs[fi] = tuple(row)


def seal(p, triangles, uvs, rim):
    gone, strips = _hems(p, triangles)
    touch = defaultdict(set)
    for fi, tri in enumerate(triangles):
        for v in tri:
            touch[v].add(fi)
    _collar_uv(p, triangles, uvs, touch, gone)
    patch = []

    def apply(tri, border):
        shared = set.intersection(*(touch[i] for i in border)) - gone
        if not shared:
            shared = set.union(*(touch[i] for i in border)) - gone
        ref = min(
            shared,
            key=lambda face: sum(dist(p[i], p[j]) ** 2 for i in tri for j in triangles[face]),
        )
        patch.append((tri, tuple(_texel(p, uvs[ref], triangles[ref], i) for i in tri)))

    for part, _, border, cloth, strip in strips:
        if part == "collar":
            rim.extend(cloth)
        for tri in strip:
            apply(tri, set(tri).intersection(border))
    for discard, tri in _voids(triangles):
        gone.update(discard)
        apply(tri, tri)
    for discard, patches in _forks(p, triangles, touch):
        if gone.intersection(discard):
            continue
        gone.update(discard)
        for tri in patches:
            apply(tri, tri[:2])
    kept = [i for i in range(len(triangles)) if i not in gone]
    return [triangles[i] for i in kept] + [t for t, _ in patch], [uvs[i] for i in kept] + [
        uv for _, uv in patch
    ]


def _average(items):
    return tuple(sum(q) / len(q) for q in zip(*items, strict=True))


def _move(p, q, t):
    return tuple(a + (b - a) * t for a, b in zip(p, q, strict=True))


def _blend(weights, i, j):
    values = {
        k: (weights[i].get(k, 0) + weights[j].get(k, 0)) / 2
        for k in weights[i].keys() | weights[j].keys()
    }
    chosen = sorted(values.items(), key=lambda pair: (-pair[1], pair[0]))[:4]
    total = sum(w for _, w in chosen)
    return {k: w / total for k, w in chosen if w > 0}


def _neck(p):
    x, y, z = p
    limit = 1.593 if y < -0.012 else 1.581
    return 1.503 < z < limit and abs(x) < 0.097 and y < 0.087


def _restore_ring_width(p, weights):
    for suffix in ("L", "R"):
        digit = {f"Ring{k}{suffix}" for k in (1, 2, 3)}
        ids = [
            i
            for i, vertex in enumerate(p)
            if abs(vertex[0]) > 0.864 and max(weights[i], key=weights[i].get, default="") in digit
        ]
        if len(ids) < 3:
            continue
        start = min(abs(p[i][0]) for i in ids)
        tip = max(abs(p[i][0]) for i in ids)
        if tip - start < 0.01:
            continue
        stations = 25
        step = (tip - start) / stations
        profile = []
        for k in range(stations + 1):
            radius = step * 1.4
            band = [p[i] for i in ids if abs(abs(p[i][0]) - start - step * k) < radius]
            if len(band) < 3:
                profile.append(profile[-1] if profile else (0, 1))
                continue
            y = [q[1] for q in band]
            z = [q[2] for q in band]
            width = max(y) - min(y)
            depth = max(z) - min(z)
            amount = min(1, max(0, (step * k - 0.008) / 0.019))
            gain = max(1, min(1.85, 0.96 * depth / max(0.005, width)))
            profile.append(((min(y) + max(y)) / 2, 1 + amount * (gain - 1)))
        for _ in range(2):
            profile = (
                [profile[0]]
                + [_average(row) for row in zip(profile, profile[1:], profile[2:], strict=False)]
                + [profile[-1]]
            )
        for i in ids:
            x, y, z = p[i]
            along = (abs(x) - start) / step
            k = min(int(along), stations - 1)
            centre, scale = _move(profile[k], profile[k + 1], along - k)
            p[i] = (x, centre + (y - centre) * scale, z)


def _detail(p):
    x, _, z = p
    return _neck(p) or abs(x) > 0.747 or (0.121 < abs(x) < 0.262 and 1.386 < z < 1.59)


def refine(p, triangles, uvs, weights, rim, *, collar=False):
    detail = _neck if collar else _detail
    adjacent = defaultdict(list)
    neighbours = defaultdict(set)
    for triangle in triangles:
        for a, b in _edges(triangle):
            neighbours[a].add(b)
            if detail(p[a]) and detail(p[b]) and (not collar or dist(p[a], p[b]) > 0.0029):
                adjacent[min(a, b), max(a, b)].append(next(i for i in triangle if i not in (a, b)))
    mids = {}
    for (a, b), opposite in adjacent.items():
        point = _average([p[a], p[b]])
        mids[a, b] = mids[b, a] = len(p)
        p.append(_move(point, _average([p[k] for k in opposite]), 0.25))
        weights.append(_blend(weights, a, b))
    rim[:] = [
        i
        for a, b in zip(rim, rim[1:] + rim[:1], strict=True)
        for i in (a, mids.get((a, b)))
        if i is not None
    ]
    out = []
    tex = []
    for tri, uv in zip(triangles, uvs, strict=True):
        edges = _edges(tri)
        split = [e in mids for e in edges]
        if not any(split):
            out.append(tri)
            tex.append(uv)
            continue
        m = next((k for k in range(3) if split[k] and not split[k - 1]), 0)
        a, b, c = tri[m:] + tri[:m]
        ta, tb, tc = uv[m:] + uv[:m]
        u = mids[a, b]
        ab = _average((ta, tb))
        if (b, c) not in mids:
            out.extend(((a, u, c), (u, b, c)))
            tex.extend(((ta, ab, tc), (ab, tb, tc)))
            continue
        v = mids[b, c]
        bc = _average((tb, tc))
        out.append((u, b, v))
        tex.append((ab, tb, bc))
        if (c, a) not in mids:
            out.extend(((a, u, c), (u, v, c)))
            tex.extend(((ta, ab, tc), (ab, bc, tc)))
            continue
        w = mids[c, a]
        ca = _average((tc, ta))
        out.extend(((a, u, w), (u, v, w), (v, c, w)))
        tex.extend(((ta, ab, ca), (ab, bc, ca), (bc, tc, ca)))
    delta = {}
    for i, ring in neighbours.items():
        if all((i, j) in mids for j in ring):
            mean = _average([p[j] for j in ring])
            weight = 0.5625 if len(ring) == 3 else 0.375
            delta[i] = _move(p[i], mean, min(weight, 0.0017 / max(1e-8, dist(p[i], mean))))
    for i, point in delta.items():
        p[i] = point
    return out, tex


def _polish(p, triangles, weights, rim):
    ring = defaultdict(set)
    neck = defaultdict(set)
    for tri in triangles:
        for a, b in _edges(tri):
            if abs(p[a][0]) > 0.735:
                ring[a].add(b)
            elif _neck(p[a]):
                neck[a].add(b)
    for _ in range(9):
        updates = {}
        for i, adjacent in ring.items():
            mean = _average([p[j] for j in adjacent])
            spacing = sum(dist(p[i], p[j]) for j in adjacent) / len(adjacent)
            ratio = dist(p[i], mean) / max(spacing, 1e-8)
            factor = min(0.59, max(0.07, ratio * 0.94))
            updates[i] = _move(p[i], mean, factor)
        for i, point in updates.items():
            p[i] = point

    fingertips = {i: adjacent for i, adjacent in ring.items() if abs(p[i][0]) > 0.776}
    for region, passes in ((fingertips, (0.63, -0.59) * 12), (neck, (0.52, -0.29) * 5)):
        for gain in passes:
            updates = {}
            for i, adjacent in region.items():
                mean = _average([p[j] for j in adjacent])
                updates[i] = _move(p[i], mean, gain)
            for i, point in updates.items():
                p[i] = point
    for _ in range(3):
        updates = {}
        for a, i, b in zip(rim[-1:] + rim[:-1], rim, rim[1:] + rim[:1], strict=True):
            x, y, z = p[i]
            u, v = dist(p[a], p[i]), dist(p[b], p[i])
            level = (v * p[a][2] + u * p[b][2]) / (u + v)
            updates[i] = (x, y, (level + z) / 2)
        for i, point in updates.items():
            p[i] = point
    refined = fingertips | neck
    for _ in range(3):
        updates = {}
        for i, adjacent in refined.items():
            merged = {k: w * 0.58 for k, w in weights[i].items()}
            for j in adjacent:
                for k, w in weights[j].items():
                    merged[k] = merged.get(k, 0) + w * 0.42 / len(adjacent)
            chosen = sorted(merged.items(), key=lambda pair: (-pair[1], pair[0]))[:4]
            total = sum(w for _, w in chosen)
            updates[i] = {k: w / total for k, w in chosen if w > 0}
        for i, row in updates.items():
            weights[i] = row


def fit_surface(mesh, weights):
    """Finish the UV-split scan in the fitted rig's neutral Blender frame."""
    mesh.calc_loop_triangles()
    points = [tuple(vertex.co) for vertex in mesh.vertices]
    layer = mesh.uv_layers.active
    triangles = [tuple(face.vertices) for face in mesh.loop_triangles]
    tex = [tuple(tuple(layer.data[i].uv) for i in face.loops) for face in mesh.loop_triangles]
    groups = [dict(row) for row in weights]
    rim = []
    triangles, tex = seal(points, triangles, tex, rim)
    triangles, tex = refine(points, triangles, tex, groups, rim)
    triangles, tex = refine(points, triangles, tex, groups, rim, collar=True)
    _polish(points, triangles, groups, rim)
    _restore_ring_width(points, groups)
    directed = {e for t in triangles for e in _edges(t)}
    if len(directed) != 3 * len(triangles) or any((b, a) not in directed for a, b in directed):
        raise ValueError("Non-manifold scan after fitting")
    used = sorted({i for triangle in triangles for i in triangle})
    remap = {i: j for j, i in enumerate(used)}
    name = layer.name
    mesh.clear_geometry()
    mesh.from_pydata([points[i] for i in used], [], [tuple(remap[i] for i in t) for t in triangles])
    layer = mesh.uv_layers.new(name=name)
    for poly, uv in zip(mesh.polygons, tex, strict=True):
        for loop, coord in zip(poly.loop_indices, uv, strict=True):
            layer.data[loop].uv = coord
    mesh.update()
    return [list(groups[i].items()) for i in used]
