import { conservatory, sideGalleries } from './nadir-conservatory';
import type { Frame } from './nadir-frame';
import { hardstand } from './nadir-hardstand';
import { hoist } from './nadir-boom';
import { tractor } from './nadir-tractor';
import { tender } from './nadir-tender';
import { offices, terminal } from './nadir-terminal';
import { partition } from './nadir-fittings';
import { residence } from './nadir-residences';

function concourse(frame: Frame, a: number) {
  const p = frame.paint;
  const hall = { angle: a, arc: 0.435, steps: 48 };
  frame.skin(
    p.iron,
    [
      [719, 788, 0.22],
      [719, 860, 0.48],
    ],
    { ...hall, tiles: 6, courses: 1.5 },
  );
  frame.skin(
    p.cabin,
    [
      [721, 792, 0.47],
      [721, 815, 0.81],
      [721, 841, 0.53],
      [721, 854, 0.24],
    ],
    { ...hall, tiles: 2, courses: 1 },
  );
  terminal(frame, a);
  for (const [y, r] of [
    [810, 748],
    [821, 745],
    [837, 736],
    [850, 732],
  ] as const) {
    for (const ledge of y === 837 ? sideGalleries(a, hall.arc / 2) : [hall]) {
      frame.skin(
        p.slate,
        [
          [720, y - 2.4, 0.33],
          [r - 2, y - 1.8, 0.58],
          [r, y - 1],
          [r, y + 1.2],
          [720, y + 1.2, 0.47],
        ],
        ledge,
      );
      frame.skin(
        p.silver,
        [
          [r, y + 0.7],
          [r + 0.3, y + 0.88],
          [r + 0.13, y + 1.14],
          [r - 0.14, y + 1.18],
        ],
        ledge,
      );
    }
    for (let j = -4; j <= 4; j++) {
      if (y === 837 && Math.abs(j) < 3) continue;
      frame.skin(
        p.warm,
        [
          [r - 4, y - 1.86],
          [r - 2, y - 1.87],
        ],
        { angle: a + j * 0.041, arc: 0.029, steps: 3 },
      );
    }
  }
  for (let i = 0; i < 24; i++) {
    const b = a + (i - 11.5) * 0.016;
    residence(frame, b, 739.2, 0.016, 811.2, 2, i);
    if (i % 3 === 1) {
      frame.skin(
        p.warm,
        [
          [739.94, 818.36, 0.16],
          [740.38, 818.46, 1.77],
          [740.49, 818.61, 1.17],
        ],
        { angle: b, arc: 0.013, steps: 3 },
      );
      frame.box(p.iron, b, [739.65, 818.81], 10.65, 0.48, 1.88);
    }
  }
  partition(frame, a + 0.192, 731.58, 739.38, 811.2, 818.8, 0.23);
  offices(frame, a);
  conservatory(frame, a);
}

export function apron(frame: Frame, a: number) {
  const p = frame.paint;
  hardstand(frame, a);
  for (const side of [-1, 1]) {
    hoist(frame, a, side, side < 0 ? 840 : 806);
    for (const x of [41, 60, 123, 141]) {
      const d = side * x;
      const run = x > 90 ? 808 : 820;
      frame.box(p.iron, a, [run, 792.6, d], 1.82, 0.34, 152);
      frame.box(p.silver, a, [run, 792.82, d], 0.66, 0.16, 152);
      frame.box(p.slate, a, [run, 854, d], 4.2, 4.6, 152);
      for (let i = 0; i < 6; i++) {
        const r = run - 64 + i * 26;
        frame.box(i === 5 ? p.cool : p.warm, a, [r, 851.49, d], 1.5, 0.49, 14);
        frame.box(p.warm, a, [r, 792.65, d - side * 1.57], 0.48, 0.34, 2.2);
      }
    }
    for (let j = 0; j < 7; j++) {
      frame.box(p.ivory, a, [761 + 21 * j, 792.56, side * 3], 0.54, 0.12, 11.8);
      frame.box(p.vermilion, a, [761 + 21 * j, 792.56, side * 63], 1.31, 0.13, 14);
    }
  }
  concourse(frame, a);
  tractor(frame, a, -151, 862);
  tractor(frame, a, 131, 854);
  tender(frame, a);
}
