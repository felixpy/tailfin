import type { Point } from './spec';
import { type Works, porcelain, ivory, trim, slate, ink, span, turn } from './sky-gate-works';
import { type Court, type Route, foreCourt, ground, parapet, ribbon } from './sky-gate-walks';

const steps = 192;
const circle = span(0, turn, steps);
const rise = 66;
const cutback = 63;
const brass = 0xb99053;
const lime = 0xd9c9b0;
const granite = 0x827969;
const honey = 0xffce8c;
type Finish = Parameters<Works['skin']>[0];
type Layer = [h: number, d: number, finish: Finish, tint: number];
function turnWall(w: Works, at: Route, layers: Layer[]) {
  const r = at(turn * 0.25, 0, 0)[0];
  for (let i = 1; i < layers.length; i++) {
    const [y, d, m, c] = layers[i - 1]!,
      [h, k] = layers[i]!;
    const length = Math.hypot(h - y, k - d);
    w.skin(
      m,
      c,
      circle,
      [0, 1],
      (u, t) => at(u, y + (h - y) * t, d + (k - d) * t),
      (u, t) => [u * (r + (d + k) / 2), length * t],
    );
  }
}

function trimArch(w: Works, at: Route, a: number, half: number, h: number, major: boolean) {
  const crown = major ? 23 : 21.6;
  const barrel = span(-Math.PI / 2, Math.PI / 2, 10);
  const arc = (angle: number, offset: number, d: number): Point =>
    at(
      a + (1 + offset * 0.086) * half * 0.796 * Math.sin(angle),
      h + 11.7 + (crown - 11.7 + offset) * Math.cos(angle),
      d,
    );
  const cap = (angle: number, d: number) => at(a + half * 0.87 * Math.sin(angle), h + 25, d);
  w.skin('ashlar', major ? ivory : lime, barrel, [0, 1], (t, v) => (v ? cap(t, 0) : arc(t, 1, 0)));
  w.skin('ashlar', 0xb8aa94, barrel, [-8, 0.46], (t, d) => arc(t, 0, d));
  w.skin(
    'alloy',
    major ? brass : granite,
    barrel,
    [0, 1],
    (t, r) => arc(t, r, 0.46),
    (t, r) => [t * 13, r],
  );
  w.skin('ashlar', ivory, barrel, [0, 0.46], (t, d) => arc(t, 1, d));
  if (major) w.beam('ashlar', ivory, at(a, h + 21.9, 0.31), at(a, h + 25.3, 0.31), 2.67);
  const from = a - half;
  const foot = (y: number, d: number) => at(from, h + y, d);
  w.beam('ashlar', major ? porcelain : lime, foot(12.53, -8), foot(12.53, 0.68), 4.34, 25.12);
  for (const s of [-1, 1]) {
    const x0 = a + s * half * 0.796,
      x1 = a + s * half;
    const jamb = (u: number, k: number) => at(u, h + k, 0);
    w.skin('ashlar', lime, [x0, x1], [0, 11.71], jamb);
    w.skin('ashlar', lime, [a + s * half * 0.867, x1], [11.69, 25], jamb);
    w.skin('ashlar', granite, [-8, 0.46], [0, 11.72], (d, k) => at(x0, h + k, d));
    w.skin('alloy', brass, [x0, a + s * half * 0.867], [0, 11.72], (u, k) => at(u, h + k, 0.46));
  }
  w.beam('ashlar', granite, foot(0.95, -2), foot(0.95, 1.48), 5.48, 2.14);
  w.beam('ashlar', ivory, foot(11.24, -2), foot(11.24, 1.48), 5.48, 1.1);
  w.beam('alloy', brass, foot(12, -2), foot(12, 1.55), 5.8, 0.48);
  if (major) {
    w.beam('alloy', slate, foot(5.8, 0.1), foot(5.8, 2.17), 0.67);
    w.beam('light', honey, foot(5.2, 2.06), foot(7.61, 2.06), 1.18);
    w.beam('alloy', brass, foot(7.57, 2.06), foot(8.08, 2.06), 1.45);
  }
}

