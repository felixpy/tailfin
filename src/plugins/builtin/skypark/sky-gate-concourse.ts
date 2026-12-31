import type { Point } from './spec';
import { type Works, ivory, porcelain, slate, trim, span, turn } from './sky-gate-works';

import { terraces } from './sky-gate-terraces';

import {
  type Route,
  parapet,
  ribbon,
  avenues,
  foreCourt,
  aftCourt,
  ground,
} from './sky-gate-walks';
import { neighbourhoods } from './sky-gate-districts';
import { court } from './sky-gate-courts';
import { transferHall } from './sky-gate-transfer';

import { bronze } from './sky-gate-manor';

const brass = 0xb28851;
const honey = 0xffd49a;

function arcade(w: Works, x: number, y: number, z: number, r: number, l: number) {
  const route = span(-1, 1, 28);
  const track = (u: number, h: number, offset: number): Point => [x + offset, y + h, z + l * u];
  const side = r * 0.73;
  for (const s of [-1, 1]) {
    w.skin(
      'plate',
      0xae916a,
      route,
      [0, 1],
      (u, v) => track(u, 0.7, s * (side + v * 0.13 * r)),
      (u, v) => [u * l, v * 24],
    );
    for (const [i, u] of route.entries()) {
      const up = r * 0.455;
      w.beam('plate', ivory, track(u, -2, s * side), track(u, up, s * side), 6.5);
      if (!i) continue;
      const m = route[i - 1]!;
      w.beam('alloy', brass, track(u, up, s * side), track(m, up, s * side), 8);
      w.beam('light', honey, track(u, 0.12 * up, s * side), track(m, 0.12 * up, s * side), 2.8);
      if (r > 120 && i % 2 === 1)
        w.beam('alloy', trim, track(u, up, s * side), track(u, r * 0.6, 0), 4.2);
    }
  }
  for (const direction of [-1, 1]) {
    const x0 = direction * 0.35 * r;
    const trackside: Route = (u, h, d) => track(u, h, x0 + d);
    ribbon(w, trackside, route, 'teak', 0xe2d4b6, 0.016, -9, 0.016, 9);
    for (const d of [-9, 9])
      ribbon(w, trackside, route, 'alloy', brass, 0.016, d, 0.016, d + Math.sign(d) * 0.41);
  }
}
function rotunda(w: Works, z: number, y: number, r: number, ratio: number) {
  const rim = span(0, turn, 72);
  const edge = (angle: number, v: number, h: number): Point => [
    Math.sin(angle) * v,
    y + h,
    z + Math.cos(angle) * v * ratio,
  ];
  const roof = r * 0.442;
  for (const k of [0, 1, 2]) {
    const inner = r * (0.694 - k * 0.19);
    const h = r * 0.14;
    const base = k * h;
    const at: Route = (u, v, d) => edge(u, inner + d, base + v);
    for (const [h0, d0, h1, d1, m, tint] of [
      [0, -2, h - 7, -2, 'rooms', 0xffddc6],
      [h - 7, -2, h - 7, 12, 'ashlar', 0xe5d5b5],
      [h - 7, 12, h - 1, 12, 'ashlar', ivory],
      [h - 1, 12, h, 10, 'alloy', brass],
      [h, 10, h, -r * 0.19 - 4, 'paving', 0xb6a98f],
      [h - 5, 12.3, h - 4, 12.3, 'light', 0xffc883],
    ] as const)
      ribbon(w, at, rim, m, tint, h0, d0, h1, d1);
    for (let j = 0; j < 72; j += 2) {
      const u = rim[j]!;
      w.beam('ashlar', 0xbda383, at(u, -0.15, 7), at(u, h - 6.84, 7), 3.28);
      w.beam('alloy', brass, at(u, h - 9, 7), at(u, h - 6.92, 7), 5.19);
    }
    parapet(w, (u, b, d) => at(u, h + b, d + 9), rim);
    if (k === 2)
      w.skin('copper', 0x518782, rim, [0, 1], (u, t) => edge(u, inner * t, roof * (1 - t) + h * t));
  }
  for (const a of span(0, turn, 16).slice(1)) {
    const point = (s: number) => edge(a, Math.cos(s) * r * 0.94, Math.sin(s) * r * 0.64);
    for (let j = 0; j < 9; j++)
      w.beam('alloy', brass, point((j * Math.PI) / 18), point(((j + 1) * Math.PI) / 18), 3.32);
  }
}

