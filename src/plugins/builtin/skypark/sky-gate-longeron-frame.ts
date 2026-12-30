import { type Works, ivory, porcelain, ink, slate, trim, span, lerp, turn } from './sky-gate-works';
import type { Point } from './spec';

export const origin = 2351;
export const length = 8160;
export const bays = 38;
export const run = span(0, 1, bays * 2);
export const champagne = 0xbba47f;
export const point = (t: number, x: number, y: number): Point => [
  origin + x,
  y,
  -4070 + t * length,
];

function camber(at: (t: number, rise: number) => number) {
  const ordinates = run.map((t) => at(t, Math.sin(t * Math.PI)));
  return (t: number) => {
    const i = Math.max(0, Math.min(run.length - 2, Math.floor(t * (run.length - 1))));
    return lerp(ordinates[i]!, ordinates[i + 1]!, t * (run.length - 1) - i);
  };
}
export const cap = camber((t, a) => 735 + 66 * t + 98 * a);
export const spring = camber((_, a) => 601 + 92 * a - 43 * a ** 6);

const seatGrade = 0.15;
const seatDepth = (distance: number) => 20 - seatGrade * distance;

function endSocket(w: Works, side: number, end: number, dir: number) {
  const station = (d: number) => end + (dir * d) / length;
  const face = 134.6;
  const t = station(face);
  const rise = cap(t) - 60 - spring(t);
  const pitch = rise / (length / bays - 33);
  const middle = spring(t) + pitch * (face - 16);
  const half = pitch * 21;
  const casting = [
    [65, 23.7, 6.4, 4, slate],
    [113, 23, 6, 3.8, porcelain],
    [127, 21.6, 5, 3.3, ivory],
    [130.4, 20.9, 4.1, 3, porcelain],
    [131, 20.3, 3.6, 2.8, trim],
    [131, 19.4, 2.7, 2.7, ink],
    [132.1, 19.4, 2.7, 2.7, ink],
    [132.8, 19.8, 3, 2.7, ivory],
    [134.1, 19.8, 3, 2.7, trim],
    [face, 19.1, 2.1, 2.6, slate],
    [face, 18.1, 1.1, 2.2, ink],
    [face, 0, -half, 0, ink],
  ] as const;
  for (const levels of [
    [0, 1, 2, 3, 4],
    [4, 5, 6],
    [6, 7, 8, 9],
    [9, 10, 11],
  ])
    w.skin(
      'alloy',
      (_, i) => casting[i]![4],
      span(0, 8, 8),
      levels,
      (u, i) => {
        const [distance, x, extra, b] = casting[i]!;
        const h = half + extra;
        const dx = [b - x, x - b, x, x, x - b, b - x, -x, -x][u % 8]!;
        const dy = [-h, -h, b - h, h - b, h, h, h - b, b - h][u % 8]!;
        return point(station(distance), side * (100 + dx), middle + dy);
      },
      undefined,
      dir * side < 0,
    );
  const mount = station(161);
  const floor = spring(mount) + 26;
  const ceiling = cap(mount) - 50;
  const y = (floor + ceiling) * 0.5;
  const h = ceiling - floor;
  w.block('alloy', trim, ...point(station(145), side * 29, y), 24, h, 32);
  w.block('alloy', slate, ...point(station(161), side * 29, y), 20, h, 3.2);
  w.block('alloy', porcelain, ...point(station(163.5), side * 29, y), 18, h, 2.6);
  return (offset: number, x: number) => point(t, side * (100 + x), middle - dir * offset * half);
}

