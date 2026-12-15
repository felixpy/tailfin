"""Open the existing lofts in station space, then fit the wells and hinged skin panels."""

from math import radians, sqrt

from widebody_mesh import Part, interp

NOSE_HALF = 0.78
NOSE_START, NOSE_SPLIT, NOSE_END = 1.23, 4.04, 6.04
MAIN_START, LEG_END, MAIN_END = 35.4, 38.33, 40.42
KEEL, ELBOW, OUTER = 0.32, 3.2, 6.05
NOSE_ROOF, MAIN_ROOF, LEG_ROOF = -0.49, -0.48, -1.56


def shoulder(x):
    return MAIN_ROOF + (abs(x) - 2.64) * (LEG_ROOF - MAIN_ROOF) / (ELBOW - 2.64)


def _cut(part, lo, hi, front, back, top, sloped=False):
    # Subtract a convex opening, retaining the source winding, shared edges and livery UVs.
    planes = [
        lambda p: p[0] - lo,
        lambda p: hi - p[0],
        lambda p: p[2] - front,
        lambda p: back - p[2],
        lambda p: top - p[1],
    ]
    if sloped:
        planes.append(lambda p: shoulder(p[0]) - p[1])
    old = zip(part.faces, part.finish, part.smooth, part.tex, strict=True)
    part.faces, part.finish, part.smooth, part.tex = [], [], [], []
    points = part.vertices
    cuts = {}

    def intersect(a, b, t, plane):
        i, u = a
        j, v = b
        key = (plane, min(i, j), max(i, j))
        if key not in cuts:
            cuts[key] = len(points)
            points.append(tuple(x + (y - x) * t for x, y in zip(points[i], points[j], strict=True)))
        uv = tuple(x + (y - x) * t for x, y in zip(u, v, strict=True)) if u else None
        return cuts[key], uv

    for face, mat, smooth, uv in old:
        if any(all(fn(points[i]) <= 1e-8 for i in face) for fn in planes):
            part.face(face, mat, smooth, uv)
            continue
        poly = list(zip(face, uv or [None] * len(face), strict=True))
        for k, fn in enumerate(planes):
            inside, outside = [], []
            for a, b in zip(poly, poly[1:] + poly[:1], strict=True):
                da, db = fn(points[a[0]]), fn(points[b[0]])
                if da >= -1e-8:
                    inside.append(a)
                if da <= 1e-8:
                    outside.append(a)
                if min(da, db) < -1e-8 and max(da, db) > 1e-8:
                    hit = intersect(a, b, da / (da - db), k)
                    outside.append(hit)
                    inside.append(hit)
            if len(outside) >= 3:
                part.face(
                    [i for i, _ in outside], mat, smooth, [t for _, t in outside] if uv else None
                )
            poly = inside
            if len(poly) < 3:
                break


def cut_wells(part, *, nose=False):
    if nose:
        _cut(part, -NOSE_HALF, NOSE_HALF, NOSE_START, NOSE_END, NOSE_ROOF)
    for sign in [-1, 1]:
        a, b, c = sign * KEEL, sign * ELBOW, sign * OUTER
        _cut(part, min(a, b), max(a, b), MAIN_START, MAIN_END, MAIN_ROOF, True)
        _cut(part, min(b, c), max(b, c), MAIN_START, LEG_END, LEG_ROOF)


def _span(a, b, n):
    return [a + (b - a) * i / n for i in range(n + 1)]


def _main_floor(x, _s):
    return interp(
        abs(x),
        [(0, -3.565), (KEEL, -3.56), (1.6, -3.43), (ELBOW, -3.01), (4.5, -2.66), (OUTER, -2.54)],
    )[0]


def _main_roof(x):
    return max(LEG_ROOF, min(MAIN_ROOF, shoulder(x)))


