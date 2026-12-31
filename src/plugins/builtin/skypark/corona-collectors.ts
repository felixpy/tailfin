import { casing, pitch, radial, sweep, tone } from './corona-geometry';
import type { Surfaces } from './corona-finishes';
import { collectorFairing } from './corona-collector-fairing';

export const root = 1105.5;
export const tip = 1596.5;
const width = tip - root;
const crown = 5.2;
const row = (j: number) => root + (width * j) / 27;
const access = row(10);
const seamHalf = 1.55 / ((root + tip) / 2);
const jointHalf = 0.22 / ((root + tip) / 2);
const stations = 7;

export function collectorHeight(r: number) {
  const t = (r - root) / width;
  return 88 + 0.004 * (r - root) + 4 * crown * t * (1 - t);
}

const radii = [
  root,
  row(2),
  row(5),
  row(7),
  access - 1.24,
  access - 0.93,
  access + 0.93,
  access + 1.24,
  row(13),
  row(16),
  row(18),
  row(21),
  row(24),
  tip,
];
const zones = [0, 0, 1, 1, -1, -1, -1, 2, 2, 3, 3, 4, 4];
const walk = (j: number) => (j === 5 || j === 6 ? 0.16 : 0);

function shutter(s: Surfaces, index: number, start: number, end: number) {
  const span = end - start;
  const angle = (i: number) => start + span * (i / stations);
  const side = start > (index + 0.25) * pitch ? 1 : -1;
  const age = Math.sin(1.76 * index + side * 0.53);
  const foil = tone(0x152334).lerp(tone(0x0c3850), 0.52 + 0.3 * age);
  const hot = (index + (side > 0 ? 1 : 0)) % 4 === 2;
  const point = (i: number, j: number) => {
    const r = radii[j]!;
    const sag = Math.sin((Math.PI * i) / stations) * Math.sin((Math.PI * (r - root)) / width);
    return radial(angle(i), r, collectorHeight(r) + walk(j) - 0.14 * sag);
  };
  for (const [j, zone] of zones.entries()) {
    const r = radii[j]!,
      q = radii[j + 1]!;
    const lo = ((r - root) * 27) / width / 2;
    const hi = ((q - root) * 27) / width / 2;
    const center = zone >= 0 ? row([2.5, 7.5, 13, 18.5, 24][zone]!) : access;
    const count = Math.round((center * span) / 6);
    const u = (i: number) => ((count * i) / stations + ((index + zone) % 4)) / 4;
    const grade = (radius: number) =>
      0.004 + ((4 * crown) / width) * (1 - (2 * (radius - root)) / width);
    const lot = Math.sin(index * 2.732 + zone * 1.14 + side * 0.29);
    const tilt = 0.013 * lot;
    const tint = foil.clone().lerp(tone(0x263159), 0.24 + 0.17 * lot);
    if (hot && zone >= 3) tint.lerp(tone(0x412d37), zone === 4 ? 0.54 : 0.34);
    const load = [0.77, 1.02, 0.66, 1.16, 0.85][zone] ?? 1;
    for (let i = 0; i < stations; i++) {
      const a = point(i, j),
        b = point(i, j + 1);
      const c = point(i + 1, j),
        d = point(i + 1, j + 1);
      if (zone < 0) {
        if (j === 5) s.paint.face(i % 3 === 1 ? 0x899ba7 : 0x93a3ac, [a, c, d, b]);
        else s.alloy.face(0x69777f, [a, c, d, b]);
        continue;
      }
      const facet = d.clone().sub(a).cross(b.clone().sub(c)).normalize();
      const normal = (column: number, radius: number) =>
        radial(angle(column), -grade(radius) + tilt, 1)
          .normalize()
          .lerp(facet, 0.26)
          .normalize();
      const value = 1 + 0.46 * lot + 0.19 * Math.sin(i * 1.73 + start * 36 + j);
      const color = tone(tint, load * value);
      const id = s.array.vertex(a, normal(i, r), color, u(i), lo);
      s.array.vertex(b, normal(i, q), color, u(i), hi);
      s.array.vertex(c, normal(i + 1, r), color, u(i + 1), lo);
      s.array.vertex(d, normal(i + 1, q), color, u(i + 1), hi);
      s.array.strip(id);
    }
  }
}

function splice(s: Surfaces, angle: number, primary: boolean, feed: boolean) {
  const gap = primary ? seamHalf : jointHalf;
  const point = (j: number, x: number) => {
    const r = radii[j]!;
    const lane = Math.abs(x);
    const cover = primary && lane < 1 ? (lane > 0.7 ? 0.17 : feed ? 0.47 : 0.24) : 0;
    return radial(angle + gap * x, r, collectorHeight(r) + Math.max(cover, walk(j)));
  };
  for (let j = 0; j < radii.length - 1; j++) {
    const plate = (l: number, r: number) => [
      point(j, l),
      point(j, r),
      point(j + 1, r),
      point(j + 1, l),
    ];
    if (!primary) {
      s.alloy.face(0x60717c, plate(-1, 1));
      continue;
    }
    for (const sign of [-1, 1]) {
      const cut = (lo: number, hi: number) => (sign > 0 ? plate(lo, hi) : plate(-hi, -lo));
      s.alloy.face(0x41505a, cut(0.85, 1));
      s.alloy.face(feed ? 0xc99d67 : 0x909996, cut(0.75, 0.85));
      s.ceramic.face(feed ? 0xa99473 : 0x8d999a, cut(0.64, 0.75));
    }
    const cover = feed ? (j % 3 === 0 ? 0x99836c : 0xc3ad87) : j % 3 === 1 ? 0x8a9da5 : 0xa6b5b9;
    s.ceramic.face(cover, plate(-0.64, 0.64));
  }
}

export function collectors(s: Surfaces, index: number) {
  const seam = index * pitch;
  const angle = (index + 0.5) * pitch;
  shutter(s, index, seam + seamHalf, angle - jointHalf);
  shutter(s, index, angle + jointHalf, (index + 1) * pitch - seamHalf);
  splice(s, seam, true, index % 4 === 2);
  splice(s, angle, false, false);
  if (index % 2 === 0) collectorFairing(s, seam, collectorHeight, index % 8 === 0);
  for (const r of [root, tip]) {
    const h = collectorHeight(r);
    sweep(
      s.alloy,
      0xbea479,
      [
        [r - 1.7, h - 2],
        [r - 1.6, h + 1],
        [r + 1.6, h + 1],
        [r + 1.7, h - 2],
      ],
      seam,
      pitch,
      16,
      { u: 4, v: 0.22 },
    );
    for (const pos of [angle, seam])
      casing(s.ceramic, 0xe4e1d6, pos, 0, h, [
        [r - 3.3, 6, 3, 0.6],
        [r + 3.3, 6, 3, 0.6],
      ]);
  }
}