function girder(w: Works, n: number, side: number) {
  const slope = n % 2 === 0 ? 1 : -1;
  const lower = slope > 0 ? n : n + 1;
  const mount = lower === 0 || lower === bays ? endSocket(w, side, lower / bays, slope) : null;
  const profile = [
    [-1, -13.6, slate],
    [-1, 13.8, porcelain],
    [-0.93, 16.6, porcelain],
    [-0.78, 17.2, ivory],
    [-0.68, 16.9, ivory],
    [-0.63, 14.9, trim],
    [-0.58, 12.6, ink],
    [0.58, 12.6, ink],
    [0.63, 14.9, trim],
    [0.68, 16.9, ivory],
    [0.78, 17.2, ivory],
    [0.93, 16.6, porcelain],
    [1, 13.8, porcelain],
    [1, -13.6, slate],
    [0.86, -15.8, trim],
    [-0.86, -15.8, trim],
    [-1, -13.6, slate],
  ] as const;
  const ribs = [
    [0, 22.9, -1],
    [0.067, 23.4, 0],
    [0.135, 21.2, 0],
    [0.56, 18.8, 0],
    [1, 22, 0],
  ] as const;

  const head = (lower + slope) / bays;
  const rake = (length / bays - 33) / (cap(head) - 60 - spring(head));
  const terminal = (u: number, width: number, scale: number, gap: number) => {
    const [offset, x] = profile[u]!;
    const projection = 17 - slope * offset * width;
    const depth = (seatDepth(projection) + gap) / (1 + rake * seatGrade);
    const d = projection + rake * depth;
    const t = head - (slope * d) / length;
    const face = scale > 1 && u >= 4 && u <= 9 ? 17.2 : x;
    return point(t, side * (100 + scale * face), cap(t) - 60 - seatDepth(d) - gap);
  };
  const at = (u: number, v: number) => {
    const [offset, x] = profile[u]!;
    const [f, width, embed] = ribs[v]!;
    if (f === 1) return terminal(u, width, 1, 4.4);
    if (mount) return mount(offset, x);
    const z = slope * lerp(16, length / bays - 17, f) + offset * width;
    const t = lower / bays + z / length;
    return point(t, side * (100 + x), lerp(spring(t), cap(t) - 60, f) + embed);
  };
  const edges = profile.map((_, i) => i);
  const rows = mount ? [0, 4] : ribs.map((_, i) => i);
  const arc = w.course(edges, (u) => at(u, mount ? 0 : 3));
  const rise = w.course(rows, (v) => at(6, v));
  for (const [a, b, finish] of [
    [0, 1, 'plate'],
    [1, 5, 'alloy'],
    [5, 6, 'trim'],
    [6, 7, 'plate'],
    [7, 8, 'trim'],
    [8, 12, 'alloy'],
    [12, 13, 'plate'],
    [13, 16, 'alloy'],
  ] as const) {
    w.skin(
      finish,
      (u, v) => {
        if (mount) return a === 6 ? 0x3f4c59 : profile[u]![2];
        if (a === 6) return v < 2 || v === 4 ? trim : 0x3f4c59;
        if (v === 0 || v === 4) return ink;
        if (v === 1) return slate;
        if (a === 0 || a === 12) return u === 0 || u === 13 ? 0x878e94 : 0xc7c5bd;
        return profile[u]![2];
      },
      edges.slice(a, b + 1),
      rows,
      at,
      (u, v) => [rise(v), arc(u)],
      side > 0,
    );
  }

  const socket = [
    [22, 1, 4.4, slate],
    [22, 1, 3.93, ink],
    [23.2, 1.045, 3.61, trim],
    [24, 1.053, 2.94, porcelain],
    [24, 1.053, 1.32, trim],
    [24.45, 1.068, 1.04, ivory],
    [24.45, 1.068, 0.73, trim],
    [23.87, 1.055, 0.61, ink],
    [23.87, 1.055, 0, slate],
  ] as const;
  for (const [a, b] of [
    [0, 1],
    [1, 3],
    [3, 10],
    [10, 12],
    [12, 13],
    [13, 16],
  ] as const)
    for (const band of [
      [0, 1],
      [1, 2],
      [2, 3, 4],
      [4, 5, 6],
      [6, 7, 8],
    ])
      w.skin(
        'alloy',
        (_, v) => socket[v]![3],
        a === 3 && band[0]! >= 2 ? [a, b] : edges.slice(a, b + 1),
        band,
        (u, v) => {
          const [width, scale, gap] = socket[v]!;
          return terminal(u, width, scale, gap);
        },
        undefined,
        side > 0,
      );
}

