import type { Point } from './spec';
import { type Works, ivory, slate, span, turn } from './sky-gate-works';
import { ground, type Route, parapet, streetLamp } from './sky-gate-walks';
import { brass, bronze, limestone } from './sky-gate-manor';
import { parterre } from './sky-gate-beds';
import { spanX } from './sky-gate-span';
const enamel = 0x2f4c46;
const gold = 0xffd496;

function pier(w: Works, side: number, z: number, n: number) {
  const y = ground;
  const at = (u: number, h: number, d: number): Point => [side * (49 - d), y + h, z + u];
  const rows = span(-23, 23, 12);
  const edge = 10;
  w.skin(
    'teak',
    0xddd6bc,
    rows,
    [-2, edge],
    (u, d) => at(u, 1.94, d),
    (u, d) => [u, d],
    side < 0,
  );
  for (const k of [-1, 1]) {
    w.beam('teak', limestone, at(23 * k, 1.41, -2), at(23 * k, 1.41, edge), 1.32, 1.08);
  }
  w.beam('teak', limestone, at(-23, 1.46, edge), at(23, 1.46, edge), 0.89, 1.06);
  for (let k = 0; k < rows.length; k++) {
    const u = rows[k]!;
    if (k % 3) w.beam('alloy', bronze, at(u, 1.97, -1.9), at(u, 1.97, 9.73), 0.19, 0.11);
    else {
      w.beam('alloy', slate, at(u, 0, edge), at(u, 3.45, edge), 1.18);
      w.beam('alloy', brass, at(u, 3.36, edge), at(u, 3.72, edge), 1.48);
    }
  }
  for (let i = 0; i < 6; i++)
    w.beam(
      'ashlar',
      limestone,
      at(-22, 0.19 + i * 0.31, -4.43 + i * 0.48),
      at(22, 0.19 + i * 0.31, -4.43 + i * 0.48),
      0.53,
      0.44,
    );
  if (n % 2) {
    for (const u of [-16, 16])
      for (const d of [1, 8]) w.beam('alloy', bronze, at(u, 1.9, d), at(u, 7.37, d), 0.5);
    w.skin('trim', enamel, [-17, 17], [0, 4.5, 9.5], (u, d) => at(u, d === 4.5 ? 8.8 : 7.24, d));
    for (const d of [0, 9.5]) w.beam('alloy', brass, at(-17, 7.17, d), at(17, 7.17, d), 0.62);
    for (const u of [-14, 14])
      w.beam('teak', ivory, at(u, 2.15, 1.5), at(u, 2.15, 7.51), 1.52, 1.22);
  }
}

function deckLamp(w: Works, p: Point, h: number) {
  const [x, y, z] = p;
  const foot = (r: number): Point => [x, y + r, z];
  w.beam('alloy', enamel, foot(-0.2), foot(h), 0.52);
  w.beam('alloy', bronze, foot(-0.14), foot(1.43), 1.48);
  w.beam('alloy', brass, foot(1.44), foot(1.61), 1.71);
  w.beam('alloy', brass, foot(h - 0.36), foot(h + 0.14), 1.93);
  w.beam('light', gold, foot(h + 0.08), foot(h + 1.87), 1.5);
  w.beam('alloy', enamel, foot(h + 1.84), foot(h + 2.29), 2.32);
}

export function quay(w: Works, z: number, r: number) {
  for (const sign of [-1, 1]) {
    const lane: Route = (u, h, d) => [sign * (49.2 + d), ground + h, u];
    for (let i = 0; i < 6; i++) {
      const u = z + (i < 3 ? -1 : 1) * r * ((i % 3) * 0.29 + 0.223);
      if ((i + (sign === 1 ? 1 : 0)) % 3 === 1) {
        pier(w, sign, u, i);
        continue;
      }
      const row = span(u - 24, u + 24, 5);
      parapet(w, (a, h, d) => lane(a, h + 1.61, d), row);
      deckLamp(w, lane(u - 22, 0, 1.85), 6.31);
      deckLamp(w, lane(u + 22, 0, 1.85), 6.31);
    }
  }
}

function square(w: Works, x: number, y: number, z: number, r: number) {
  const row = span(0, turn, 48);
  const at: Route = (a, h, d) => [x + (r + d) * Math.sin(a), y + h, z + (r + d) * Math.cos(a)];
  for (const [from, to, m, tint] of [
    [0, 0.62, 'paving', 0xcaba9c],
    [0.62, 0.64, 'alloy', brass],
    [0.64, 0.83, 'paving', 0x928471],
    [0.83, 0.86, 'ashlar', ivory],
    [0.86, 1, 'paving', 0xc6aa82],
  ] as const)
    w.skin(m, tint, row, [from, to], (a, t) => at(a, 0.13, (t - 1) * r));
  for (let k = 0; k < 48; k += 12) {
    deckLamp(w, at(row[k + 2]!, 0.09, -12), 8);
  }
  w.barrel('ashlar', limestone, x, z, y + 0.12, r * 0.45, y + 0.91, r * 0.45, 32);
  w.barrel('alloy', brass, x, z, y + 0.9, r * 0.46, y + 1.12, r * 0.43, 32);
  w.barrel('basin', 0x91acae, x, z, y + 1, r * 0.45, y + 1, 0, 32);
  w.barrel('ceramic', ivory, x, z, y + 0.9, r * 0.12, y + 3.67, r * 0.043, 24);
  w.barrel('alloy', bronze, x, z, y + 3.66, r * 0.044, y + 4.2, r * 0.044, 24);
  w.barrel('alloy', brass, x, z, y + 4.2, r * 0.044, y + 4.29, 0, 24);
  w.cantilever(0, () => armillary(w, spanX(x), y + 4.26, z, spanX(r) * 0.32));
}

