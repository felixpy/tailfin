import { balconies, guard } from './corona-balconies';
import {
  casing,
  pitch,
  radial,
  sweep,
  tau,
  tone,
  type Skin,
  type Section,
} from './corona-geometry';
import { viaduct } from './corona-yard';
import { watchBay, exchange, depot } from './corona-exchange';
import { riser, strut } from './corona-gantry';
import type { Surfaces } from './corona-finishes';

const stone = 0xe3dfd3;
const pearl = 0xc5c7c2;
const bronze = 0xb5905e;
const mullion = 0x4a5560;
const soot = 0x202833;
const rib = 0x818a87;
const sample = (i: number) => {
  const x = Math.sin(i * 266.71 + 9.12) * 49251.6;
  return x - Math.floor(x);
};
type Band = [radius: number, y: number, shade?: number];
const slice = pitch / 2;

function band(surface: Skin, tint: number, a: number, len: number, path: Band[], steps = 4) {
  const range = path.map(([r]) => r);
  const depth = Math.max(...range) - Math.min(...range);
  sweep(surface, tint, path, a - len / 2, len, steps, {
    u: (path[0]![0] * len) / 68,
    v: depth / 34,
  });
  for (const sign of [-1, 1]) {
    const row = path.map(([r, y]) => radial(a + (sign * len) / 2, r, y));
    surface.face(tone(tint, 0.78), sign === -1 ? row : row.toReversed());
  }
}

function arc(
  surface: Skin,
  tint: number,
  a: number,
  len: number,
  r: number,
  w: number,
  y: number,
  h: number,
) {
  const from = r - w / 2,
    to = r + w / 2;
  band(surface, tint, a, len, [
    [from, y, 0.69],
    [from, y + h],
    [to, y + h],
    [to, y, 0.71],
  ]);
}

function cabins(
  s: Surfaces,
  a: number,
  len: number,
  l: number,
  r: number,
  y: number,
  h: number,
  i: number,
  direction: number,
  exposedEnds = false,
) {
  const inner: Section[] = [
    [l, y, 0.53],
    [l, y + h, 0.68],
  ];
  const outer: Section[] = [
    [r, y + h, 0.75],
    [r, y, 0.51],
  ];
  const rows = Math.max(Math.round(h / 4.2), 1);
  for (const wall of [inner, outer]) {
    const facing = wall === outer;
    const radius = wall[0]![0];
    const bays = Math.round((radius * len) / 3.85);
    const outside = facing ? -1 : 1;
    if (direction === -outside) {
      const front = { angle: a, span: len, steps: 4, direction, glass: radius + direction * 1.82 };
      balconies(s, front, radius, y, h, rows, bays, !exposedEnds);
    }
    sweep(s.suites, 0xe1d5c3, wall, a - len / 2, len, 4, {
      u: bays / 6,
      v: (outside * rows) / 32,
      shiftV: (((i * 7) % 20) + (facing ? rows : 0)) / 32,
    });
  }
  for (const sign of [-1, 1]) {
    const phi = a + (sign * len) / 2;
    const cap = radial.bind(undefined, phi);
    if (!exposedEnds) {
      const end = [cap(l, y), cap(r, y), cap(r, y + h), cap(l, y + h)];
      s.carbon.face(mullion, sign > 0 ? end : end.toReversed());
      continue;
    }
    const n = radial(phi + (sign * Math.PI) / 2, 1, 0);
    const tint = tone(0xb19a78, 0.64);
    const u = Math.round((r - l) / 4) / 6;
    const v = ((i * 7) % 20) / 32;
    const first = sign < 0 ? r : l,
      last = sign < 0 ? l : r;
    const id = s.suites.vertex(cap(first, y), n, tint, 0, v);
    s.suites.vertex(cap(last, y), n, tint, u, v);
    s.suites.vertex(cap(first, y + h), n, tint, 0, v + rows / 32);
    s.suites.vertex(cap(last, y + h), n, tint, u, v + rows / 32);
    s.suites.quad(id, id + 1, id + 2, id + 3);
    for (let j = 1; j < rows; j++) {
      const floor = y + (j * h) / rows;
      const seat = cap(first, floor);
      const edge = cap(last, floor);
      const front = cap(first, floor, sign * 0.62);
      const tip = cap(last, floor, sign * 0.62);
      s.paint.face(pearl, [front, tip, edge, seat]);
      const below = cap(first, floor - 0.28, sign * 0.62);
      const far = cap(last, floor - 0.28, sign * 0.62);
      s.paint.face(pearl, [below, far, tip, front]);
      s.paint.face(rib, [cap(first, floor - 0.28), cap(last, floor - 0.28), far, below]);
    }
  }
}

