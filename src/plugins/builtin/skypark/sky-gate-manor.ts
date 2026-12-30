import type { Point } from './spec';
import { type Works, ivory, porcelain, slate, trim, span, lerp, turn } from './sky-gate-works';
import { type Route, ribbon } from './sky-gate-walks';

export type Address = { x: number; y: number; z: number; half: number; run: number };
export const brass = 0xb18c50;
export const limestone = 0xd1bb9b;
export const bronze = 0x765941;
export const copper = 0x588783;
const louvre = 0x334347;
const amber = 0xffcf88;
type Finish = Parameters<Works['skin']>[0];
type Edge = [d: number, y: number, material: Finish, tint: number];

export function envelope(site: Address, r: number) {
  const { x, y, z, half, run } = site;
  const a = half - r;
  const b = run - r;
  const arc = (r * turn) / 4;
  const lengths = [0, 2 * a, 2 * a + arc, 2 * a + arc + 2 * b, 2 * (a + arc + b)];
  const halfWay = lengths[4]!;
  const end = 2 * halfWay;
  const stations = [0];
  for (let i = 0; i < 8; i++) {
    const length = lengths[(i % 4) + 1]! - lengths[i % 4]!;
    const count = i % 2 ? Math.max(4, Math.ceil(arc / 9)) : Math.max(2, Math.round(length / 24));
    const start = stations.at(-1)!;
    for (let j = 1; j <= count; j++) stations.push(start + (j * length) / count);
  }
  const at: Route = (u, h, d) => {
    const sign = u >= halfWay ? -1 : 1;
    const t = u - (sign < 0 ? halfWay : 0);
    const radius = r + d;
    if (t < 2 * a) return [x + (t - a) * sign, y + h, z + (run + d) * sign];
    if (t > 2 * a + arc && t < lengths[3]!)
      return [x + (half + d) * sign, y + h, z + (b - t + 2 * a + arc) * sign];
    const angle = t <= 2 * a + arc ? (t - 2 * a) / r : (t - lengths[3]!) / r + turn / 4;
    const corner = t <= 2 * a + arc ? b : -b;
    return [
      x + sign * (a + radius * Math.sin(angle)),
      y + h,
      z + sign * (corner + radius * Math.cos(angle)),
    ];
  };
  return { at, stations, end };
}

function cornice(w: Works, at: Route, stations: number[], profile: Edge[]) {
  for (let i = 1; i < profile.length; i++) {
    const [d, h, m, c] = profile[i - 1]!,
      [e, k] = profile[i]!;
    const dz = Math.hypot(d - e, h - k);
    w.skin(
      m,
      c,
      stations,
      [0, 1],
      (u, t) => at(u, lerp(h, k, t), lerp(d, e, t)),
      (u, t) => [u, t * dz],
    );
  }
}

function arcade(w: Works, edge: ReturnType<typeof envelope>, height: number, stone: number) {
  const { at, stations } = edge;
  const spring = height * 0.54;
  const cap = height - 1.65;
  const arc = span(-turn / 4, turn / 4, 8);
  for (let k = 1; k < stations.length; k++) {
    const l = stations[k - 1]!,
      right = stations[k]!;
    const m = (l + right) / 2,
      width = (right - l) / 2;
    if (width < 6.2) {
      w.skin(
        'glass',
        0x534337,
        [l, right],
        [0.12, cap],
        (u, h) => at(u, h, 0.11),
        (u, v) => [u, v],
      );
      w.beam('ashlar', stone, at(l, cap * 0.51, -0.55), at(l, cap * 0.51, 1.24), 1.44, cap);
      for (const y of [0.71, 12.26, cap - 0.6])
        w.beam('alloy', bronze, at(l, y, 0.48), at(right, y, 0.48), 0.99, 1.2);
      w.beam('ashlar', limestone, at(l, 1.03, 0.29), at(right, 1.03, 0.29), 1.26, 2.16);
      continue;
    }
    const curve = (a: number, r: number, d: number) =>
      at(m + Math.sin(a) * (width - 2.4 + r), spring + Math.cos(a) * (cap - spring - 1.8 + r), d);
    w.skin('ashlar', stone, arc, [0, 1], (u, t) =>
      t ? at(m + Math.sin(u) * (width - 1.27), cap, 1.1) : curve(u, 1.13, 1.1),
    );
    w.skin('alloy', brass, arc, [0, 1.13], (a, r) => curve(a, r, 1.16));
    w.skin('ashlar', 0x95856d, arc, [-6.14, 1.16], (a, d) => curve(a, 0, d));
    for (const side of [-1, 1]) {
      const p = (h: number, d: number, dx: number) => at(m + side * (width - dx), h, d);
      w.quad('ashlar', stone, p(0, 1.1, 0), p(0, 1.1, 2.4), p(spring, 1.1, 2.4), p(spring, 1.1, 0));
      w.quad(
        'ashlar',
        stone,
        p(spring, 1.1, 0),
        p(spring, 1.1, 1.27),
        p(cap, 1.1, 1.27),
        p(cap, 1.1, 0),
      );
      w.quad(
        'ashlar',
        0x8b785f,
        p(0, 1.1, 2.4),
        p(0, -6.2, 2.4),
        p(spring, -6.2, 2.4),
        p(spring, 1.1, 2.4),
      );
    }
    w.beam('ashlar', porcelain, at(l, spring * 0.5, -5.3), at(l, spring * 0.5, 2), 3.3, spring);
    w.beam('alloy', bronze, at(l, 0.64, -5.28), at(l, 0.64, 2.27), 5.3, 1.3);
    w.beam('ashlar', ivory, at(l, spring - 0.58, -5.29), at(l, spring - 0.58, 2.4), 5.3, 1.2);
    w.beam('alloy', brass, at(l, spring + 0.18, -5.29), at(l, spring + 0.18, 2.52), 5.6, 0.32);
    if (k % 2 === 1) {
      w.beam('alloy', bronze, at(l, 6.2, 1.74), at(l, 6.2, 3.12), 0.6);
      w.beam('light', amber, at(l, 4.74, 2.9), at(l, 6.68, 2.9), 1.04);
    }
  }
}

