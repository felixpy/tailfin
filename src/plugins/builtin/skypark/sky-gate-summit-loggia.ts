import { parterre } from './sky-gate-beds';
import { understorey } from './sky-gate-botany';
import { type Drum, brass, nacre } from './sky-gate-summit-ring';
import { type Works, ivory, ink, slate, trim } from './sky-gate-works';
import type { Point } from './spec';
import type { Route } from './sky-gate-walks';

export const lowerWalk = [6, 14, 22, 34, 42, 50];
export const upperWalk = [2, 10, 18, 26, 30, 38, 46, 54];
export const galleryStarts = [2, 11, 20, 30, 39, 48];
export const shadeHalf = 20.8;
export const framePitch = 12.8;
export const bankHalf = 19.6;
export const bankCentre = 4.5;
export const bankRadius = 2.22;

export function tangent(origin: Point, along: Point) {
  const x = along[0] - origin[0],
    z = along[2] - origin[2];
  const length = Math.hypot(x, z);
  const at: Route = (u, h, d) => [
    origin[0] + (x * u - z * d) / length,
    origin[1] + h,
    origin[2] + (z * u + x * d) / length,
  ];
  const project = ([a, , b]: Point): [number, number] => {
    const dx = a - origin[0],
      dz = b - origin[2];
    return [(dx * x + dz * z) / length, (dz * x - dx * z) / length];
  };
  return { at, project };
}

export function shadeFrame(drum: Drum, h: number, edge: number, i: number) {
  const origin = drum.at(drum.run[i]!, h, edge - 14);
  const left = drum.at(drum.run[i - 1]!, h, edge - 14);
  const right = drum.at(drum.run[i + 1]!, h, edge - 14);
  return tangent(origin, [origin[0] + right[0] - left[0], h, origin[2] + right[2] - left[2]]);
}

function bench(w: Works, at: Route, centre: number) {
  const section = [
    [-3.32, -0.06, ink],
    [-3.32, 0.29, slate],
    [-3.2, 0.35, trim],
    [-3.2, 0.43, nacre],
    [-3.26, 0.46, ivory],
    [-3.77, 0.46, nacre],
    [-3.86, 0.93, brass],
    [-3.92, 0.99, ivory],
    [-4.02, 0.99, nacre],
    [-4.02, -0.06, slate],
  ] as const;
  const run = [centre - 4.6, centre + 4.6];
  const rim = section.map((_, i) => i);
  const seat = (u: number, j: number) => at(u, section[j]![1], section[j]![0]);
  w.skin('teak', (_, i) => section[i]![2], run, rim, seat);
  for (const u of run)
    w.skin('alloy', brass, rim, [0, 1], (i, v) => (v ? seat(u, i) : at(u, 0.26, -3.93)));
}

function shade(w: Works, at: Route) {
  const ends = [-shadeHalf, shadeHalf];
  const roof = [
    [-9.8, 4.07, trim, 'alloy'],
    [-9.8, 4.38, brass, 'alloy'],
    [-9.47, 4.68, nacre, 'plate'],
    [-5.8, 4.98, ivory, 'plate'],
    [-1.3, 5.04, ivory, 'plate'],
    [0.4, 4.78, nacre, 'plate'],
    [0.78, 4.54, brass, 'alloy'],
    [0.78, 4.33, trim, 'alloy'],
    [0.49, 4.21, ink, 'alloy'],
    [0.38, 4.14, 0xffd092, 'light'],
    [0.09, 4.14, 0xffd092, 'light'],
    [0, 4.08, slate, 'alloy'],
    [-8.54, 4.08, ivory, 'teak'],
    [-8.63, 4.13, trim, 'alloy'],
    [-8.9, 4.13, 0xffc47e, 'light'],
    [-8.98, 4.07, slate, 'alloy'],
    [-9.8, 4.07, trim, 'alloy'],
  ] as const;
  const plate = (u: number, i: number) => at(u, roof[i]![1], roof[i]![0]);
  for (let i = 1; i < roof.length; i++)
    w.skin(roof[i]![3], roof[i]![2], ends, [i - 1, i], plate, (u, j) => [u, roof[j]![0]]);
  for (const end of ends)
    w.skin(
      'alloy',
      brass,
      roof.map((_, j) => j),
      [0, 1],
      (i, v) => (v ? plate(end, i) : at(end, 4.34, -3.9)),
    );
  for (const n of [-1.5, -0.5, 0.5, 1.5]) {
    const u = n * framePitch;
    w.beam('alloy', slate, at(u, -0.12, -1.45), at(u, 0.27, -1.45), 0.64);
    w.beam('alloy', nacre, at(u, 0.15, -1.45), at(u, 4.25, -2.68), 0.39);
    w.beam('alloy', brass, at(u, 1.94, -1.99), at(u, 4.17, -7.54), 0.23, 0.32);
  }
  for (const n of [-1, 0, 1]) bench(w, at, n * framePitch);
  const faces = [-19.2, 19.2];
  w.skin(
    'pavilion',
    0xb7d7de,
    faces,
    [0.21, 4.12],
    (u, h) => at(u, h, -0.38),
    (u, h) => [((u + 19.2) * 1248) / (112 * 3.2), ((h - 0.21) * 912) / (84 * 3.91)],
  );
  w.beam('alloy', trim, at(-19.35, 0.1, -0.38), at(19.35, 0.1, -0.38), 0.48, 0.34);
  for (const u of [-19.2, -6.4, 6.4, 19.2])
    w.beam('alloy', brass, at(u, 0.22, -0.38), at(u, 4.15, -0.38), 0.16);
}

export function loggia(w: Works, drum: Drum, h: number, edge: number, upper: boolean) {
  for (const i of upper ? upperWalk : lowerWalk) {
    const { at } = shadeFrame(drum, h, edge, i);
    const seed = i * 19 + (upper ? 1402 : 0) + (drum.x < 0 ? 389 : 29);
    const tree = i % 16 === (upper ? 2 : 6);
    parterre(
      w,
      (u, y, d) => at(u, y, d + bankCentre),
      bankHalf,
      bankRadius,
      tree ? 14 : 10.8,
      seed,
    );
    const end = bankHalf - 1.8;
    understorey(w, at(-end, 0.65, bankCentre + 1.2), at(end, 0.65, bankCentre + 1.2), seed + 161);
    shade(w, at);
  }
}
