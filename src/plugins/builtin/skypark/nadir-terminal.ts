import { reveal, sideGalleries, bayStep } from './nadir-conservatory';
import { parapet, partition, seat, table } from './nadir-fittings';
import type { Frame } from './nadir-frame';

function vestibule(frame: Frame, b: number, centre: boolean) {
  const p = frame.paint;
  const alcove = { angle: b, arc: 0.0268, steps: 4 };
  frame.skin(
    p.warm,
    [
      [721.4, 792.5, 0.08],
      [721.4, 794, 0.38],
      [721.4, 799, 0.96],
      [721.4, 802.7, 0.28],
      [726, 803.74, 0.24],
    ],
    alcove,
  );
  frame.skin(
    p.glazing,
    [
      [730, 792.52],
      [730, 803.4],
    ],
    alcove,
  );
  for (let j = -3; j <= 3; j++) {
    const u = 2.93 * j;
    frame.box(p.iron, b, [730.23, 798, u], 0.27, 11.4, 0.49);
    frame.box(p.ivory, b, [722, 798, 2.48 * j], 0.73, 11.24, 1.6);
    if (j % 2 !== 0) frame.box(p.warm, b, [726.5, 802.5, u], 0.28, 0.38, 6);
    if (Math.abs(j) < 3) {
      frame.box(p.silver, b, [730.33, 795.19, u + 1.465], 0.14, 5.3, 0.23);
      frame.box(p.iron, b, [730.11, 797.57, u + 1.465], 2.87, 0.15, 0.26);
      frame.box(p.slate, b, [730.29, 792.71, u + 1.466], 2.91, 0.4, 0.16);
      for (const f of [-1, 1])
        frame.box(p.ivory, b, [730.49, 794.08, u + 1.465 + f * 0.23], 0.097, 1.36, 0.23);
    }
    if (j === 0 || Math.abs(j) === 3) continue;
    frame.box(p.slate, b, [726, 793.28, u], 1.63, 1.52, 2.14);
    frame.box(p.dark, b, [726.86, 794.3, u], 1.17, 1.1, 0.36);
  }
  frame.box(p.silver, b, [730.4, 797.21], 19.8, 0.35, 0.46);
  frame.box(p.iron, b, [730.3, 803.5], 19.9, 1.77, 1.42);
  frame.box(p.ivory, b, [733.18, 797.46], 19.86, 0.6, 5.62);
  frame.box(p.warm, b, [735.69, 797.1], 17.81, 0.17, 0.51);
  for (const s of [-1, 1]) {
    frame.strut(p.iron, b, [730, 801, s * 8.78], [735, 797.65, s * 8.78], 0.12);
    if (centre) {
      for (const x of [2.5, 5.2, 7.9]) {
        frame.strut(p.silver, b, [734, 792.5, x * s], [734, 793.72, x * s], 0.19);
        frame.strut(p.vermilion, b, [734, 793.31, x * s], [734, 793.53, x * s], 0.21);
      }
    }
  }
}

function shutter(frame: Frame, b: number, wide: boolean) {
  const p = frame.paint;
  const width = wide ? 17.84 : 14.16;
  frame.box(p.dark, b, [725, 799], 20, 13.4, 8);
  frame.box(p.iron, b, [729.5, 798.61], width, 11.8, 1.07);
  for (let i = 1; i <= 12; i++) {
    const y = 792.62 + i * 0.92;
    if (i === 4 || i === 9) frame.box(p.slate, b, [730.04, y], width, 0.18, 0.18);
    else
      frame.face(
        p.dark,
        b,
        [
          [730.043, y - 0.035, -width * 0.5],
          [730.043, y + 0.035, -width * 0.5],
          [730.043, y + 0.035, width * 0.5],
          [730.043, y - 0.035, width * 0.5],
        ],
        0.69,
      );
  }
  frame.box(p.slate, b, [730.4, 793.01], width, 0.85, 0.93);
  frame.box(p.iron, b, [730.87, 801.46], width, 1.31, 0.36);
  for (let j = -2; j <= 2; j++)
    frame.box(p.glass, b, [731.11, 801.5, j * width * 0.191], width * 0.162, 0.92, 0.14);
  for (const side of [-1, 1]) {
    frame.box(p.slate, b, [730.79, 798.61, (side * width) / 2], 1.08, 12.43, 2.69);
    frame.box(p.iron, b, [732.1, 798.61, (side * width) / 2], 0.32, 11.95, 0.52);
    const pos = side * (width * 0.5 + 0.12);
    frame.box(p.vermilion, b, [733, 794.71, pos], 1.25, 4.39, 2.4);
    for (let i = 0; i < 3; i++)
      frame.box(p.ivory, b, [734.2, 793.32 + i * 1.17, pos], 1.26, 0.39, 0.07);
    frame.box(p.signal, b, [732.32, 803.53, pos], 0.39, 0.5, 0.28);
  }
  frame.box(p.iron, b, [731, 805.13], 19.4, 1.59, 3.8);
  frame.box(p.warm, b, [732.4, 804.29], 8.6, 0.26, 0.83);
}

