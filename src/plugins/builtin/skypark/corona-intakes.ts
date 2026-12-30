import type { Surfaces } from './corona-finishes';
import { type Section, type Skin, radial, tau, tone } from './corona-geometry';

const pitch = tau / 160;
const decks = 5;
const storey = 4;
const setback = 6.4;
const top = -30;
const width = decks * setback;

function ease(x: number) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

function radius(u: number) {
  return 1451 - 210 * ease(u / 16) + 142 * ease((u - 16) / 14);
}

function place(side: number, u: number, r: number, h: number) {
  return radial(side * (22 + u) * pitch, r, h);
}

type SectionAt = (u: number) => readonly Section[];

function ribbon(
  skin: Skin,
  paint: number,
  side: number,
  left: number,
  right: number,
  profile: SectionAt,
  n = 6,
  tiles = 1,
  row?: number,
) {
  const contour = (i: number) => {
    const t = side > 0 ? i / n : 1 - i / n;
    const u = left + t * (right - left);
    return profile(u).map(([r, h, value = 1]) => ({ p: place(side, u, r, h), value }));
  };
  const cuts = Array.from({ length: n + 1 }, (_, i) => contour(i));
  const v = new Float32Array(n + 1);
  for (let k = 1; k < cuts[0]!.length; k++) {
    for (let i = 0; i <= n; i++) {
      const a = cuts[i]![k - 1]!;
      const b = cuts[i]![k]!;
      const after = cuts[Math.min(n, i + 1)]!;
      const before = cuts[Math.max(0, i - 1)]!;
      const down = b.p.clone().sub(a.p);
      const length = down.length();
      const across = (j: number) => after[j]!.p.clone().sub(before[j]!.p).cross(down).normalize();
      const dv = length / 34;
      const id = skin.vertex(
        a.p,
        across(k - 1),
        tone(paint, a.value),
        (i * tiles) / n,
        row === undefined ? v[i]! : (row + 0.03125) / 32,
      );
      skin.vertex(
        b.p,
        across(k),
        tone(paint, b.value),
        (i * tiles) / n,
        row === undefined ? v[i]! + dv : (row + 0.96875) / 32,
      );
      v[i] = v[i]! + dv;
      if (i) skin.strip(id - 2);
    }
  }
}

const shoulder: readonly Section[] = [
  [1593, -10],
  [1588, -20],
  [1581, -28],
  [1576, -32.5],
  [1572, -35.3],
  [1570, -35.7],
  [1560.1, -47.58],
  [1558.7, -48.62],
  [1554, -49.45],
  [1544.5, -49.68],
  [1536, -48.9],
  [1521, -47.1],
  [1520, -45],
  [1515, -43.5],
  [1498, -43.6],
  [1494, -45.3],
  [1488, -48.8],
  [1483, -50.4],
  [1460, -52.2],
  [1454, -51.4],
  [1451, -48.2],
  [1443, -45.5],
  [1438, -41],
  [1434, -30],
  [1428, -17],
];

function hull(u: number): Section[] {
  const r = radius(u);
  const blend = ease(u / 3);
  const end = ease((u - 25) / 5);
  const port = 0.75 + 0.18 * Math.cos(u * 0.48);
  const gap = (1550 - r) / 100;
  const contour: Section[] = [
    [1593, -10],
    [1588, -20],
    [1581, -27],
    [1575, -31.1],
    [1569, -33.4],
    [1563, -34.9],
    [1556, -36.5],
    [1550, -37.4],
    [r + gap * 88, -39.3],
    [r + gap * 72, -41.1],
    [r + gap * 61, -42.2],
    [r + gap * 56, -42.5],
    [r + gap * 54, -42.1, 0.77],
    [r + gap * 53, -39.8, 0.49],
    [r + gap * 48, -39.7, 0.38],
    [r + gap * 46, -43.5, 0.72],
    [r + gap * 43, -45.9],
    [r + gap * 35, -48.4],
    [r + gap * 19, -51.8],
    [r + gap * 8, -52.3],
    [r, -50.9, port],
    [r - 9, -48],
    [r - 22, -39],
    [r - width, -30],
    [r - width - 14, -19, 0.58],
  ];
  return contour.map(([x, y, t], i) => {
    const [x0, y0] = shoulder[i]!;
    const target = Math.min(-9, -16.8 - (1593 - x) / 90);
    return [x0 + (x - x0) * blend, y0 + (y - y0) * blend + (target - y) * end, t ?? 1];
  });
}

function edge(u: number, p: number, h: number, d = 0, shade = 1): Section {
  return [radius(u) - width + p * setback + d, top - p * storey + h, shade];
}