function armillary(w: Works, x: number, foot: number, z: number, radius: number) {
  const y = foot + radius;
  const ring = span(0, turn, 32);
  w.barrel('alloy', bronze, x, z, foot, 0.16, y + radius + 0.07, 0.082, 8);
  const section = [
    [-0.25, -0.095],
    [0.25, -0.095],
    [0.25, 0.095],
    [-0.25, 0.095],
    [-0.25, -0.095],
  ] as const;
  for (const [yaw, pitch] of [
    [0, 0],
    [0.34, -0.54],
    [1.51, 1.2],
  ] as const) {
    const arm = (a: number, i: number): Point => {
      const [d, h] = section[i]!;
      const l = (radius + d) * Math.cos(a);
      const t = (radius + d) * Math.sin(a);
      const b = t * Math.sin(pitch) + h * Math.cos(pitch);
      return [
        x + l * Math.cos(yaw) - b * Math.sin(yaw),
        y + t * Math.cos(pitch) - h * Math.sin(pitch),
        z + l * Math.sin(yaw) + b * Math.cos(yaw),
      ];
    };
    w.skin('alloy', brass, ring, [0, 1, 2, 3, 4], arm);
  }
  const orb = radius * 0.184;
  w.skin('alloy', gold, span(0, turn, 16), span(-turn / 4, turn / 4, 8), (a, b) => [
    x + orb * Math.sin(a) * Math.cos(b),
    y + orb * Math.sin(b),
    z + orb * Math.cos(a) * Math.cos(b),
  ]);
}

export const seatBays = (length: number) => Math.ceil(length / 43);

export const seatBed = (x: number, z: number, bay: number, side: number, pitch: number) =>
  [
    pitch * 0.39,
    1.037,
    13 + Math.cos(bay + side) * 4,
    x * 37 + z * 3 + 19 * bay + side * 93,
  ] as const;

function seating(w: Works, x: number, y: number, z: number, length: number, gap: number) {
  const n = seatBays(length);
  const axis: Route = (u, h, d) => [x + d, y + h, z + u];
  const extent = gap - 2.4;
  const stations = span(-length, length, n);
  w.skin('paving', 0xb9a589, stations, [-extent, extent], (u, d) => axis(u, 0.041, d));
  for (const s of [-1, 1]) {
    w.skin(
      'teak',
      0xf2c893,
      stations,
      [extent - 4, extent - 1],
      (u, d) => axis(u, 0.056, s * d),
      undefined,
      s < 0,
    );
    w.skin(
      'alloy',
      brass,
      stations,
      [extent - 1, extent],
      (u, d) => axis(u, 0.053, s * d),
      undefined,
      s < 0,
    );
  }
  for (let i = 0; i < n; i++) {
    const a = ((2 * i) / n - 1) * length,
      b = ((2 * (i + 1)) / n - 1) * length;
    for (const s of [-1, 1]) {
      const at: Route = (u, h, d) => axis(u, h, s * (d + gap));
      const centre = (a + b) * 0.5;
      for (const shift of [-5, 5]) bench(w, at(centre + shift, 0, 0), s);
      streetLamp(w, at(a + 7, 0, 0), 4.76);
      const bed: Route = (u, h, d) => [spanX(x + s * gap) + s * (1.37 + d), y + h, z + centre + u];
      w.cantilever(0, () => parterre(w, bed, ...seatBed(x, z, i, s, b - a)));
    }
  }
}

function bench(w: Works, [a, y, z]: Point, side: number) {
  const x = spanX(a);
  const at = (u: number, h: number, d: number): Point => [x + side * d, y + h, z + u];
  w.cantilever(0, () => {
    w.beam('teak', ivory, at(-1.48, 0.43, 0), at(1.48, 0.43, 0), 0.552, 0.09);
    for (const i of [0, 1, 2]) {
      const l = (u: number) => at(u, 0.563 + i * 0.164, 0.221 + i * 0.025);
      w.beam('teak', ivory, l(-1.48), l(1.48), 0.054, 0.144);
    }
    w.beam('light', gold, at(-1.26, 0.377, -0.206), at(1.26, 0.377, -0.206), 0.033, 0.022);
    w.beam('alloy', brass, at(-1.49, 0.97, 0.275), at(1.49, 0.97, 0.275), 0.065, 0.029);
    for (const leg of [-1.01, 1.01]) {
      w.beam('alloy', bronze, at(leg, -0.024, 0), at(leg, 0.071, 0), 0.165, 0.457);
      w.beam('alloy', bronze, at(leg, 0.064, 0), at(leg, 0.396, 0), 0.105, 0.334);
      w.beam('alloy', bronze, at(leg, 0.396, 0.221), at(leg, 0.96, 0.308), 0.077, 0.039);
    }
  });
}

export const fountains = [
  [0, ground, 1090, 111],
  [1533, 98, -2614, 71],
  [-1458, 210, -1283, 62],
  [1547, 98, -1208, 70],
  [1497, 210, 323, 91],
] as const;
export const seatingAreas = [
  [-1158, 210, -2055, 144, 16],
  [-1487, 210, -2100, 212, 19],
  [1233, 98, -1499, 212, 23],
  [1328, 98, -1025, 134, 19],
  [-1347, 210, -1049, 131, 20],
  [1157, 210, 765, 137, 19],
  [1712, 210, 328, 125, 31],
  [-1678, 322, 179, 148, 24],
  [1414, 210, 1857, 119, 24],
] as const;
export function squares(w: Works) {
  for (const [x, y, z, r] of fountains) square(w, x, y, z, r);
  for (const [x, y, z, len, gap] of seatingAreas) seating(w, x, y, z, len, gap);
}