export function terminal(frame: Frame, a: number) {
  const p = frame.paint;
  for (let j = -6; j <= 6; j++) {
    const b = a + j * 0.029,
      off = Math.abs(j);
    if (off < 2 || off === 5) vestibule(frame, b, j === 0);
    else shutter(frame, b, off === 3 || off === 4);
    frame.box(p.iron, b, [727, 806.76], 21.31, 2.96, 12);
    frame.box(p.silver, b, [733, 806.17], 21.26, 0.32, 0.24);
  }
  for (let j = -7; j <= 6; j++) {
    const b = a + (j + 0.5) * 0.029;
    frame.loft(p.slate, b, [
      [728, 792.51, 2.3, 15],
      [728, 795.66, 2.2, 14],
      [727, 803.46, 1.64, 12],
      [730, 807.11, 2.1, 19],
      [731, 808.21, 2.31, 21],
    ]);
    frame.strut(p.silver, b, [735, 792.53], [732.9, 803.51], 0.3);
    frame.strut(p.silver, b, [732.9, 803.51], [740.1, 807.65], 0.31);
    frame.box(p.warm, b, [733.91, 800.82], 0.36, 2.5, 0.62);
  }
}

export function offices(frame: Frame, a: number) {
  const p = frame.paint;
  const wall = { angle: a, arc: 27 * bayStep, steps: 54 };
  const wings = sideGalleries(a, wall.arc / 2);
  for (const [r, y, top] of [
    [730, 822.2, 834.64],
    [726, 838.2, 847.67],
  ] as const) {
    const h = (top - y) / 2;
    for (const wing of wings) {
      frame.skin(
        p.glazing,
        [
          [r, y],
          [r + 4, top],
        ],
        wing,
      );
      frame.skin(
        p.iron,
        [
          [721, top, 0.33],
          [r + 4, top, 0.68],
          [r + 4.25, top + 0.16],
          [r + 4.25, top + 0.9],
        ],
        wing,
      );
      frame.skin(
        p.iron,
        [
          [721.8, y + h - 0.38, 0.19],
          [r + 2.24, y + h - 0.39, 0.74],
          [r + 2.45, y + h],
          [721.8, y + h, 0.37],
        ],
        wing,
      );
      frame.skin(
        p.ivory,
        [
          [r + 2.44, y + h - 0.23],
          [r + 2.48, y + h + 0.02],
        ],
        wing,
      );
    }
    for (const side of [-1, 1]) {
      for (let i = 6; i <= 13; i++) {
        const b = a + side * i * bayStep;
        const jamb = b - side * bayStep * 0.5;
        frame.strut(p.slate, jamb, [r, y], [r + 4, top], 0.28, 0.58);
        frame.strut(p.iron, b, [r, y], [r + 4, top], 0.12, 0.27);
        partition(frame, jamb, 721, r - 0.07, y, top, 0.18);
        for (let level = 0; level <= 1; level++) {
          const s = y + level * h;
          const code = i * 11 + level * 5 + side + r;
          const luminance = [0.17, 0.36, 0.07, 0.51, 0.23][code % 5]!;
          const lamp = code % 7 === 2 ? p.cool : p.warm;
          frame.skin(
            lamp,
            [
              [721.69, s, 0.039],
              [721.69, s + 1.96, luminance * 0.51],
              [721.69, s + h - 0.68, luminance],
              [r - 1.6, s + h - 0.56, 0.071],
            ],
            { angle: b, arc: 0.0138, steps: 2 },
          );
          const x = code % 2 === 0 ? 2.76 : -2.76;
          partition(frame, b, 721.594, 722.939, s, s + h, 1.51, x, p.iron);
          frame.face(p.dark, b, [
            [722.95, s, x - 0.59],
            [722.95, s + 2.44, x - 0.59],
            [722.95, s + 2.44, x + 0.59],
            [722.95, s, x + 0.59],
          ]);
          frame.face(lamp, b, [
            [722.969, s + 2.323, x - 0.31],
            [722.969, s + 2.376, x - 0.31],
            [722.969, s + 2.376, x + 0.31],
            [722.969, s + 2.323, x + 0.31],
          ]);
          frame.box(p.iron, b, [r - 1, s + 0.43, -x], 3.5, 0.86, 0.68);
          frame.box(p.ivory, b, [r - 1, s + 0.89, -x], 3.66, 0.06, 0.83);
          frame.box(lamp, b, [r - 1, s + h - 0.5, -x], 3.55, 0.14, 0.22);
        }
        if (y > 830) continue;
        seat(frame, b, [739.15, y], 3.3);
        table(frame, b, [740.12, y]);
      }
      const end = a + (side * wall.arc) / 2;
      frame.box(p.slate, end, [r - 3, y + h], 0.43, 2 * h, 14.31);
    }
  }
  for (const [r, y, rear] of [
    [746.2, 811.2, 721],
    [743.43, 822.2, 730],
    [734, 838.2, 726],
  ] as const) {
    for (const wing of y === 811.2 ? [wall] : wings) {
      parapet(frame, wing, r, y);
      for (const end of [-1, 1]) {
        const b = wing.angle + (end * wing.arc) / 2;
        const depth = r - rear + 0.18;
        frame.box(p.slate, b, [r - depth / 2, y + 0.56], 0.32, 1.12, depth);
        frame.box(p.ivory, b, [r - depth / 2, y + 1.14], 0.36, 0.08, depth + 0.08);
      }
    }
    for (let j = -27; j <= 27; j++) {
      const angle = j * bayStep * 0.5;
      if (y > 820 && Math.abs(angle) <= reveal) continue;
      frame.box(p.iron, a + angle, [r, y + 0.56], 0.11, 1.12, 0.14);
    }
  }
}