function lounge(s: Surfaces, side: number, from: number, to: number, level: number, id: number) {
  const x = (pane: number) => from + ((to - from) * pane) / 5;
  const point = (pane: number, d: number, h: number) => {
    const u = x(pane);
    const [r, y] = edge(u, level, h, d);
    return place(side, u, r, y);
  };
  const band = (mat: Skin, c: number, l: number, r: number, ...shape: Section[]) => {
    const path = (u: number) => shape.map(([d, h, t]) => edge(u, level, h, d, t));
    ribbon(mat, c, side, x(l), x(r), path, Math.ceil(r - l));
  };
  const cut = (pane: number, normal: number, profile: Section[], colour: number) => {
    const points = profile.map(([d, h]) => point(pane, d, h));
    s.paint.face(colour, side === normal ? points : points.toReversed());
  };
  const end = id % 3 === 1 ? 2.15 : 1.38;
  const begin = id % 3 === 2 ? 2.97 : 3.62;
  const lights = [point(0.73, 14.5, -1.6), point(4.19, 13.4, -2.3), point(2.65, 16, -4.9)];
  const previous = s.paint.lamps;
  s.paint.lamps = lights;
  const back = (u: number) => [edge(u, level, -7.85, 22), edge(u, level, -0.2, 22)];
  ribbon(s.suites, 0x9c998f, side, from, to, back, 5, 5 / 6, 26 + (id % 4));
  band(
    s.paint,
    0xdfd0b8,
    0,
    5,
    [22, -0.18, 0.63],
    [18, -0.18],
    [14, -0.24],
    [11, -0.24],
    [9, -0.23],
    [2.83, -0.23, 0.72],
  );
  band(s.paint, 0x968164, 0, 5, [12.55, -7.82], [22, -7.82]);
  const wall: Section[] = [
    [12.55, -7.85],
    [22, -7.85],
    [22, -0.18],
    [0.26, -0.18],
  ];
  cut(0, 1, wall, 0xc1b19c);
  cut(5, -1, wall, 0xb19476);
  for (const [l, r] of [
    [0, end],
    [begin, 5],
  ] as const) {
    const depth = l === 0 ? 7.5 : 8.8;
    const shelf: Section[] = [
      [22, -4.18, 0.47],
      [depth + 0.22, -4.18],
      [depth, -4.06],
      [depth, -3.74],
      [22, -3.74],
    ];
    band(s.paint, 0xb69169, l, r, ...shelf);
    cut(l === 0 ? r : l, l === 0 ? -1 : 1, shelf, 0x887357);
    band(s.alloy, 0x998467, l, r, [depth - 0.06, -3.92], [depth - 0.06, -3.82]);
    band(s.windscreen, 0xffffff, l, r, [depth + 0.18, -3.76], [depth + 0.18, -2.67]);
    band(
      s.paint,
      0x6b4f3a,
      l,
      r,
      [depth + 0.24, -2.71],
      [depth + 0.09, -2.71],
      [depth + 0.09, -2.61],
    );
    for (let i = 0; i <= 5; i++) {
      const q = l + 0.004 + ((r - l - 0.008) * i) / 5;
      band(s.alloy, 0xab9d84, q - 0.004, q + 0.004, [depth + 0.12, -3.75], [depth + 0.12, -2.66]);
    }
    const post = l === 0 ? r - 0.05 : l + 0.05;
    const a = depth + 0.24,
      b = a + 0.58;
    band(s.paint, 0x877965, post - 0.038, post + 0.038, [a, -3.78], [a, -0.19]);
    const panel: Section[] = [
      [a, -3.78],
      [b, -3.78],
      [b, -0.19],
      [a, -0.19],
    ];
    cut(post - 0.038, -1, panel, 0x796b58);
    cut(post + 0.038, 1, panel, 0x796b58);
    band(
      s.paint,
      0x5d4c3a,
      l + 0.1,
      r - 0.09,
      [16, -4.27],
      [depth + 1.18, -4.27],
      [depth + 1.18, -4.16],
    );
    band(s.lit, 0xf4d59d, l + 0.19, r - 0.18, [depth + 1.52, -4.28], [depth + 1.34, -4.28]);
    const d = depth + 2.5;
    band(
      s.paint,
      l === 0 ? 0x48716b : 0x815342,
      l + 0.12,
      r - 0.19,
      [d, -3.75],
      [d, -3.29],
      [d + 1, -3.29],
      [d + 1, -2.59],
    );
    band(s.paint, 0x574233, l + 0.22, r - 0.26, [17, -0.35], [10, -0.35], [10, -0.24]);
    band(s.lit, 0xe3c990, l + 0.33, r - 0.37, [10.24, -0.37], [10.07, -0.37]);
  }
  const oak = id % 2 ? 0xa17950 : 0x846348;
  band(s.paint, oak, end, begin, [16, -0.38, 0.73], [7, -0.38], [7, -0.23]);
  for (let i = 0; i < 6; i++) {
    const d = 8.1 + i * 1.28;
    band(
      s.paint,
      0x634937,
      end,
      begin,
      [d + 0.14, -0.39],
      [d + 0.14, -0.53],
      [d, -0.53],
      [d, -0.37],
    );
  }
  const center = (end + begin) * 0.5;
  const lamps = id % 3 === 0 ? 2 : 3;
  for (let i = 0; i < lamps; i++) {
    const q = center + (i - (lamps - 1) * 0.5) * 0.319;
    const d = 11.75 + ((id + i * 7) % 5) * 0.78;
    const y = -1.8 - 0.51 * ((id + 3 * i) % 5);
    band(s.paint, 0x4f4237, q - 0.005, q + 0.005, [d, y], [d, -0.36]);
    band(
      s.paint,
      0xcba26c,
      q - 0.108,
      q + 0.108,
      [d + 0.47, y],
      [d - 0.42, y],
      [d - 0.42, y + 0.16],
    );
    band(
      s.lit,
      i === 0 ? 0xffe4b5 : 0xfff0d8,
      q - 0.091,
      q + 0.091,
      [d + 0.36, y - 0.04],
      [d - 0.38, y - 0.04],
      [d - 0.38, y + 0.01],
    );
  }
  band(s.paint, 0x77614d, end + 0.18, begin - 0.09, [17, -7.84], [17, -6.81], [17.9, -6.81]);
  band(s.paint, 0xddd0b6, end + 0.15, begin - 0.06, [17.9, -6.84], [16.86, -6.84], [16.86, -6.74]);
  s.paint.lamps = previous;
}

