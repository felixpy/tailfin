import type { Point } from './spec';
import { type Works, ivory, porcelain, slate, trim, span, lerp } from './sky-gate-works';

import { cabins, promenadeDeck } from './sky-gate-cabins';
import { channelScale, spanX } from './sky-gate-span';
import { parterre } from './sky-gate-beds';
import { parapet, ribbon, type Route } from './sky-gate-walks';

const brass = 0xb28f57;
const honey = 0xffc784;
const districts = [
  [-1, -1790, 1250, 1175, 4, 0.85],
  [1, -1690, 1330, 1060, 3, -0.5],
  [-1, 1170, 1570, 1090, 5, -1],
  [1, 1160, 1430, 1150, 4, 1],
] as const;

const floor = 112;
const planting = [
  [9, 13, 16, 18, 22, 27, 30, 33, 36, 39, 44, 47],
  [8, 12, 15, 18, 22, 25, 30, 32, 35, 38, 43, 46],
  [8, 11, 14, 18, 21, 24, 29, 32, 35, 38, 42, 45],
  [9, 11, 14, 17, 21, 24, 27, 32, 35, 39, 42, 45],
];
const landing = -2240;
const run = span(-Math.PI / 2, Math.PI / 2, 56);
type District = (typeof districts)[number];

function course([side, z, length, depth, , scallop]: District, i: number): Route {
  const spanZ = length - 43 * i;
  const reach = depth - 93 * i;
  const y = -238 + floor * i;
  return (a, h, d) => {
    const x = 1 - Math.abs(Math.sin(a)) ** (scallop > 0 ? 3 : 2);
    const inset = x ** 0.42 * (1 - 0.16 * Math.sin(a * 3.9) * scallop);
    return [side * (1915 - (reach + d) * inset), y + h, z + Math.sin(a) * spanZ + i * 15];
  };
}

function district(w: Works, spec: District) {
  const [side, , , depth, levels] = spec;
  for (let i = 0; i < levels; i++) {
    const reach = depth - 93 * i;
    const at = course(spec, i);
    const profile = [
      [0, -reach, 0xabb8bc],
      [0, -159, 0xc1c4be],
      [11, -40, slate],
      [26, 0, trim],
      [44, 0, porcelain],
      [47, -3, ivory],
      [47, -96, 0xa6997a],
      [107, -96, 0x897962],
      [108, -61, brass],
      [112, -61, ivory],
      [112, -188, 0xc1b399],
      [112, -reach, 0x918269],
    ] as const;
    for (let j = 1; j < profile.length; j++) {
      if (j === 6 || j === 7) continue;
      const [h, d, c] = profile[j - 1]!,
        [b, e] = profile[j]!;
      const arc = w.course(run, (u) => at(u, h, d));
      w.skin(
        j === 11 ? 'paving' : j === 10 ? 'ashlar' : 'plate',
        c,
        run,
        j === 11 && i === levels - 1 ? span(0, 1, 36) : [0, 1],
        (u, t) => at(u, lerp(h, b, t), lerp(d, e, t)),
        (u, t) => [arc(u), t * Math.hypot(h - b, e - d)],
        side < 0,
      );
    }
    const frontage: Route = (u, h, d) => at(u, h + 47, -96 + d / channelScale);
    promenadeDeck(w, run, frontage, 93 * channelScale, side < 0);
    w.cantilever(0, (rig) => {
      const wall: Route = (u, h, d) => {
        const [x, y, z] = frontage(u, h, d);
        return [spanX(x), y, z];
      };
      cabins(rig, run, wall, {
        height: 60,
        lobby: true,
        offset: 7 * i + side * 9,
        flip: side < 0,
      });
    });
    if (i === 0) {
      for (const [d, width, m, tint] of [
        [-300, 53, 'plate', trim],
        [-278, 3, 'light', honey],
        [-255, 5, 'alloy', brass],
        [-173, 7, 'plate', trim],
      ] as const) {
        w.skin(
          m,
          tint,
          run,
          [d, d + width],
          (a, v) => at(a, m === 'plate' ? -0.86 : -1.14, v),
          (a, v) => [a * depth, v],
          side < 0,
        );
      }
    }
    w.skin('light', honey, run, [35, 38], (a, v) => at(a, v, 0.7));
    for (const [k, t] of run.entries()) {
      if (!k || k === run.length - 1) continue;
      if (i === 2 && Math.abs(at(t, 0, 0)[2] - landing) < 52) continue;
      const main = k % 4 === 0;
      w.beam(
        'plate',
        main ? porcelain : trim,
        at(t, 45, main ? -67 : -83),
        at(t, 110, -68),
        main ? 12 : 6,
      );
      if (main) {
        w.beam('alloy', brass, at(t, 82, -67), at(t, 105, -43), 5, 4);
        w.beam('alloy', trim, at(t, 105, -43), at(run[k - 1]!, 107, -70), 8, 6);
      }
    }
    const promenade: Route = (u, h, d) => at(u, 47 + h, d - 6);
    if (i === 2 && spec[1] < 0) {
      const stations = run.map((u) => promenade(u, 0, 0)[2]);
      const rail: Route = (z, h, d) => [ledge(spec, z, d), 33 + h, z];
      parapet(w, rail, [...stations.filter((z) => z < landing - 46), landing - 46], true);
      parapet(w, rail, [landing + 46, ...stations.filter((z) => z > landing + 46)], true);
    } else {
      parapet(w, promenade, run, true);
    }
    if (i === levels - 1) {
      parapet(w, (u, h, d) => at(u, 112 + h, d - 88), run, true);
      plantedWalk(w, at, spec);
    }
  }
}