function dormer(w: Works, x: number, y: number, z: number, side: number) {
  const p = (l: number, h: number, r: number): Point => [x + side * r, y + h, z + l];
  const arch = span(-Math.PI / 2, Math.PI / 2, 10);
  const face = (t: number, r: number, d: number) => p(r * Math.sin(t), 7.4 + r * Math.cos(t), d);
  w.skin('alloy', brass, arch, [-12, 1.7], (t, d) => face(t, 6.15, d));
  w.skin('ashlar', ivory, arch, [5.18, 6.15], (t, r) => face(t, r, 1.7));
  w.skin('glass', 0x38494a, arch, [0, 5.21], (t, r) => face(t, r, 1.15));
  w.skin('alloy', slate, arch, [1.13, 1.7], (t, d) => face(t, 5.18, d));
  w.quad(
    'glass',
    0x243740,
    p(-5.22, -1, 1.15),
    p(5.22, -1, 1.15),
    p(5.22, 7.4, 1.15),
    p(-5.22, 7.4, 1.15),
  );
  for (const s of [-1, 1]) {
    w.beam('ashlar', ivory, p(s * 5.66, 3.66, -12), p(s * 5.66, 3.66, 1.72), 1.05, 7.54);
  }
  w.beam('alloy', brass, p(0, -0.2, 1.26), p(0, 12.74, 1.26), 0.48);
  w.beam('alloy', brass, p(-5.8, 7.4, 1.24), p(5.8, 7.4, 1.24), 0.59);
  w.beam('ashlar', ivory, p(-6.6, 0.39, 1.52), p(6.6, 0.39, 1.52), 2.3, 0.87);
}

function mansard(w: Works, site: Address, h: number, r: number) {
  const { at, stations } = envelope(site, r);
  const { x, y, z, run, half } = site;
  cornice(w, at, stations, [
    [6, h - 1, 'alloy', bronze],
    [6, h + 0.5, 'alloy', brass],
    [2, h + 1.8, 'copper', copper],
    [-8, h + 24, 'alloy', 0x457575],
    [-10, h + 24.8, 'copper', 0x68908a],
    [-19, h + 30, 'alloy', bronze],
    [-19, h + 31, 'plate', slate],
    [-20, h + 31, 'plate', slate],
  ]);
  const deck = envelope({ x, y, z, half: half - 19, run: run - 19 }, r - 19);
  w.skin('paving', 0x948e7a, deck.stations, [0, 1], (u, t) =>
    t ? deck.at(u, h + 30.88, 0) : [x, y + h + 30.88, z],
  );
  for (const u of stations.slice(1)) {
    w.beam('alloy', 0x6c7259, at(u, h + 1.75, 2.4), at(u, h + 24.3, -7.46), 0.87, 1);
  }
  const count = Math.max(2, Math.round((run - r) / 14));
  for (const sign of [-1, 1]) {
    for (let i = 0; i < count; i++) {
      dormer(
        w,
        x + sign * (half + 0.4),
        y + h + 1,
        z + (((i + 0.5) * 2) / count - 1) * (run - r),
        sign,
      );
    }
  }
  const skylight = Math.min(half * 0.54, half - 37);
  rooflights(w, x, y + h + 31, z, skylight, run - 32);
  const border = envelope({ x, y, z, half: half - 22, run: run - 22 }, r - 22);
  for (const d of [0, 1.2]) {
    ribbon(w, border.at, border.stations, 'alloy', brass, h + 31 + d, 0, h + 31.27 + d, 0);
  }
  for (const u of border.stations.slice(1)) {
    w.beam('alloy', bronze, border.at(u, h + 30.7, 0), border.at(u, h + 32.63, 0), 0.44);
  }
  if (half > 76 && run > 70)
    for (const side of [-1, 1]) {
      const margin = half - 29 - skylight;
      for (const u of span(-run + 53, run - 53, 8).slice(1, -1)) {
        w.block(
          'alloy',
          slate,
          x + side * (skylight + margin * 0.29),
          y + h + 32.41,
          z + u,
          margin * 0.32,
          3.12,
          5.48,
        );
        w.block(
          'alloy',
          brass,
          x + side * (skylight + margin * 0.29),
          y + h + 34.06,
          z + u,
          margin * 0.31,
          0.32,
          4.97,
        );
      }
    }
}

