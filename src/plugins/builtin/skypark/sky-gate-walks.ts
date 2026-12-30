import type { Point } from './spec';
import { type Works, ivory, porcelain, slate, trim, lerp, span } from './sky-gate-works';
import { parterre } from './sky-gate-beds';
import { spanX } from './sky-gate-span';

export type Route = (u: number, h: number, d: number) => Point;
export type Court = { z: number; rx: number; rz: number; tierCount: number };
export const foreCourt: Court = { z: -3370, rx: 504, rz: 558, tierCount: 1 };
export const aftCourt: Court = { z: 2870, rx: 513, rz: 650, tierCount: 2 };
export const ground = -178;
const brass = 0xbe995c;
const lampSetback = 29;
const avenue = (width: number, length: number) => ({ width, length, bays: Math.ceil(length / 26) });
const central = avenue(221, 5032);
const transverse = avenue(140, 1430);
type Finish = Parameters<Works['skin']>[0];

export function ribbon(
  w: Works,
  at: Route,
  run: number[],
  finish: Finish,
  tint: number,
  h: number,
  d: number,
  k: number,
  e: number,
  flip = false,
) {
  const lengths = w.course(run, (u) => at(u, h, d));
  const size = Math.hypot(h - k, d - e);
  w.skin(
    finish,
    tint,
    run,
    [0, 1],
    (u, v) => at(u, lerp(h, k, v), lerp(d, e, v)),
    (u, v) => [lengths(u), size * v],
    flip,
  );
}

export function parapet(w: Works, at: Route, run: number[], tall = false) {
  const height = tall ? 1.76 : 1.26;
  ribbon(w, at, run, 'ceramic', porcelain, 0, 0, 0.18, 0);
  ribbon(w, at, run, 'ceramic', ivory, 0.18, 0, 0.18, -0.5);
  ribbon(w, at, run, 'ceramic', porcelain, 0.18, -0.5, 0, -0.5);
  ribbon(w, at, run, 'crystal', 0xb3d9d9, 0.16, -0.25, height - 0.04, -0.25);
  ribbon(w, at, run, 'alloy', brass, height - 0.12, -0.08, height, -0.08);
  ribbon(w, at, run, 'alloy', brass, height, -0.08, height, -0.42);
  ribbon(w, at, run, 'alloy', brass, height, -0.42, height - 0.12, -0.42);
  for (const u of run)
    w.beam('alloy', trim, at(u, 0.03, -0.25), at(u, height - 0.02, -0.25), 0.13, 0.25);
}

function promenade(w: Works, at: Route, { width, length, bays }: typeof central, flip: boolean) {
  const run = span(0, 1, bays);
  const line = (material: Finish, colour: number, y: number, d: number, h: number, e: number) =>
    ribbon(w, at, run, material, colour, y, d, h, e, flip);
  const walk = (m: Finish, c: number, d: number, e: number) => {
    const across = span(e, d, Math.ceil((e - d) / 16));
    w.skin(
      m,
      c,
      run,
      across,
      (u, v) => at(u, 0, v),
      (u, v) => [u * length, v],
      flip,
    );
  };
  const edge = width;
  walk('paving', 0xcbbda7, -0.5 * edge, 0.5 * edge);
  const belly = (m: Finish, c: number, from: number, to: number, h: number, k = h) =>
    line(m, c, h, from * edge, k, to * edge);
  belly('plate', 0xaebbc1, -0.105, 0.105, -83.5);
  for (const s of [-1, 1]) {
    const side = (m: Finish, c: number, a: number, b: number, h: number, k = h) => {
      if (s === 1) belly(m, c, a, b, h, k);
      else belly(m, c, -b, -a, k, h);
    };
    side('plate', trim, 0.105, 0.134, -83.5, -88);
    side('plate', porcelain, 0.134, 0.199, -88, -90);
    side('plate', 0xb4bec4, 0.199, 0.465, -90);
    side('plate', trim, 0.465, 0.489, -90, -86);
    side('alloy', brass, 0.489, 0.506, -86);
    side('light', 0xffd8a2, 0.506, 0.514, -86);
    side('alloy', slate, 0.514, 0.542, -86);
    side('plate', 0xd0d2c9, 0.542, 0.564, -86, -90);
    side('plate', ivory, 0.564, 0.68, -90);
    side('alloy', brass, 0.68, 0.69, -90, -88);
    for (let i = 3; i < run.length - 2; i += 4) {
      const u = run[i]!;
      w.beam('alloy', trim, at(u, -90, edge * s * 0.2), at(u, -90, edge * s * 0.465), 1.8, 1.38);
    }
  }
  for (const side of [-1, 1]) {
    const strip = (m: Finish, c: number, d: number, e: number) =>
      walk(m, c, Math.min(d * side, e * side), Math.max(d * side, e * side));
    strip('ceramic', ivory, edge * 0.5, edge * 0.5 + 3.4);
    strip('alloy', brass, edge * 0.5 + 3.4, edge * 0.5 + 4.4);
    strip('paving', 0xb69c7a, edge * 0.5 + 4.4, edge * 0.5 + 14);
    strip('teak', 0xe6d8bf, edge * 0.5 + 14, edge * 0.5 + 22);
    strip('paving', 0xbdab92, edge * 0.5 + 22, edge - 5);
    strip('alloy', brass, edge - 5, edge - 4.72);
    strip('ceramic', ivory, edge - 4.72, edge);
    const flank: Route = (u, h, d) => at(u, h, side * (edge + d));
    const skin = (m: Finish, c: number, y: number, d: number, h: number, e: number) =>
      ribbon(w, flank, run, m, c, y, d, h, e, flip !== side < 0);
    skin('ceramic', porcelain, -11, 0, 0, 0);
    skin('alloy', brass, -12.1, -0.3, -11, 0);
    skin('light', 0xffce97, -12.7, -0.8, -12.1, -0.3);
    skin('plate', slate, -17, -7, -12.7, -0.8);
    skin('rooms', 0xffffff, -48.2, -7, -17, -7);
    skin('plate', ivory, -51, 1, -48.2, -7);
    skin('plate', porcelain, -63, -6, -51, 1);
    skin('plate', 0xa8b5ba, -88, -edge * 0.31, -63, -6);
    parapet(w, flank, run, true);
    for (let i = 0; i < run.length; i++) {
      const u = run[i]!;
      w.beam(
        'plate',
        i % 4 === 0 ? ivory : trim,
        flank(u, -50, -5.8),
        flank(u, -14, -5.8),
        i % 4 === 0 ? 5 : 2,
        3.7,
      );
      if (i % 3 === 1)
        w.beam('alloy', slate, flank(u, -84, -edge * 0.3), flank(u, -58, -1), 6.6, 6.8);
    }
    for (const [i, u] of run.entries()) {
      if (i % 4 !== 2 || i === bays) continue;
      const [a, y, z] = flank(u, 0, -lampSetback);
      streetLamp(w, [a, y, z], 7.81);
    }
  }
}