function room(
  s: Surfaces,
  side: number,
  bay: number,
  from: number,
  to: number,
  level: number,
  double: boolean,
) {
  const count = double ? 5 : 9;
  const id = bay * 7 + 31 * level + (side + 1) * 3;
  const last = level + (double ? 2 : 1);
  const row = id % 26;
  const strip = (mat: Skin, tint: number, profile: SectionAt, n = 4) =>
    ribbon(mat, tint, side, from, to, profile, n);
  const glass = (u: number, offset: number): Section[] => [
    edge(u, last, 0.24, offset - 0.19),
    edge(u, level, -0.19, offset + 0.28),
  ];
  if (double) lounge(s, side, from, to, level, id);
  else
    ribbon(
      s.suites,
      id % 3 === 1 ? 0xc1b196 : 0x90a4b1,
      side,
      from,
      to,
      (u) => [edge(u, last, 0.23, 2.42), edge(u, level, -0.19, 3.45)],
      count,
      count / 6,
      row,
    );
  strip(s.windscreen, 0xffffff, (u) => glass(u, 0), count);
  strip(s.paint, 0xd8d7cc, (u) => [
    edge(u, last, -0.17, 2.8),
    edge(u, last, -0.25, 0.1),
    edge(u, last, -0.09, -0.26),
    edge(u, last, 0.28, -0.32),
    edge(u, last, 0.28, 3.2),
  ]);
  strip(s.alloy, 0xa59b85, (u) => [
    edge(u, level, -0.19, double ? 2.99 : 3.57),
    edge(u, level, -0.27, 0.34),
    edge(u, level, -0.08, -0.12),
  ]);
  for (let i = 0; i <= count; i++) {
    const x = from + ((to - from) * i) / count;
    const gauge = double ? 0.0029 : 0.0017;
    const w = Math.min(to, x + gauge),
      l = Math.max(from, x - gauge);
    const point = (u: number, floor: number, dy: number, d: number) => {
      const [r, h] = edge(u, floor, dy, d);
      return place(side, u, r, h);
    };
    const jamb = (a: number, b: number) => [
      point(l, last, 0.185, a),
      point(w, last, 0.185, a),
      point(w, level, -0.21, b),
      point(l, level, -0.21, b),
    ];
    const front = jamb(-0.32, 0.05),
      rear = double ? jamb(0.22, 0.59) : jamb(2.52, 3.53);
    const face = (skin: Skin, tint: number, verts: typeof front) =>
      skin.face(tint, side > 0 ? verts : verts.toReversed());
    face(s.alloy, double ? 0xb69a77 : 0x81888b, front);
    for (const j of [1, 3]) {
      const k = (j + 1) % 4;
      face(s.paint, 0xaea494, [front[k]!, front[j]!, rear[j]!, rear[k]!]);
    }
    const blind = (id * 19 + i * 13) % 17;
    if (!double && i < count && blind < 5) {
      const span = (to - from) / count;
      const start = blind % 2 ? x : x + span * (0.41 + 0.1 * blind);
      const end = blind % 2 ? x + span * (0.28 + 0.1 * blind) : x + span;
      ribbon(
        s.paint,
        blind === 2 ? 0x586879 : 0x978d7f,
        side,
        start,
        end,
        (u) => glass(u, 1.14),
        1,
      );
    }
  }
}