function promenade(s: Surfaces, a: number, edge: number, sign: number, inset: number, y: number) {
  const span = slice - 0.002;
  const glass = edge + sign * 3.48;
  const wall = edge + sign * (inset - 0.31);
  const deck: Section[] = [
    [glass, y],
    [wall, y, 0.66],
  ];
  const back: Section[] = [
    [wall, y],
    [wall, y + 6.43, 0.69],
  ];
  sweep(s.paint, 0xb79c7f, sign > 0 ? deck : deck.toReversed(), a - span / 2, span, 4);
  sweep(s.suites, 0xb2bfce, sign > 0 ? back : back.toReversed(), a - span / 2, span, 4, {
    u: Math.round((wall * span) / 7.4) / 6,
    v: sign / 32,
    shiftV: (sign > 0 ? 30 : 32) / 32,
  });
  guard(
    s,
    { angle: a, span, steps: 4, direction: -sign, glass },
    y,
    Math.round((glass * span) / 1.92),
  );
  for (const side of [-1, 1]) {
    const phi = a + (side * span) / 2;
    const at = radial.bind(undefined, phi);
    const end = [
      at(glass, y - 0.05),
      at(wall, y - 0.05),
      at(wall, y + 1.155),
      at(glass, y + 1.155),
    ];
    s.paint.face(pearl, end);
    s.paint.face(pearl, end.toReversed());
  }
}

function pavilion(
  s: Surfaces,
  a: number,
  r: number,
  depth: number,
  y: number,
  i: number,
  outside: boolean,
) {
  const span = slice - 0.007 - 0.011 * sample(i + 11);
  const sense = outside ? -1 : 1;
  const levels = y < 52 && i % 4 === 0 ? 3 : 2;
  const h = levels * 4.4;
  const l = r - depth / 2,
    rv = r + depth / 2;
  const colour = [0xcac8be, 0xe7e3d9, 0xb6b9b5, 0xdbdad1, 0xede3cd][Math.floor(sample(i + 2) * 5)]!;
  const o = i % 6 === 0 ? 0xb46e4c : bronze;
  arc(s.carbon, soot, a, span, r, depth - 2, y, 4);
  arc(s.alloy, 0x8f8c7e, a, span, r, depth + 1, y + 3, 1.9);
  const base = y + 4.6 + h;
  cabins(
    s,
    a,
    span,
    outside ? l + 1.8 : l,
    outside ? rv : rv - 1.8,
    y + 4.9,
    h - 1.02,
    i,
    -sense,
    true,
  );
  band(s.ceramic, colour, a, span, [
    [l - 2, base - 0.72, 0.68],
    [l - 2, base + 2.4],
    [l + 2, base + 5],
    [rv - 2, base + 5],
    [rv + 2, base + 3],
    [rv + 2, base - 0.72, 0.8],
  ]);
  for (const k of [-1, 0, 1]) {
    const w = k === 0 ? 4 : 8;
    const phi = a + k * (span / 2 - 4 / r);
    const edge = outside ? rv : l;
    riser(s.paint, pearl, phi, edge, 0, [
      [y, w + 3, 9],
      [base - 1, w, 8],
      [base + 4, w, 6, 2 * sense],
    ]);
    if (i % 3 === 1 && k === 0)
      riser(s.alloy, o, phi, edge - 4 * sense, 0, [
        [y + 1.2, 1.4, 2],
        [base + 4, 1.4, 2],
      ]);
  }
  arc(s.alloy, rib, a, span * 0.96, r, depth * 0.93, base + 4.9, 0.54);
}