def _fairing(part, underside):
    # The leg trunnion sits below the wing box. Blend the housing back into the wing,
    # leaving the L-shaped aperture clear all the way through the three overlapping lofts.
    def ramp(t):
        u = min(1, max(t, 0))
        return u * u * (3 - 2 * u)

    def point(x, s, sign):
        fore = ramp((MAIN_START - s) / (3.3 - 1.5 * ramp(x / OUTER)))
        end = ramp((s - MAIN_END) / 3.4)
        elbow = ramp((x - ELBOW) / 0.49)
        aft = ramp((s - LEG_END) / 1.43)
        outer = ramp((x - OUTER) / 0.27)
        blend = 1 - (1 - fore) * (1 - end) * (1 - elbow * aft) * (1 - outer)
        x *= 1 - 0.16 * end
        low = _main_floor(x, s)
        return sign * x, low + blend * (underside(x, s) + 0.028 - low), s

    xs = (
        [0, KEEL]
        + _span(KEEL, ELBOW, 12)[1:]
        + _span(ELBOW, ELBOW + 0.49, 6)[1:]
        + _span(ELBOW + 0.49, OUTER, 9)[1:]
        + _span(OUTER, OUTER + 0.27, 5)[1:]
    )
    stations = (
        _span(MAIN_START - 3.3, MAIN_START, 15)
        + _span(MAIN_START, LEG_END, 8)[1:]
        + _span(LEG_END, LEG_END + 1.43, 7)[1:]
        + [MAIN_END]
        + _span(MAIN_END, MAIN_END + 3.4, 15)[1:]
    )
    for sign in [-1, 1]:
        previous = None
        for s in stations:
            # The outer apron must disappear inside the wing before its trailing edge.
            limit = ELBOW + 0.49 if s > LEG_END + 1.43 else xs[-1]
            row = part.row([point(x, s, sign) for x in xs if x <= limit])
            if previous:
                for i, x in enumerate(xs[: len(row) - 1]):
                    if KEEL <= x < OUTER and MAIN_START < s <= (MAIN_END if x < ELBOW else LEG_END):
                        continue
                    part.face(
                        [previous[i], previous[i + 1], row[i + 1], row[i]], "Ink", reverse=sign < 0
                    )
            previous = row


def _liner(part, border, floor, roof):
    for start, end in zip(border, border[1:] + border[:1], strict=True):
        a, s0 = start
        b, s1 = end
        steps = max(1, round(max(abs(a - b), abs(s0 - s1)) / 0.14))
        row = [
            (x, floor(x, s), s)
            for x, s in zip(_span(a, b, steps), _span(s0, s1, steps), strict=True)
        ]
        lower = part.row(row)
        lip = part.row([(x, y + 0.068, s) for x, y, s in row])
        upper = part.row([(x, roof(x), s) for x, _, s in row])
        part.bridge(lower, lip, "Rubber", False, closed=False)
        part.bridge(lip, upper, "Panel", False, closed=False)
        if a == b:
            # Recess the seal behind the skin, leaving room for the door thickness.
            inset = -0.035 if s1 > s0 else 0.035
            follow = part.row([(x + inset, y + 0.083, s) for x, y, s in row])
            part.bridge(lip, follow, "Rubber", False, closed=False)


def _roof(part, xs, s0, s1, height):
    rows = [part.row([(x, height(x), s) for x in xs]) for s in (s0, s1)]
    part.bridge(*rows, "Seal", False, closed=False)


def _door(root, well, name, hinge, free, start, end, floor, *, stays_open, mapper=None):
    gap = 0.012
    # Use a straight hinge even where the nose curves away from the line of its pins.
    y = floor(hinge, start)
    rise = (floor(hinge, end) - y) / (end - start)
    direction = 1 if hinge > free else -1
    forward = mapper is not None and not stays_open
    # Drop the forward pins below the curved lip to clear the radome during rotation.
    pivot = (hinge + direction * 0.044, y - 0.155, start) if forward else (hinge, y, start)
    shell = Part(name, pivot)
    free_gap = 0.005 if free == 0 else gap
    edges = sorted((hinge - direction * gap, free + direction * free_gap))
    xs = _span(*edges, 10)
    ss = _span(start + (0.046 if forward else gap), end - gap, 14)
    face = "Skin" if mapper else "Ink"
    thickness = 0.036 if mapper else 0.055
    front, back = [], []
    for s in ss:
        row = [(x, floor(x, s), s) for x in xs]
        outside = shell.row(row)
        inside = shell.row([(x, h + thickness, s) for x, h, s in row])
        if front:
            shell.bridge(front[-1], outside, face, closed=False, mapper=mapper)
            shell.bridge(back[-1], inside, "Inlay", reverse=True, closed=False)
        front.append(outside)
        back.append(inside)

    def border(grid):
        return (
            grid[0] + [r[-1] for r in grid[1:]] + grid[-1][-2::-1] + [r[0] for r in grid[-2:0:-1]]
        )

    shell.bridge(border(front), border(back), "Seal", False, reverse=True)

    # Pressed stiffeners on the inner skin follow the curvature of the door.
    for t in (0.09, 0.35, 0.65, 0.91):
        s = start + (end - start) * t
        rows = []
        for x in xs[1:-1]:
            h = floor(x, s) + thickness - 0.002
            rows.append(
                [
                    (x, h, s - 0.034),
                    (x, h + 0.023, s - 0.017),
                    (x, h + 0.023, s + 0.017),
                    (x, h, s + 0.034),
                ]
            )
        shell.loft(rows, "Alloy", smooth=False)
    for t in (0.22, 0.78) if forward else (0.14, 0.86):
        s = start + (end - start) * t
        x = hinge - direction * 0.055
        px, py, _ = pivot
        py += (s - start) * rise
        well.tube(
            (px, py - rise * 0.064, s - 0.064),
            (px, py + rise * 0.064, s + 0.064),
            0.014 if forward else 0.01,
            "Titanium",
            10,
        )
        if forward:
            # A fork on the hull straddles the curved door's rotating hinge arm.
            for offset in (-0.045, 0.045):
                pin = (px, py + offset * rise, s + offset)
                well.tube(pin, (px, floor(px, s + offset) + 0.012, s + offset), 0.016, "Ink", 8)
        arm = (
            (px - direction * 0.013, py, s) if forward else (px - direction * 0.008, py + 0.004, s)
        )
        shell.tube(arm, (x, floor(x, s) + 0.02, s), 0.012 if forward else 0.006, "Seal", 10)
    door = shell.build(root)
    door["doorAxis"] = [0.0, rise, 1.0]
    door["doorSwing"] = radians(direction * (96 if mapper else 94))
    door["legDoor"] = stays_open


