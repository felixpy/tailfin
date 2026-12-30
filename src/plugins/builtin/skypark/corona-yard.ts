import { casing, radial } from './corona-geometry';
import { riser, strut } from './corona-gantry';
import type { Surfaces } from './corona-finishes';
const steel = 0x767b7d;
const zinc = 0x4b5052;
const limestone = 0xe2daca;

export function viaduct(s: Surfaces, a: number, r: number) {
  const top = (sign: number, h: number, dr: number) => radial(a, r + dr, h, sign * 17);
  for (const sign of [-1, 1]) {
    strut(s.alloy, zinc, top(sign, 72, -49), top(sign, 72, 49), 2.8, 3.7);
    strut(s.alloy, steel, top(sign, 63, -49), top(sign, 63, 49), 3.2, 3);
    for (let j = -4; j < 4; j++)
      strut(
        s.alloy,
        limestone,
        top(sign, j % 2 ? 63 : 72, 12 * j),
        top(sign, j % 2 ? 72 : 63, 12 * j + 12),
        1.6,
        1.5,
      );
    for (let j = -4; j <= 4; j++) {
      const joint = r + 12 * j;
      const foot = j % 2 !== 0;
      riser(
        s.paint,
        0x9a968d,
        a,
        joint,
        sign * 17,
        foot
          ? [
              [64.29, 3.1, 5.95],
              [65.14, 2.54, 7.8],
            ]
          : [
              [69.55, 2.54, 8.98],
              [70.34, 2.75, 6.8],
            ],
      );
    }
    for (let j = -7; j <= 7; j++) {
      const pane = (d: number, y: number) => radial(a, r + j * 6 + d, y, sign * 15.53);
      const seam = [pane(-0.075, 64.4), pane(0.075, 64.4), pane(0.075, 70.28), pane(-0.075, 70.28)];
      s.alloy.face(0x998f7f, sign > 0 ? seam : seam.toReversed());
    }
  }
  casing(s.glass, 0x234453, a, 0, 68, [
    [r - 49, 31, 11, 2],
    [r + 49, 31, 11, 2],
  ]);
  casing(s.ceramic, limestone, a, 0, 75, [
    [r - 50, 38, 5, 0.9],
    [r + 50, 38, 5, 0.9],
  ]);
  casing(s.alloy, steel, a, 0, 77.8, [
    [r - 48, 19, 2, 0.6],
    [r + 48, 19, 2, 0.6],
  ]);
  for (const side of [-1, 1])
    riser(s.alloy, zinc, a, r + side * 37, 0, [
      [30, 27, 14],
      [59, 28, 14],
      [64, 43, 22],
    ]);
}