function plantedWalk(w: Works, at: Route, spec: District) {
  const flip = spec[0] < 0;
  const [side, z, reach, , levels] = spec;
  const tier = levels - 1;
  const back = (reach - 43 * tier) * 0.81;
  const passage: Route = (u, h, d) => [
    side * (622 + d),
    floor * levels - 238 + h,
    z + tier * 15 + u,
  ];
  w.cantilever(0, () => {
    const bays = span(-back, back, 14);
    ribbon(w, passage, bays, 'paving', 0xd0b896, 0.053, -8, 0.053, 8, flip);
    for (const k of [-1, 1]) {
      ribbon(w, passage, bays, 'ceramic', ivory, 0.055, k * 8, 0.055, k * 8.73, k * side < 0);
      ribbon(w, passage, bays, 'teak', 0xdbb985, 0.055, k * 8.73, 0.055, k * 10.89, k * side < 0);
    }
    for (let j = 1; j < 14; j += 2) {
      const sign = j % 4 === 1 ? -1 : 1;
      const t = bays[j]!;
      const island: Route = (u, h, d) => passage(t + u, h, d + sign * 15);
      parterre(w, island, back * 0.057, 3.34, j % 3 === 0 ? 17 : 23, j * 773 + z);
      for (const end of [-1, 1]) {
        const lamp = (h: number) => passage(t + end * back * 0.057, h, 11.31 * sign);
        w.beam('alloy', slate, lamp(-0.1), lamp(7), 0.23);
        w.beam('ceramic', porcelain, lamp(0), lamp(0.74), 0.57);
        w.beam('light', honey, lamp(6.9), lamp(8.35), 0.48);
        w.beam('alloy', brass, lamp(8.3), lamp(8.55), 0.72);
      }
    }
  });
  for (const [d, e, tint, finish] of [
    [-89, -95, 0xe6d4af, 'paving'],
    [-95, -96, brass, 'alloy'],
    [-96, -115, 0xdec097, 'teak'],
    [-115, -119, 0xffe5c9, 'ceramic'],
  ] as const) {
    ribbon(w, at, run, finish, tint, floor + 0.046, d, floor + 0.046, e, flip);
  }
  for (const k of planting[districts.indexOf(spec)]!) {
    const [a, y, b] = at(run[k]!, floor, -144);
    const [c, , d] = at(run[k + 1]!, floor, -144);
    const x = spanX(a),
      dx = spanX(c) - x,
      dz = d - b;
    const length = Math.hypot(dx, dz);
    const bed: Route = (u, h, v) => [
      x + dx * 0.5 + (dx * u + dz * v) / length,
      y + h,
      b + dz * 0.5 + (dz * u - dx * v) / length,
    ];
    w.cantilever(0, () =>
      parterre(w, bed, length * 0.39, 3.19, k % 3 === 0 ? 19 : 12.6, k * 119 + spec[1]),
    );
  }
}

