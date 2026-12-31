import { ShapeUtils, Vector2 } from 'three/webgpu';
import { type Works, ivory, porcelain, ink, slate, trim, span, turn, lerp } from './sky-gate-works';
import type { Point } from './spec';

export const floor = -464;
const safety = 0xf2b452;

export const bay = (u: number, h: number, depth: number): Point => [
  1640 + u * 0.6 + depth * 0.8,
  floor + h,
  890 + u * 0.8 - depth * 0.6,
];

function drainage(w: Works, edge: readonly (readonly [number, number])[]) {
  const holes: Vector2[][] = [];
  const cut = (a: number, b: number, c: number, d: number) => {
    const corners = [
      [a, c],
      [a, d],
      [b, d],
      [b, c],
    ] as const;
    holes.push(
      corners.map(([u, z]) => {
        const [x, , v] = bay(u, 0, z);
        return new Vector2(x, v);
      }),
    );
    const well = [
      [0, 0, trim],
      [0, -0.14, slate],
      [0.14, -0.21, ink],
      [0.2, -0.55, ink],
    ] as const;
    w.skin(
      'alloy',
      (_, j) => well[j]![2],
      [0, 1, 2, 3, 0],
      well.map((_, i) => i),
      (i, j) => {
        const [u, z] = corners[i]!;
        const [offset, h] = well[j]!;
        return bay(u + (u === a ? offset : -offset), h, z + (z === c ? offset : -offset));
      },
    );
    w.quad('trim', ink, bay(a, -0.55, c), bay(a, -0.55, d), bay(b, -0.55, d), bay(b, -0.55, c));
  };
  for (const s of [-1, 1]) {
    const u = s * 103;
    cut(u - 0.89, u + 0.89, -303, -24);
    for (const shift of [-1, 1]) {
      w.beam(
        'alloy',
        trim,
        bay(u + shift * 0.73, -0.05, -303),
        bay(u + shift * 0.73, -0.05, -24),
        0.31,
        0.24,
      );
    }
    for (const d of [-277, -209, -141, -59]) {
      w.beam('alloy', slate, bay(u - 1, -0.04, d), bay(u + 1, -0.04, d), 5.2, 0.18);
      w.beam('light', 0xffddad, bay(u, -0.09, d - 2.45), bay(u, -0.09, d + 2.45), 0.32, 0.36);
    }
  }
  cut(-132, 132, -13.6, -12.4);
  for (const z of [-13.4, -12.6])
    w.beam('alloy', trim, bay(-132, -0.02, z), bay(132, -0.02, z), 0.36, 0.22);
  const boundary = edge.map(([x, z]) => new Vector2(x, z));
  const faces = ShapeUtils.triangulateShape(boundary, holes);
  const vertices = [...boundary, ...holes.flat()].map(({ x, y }): Point => [x, floor, y]);
  for (const face of faces) {
    const a = vertices[face[0]!]!,
      b = vertices[face[1]!]!,
      c = vertices[face[2]!]!;
    w.quad('tarmac', 0xffffff, a, c, b, a);
  }
}

function perimeter(w: Works, edge: readonly (readonly [number, number])[]) {
  const normals = edge.slice(1).map(([x, z], i) => {
    const p = edge[i]!;
    return new Vector2(z - p[1], p[0] - x).normalize();
  });
  const section = [
    [0, -28, slate],
    [-3, -26, trim],
    [-4, -21, porcelain],
    [-4, -13, porcelain],
    [-2, -12, trim],
    [-2, -9, slate],
    [-4, -8, trim],
    [-4, -1, ivory],
    [-2, 1.8, porcelain],
    [4, 1.8, ivory],
    [6, 0.33, trim],
    [8, 0.33, slate],
    [8, 1.1, ink],
    [14, 1.1, ink],
    [15, 1.2, trim],
    [19, 1.2, trim],
    [21, 0.12, slate],
    [21, -3, slate],
  ] as const;
  const run = edge.map((_, i) => i).slice(1, -1);
  const at = (i: number, d: number, h: number): Point => {
    const [x, z] = edge[i]!;
    if (i === 1 || i === edge.length - 2) return [x, floor - 0.02, z];
    const a = normals[i - 1]!,
      b = normals[i]!;
    const r = d / (1 + a.dot(b));
    return [x + (a.x + b.x) * r, floor + h, z + (a.y + b.y) * r];
  };
  w.skin(
    'ceramic',
    (_, j) => section[j]![2],
    run,
    section.map((_, i) => i),
    (i, j) => at(i, section[j]![0], section[j]![1]),
  );
  for (const d of [8.9, 12.3]) w.skin('alloy', trim, run, [d, d + 0.78], (i, r) => at(i, r, 1.22));
  w.skin('ceramic', safety, run, [23.6, 25.1], (i, r) => at(i, r, 0.16));
  for (const i of [3, 5, 7, 9, 11]) {
    const atInset = (t: number, d: number, h: number): Point => {
      const a = at(i, d, h),
        b = at(i + 1, d, h);
      return [lerp(a[0], b[0], t), a[1], lerp(a[2], b[2], t)];
    };
    w.skin('alloy', trim, [0.19, 0.43], [1.1, 1.48], (t, v) => atInset(t, v === 1.1 ? 16 : 5, v));
    w.skin('light', 0xffdea3, [0.22, 0.4], [9, 12], (t, d) => atInset(t, d, 1.59));
  }
}