export function rooflights(w: Works, x: number, y: number, z: number, r: number, l: number) {
  w.block('alloy', louvre, x, y + 1, z, 2 * r + 5.3, 2.25, 2 * l + 4);
  const stations = span(-l, l, Math.max(2, Math.ceil(l / 5.6)));
  for (const side of [-1, 1]) {
    const pitch = (s: number, d: number, h = 0): Point => [
      x + side * r * d,
      y + 2.1 + 10 * (1 - d) + h,
      z + s,
    ];
    w.skin(
      'glass',
      0x497078,
      stations,
      [0, 1],
      (s, d) => pitch(s, d),
      (u, v) => [u, v * r],
    );
    for (const s of stations) w.beam('alloy', trim, pitch(s, 0, 0.23), pitch(s, 1, 0.23), 0.86);
    for (const k of [0.33, 0.66, 0.99]) {
      w.beam('alloy', slate, pitch(-l, k, 0.17), pitch(l, k, 0.17), 0.7);
    }
    w.quad(
      'trim',
      bronze,
      pitch(side * l, 1, 0),
      pitch(side * l, 0, 0),
      [x - side * r, y + 2.1, z + side * l],
      [x, y + 2.1, z + side * l],
    );
  }
  w.block('alloy', brass, x, y + 12.22, z, 1.9, 1.3, 2 * l + 1.7);
}

export function manor(w: Works, site: Address, levels: number, stone = limestone) {
  const height = 19;
  const r = Math.min(site.run * 0.7, site.half * 0.76, 47);
  const edge = envelope(site, r);
  const { at, stations } = edge;
  const h = levels * 23 + height;
  cornice(w, at, stations, [
    [1, -0.43, 'paving', stone],
    [1, 0.04, 'paving', stone],
    [-6.4, 0.04, 'rooms', 0xffefe1],
    [-6.4, height - 1.6, 'ashlar', stone],
    [3, height - 1.6, 'ashlar', ivory],
    [4, height, 'ashlar', ivory],
    [0, height, 'ashlar', ivory],
  ]);
  arcade(w, edge, height, stone);
  const shade = site.x < 0 ? 0x335653 : 0x986446;
  for (const [j, u] of stations.entries()) {
    if (!j || j % 5 === 1) continue;
    const l = stations[j - 1]!;
    if (u - l < 14) continue;
    const bay = span(l + 1.42, u - 1.42, 3);
    ribbon(w, at, bay, 'trim', shade, 12.41, 1.22, 9.79, 7.42);
    ribbon(w, at, bay, 'trim', shade, 9.79, 7.42, 8.7, 7.42);
    ribbon(w, at, bay, 'alloy', brass, 8.7, 7.42, 8.39, 7.36);
    for (const s of [l + 1.44, u - 1.44]) {
      w.beam('alloy', bronze, at(s, 6.52, 1.05), at(s, 9.35, 7.42), 0.46);
      w.beam('alloy', limestone, at(s, 12.47, 1.22), at(s, 9.87, 7.42), 0.6, 0.31);
    }
  }
  for (let i = 0; i < levels; i++) {
    const k = height + 23 * i;
    const walk = i % 2 === 1 || i === 0;
    const offset = walk ? 5 : 1.8;
    cornice(w, at, stations, [
      [2.8, k, 'alloy', brass],
      [2.8, k + 0.88, 'paving', limestone],
      [-2, k + 0.88, 'rooms', 0xffffff],
      [-2, k + 20.38, 'ashlar', 0xa48c72],
      [offset, k + 20.38, 'ashlar', stone],
      [offset, k + 22.4, 'alloy', bronze],
      [offset - 0.67, k + 23, 'ashlar', porcelain],
      [-2, k + 23, 'ashlar', porcelain],
    ]);
    const rail: Route = (u, b, d) => at(u, k + 0.88 + b, 2.05 + d);
    if (walk) {
      ribbon(w, rail, stations, 'glass', 0x647c79, 0, 0, 1.72, 0);
      ribbon(w, rail, stations, 'alloy', brass, 1.72, 0, 2.02, 0);
    }
    for (let j = 1; j < stations.length; j++) {
      const u = stations[j]!;
      w.beam(
        'ashlar',
        j % 4 ? stone : ivory,
        at(u, k + 10.88, -2.67),
        at(u, k + 10.88, j % 4 ? -0.05 : 1.72),
        j % 4 ? 2.2 : 3.5,
        20.56,
      );
    }
  }
  mansard(w, site, h, r);
  return h + 31;
}
