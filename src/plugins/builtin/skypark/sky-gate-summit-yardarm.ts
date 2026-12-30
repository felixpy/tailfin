import type { Point } from './spec';
import { type Works, trim, slate, porcelain, ink, lerp } from './sky-gate-works';
import { rotunda, brass, gunmetal, type Drum } from './sky-gate-summit-ring';

const corners = [
  [0, -1],
  [0.8, -1],
  [1, -0.8],
  [1, 0.8],
  [0.8, 1],
  [0, 1],
  [-0.8, 1],
  [-1, 0.8],
  [-1, -0.8],
  [-0.8, -1],
  [0, -1],
] as const;
const rim = corners.map((_, i) => i);
type Along = (radius: number, height: number, depth: number) => Point;

function spar(w: Works, point: Along, arm: number, edge: number, side: number) {
  const stations = [
    [0, 1.25, ink],
    [0.43, 1.25, slate],
    [14.15, 1.12, trim],
    [14.38, 1, gunmetal],
    [46.68, 1, 0x435466],
    [47, 0.88, trim],
    [47, 0.73, gunmetal],
    [46.88, 0.67, slate],
    [46.88, 0, ink],
  ] as const;
  const at = (i: number, j: number) => {
    const [r, scale] = stations[j]!;
    const [u, v] = corners[i]!;
    const d = (Math.abs(u) === 0.8 ? Math.sign(u) * 2.34 : u * 2.5) * scale;
    const h = (Math.abs(v) === 0.8 ? Math.sign(v) * 1.64 : v * 1.8) * scale;
    return point(j < 2 ? 13 - Math.abs(d) * edge + r : r, arm + h, d);
  };
  for (let j = 1; j < stations.length; j++) {
    const tint = stations[j]![2];
    if (j === 4) {
      for (let i = 1; i < rim.length; i++)
        w.skin('alloy', tint, [i - 1, i], [3, 4], at, undefined, side > 0);
    } else w.skin('alloy', tint, rim, [j - 1, j], at, undefined, side > 0);
  }
}

function beacon(w: Works, x: number, z: number, bed: number) {
  rotunda(w, x, z, 1, 16).profile(bed, 0, 2.04, [
    [0.27, 2.04, ink, 'alloy'],
    [0.39, 1.94, brass, 'alloy'],
    [0.76, 1.8, gunmetal, 'alloy'],
    [1.18, 2.93, trim, 'alloy'],
    [1.39, 3.02, porcelain, 'alloy'],
    [3.59, 2.6, porcelain, 'alloy'],
    [3.87, 2.45, slate, 'alloy'],
    [3.92, 2.09, ink, 'alloy'],
    [4.75, 1.94, 0xffcf86, 'light'],
    [4.87, 2.04, brass, 'alloy'],
    [5.14, 1.66, trim, 'alloy'],
    [5.28, 0, slate, 'alloy'],
  ]);
}

export function yardarm(w: Works, pole: Drum, y: number, h: number, start: number, radius: number) {
  const { x, z } = pole;
  const arm = y + h * 0.47;
  const level = y + h * 0.355;
  const taper = (11 - radius) / (0.42 * h - start);
  const base = radius + (level - y - start) * taper;
  const edge = Math.tan(Math.PI / (pole.run.length - 1));
  const face = base + 1.96;
  for (const side of [-1, 1]) {
    const point = (r: number, v: number, d: number): Point => [x + side * r, v, z + d];
    const socket = (i: number, j: number): Point => {
      const [u, v] = corners[i]!;
      const size = j < 2 ? 1 : j === 2 ? 0.76 : 0;
      const d = u * size * 2.63;
      const dy = v * size * 3.16;
      const skin = base + dy * taper - Math.abs(d) * edge;
      return point(j < 2 ? skin + j * 0.36 : face, level + dy, d);
    };
    for (const [j, tint] of [slate, trim, gunmetal].entries())
      w.skin('alloy', tint, rim, [j, j + 1], socket, undefined, side > 0);

    const foot = arm - 2.98;
    const span = 42.5 - face;
    const rise = foot - level;
    const length = Math.hypot(span, rise);
    w.skin(
      'alloy',
      (i) => (Math.abs(corners[i]![1]) === 1 ? trim : porcelain),
      rim,
      [0, 1],
      (i, j) => {
        const [u, v] = corners[i]!;
        const d = 1.04 * v * length;
        return point(lerp(face, 42.5 - d / rise, j), lerp(level + d / span, foot, j), 1.12 * u);
      },
      (i, j) => [i, length * j],
      side > 0,
    );
    w.block('alloy', gunmetal, x + side * 42.5, arm - 2.39, z, 7.8, 1.18, 3.84);
    spar(w, point, arm, edge, side);
    beacon(w, x + side * 44.5, z, arm + 1.8);
  }
}