function promenade(s: Surfaces, side: number, bay: number) {
  const salon = (bay >= 4 && bay <= 8) || (bay >= 15 && bay <= 18);
  const wide = bay === 3 || bay === 9 || bay === 14 || bay === 22;
  const end = bay === 12 || bay === 20 || bay === 24;
  const frame = wide ? 0.14 : 0.043;
  const cover = (start: number, stop: number) =>
    ribbon(
      s.ceramic,
      0xd7d5cc,
      side,
      start,
      stop,
      (u) => [
        edge(u, decks, -0.82, 0.36),
        edge(u, decks, -0.66, -0.97),
        edge(u, 3, -0.95, -2.53),
        edge(u, 1, -1.04, -1.94),
        edge(u, 0, -0.08, -0.46),
      ],
      2,
      stop - start,
    );
  cover(bay, bay + frame);
  cover(bay + 1 - frame, bay + 1);
  const first = bay + frame;
  const final = bay + 1 - frame;
  for (let level = 0; level < decks; level++) {
    const double = (salon && level === 1) || (bay >= 9 && bay <= 11 && level === 3);
    if (end && level < 3) {
      ribbon(
        s.glass,
        0x30495b,
        side,
        first,
        final,
        (u) => [edge(u, level + 1, 0, 0), edge(u, level, -0.02, 0)],
        4,
      );
      ribbon(
        s.alloy,
        0xa99578,
        side,
        first,
        final,
        (u) => [edge(u, level + 1, 0, -0.39), edge(u, level + 1, 0.34, -0.71)],
        4,
      );
    } else room(s, side, bay, first, final, level, double);
    if (double) level++;
  }
}

function inlet(s: Surfaces, side: number, bay: number) {
  const span = (i: number, j: number) => (u: number) => hull(u).slice(i, j + 1);
  const skin = (start: number, end: number, tint: number, tiles: number) =>
    ribbon(s.ceramic, tint, side, bay, bay + 1, span(start, end), 6, tiles);
  const slot = (bay >= 5 && bay <= 9) || (bay >= 20 && bay <= 22);
  skin(0, 11, 0xd6d4ca, 1);
  if (slot) {
    ribbon(s.alloy, 0x908e85, side, bay, bay + 1, span(11, 13));
    ribbon(s.carbon, 0x263039, side, bay, bay + 1, span(13, 15));
    ribbon(s.alloy, 0x8e8779, side, bay, bay + 1, span(15, 16));
    for (let i = 0; i < 12; i++) {
      const start = bay + (i + 0.1) / 12;
      const stop = start + (i % 4 ? 0.017 : 0.024);
      const section = (u: number): Section[] => {
        const h = hull(u);
        const outer = h[12]![0] + 0.22,
          inner = h[15]![0] - 0.22;
        return [
          [outer, -41.77],
          [inner, -42.61],
          [inner, -41.73],
          [outer, -40.53],
        ];
      };
      ribbon(s.alloy, i % 4 ? 0xa3abad : 0xc3b595, side, start, stop, section, 1);
      for (const u of [start, stop]) {
        const p = section(u).map(([r, y]) => place(side, u, r, y));
        s.paint.face(0x65747c, (u === start) === side > 0 ? p : p.toReversed());
      }
    }
  } else skin(11, 16, 0xc2c1b9, 1);
  if (bay < 3 || bay >= 25) {
    skin(16, 24, 0xd3d3cd, 1);
    return;
  }
  skin(16, 20, 0xd9d7cd, 1);
  ribbon(s.alloy, 0x998875, side, bay, bay + 1, (u) => [
    hull(u)[20]!,
    edge(u, decks, -0.49, -0.58),
    edge(u, decks, 0.15, -0.69),
    edge(u, decks, 0.15, 3.25),
  ]);
  ribbon(s.ceramic, 0xc6c7c5, side, bay, bay + 1, (u) => [
    edge(u, 0, 0.12, 3.06),
    edge(u, 0, -0.2, -0.54),
    edge(u, 0, 0.12, -1.67),
    edge(u, 0, 1.78, -6.16),
    edge(u, 0, 5.02, -10.47),
    [radius(u) - width - 14.13, top + 10.86, 0.54],
  ]);
  promenade(s, side, bay);
}

export function intakes(s: Surfaces) {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 30; i++) inlet(s, side, i);
    for (const u of [3, 25]) {
      const pts = hull(u)
        .slice(20)
        .map(([r, h]) => place(side, u, r, h));
      pts.push(place(side, u, radius(u), -19));
      s.alloy.face(0x8d8e87, (u === 3) === side > 0 ? pts : pts.toReversed());
    }
  }
}
