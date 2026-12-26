"""Geometry tools in station coordinates (right, up, distance aft of the radome), metres."""

from math import cos, pi, sin

import bpy
from mathutils import Vector

from _shared.materials import create_pbr_mat

TAU = 2 * pi


def point(x, h, s, centre):
    return Vector((x, centre - s, h))


def paint(name, palette):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    color, r, m = palette[name]
    tint = tuple((int(color[i : i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))
    is_lamp = name.startswith("Mat_Nav") or name == "Beacon"
    return create_pbr_mat(
        name,
        (*tint, 1),
        roughness=r,
        metallic=m,
        coat=0.55 if r < 0.28 else 0,
        coat_roughness=0.14,
        emission=tint if is_lamp else None,
        emission_strength=5 if is_lamp else 0,
    )


class AirframePart:
    """Batch disconnected panel islands into a single glTF primitive per finish and pivot."""

    centre: float
    palette: dict

    def __init__(self, name, pivot=None):
        self.name = name
        self.pivot = pivot or (0, 0, self.centre)
        self.vertices = []
        self.faces = []
        self.finish = []
        self.smooth = []
        self.tex = []

    def row(self, vertices):
        p = len(self.vertices)
        self.vertices.extend(vertices)
        return list(range(p, len(self.vertices)))

    def face(self, indices, mat, smooth=True, uv=None, reverse=False):
        if reverse:
            indices = indices[::-1]
            if uv:
                uv = uv[::-1]
        self.faces.append(indices)
        self.finish.append(mat)
        self.smooth.append(smooth)
        self.tex.append(uv)

    def bridge(self, a, b, mat, smooth=True, reverse=False, closed=True, mapper=None):
        n = len(a)
        for j in range(n if closed else n - 1):
            k = (j + 1) % n
            idx = [a[j], a[k], b[k], b[j]]
            uv = mapper([self.vertices[i] for i in idx]) if mapper else None
            self.face(idx, mat(j) if callable(mat) else mat, smooth, uv, reverse)

    def loft(self, rings, mat, reverse=False, cap=True, smooth=True, mapper=None):
        rows = [self.row(v) for v in rings]
        for i, (a, b) in enumerate(zip(rows, rows[1:], strict=False)):
            self.bridge(a, b, mat(i) if callable(mat) else mat, smooth, reverse, mapper=mapper)
        if cap:
            for side, i in [(True, 0), (False, -1)]:
                self.face(
                    rows[i], mat(-1) if callable(mat) else mat, False, reverse=side != reverse
                )
        return rows

    def ellipsoid(self, c, r, mat, n=16, steps=8):
        x, h, s = c
        rx, rh, rs = r
        rings = []
        for k in range(steps + 1):
            a = (k / steps - 0.5) * (pi - 0.084)
            rings.append(
                [
                    (
                        x + rx * cos(a) * cos(i * TAU / n),
                        h + rh * cos(a) * sin(i * TAU / n),
                        s + rs * sin(a),
                    )
                    for i in range(n)
                ]
            )
        self.loft(rings, mat)

    def tube(self, start, end, r, mat, n=12, r2=None):
        a, b = Vector(start), Vector(end)
        d = (b - a).normalized()
        lateral = d.orthogonal().normalized()
        up = d.cross(lateral)
        self.loft(
            [
                [
                    tuple(o + (lateral * cos(TAU * i / n) + up * sin(TAU * i / n)) * rad)
                    for i in range(n)
                ]
                for o, rad in ((a, r), (b, r if r2 is None else r2))
            ],
            mat,
        )

    def box(self, c, d, mat, bevel=0.0, rot=0):
        x, h, s = c
        w, a, b = (i * 0.5 for i in d)
        bevel = min(w * 0.8, a * 0.8, b * 0.8, bevel)
        if bevel > 0.011 and min(w, a, b) >= 0.013:
            self.cushion(c, d, mat, bevel, rot)
            return
        rings = []
        for z, rad in (
            [(-b, bevel), (-b + bevel, 0), (b - bevel, 0), (b, bevel)]
            if bevel
            else [(-b, 0), (b, 0)]
        ):
            loop = []
            for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1)):
                xx = sx * (w - rad)
                yy = sy * (a - rad)
                for k in [0, 1] if bevel else [0]:
                    v = yy - sy * bevel * (1 - k if sx == sy else k)
                    u = xx - sx * bevel * (k if sx == sy else 1 - k)
                    loop.append(
                        (x + u, h + v * cos(rot) - z * sin(rot), s + z * cos(rot) + v * sin(rot))
                    )
            rings.append(loop)
        self.loft(rings, mat, smooth=False)

    def cushion(self, c, d, mat, bevel, rot):
        x, h, s = c
        w, a, b = (u * 0.5 for u in d)
        rings = []
        for sign in (-1, 1):
            for step in (3, 2, 1, 0) if sign == -1 else (0, 1, 2, 3):
                theta = step * TAU / 12
                z = sign * (b - bevel + sin(theta) * bevel)
                r = bevel * max(0.03, cos(theta))
                ring = []
                for j, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
                    for k in range(4):
                        ang = (j + k / 3) * TAU / 4
                        u = sx * (w - bevel) + cos(ang) * r
                        v = sy * (a - bevel) + sin(ang) * r
                        ring.append(
                            (
                                x + u,
                                h + v * cos(rot) - z * sin(rot),
                                s + z * cos(rot) + v * sin(rot),
                            )
                        )
                rings.append(ring)
        self.loft(rings, mat)

    def build(self, parent=None):
        pivot = point(*self.pivot, self.centre)
        geo = bpy.data.meshes.new(self.name)
        geo.from_pydata([point(*v, self.centre) - pivot for v in self.vertices], [], self.faces)
        names = list(dict.fromkeys(self.finish))
        for name in names:
            geo.materials.append(paint(name, self.palette))
        geo.polygons.foreach_set("material_index", [names.index(name) for name in self.finish])
        geo.polygons.foreach_set("use_smooth", self.smooth)
        if any(self.tex):
            mapped = {name for name, pts in zip(self.finish, self.tex, strict=True) if pts}
            uv = geo.uv_layers.new(name="Livery")
            for face, name, pts in zip(geo.polygons, self.finish, self.tex, strict=True):
                if not pts and name in mapped:
                    continue
                coords = pts or [(0, 0)] * face.loop_total
                for index, tex in zip(face.loop_indices, coords, strict=True):
                    uv.data[index].uv = tex
        if geo.validate(verbose=True):
            raise ValueError("Mesh repair was required for " + self.name)
        geo.update()
        obj = bpy.data.objects.new(self.name, geo)
        obj.location = pivot
        obj.parent = parent
        bpy.context.collection.objects.link(obj)
        return obj