function neighbourhood(s: Surfaces, i: number, outer: boolean) {
  const phase = (i + 0.5) * slice;
  const start = i * slice;
  const sign = outer ? -1 : 1;
  const edge = outer ? 1567 : 1127;
  const id = i + (outer ? 69 : 0);
  const inset = 24 + sample(id + 3) * 27;
  const shoulder = 29 + Math.floor(sample(id + 42) * 2) * 4.1;
  const base = shoulder + 22;
  const l = outer ? 1392 : edge,
    r = outer ? edge : 1302;
  const width = r - l;
  const x = (r + l) / 2;
  const tint = i % 6 === 3 ? pearl : stone;
  const span = slice - 0.001;
  arc(s.ceramic, tint, phase, span, x, width, 14.5, 9);
  const lobby = watchBay(i);
  cabins(
    s,
    phase,
    span,
    l + (outer ? 4 : 2),
    r - (outer ? 2 : 4),
    23.5,
    shoulder - 16.8,
    id,
    lobby ? 0 : -sign,
  );
  band(s.ceramic, pearl, phase, span, [
    [l, shoulder + 6.7, 0.72],
    [l, shoulder + 11.4],
    [l + 3, shoulder + 14.4],
    [r - 3, shoulder + 14.4],
    [r, shoulder + 11.4],
    [r, shoulder + 6.7, 0.77],
  ]);
  const pos = edge + (sign * (inset + width)) / 2;
  arc(s.carbon, mullion, phase, slice - 0.002, pos, width - inset, shoulder + 14, 8.5);
  if (!lobby) promenade(s, phase, edge, sign, inset, shoulder + 14.445);
  const turn = i % 4 === 0 ? 9 : 4;
  riser(s.alloy, 0x928670, start, edge + sign * 5, 0, [
    [18, turn + 4, 18],
    [shoulder + 15, turn, 14],
  ]);
  if (i % 4 === 0) {
    const awning = edge + sign * inset;
    strut(
      s.ceramic,
      pearl,
      radial(start, edge, shoulder + 7),
      radial(start, awning, base + 5),
      9,
      6,
    );
  }
  if (lobby) return;
  if (id % 6 === 0 || id % 7 === 1) {
    depot(s, phase, pos, base, id);
    return;
  }
  pavilion(s, phase, pos, width - inset, base, id, outer);
}

function express(s: Surfaces) {
  const line = (surface: Skin, tint: number, path: Section[]) =>
    sweep(surface, tint, path, 0, tau, 256, { u: 144, v: 1.7 });
  line(s.carbon, 0x384655, [
    [1300, 15],
    [1300, 26],
    [1316, 31],
    [1374, 31],
    [1400, 27],
    [1400, 15],
  ]);
  line(s.alloy, rib, [
    [1323, 31],
    [1323, 32],
    [1331, 36],
    [1363, 36],
    [1371, 32],
    [1371, 31],
  ]);
  line(s.glass, 0x163844, [
    [1329, 33],
    [1330, 43],
    [1337, 47],
    [1357, 47],
    [1365, 43],
    [1365, 33],
  ]);
  for (const r of [1310, 1347, 1384]) {
    const height = r === 1347 ? 47 : 31;
    line(s.alloy, bronze, [
      [r - 2.1, height - 2],
      [r - 1.6, height + 1],
      [r + 1.6, height + 1],
      [r + 2, height - 2],
    ]);
  }
  for (let i = 0; i < 128; i++) {
    const a = (i * pitch) / 4;
    if (i % 4 === 0) {
      viaduct(s, a, 1347);
    } else
      casing(s.alloy, rib, a, 0, 42, [
        [1327, 3.6, 15, 1],
        [1367, 3.6, 15, 1],
      ]);
  }
}

export function districts(s: Surfaces) {
  express(s);
  for (let i = 0; i < 64; i++) {
    neighbourhood(s, i, false);
    neighbourhood(s, i, true);
    if (watchBay(i)) exchange(s, i);
  }
}