function colonnade(w: Works, z: number, y: number, r: number, ratio: number) {
  const at: Route = (u, v, d) => [(r + d) * Math.sin(u), y + v, z + (r * ratio + d) * Math.cos(u)];
  const row = span(0, turn, 144);
  ribbon(w, at, row, 'ashlar', 0xddc8a9, -1, 4, 6, 4);
  ribbon(w, at, row, 'alloy', brass, 6, 4, 6, 0);
  ribbon(w, at, row, 'alloy', 0x76614f, 0.2, 22, 0.2, 25);
  const lanes = r * 0.27;
  const band: Route = (u, v, d) => at(u, v, d + lanes);
  for (let j = 0; j < 144; j += 6) {
    if (j % 18 === 0) {
      const walk = row.slice(j + 1, j + 6);
      ribbon(w, at, walk, 'copper', 0x50786f, 26, 0, 17, 36);
      ribbon(w, at, walk, 'alloy', brass, 17, 36, 14, 36);
      ribbon(w, at, walk, 'rooms', 0xfff6de, 0, 9, 23.8, 9);
      for (const a of walk) {
        w.beam('ashlar', ivory, at(a, -0.1, 32), at(a, 17.95, 32), 2.4, 2.55);
        w.beam('ashlar', ivory, at(a, -0.1, 9), at(a, 24, 9), 1.91);
        w.beam('alloy', bronze, at(a, 17.37, 36), at(a, 26.41, 0), 1.01);
      }
      continue;
    }
    for (const a of [row[j + 1]!, row[j + 5]!]) {
      w.beam('alloy', slate, band(a, -0.21, -8), band(a, 9, -8), 0.68);
      w.beam('light', honey, band(a, 9, -8), band(a, 11.4, -8), 1.87);
      w.beam('alloy', brass, band(a, 11.4, -8), band(a, 11.94, -8), 2.44);
    }
  }
}

function dome(w: Works, y: number, z: number, r: number, ratio: number) {
  rotunda(w, z, y, r, ratio);
  colonnade(w, z, y, r, ratio);
  const az = span(0, turn, 48);
  const lat = span(0, Math.PI / 2, 14);
  const point = (a: number, b: number, f = 0): Point => [
    (r + f) * Math.sin(a) * Math.cos(b),
    y + (0.67 * r + f) * Math.sin(b),
    z + (r * ratio + f) * Math.cos(a) * Math.cos(b),
  ];
  w.skin(
    'pavilion',
    (_, b) => (b > 1.47 ? 0x9e9688 : 0x265966),
    az,
    lat,
    (a, b) => point(a, b),
    (a, b) => [a * r, b * r],
  );
  for (let i = 0; i < az.length - 1; i += 2) {
    const a = az[i]!;
    const d = i % 6 === 0 ? 0.018 : 0.008;
    w.skin('alloy', i % 6 === 0 ? brass : porcelain, [a - d, a + d], lat, (u, v) => point(u, v, 2));
    if (i % 6 === 0) w.skin('alloy', slate, [0, 7], lat, (u, v) => point(a - d, v, u));
  }
  for (let i = 1; i < lat.length; i += 2) {
    const b = lat[i]!;
    w.skin('alloy', i === 1 ? brass : trim, az, [b - 0.01, b + 0.01], (u, v) => point(u, v, 2.4));
  }
}

function barrelHall(w: Works, x: number, y: number, z: number, r: number, length: number) {
  arcade(w, x, y, z, r, length);
  const arc = span(-Math.PI / 2, Math.PI / 2, 24);
  const edge = (a: number, s: number, d: number): Point => [
    x + (r + d) * Math.sin(a),
    y + 0.84 * (r + d) * Math.cos(a),
    z + length * s,
  ];
  w.skin(
    'pavilion',
    0x34646a,
    arc,
    [-1, 1],
    (a, s) => edge(a, s, 0),
    (a, s) => [a * r, s * length],
  );
  for (const side of [-1, 1]) {
    w.skin('pavilion', 0x173b47, arc, [0, 1], (a, u) => edge(a, side, (u - 1) * r));
    for (let k = 0; k < 24; k += 4)
      w.beam('alloy', trim, [x, y, z + side * length], edge(arc[k]!, side, 1), 6);
  }
  for (let j = 0; j < arc.length; j += 3) {
    w.skin('alloy', brass, [arc[j]! - 0.013, arc[j]! + 0.013], [-1, 1], (a, s) => edge(a, s, 4));
  }
  for (const [i, s] of span(-1, 1, 16).entries()) {
    const breadth = i % 4 ? 0.009 : 0.024;
    w.skin('alloy', i % 4 ? trim : porcelain, arc, [s - breadth, s + breadth], (a, t) =>
      edge(a, t, i % 4 ? 3 : 6),
    );
    if (i % 4 === 0) w.skin('alloy', slate, arc, [-7, 6], (a, d) => edge(a, s + breadth, d));
  }
}

export function concourse(w: Works) {
  avenues(w);
  terraces(w);
  neighbourhoods(w);
  const fore = court(w, foreCourt);
  dome(w, fore.y, foreCourt.z, fore.r * 0.74, fore.ratio);
  const aft = court(w, aftCourt);
  transferHall(w, aftCourt.z, aft.y, aft.r, aft.r * aft.ratio);
  barrelHall(w, 0, ground, -2120, 168, 567);
}