def group(name, centre, loc=None, parent=None):
    root = bpy.data.objects.new(name, None)
    root.location = point(*(loc or (0, 0, centre)), centre)
    root.parent = parent
    bpy.context.collection.objects.link(root)
    return root


def interp(t, rows):
    """Shape-preserving Hermite interpolation across nonuniform body stations."""
    if t <= rows[0][0]:
        return rows[0][1:]
    if t >= rows[-1][0]:
        return rows[-1][1:]
    i = next(k for k, row in enumerate(rows) if row[0] > t)
    left, r = rows[i - 1], rows[i]
    width = r[0] - left[0]
    f = (t - left[0]) / width

    def coord(j):
        def delta(k):
            a, b = rows[k], rows[k + 1]
            return (b[j] - a[j]) / (b[0] - a[0])

        def slope(k):
            if k == 0:
                return delta(0)
            if k == len(rows) - 1:
                return delta(k - 1)
            a, b = delta(k - 1), delta(k)
            return 2 * a * b / (a + b) if a * b > 0 else 0

        return (
            left[j]
            + (r[j] - left[j]) * f * f * (3 - 2 * f)
            + width * f * (1 - f) * ((1 - f) * slope(i - 1) - f * slope(i))
        )

    return tuple(coord(j) for j in range(1, len(left)))


def subdivide(rows, step):
    result = [rows[0][0]]
    for a, b in zip(rows, rows[1:], strict=False):
        n = max(1, round((b[0] - a[0]) / step))
        result.extend(a[0] + (b[0] - a[0]) * j / n for j in range(1, n + 1))
    return result