const plinth = [
  [-0.12, 0.31, 0x151f25],
  [0.054, 0.31, 0x323537],
  [0.073, 0.297, slate],
  [0.163, 0.297, slate],
  [0.18, 0.282, 0x627077],
  [0.18, 0.227, 0x534a38],
  [0.19, 0.218, brass],
  [0.222, 0.218, brass],
  [0.231, 0.204, 0x64523a],
  [0.303, 0.15, 0x514e42],
  [0.345, 0.139, brass],
  [0.35, 0.092, 0x393934],
] as const;
const bevel = [
  [-0.79, -1],
  [0.79, -1],
  [1, -0.79],
  [1, 0.79],
  [0.79, 1],
  [-0.79, 1],
  [-1, 0.79],
  [-1, -0.79],
  [-0.79, -1],
] as const;
export function streetLamp(w: Works, [a, y, z]: Point, head: number) {
  const x = spanX(a);
  const lamp = (h: number): Point => [x, y + h, z];
  const length = Math.min(1.31, head * 0.187);
  w.cantilever(0, () => {
    w.skin(
      'alloy',
      (_, j) => plinth[j]![2],
      bevel.map((_, i) => i),
      plinth.map((_, i) => i),
      (i, j) => {
        const [h, r] = plinth[j]!;
        const [u, v] = bevel[i]!;
        return [x + r * u, y + h, z + r * v];
      },
      undefined,
      true,
    );
    w.beam('alloy', slate, lamp(0.34), lamp(head - 0.2), 0.21);
    w.beam('alloy', brass, lamp(head - 0.22), lamp(head), 0.46);
    w.beam('light', 0xffd49e, lamp(head), lamp(head + length), 0.36);
    w.beam('alloy', brass, lamp(head + length), lamp(head + length + 0.17), 0.48);
  });
}

function chord(radius: number, b: number, d: number) {
  return Math.sqrt(1 - (d / b) ** 2) * radius;
}

export function crossRoad(hub: Court, side: number): Route {
  return (t, h, d) => {
    const foot = chord(hub.rx, hub.rz, d);
    const z = hub.z + (hub === foreCourt ? 78 : 247) * t * t;
    return [
      side * lerp(foot - (h < 0 ? 24 : 2), 1922, t),
      ground + h - 0.48 * Math.max(0, 1 - 38 * t),
      z + d,
    ];
  };
}

export const centralWalk: Route = (t, h, d) => {
  const tongue = h < 0 ? 24 : 2;
  const z0 = foreCourt.z + chord(foreCourt.rz, foreCourt.rx, d) - tongue;
  const z1 = aftCourt.z - chord(aftCourt.rz, aftCourt.rx, d) + tongue;
  return [d, ground + h - 0.48 * Math.max(0, 1 - 120 * Math.min(t, 1 - t)), lerp(z0, z1, t)];
};

export function lampLine(hub?: Court) {
  const { width, bays } = hub ? transverse : central;
  const walk = hub ? crossRoad(hub, 1) : centralWalk;
  const first = walk(2 / bays, 0, width - lampSetback);
  const next = walk(6 / bays, 0, width - lampSetback);
  const count = Math.ceil((bays - 2) / 4);
  return {
    first: [spanX(first[0]), first[2]] as const,
    pitch: hub ? spanX(next[0]) - spanX(first[0]) : next[2] - first[2],
    count,
    offset: width - lampSetback,
    curve: walk(1, 0, 0)[2] - walk(0, 0, 0)[2],
    bays,
  };
}

export function avenues(w: Works) {
  for (const hub of [foreCourt, aftCourt])
    for (const side of [-1, 1]) {
      const route = crossRoad(hub, side);
      promenade(w, route, transverse, side < 0);
      const lots = hub === foreCourt ? [0.107, 0.342, 0.575, 0.824] : [0.126, 0.396, 0.65, 0.877];
      for (const [i, t] of lots.entries()) {
        for (const sign of [-1, 1]) {
          const set = sign < 0 ? 93.5 : 96;
          const bed: Route = (u, h, d) => {
            const [x, y, z] = route(t + u / 490, h < 0 ? 0 : h, sign * set + d);
            return [spanX(x), y + Math.min(h, 0), z];
          };
          const seed = i * 177 + hub.z + sign * 415 + side * 912;
          w.cantilever(0, () => parterre(w, bed, i % 2 ? 30 : 23, 4.6, i % 2 ? 21 : 14, seed));
        }
      }
    }
  promenade(w, centralWalk, central, true);
}