function ledge(spec: District, z: number, d = 0) {
  const at = course(spec, 2);
  let a = at(run[0]!, 47, d - 6);
  for (const u of run.slice(1)) {
    const b = at(u, 47, d - 6);
    if (b[2] >= z) return lerp(a[0], b[0], (z - a[2]) / (b[2] - a[2]));
    a = b;
  }
  return a[0];
}

export function crossing(t: number, h: number, d: number): Point {
  const z = landing + d;
  const x0 = ledge(districts[0], z);
  const x1 = ledge(districts[1], z);
  return [lerp(x0, x1, t), 33 + 27.25 * Math.sin(Math.PI * t) ** 2 + h, z];
}

function skywalk(w: Works) {
  const stations = span(0, 1, 60);
  const at = crossing;
  ribbon(w, at, stations, 'paving', 0xcfbda2, 0, 46, 0, -46);
  ribbon(w, at, stations, 'plate', 0xc6c9c4, -24, -39, -24, 39);
  for (const side of [-1, 1]) {
    const rail: Route = (u, h, d) => at(u, h, side * (46 + d));
    for (const [h, d, b, e, m, c] of [
      [-24, -7, -20, -4, 'ceramic', porcelain],
      [-20, -4, -6, -4, 'rooms', 0xffffff],
      [-6, -4, -5, 0.47, 'alloy', brass],
      [-5, 0.47, -4, 0.49, 'light', honey],
      [-4, 0.49, 0, 0, 'ceramic', ivory],
    ] as const)
      ribbon(w, rail, stations, m, c, h, d, b, e, side < 0);
    parapet(w, rail, stations, true);
    for (let j = 0; j < 60; j++) {
      const a = stations[j]!,
        b = stations[j + 1]!;
      w.beam('alloy', slate, rail(a, -21, -2), rail(a, -5, -2), 2.12, 3.9);
      w.beam(
        'alloy',
        brass,
        rail(a, j % 2 ? -19 : -5, -2),
        rail(b, j % 2 ? -5 : -19, -2),
        1.7,
        1.8,
      );
    }
    const base = side === 1 ? 0 : 1;
    const slope = side === 1 ? 1 : -1;
    for (const sign of [-1, 1]) {
      const p = (d: number, h: number, offset = 0): Point => {
        const [x, , z] = at(base, 0, sign * 28);
        return [x + d * slope, 33 + h, z + offset * sign];
      };
      w.beam('ceramic', porcelain, p(-7, -112.18), p(-7, -11), 27, 49);
      w.beam('alloy', slate, p(-7, -102), p(-7, -92), 35, 52);
      w.beam('alloy', brass, p(-7, -92), p(-7, -89), 35, 52);
      for (const reach of [0.065, 0.139, 0.211]) {
        const u = base + slope * reach;
        const end = p(8, -74 - reach * 67);
        w.beam('plate', ivory, at(u, -22, sign * 28), end, 13, 17);
        w.beam('alloy', brass, at(u, -22, sign * 34), p(8, -73 - reach * 67, 6), 3.38, 8);
      }
    }
  }
}

export function terraces(w: Works) {
  for (const spec of districts) district(w, spec);
  skywalk(w);
}