def wheel_wells(root, section, map_skin, underside):
    def nose(x, s):
        half, cy, ry = section(s)
        return cy - ry * sqrt(1 - (x / half) ** 2)

    part = Part("WheelWells")
    _fairing(part, underside)
    a, b = NOSE_START, NOSE_END
    w = NOSE_HALF
    _liner(part, [(-w, a), (w, a), (w, b), (-w, b)], nose, lambda _: NOSE_ROOF)
    _roof(part, [-w, w], a, b, lambda _: NOSE_ROOF)
    for s0, s1 in [(a, a + 0.084), (b - 0.04, b)]:
        lips = [part.row([(x, nose(x, s) + 0.09, s) for x in _span(-w, w, 20)]) for s in (s0, s1)]
        part.bridge(*lips, "Rubber", closed=False)
    for side, label in ((-1, "L"), (1, "R")):
        for start, end, stay, kind in [
            (a, NOSE_SPLIT, False, "Nose"),
            (NOSE_SPLIT, b, True, "NoseLeg"),
        ]:
            _door(
                root,
                part,
                "Door" + kind + label,
                side * w,
                0,
                start,
                end,
                nose,
                stays_open=stay,
                mapper=map_skin,
            )
        for y in [-0.72, -0.84]:
            part.tube((side * 0.736, y, 1.38), (side * 0.736, y, 5.94), 0.023, "Alloy", 8)
        for s in (1.5, 2.4, 3.3, 4.22, 5.32, 5.88):
            h = nose(w, s) + 0.1
            part.box((side * 0.749, (h + NOSE_ROOF) / 2, s), (0.065, NOSE_ROOF - h, 0.062), "Inlay")

        inner, corner, edge = side * KEEL, side * ELBOW, side * OUTER
        start, step, end = MAIN_START, LEG_END, MAIN_END
        boundary = [
            (inner, start),
            (corner, start),
            (edge, start),
            (edge, step),
            (corner, step),
            (corner, end),
            (inner, end),
        ]
        _liner(part, boundary if side > 0 else boundary[::-1], _main_floor, _main_roof)
        _roof(part, sorted([inner, side * 2.64, corner]), start, end, _main_roof)
        _roof(part, sorted([corner, edge]), start, step, _main_roof)
        _door(
            root, part, "DoorMain" + label, inner, corner, start, end, _main_floor, stays_open=False
        )
        _door(
            root,
            part,
            "DoorMainLeg" + label,
            edge,
            corner,
            start,
            step,
            _main_floor,
            stays_open=True,
        )

        for s in _span(start + 0.19, end - 0.19, 7):
            part.box((side * 0.389, -1.958, s), (0.135, 2.9, 0.082), "Inlay")
            part.box((side * 1.51, -0.52, s), (2.21, 0.09, 0.082), "Inlay")
        for y in (-2.82, -2.66, -1.3):
            part.tube(
                (side * 0.48, y, start + 0.026), (side * 0.48, y, end - 0.026), 0.034, "Alloy", 8
            )
        for s in (start + 0.072, step - 0.072):
            part.tube((side * 3.23, -1.79, s), (side * 6.02, -1.79, s), 0.035, "Titanium", 8)
            for x in (3.38, 4.22, 5.06, 5.9):
                h = _main_floor(x, s) + 0.12
                part.box((side * x, (LEG_ROOF + h) / 2, s), (0.072, LEG_ROOF - h, 0.105), "Inlay")
    part.build(root)