function arcade(w: Works, at: Route, course: number, station: boolean) {
  const count = station ? 24 : 72;
  const half = Math.PI / count;
  const base = 27;
  const floor: Route = (a, h, d) => at(a, h, d - cutback);
  turnWall(w, floor, [
    [0, -7.5, 'rooms', 0xf8f3e9],
    [base, -7.5, 'ashlar', granite],
    [base, 9, 'alloy', brass],
    [base + 1, 9, 'ashlar', ivory],
    [base + 2, 8, 'paving', 0xb5a78c],
    [base + 2, -7.5, 'rooms', 0xfff8ef],
    [base + 27, -7.5, 'ashlar', granite],
    [base + 27, 4, 'alloy', brass],
    [base + 28, 4, 'ashlar', porcelain],
    [base + 29, 6, 'ashlar', ivory],
    [rise - 5, 6, 'alloy', brass],
    [rise - 4, 3, 'glass', ink],
    [rise - 2, 3, 'ashlar', ivory],
    [rise - 2, 0.5, 'ashlar', ivory],
    [rise, 0, 'ashlar', ivory],
  ]);
  const balcony: Route = (a, h, d) => floor(a, base + 2 + h, d + 7.9);
  parapet(w, balcony, circle);
  for (let j = 0; j < count; j++) {
    const a = (j + 0.5) * half * 2;
    if (station) {
      const bearing = a - half;
      w.beam('alloy', brass, floor(bearing, -0.2, 4), floor(bearing, 13, 4), 6);
      for (const side of [-1, 1]) {
        const foot = floor(bearing + side * 0.009, -0.6, 1.2);
        const head = floor(bearing + side * 0.062, rise - 8, -1);
        w.beam('plate', porcelain, foot, head, 6.3, 7);
      }
      if ((j + course * 2) % 6 === 0) {
        const bay = span(bearing + 0.069, bearing + 2 * half - 0.069, 8);
        ribbon(w, floor, bay, 'alloy', granite, 1, -6, 55, -6);
        for (const h of [6, 35]) {
          ribbon(w, floor, bay, 'plate', porcelain, h, -5, h + 16, -5);
          ribbon(w, floor, bay, 'alloy', brass, h, -5, h - 1, -3);
        }
      }
      continue;
    }
    const main = j % 4 === 0;
    trimArch(w, floor, a, half, 0, main);
    trimArch(w, floor, a, half, base + 2, !main && j % 3 === 1);
  }
}
function quays(w: Works, c: Court, level: number, at: Route) {
  const gate = (u: number) => {
    if (level) return false;
    const [x, , z] = at(u, 0, 0);
    if (Math.abs(z - c.z) < 151) return true;
    return Math.abs(x) < 236 && (z - c.z) * (c === foreCourt ? 1 : -1) > 0;
  };
  for (let k = 0; k < steps; k += 4) {
    const run = circle.slice(k, k + 5);
    if (run.slice(1, -1).some(gate)) continue;
    parapet(w, at, run, true);
  }
}

export function court(w: Works, c: Court) {
  const at =
    (level: number): Route =>
    (a, h, d) => [
      (c.rx - cutback * level + d) * Math.sin(a),
      ground + level * rise + h,
      c.z + (c.rz - cutback * level + d) * Math.cos(a),
    ];
  const plinth = at(0);
  turnWall(w, plinth, [
    [-112, -c.rx + 10, 'plate', trim],
    [-112, -c.rx + 99, 'alloy', brass],
    [-115, -c.rx + 104, 'plate', porcelain],
    [-119, -c.rx + 121, 'plate', 0xa5b4bd],
    [-119, -c.rx + 148, 'plate', slate],
    [-111, -c.rx + 156, 'light', honey],
    [-111, -c.rx + 159.2, 'plate', trim],
    [-119, -c.rx + 165, 'plate', ivory],
    [-119, -c.rx + 184, 'plate', porcelain],
    [-114, -c.rx + 207, 'plate', 0xb2c0c6],
    [-112, -230, 'alloy', brass],
    [-112, -226, 'plate', 0xb9c3c0],
    [-112, -149, 'plate', slate],
    [-108, -145, 'plate', trim],
    [-108, -135, 'plate', porcelain],
    [-91, -56, 'plate', porcelain],
    [-72, -11, 'alloy', trim],
    [-64, -4, 'plate', ivory],
    [-54, -4, 'rooms', 0xffffff],
    [-18, -4, 'ashlar', lime],
    [-16, 0, 'ashlar', porcelain],
    [-8, 0, 'alloy', brass],
    [-6.8, -0.42, 'light', honey],
    [-6, -0.38, 'ashlar', ivory],
    [0, 0, 'ashlar', ivory],
  ]);
  for (let k = 0; k < steps; k += 8) {
    const stations = circle.slice(k + 1, k + 8);
    const rim = (offset: number, height: number, finish: Finish, colour: number, width: number) => {
      w.skin(
        finish,
        colour,
        stations,
        [0, width],
        (a, v) => plinth(a, height, offset + v),
        (a, v) => [a * (c.rx + offset), v],
      );
    };
    rim(-145, -108.35, 'light', k % 32 === 0 ? 0xa6dbfa : honey, 6);
    rim(-194, -112.25, 'alloy', 0x798794, 23);
    for (let j = 0; j < 5; j++) rim(-192 + 4.3 * j, -112.95, 'plate', 0xacbac3, 1.8);
  }
  w.skin('plate', trim, circle, [0, 1], (a, t) => [
    10 * t * Math.sin(a),
    ground - 112,
    c.z + (c.rz - c.rx + 10) * t * Math.cos(a),
  ]);
  for (let i = 0; i < c.tierCount; i++) {
    const deck = at(i);
    turnWall(w, deck, [
      [0, 0, 'ashlar', ivory],
      [0, -4, 'paving', 0xd1aa84],
      [0, -18, 'alloy', brass],
      [0, -19, 'paving', 0xc0b89f],
      [0, -53, 'ashlar', porcelain],
      [0, -55, 'paving', 0xcfb386],
      [0, -71, 'teak', ivory],
    ]);
    arcade(w, deck, i, c !== foreCourt);
    quays(w, c, i, deck);
  }
  const r = c.rx - cutback * c.tierCount;
  const rz = c.rz - cutback * c.tierCount;
  const y = ground + c.tierCount * rise;
  const roof = at(c.tierCount);
  w.skin('paving', 0xbeb49b, circle, [1, 0.82, 0.5, 0], (a, t) => [
    r * t * Math.sin(a),
    y,
    c.z + rz * t * Math.cos(a),
  ]);
  parapet(w, roof, circle);
  return { r, y, ratio: rz / r };
}
