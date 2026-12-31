import { pitch, casing, sweep, radial, tau } from './corona-geometry';
import { crossing, landing } from './corona-terminal';
import { riser } from './corona-gantry';
import type { Surfaces } from './corona-finishes';

const alabaster = 0xdfdacc,
  chalk = 0xc8c9c2,
  copper = 0xb47e45,
  ash = 0x434d56;
const bay = pitch / 2;

export const watchBay = (i: number) => i % 8 === 3;

export function exchange(s: Surfaces, i: number) {
  const a = (i + 0.5) * bay;
  const pane = i % 16 === 3 ? alabaster : chalk;
  for (const side of [-1, 1]) liftLobby(s, a, side, pane);
  casing(s.ceramic, pane, a, 0, 62.2, [
    [1106.23, 47.3, 5, 0.74],
    [1230, 42, 5, 0.74],
    [1470, 42, 5, 0.74],
    [1603.77, 47.3, 5, 0.74],
  ]);
  crossing(s, a);
  casing(s.ceramic, pane, a, 0, 73.1, [
    [1105.7, 47, 3.2, 0.7],
    [1230, 44, 3.2, 0.7],
    [1470, 44, 3.2, 0.7],
    [1604.3, 47, 3.2, 0.7],
  ]);
  casing(s.alloy, ash, a, 0, 77, [
    [1116, 33, 5.4, 0.72],
    [1594, 33, 5.4, 0.72],
  ]);
}

function liftLobby(s: Surfaces, a: number, side: number, pane: number) {
  const r = side > 0 ? 1580 : 1130;
  riser(s.alloy, ash, a, r, 0, [
    [-58, 30, 22],
    [-57, 30, 20],
    [-25, 52, 38],
    [23, 61, 36],
    [62, 54, 37],
  ]);
  riser(s.ceramic, pane, a, r, 0, [
    [-57, 34, 23],
    [-50, 52, 28],
    [-31, 61, 42],
    [-25, 61, 43],
  ]);
  riser(s.alloy, copper, a, r, 0, [
    [-34, 61, 43],
    [-31, 62, 44],
  ]);
  landing(s, a, r, side);
  for (const face of [-1, 1]) {
    const x = face * 27;
    riser(s.ceramic, pane, a, r, x, [
      [16, 14, 48],
      [22, 15, 52],
      [41, 11, 54],
      [64, 8, 46],
    ]);
  }
  riser(s.ceramic, pane, a, r, 0, [
    [59, 65, 50],
    [62.5, 65, 51],
    [64, 55, 42],
  ]);
}

export function depot(s: Surfaces, a: number, r: number, y: number, kind: number) {
  const axis = radial(a, r, y);
  const sign = kind % 2 === 0 ? 1 : -1;
  riser(s.ceramic, chalk, a, r, 0, [
    [y - 3, 99, 123],
    [y + 3, 98, 123],
    [y + 9, 83, 114],
  ]);
  for (let j = -1; j <= 1; j++) {
    const x = 22 * j;
    riser(s.alloy, 0x4e585c, a, r, x, [
      [y + 8, 20, 79],
      [y + 14, 19, 78],
      [y + 16, 13, 76],
    ]);
    for (const side of [-1, 1])
      casing(s.paint, chalk, a, x + side * 7, y + 16, [
        [r - 39, 4, 4, 1],
        [r + 39, 4, 4, 1],
      ]);
    for (let i = 0; i < 5; i++)
      casing(s.paint, 0x989991, a, x, y + 16, [
        [r - 30 + 15 * i, 10, 3, 1],
        [r - 25 + 15 * i, 10, 3, 1],
      ]);
  }
  sweep(
    s.alloy,
    copper,
    [
      [34, y + 10],
      [40, y + 10],
      [40, y + 7],
    ],
    0,
    tau,
    18,
    { offset: axis.setY(0) },
  );
  if (sign > 0)
    riser(s.ceramic, alabaster, a, r, 0, [
      [y + 7, 82, 18, 42],
      [y + 15, 82, 18, 42],
      [y + 21, 81, 12, 42],
    ]);
}
