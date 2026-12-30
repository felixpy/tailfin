import type { Matrix4 } from 'three/webgpu';
import { belt, section } from './sky-gate-flank';
import { loggias, suitePitch } from './sky-gate-loggias';
import { hullShift } from './sky-gate-span';
import { type Works, waistedX } from './sky-gate-works';
import type { Point } from './spec';

export function liner(w: Works, kit?: Matrix4[]) {
  const deck = (
    a: number,
    b: number,
    openings: readonly (readonly [number, number])[],
    sill: number,
    floors: number,
  ) => {
    belt(
      w,
      a,
      b,
      openings,
      (zs, _, hi) => {
        const edge = section(hi)[2] - 1.69;
        const points = zs.map((z): Point => [waistedX(edge, z) - hullShift - 1.79, sill, z]);
        loggias(w, points, floors, Math.round(zs[0]! / 8), kit);
        return () => edge;
      },
      sill - 0.4,
      sill + floors * suitePitch - 0.034,
      17,
    );
  };
  deck(
    -80,
    0,
    [
      [1, 8],
      [9, 18],
      [20, 28],
      [55, 69],
      [73, 86],
    ],
    -51.4,
    4,
  );
  deck(
    0,
    74,
    [
      [2, 11],
      [13, 20],
      [69, 76],
      [77, 84],
    ],
    26.4,
    4,
  );
  deck(
    74,
    151,
    [
      [12, 19],
      [27, 34],
      [35, 42],
      [44, 52],
      [54, 62],
    ],
    106.4,
    3,
  );
}