function bearing(w: Works, n: number, side: number) {
  const foot = n % 2 === 0;
  const sign = foot ? 1 : -1;
  const level = (t: number) => (foot ? spring(t) : cap(t) - 60);
  const half: readonly (readonly [number, number])[] = foot
    ? [
        [0, 26],
        [8, 24.9],
        [15, 21.1],
        [21, 14.6],
        [27, 10.5],
        [34, 8.7],
        [53, 8.7],
        [59, 8.2],
        [65, 6.2],
        [69, 3.2],
        [72, -2],
      ]
    : [
        [0, seatDepth(0)],
        [68, seatDepth(68)],
        [74, 7.4],
        [79, 3.4],
        [81, -2],
      ];
  const marks = span(1 - half.length, half.length - 1, 2 * (half.length - 1));
  const shoulder = [
    [-21, -2, slate],
    [-21, 0.55, trim],
    [-20.2, 0.82, porcelain],
    [foot ? -17.3 : -18.4, 1, porcelain],
    [foot ? 16.3 : 18.9, 1, porcelain],
    [19.8, 0.89, ivory],
    [21, 0.74, porcelain],
    [21, 0.25, trim],
    [22, 0.21, slate],
    [22, 0.1, slate],
    [21.6, -2, ink],
  ] as const;
  const at = (d: number, i: number) => {
    const [dz, h] = half[Math.abs(d)]!;
    const [x, ratio] = shoulder[i]!;
    const t = n / bays + (Math.sign(d) * dz) / length;
    const offset = ratio < 0 ? -3.5 : h * ratio;
    return point(t, side * (100 + x), level(t) + sign * offset);
  };
  const profile = shoulder.map((_, i) => i);
  const arc = w.course(profile, (i) => at(0, i));
  const advance = w.course(marks, (j) => at(j, 5));
  for (const [a, b] of [
    [0, 3],
    [3, 4],
    [4, 6],
    [6, 7],
    [7, 10],
  ] as const)
    w.skin(
      'alloy',
      (_, i) => shoulder[i]![2],
      marks,
      profile.slice(a, b + 1),
      at,
      (d, i) => [advance(d), arc(i)],
      side * sign < 0,
    );

  if (!foot) return;
  const y = spring(n / bays) + 12.8;
  const ring = [
    [114.5, 11.7, ink],
    [122.2, 11.7, slate],
    [122.58, 11.32, porcelain],
    [122.58, 9.76, trim],
    [122.12, 9.32, ink],
    [122.12, 8.15, ink],
    [123.22, 7.8, champagne],
    [123.22, 6.95, ivory],
    [122.88, 6.72, slate],
    [122.88, 5.48, ink],
    [124.28, 5.2, trim],
    [124.5, 4.94, porcelain],
    [124.5, 0, trim],
  ] as const;
  const orbit = span(0, turn, 32);
  const rows = ring.map((_, i) => i);
  const turned = (a: number, i: number) => {
    const [x, r] = ring[i]!;
    return point(n / bays + (r * Math.cos(a)) / length, side * x, y + r * Math.sin(a));
  };
  for (const [a, b] of [
    [0, 2],
    [2, 3],
    [3, 5],
    [5, 6],
    [6, 7],
    [7, 9],
    [9, 11],
    [11, 12],
  ] as const)
    w.skin(
      'alloy',
      (_, i) => ring[i]![2],
      orbit,
      rows.slice(a, b + 1),
      turned,
      undefined,
      side > 0,
    );
  const fastener = span(0, turn, 6);
  for (let i = 0; i < 8; i++) {
    const angle = ((i + 0.5) * turn) / 8;
    const z = 10.54 * Math.cos(angle),
      h = 10.54 * Math.sin(angle);
    w.skin(
      'trim',
      (_, k) => (k === 0 ? ink : k === 1 ? slate : trim),
      fastener,
      [0, 1, 2],
      (a, k) => {
        const r = k === 2 ? 0 : 0.38;
        return point(
          n / bays + (z + r * Math.cos(a)) / length,
          side * (k === 0 ? 122.41 : 122.73),
          y + h + r * Math.sin(a),
        );
      },
      undefined,
      side > 0,
    );
  }
}

export function framework(w: Works, side: number) {
  for (let i = 0; i < bays; i++) girder(w, i, side);
  for (let i = 1; i < bays; i++) bearing(w, i, side);
}