export function flightDeck(w: Works) {
  const edge = [
    [2164, 364],
    [1860, 380],
    [1632, 452],
    [1422, 562],
    [1209, 828],
    [1131, 953],
    [1112, 1022],
    [1112, 1169],
    [1136, 1221],
    [1245, 1358],
    [1281, 1382],
    [1359, 1392],
    [1751, 1434],
    [2023, 1491],
    [2164, 1493],
  ] as const;
  const rows = edge.map((_, i) => i);
  const at = (i: number, t: number, h: number): Point => [
    lerp(edge[i]![0], 2164, t),
    floor + h,
    edge[i]![1],
  ];
  drainage(w, edge);
  const profile = [
    [0, 0, porcelain],
    [0, -27, ivory],
    [0.003, -29, trim],
    [0.012, -30, slate],
    [0.012, -35, slate],
    [0.02, -39, porcelain],
    [0.041, -40, porcelain],
    [0.073, -44, trim],
    [0.16, -46, slate],
    [0.46, -62, slate],
    [0.72, -91, trim],
    [1, -100, slate],
  ] as const;
  w.skin(
    'ceramic',
    (_, j) => profile[j]![2],
    rows,
    profile.map((_, j) => j),
    (i, j) => {
      const [t, h] = profile[j]!;
      return at(i, t, h * Math.min(1, (2164 - edge[i]![0]) / 275));
    },
    (i, j) => [edge[i]![1], 36 * j + profile[j]![0] * 615],
    true,
  );
  for (const i of [4, 6, 9]) {
    const [x, z] = edge[i]!;
    const section = [
      [-1, 0],
      [-0.84, 0.74],
      [-0.52, 1],
      [0.52, 1],
      [0.84, 0.74],
      [1, 0],
      [-1, 0],
    ] as const;
    const spanwise = [
      [0, -20, 14],
      [0.1, -43, 19],
      [0.6, -103, 29],
      [0.86, -132, 54],
      [1, -144, 65],
    ] as const;
    w.skin(
      'alloy',
      (j) => (j === 2 || j === 3 ? porcelain : trim),
      section.map((_, j) => j),
      spanwise.map((_, j) => j),
      (j, k) => {
        const [u, v] = section[j]!;
        const [s, y, width] = spanwise[k]!;
        return [lerp(x + 108, 1980, s), floor + lerp(-12, y, v), z + u * width];
      },
    );
  }
  perimeter(w, edge);
}

export function landing(w: Works) {
  access(w);
  const rect = (color: number, u: number, d: number, a: number, b: number) =>
    w.skin('ceramic', color, [u - a / 2, u + a / 2], [d - b / 2, d + b / 2], (x, z) =>
      bay(x, 0.22, z),
    );
  const center = -440;
  w.skin('ceramic', safety, span(0, turn, 48), [66, 72], (a, r) =>
    bay(r * Math.sin(a), 0.24, center + r * Math.cos(a)),
  );
  rect(ivory, 0, center, 34, 8);
  for (const s of [-1, 1]) {
    rect(ivory, s * 21, center, 8, 54);
    rect(porcelain, 93 * s, -139, 1.8, 386);
    for (const f of [-1, 1]) {
      rect(ivory, s * 82, center + f * 103, 48, 4);
      rect(ivory, s * 104, center + f * 78, 4, 46);
      w.skin('light', 0xffdf9a, [s * 111, s * 115], [f * 84, f * 98], (u, d) =>
        bay(u, 0.24, center + d),
      );
    }
  }
  rect(safety, 0, -93, 2.8, 522);
  rect(safety, 0, 171, 34, 3);
  for (const d of [-94, -83]) {
    for (const s of [-1, 1]) rect(safety, 50 * s, d, 77, 2.5);
  }
}

function access(w: Works) {
  const path = [
    [1397, 1253],
    [1450, 1253],
    [1468, 1251],
    [1584, 1226],
    [1600, 1224],
    [1686, 1224],
  ] as const;
  const rows = path.map((_, i) => i);
  const point = (i: number, d: number, h: number): Point => [
    path[i]![0],
    floor + h,
    path[i]![1] + d,
  ];
  w.skin('paving', 0x8d897b, rows, [-4.8, 4.8], (i, d) => point(i, d, 0.11));
  for (const side of [-1, 1]) {
    w.skin('ceramic', ivory, rows, [3.8, 4.35], (i, d) => point(i, side * d, 0.16));
    const rail = [2, 3, 4, 5];
    w.skin('alloy', slate, rail, [0, 0.31, 0.42], (i, h) => point(i, side * (5 + h), h));
    w.skin('crystal', 0xdeedf3, rail, [0.35, 1.42], (i, h) => point(i, side * 5.32, h));
    w.skin('alloy', trim, rail, [1.37, 1.53], (i, h) => point(i, side * 5.32, h));
    for (const i of rail.slice(0, -1)) {
      w.beam('alloy', trim, point(i, side * 5.32, 0), point(i, side * 5.32, 1.58), 0.21);
    }
  }
  for (const x of [0, 5, 10, 15, 20]) {
    w.quad(
      'ceramic',
      porcelain,
      [1398 + x, floor + 0.19, 1250],
      [1398 + x, floor + 0.19, 1256],
      [1399 + x, floor + 0.19, 1256],
      [1399 + x, floor + 0.19, 1250],
    );
  }
}
