import { polar, type Frame, turn } from './nadir-frame';
import { galleryWindows } from './nadir-windows';

export function beacon(frame: Frame, angle: number, r: number, y: number, size: number) {
  const p = frame.paint;
  frame.strut(p.iron, angle, [r - 0.2, y], [r + 0.14, y], size * 1.68);
  frame.strut(p.silver, angle, [r + 0.12, y], [r + 0.23, y], size * 1.34);
  frame.strut(p.dark, angle, [r + 0.22, y], [r + 0.35, y], size * 1.12);
  frame.beacon(angle, [r + 0.31, y], size);
  frame.box(p.iron, angle, [r + 0.33, y + size * 1.44], size * 2.7, 0.13, 0.86);
}

function gallery(frame: Frame, r: number, low: number, high: number, bays: number, levels: number) {
  const p = frame.paint;
  const h = high - low;
  const mid = low + h / 2;
  const span = turn / bays;
  galleryWindows(frame, r, low, high, bays, levels);
  for (let k = 1; k < levels; k++) {
    const y = low + (k * h) / levels;
    frame.skin(
      p.iron,
      [
        [r - 0.6, y - 0.61, 0.32],
        [r + 0.8, y - 0.32, 0.54],
        [r + 1.17, y - 0.17, 0.81],
        [r + 1.17, y + 0.17, 1],
        [r - 0.6, y + 0.28, 0.61],
      ],
      { steps: bays * 4 },
    );
    frame.skin(
      p.silver,
      [
        [r + 1.18, y + 0.02],
        [r + 1.24, y + 0.05],
        [r + 1.23, y + 0.17],
        [r + 0.8, y + 0.2],
      ],
      { steps: bays * 4 },
    );
  }
  for (let i = 0; i < bays; i++) {
    const a = (i + 0.5) * span;
    frame.box(p.iron, a, [r - 0.11, mid], 0.82, h, 2.55);
    frame.box(p.silver, a, [r + 1.2, mid], 0.47, h, 0.26);
    if (i % 6 !== 0) continue;
    frame.loft(p.slate, a, [
      [r + 0.78, low, 4.45, 3.26],
      [r + 0.49, low + 4.1, 3.38, 2.85],
      [r + 0.49, high - 4.1, 3.38, 2.85],
      [r + 0.78, high, 4.45, 3.26],
    ]);
    frame.box(p.dark, a, [r + 1.91, mid], 1.72, h - 6.9, 0.2);
    for (const sign of [-1, 1]) {
      const x = sign * 0.43;
      frame.strut(p.silver, a, [r + 2.12, low + 2.4, x], [r + 2.12, high - 2.4, x], 0.19);
      frame.box(p.ivory, a, [r + 1.9, mid, sign * 1.12], 0.34, h - 7.55, 0.32);
    }
    for (let k = 0; k <= levels; k++) {
      const y = low + 0.72 + (k * (h - 1.44)) / levels;
      frame.box(p.iron, a, [r + 2.25, y], 3.44, 0.94, 0.71);
      frame.box(p.silver, a, [r + 2.61, y], 2.84, 0.24, 0.12);
    }
  }
}

function locks(frame: Frame, r: number, y: number, exitAngle: number, count: number) {
  const p = frame.paint;
  frame.band(p.dark, r - 2.04, y, 10.5, 12, count * 8);
  for (const side of [-1, 1]) {
    frame.band(p.iron, r - 1.32, y + side * 4.69, 0.95, 5.2, count * 8);
    frame.band(p.silver, r - 1.26, y + side * 4.54, 0.23, 0.35, count * 8);
  }
  const spacing = turn / count;
  for (let i = 1; i < count; i++) {
    const angle = exitAngle + i * spacing;
    const housing = i % 4 === 2;
    frame.skin(
      i % 3 === 0 ? p.white : p.slate,
      [
        [r - 2.45, y - 3.8, 0.28],
        [r - 1.83, y - 3.72, 0.64],
        [r - 1.13, y - 3.05, 0.86],
        [r - 1.13, y + 3.1],
        [r - 1.44, y + 3.49, 0.9],
        [r - 2.45, y + 3.8, 0.58],
      ],
      { angle, arc: spacing - 0.26 / r, steps: 6, tiles: 0.5, courses: 0.32 },
    );
    for (const side of [-1, 1]) {
      const b = angle + side * spacing * 0.425;
      for (const z of [-2.41, 2.41]) {
        frame.box(p.iron, b, [r - 1.12, y + z], 0.52, 0.82, 0.12);
        frame.box(p.silver, b, [r - 1.03, y + z], 0.19, 0.45, 0.07);
      }
    }
    if (housing) {
      frame.loft(p.iron, angle, [
        [r - 1.19, y - 2.29, 4.8, 0.7],
        [r - 0.92, y - 1.74, 4.5, 1.38],
        [r - 0.92, y + 1.74, 4.5, 1.38],
        [r - 1.19, y + 2.29, 4.8, 0.7],
      ]);
      frame.box(p.dark, angle, [r - 0.21, y], 2.87, 2.36, 0.13);
      beacon(frame, angle, r - 0.14, y, 0.43);
    } else if (i % 3 === 0) {
      frame.box(p.iron, angle, [r - 1.12, y], 6.25, 2.75, 0.4);
      frame.box(p.dark, angle, [r - 0.91, y], 5.92, 2.52, 0.08);
      for (let j = -2; j <= 2; j++)
        frame.box(p.iron, angle, [r - 0.83, y + j * 0.46], 5.84, 0.13, 0.41, 0.46);
    } else {
      frame.box(p.iron, angle, [r - 1.17, y + 1.45], 3.32, 0.73, 0.55);
      frame.box(p.warm, angle, [r - 0.88, y + 1.46], 2.19, 0.19, 0.14);
    }
  }
}

function latch(frame: Frame, a: number, r: number, y: number, slope: number) {
  const p = frame.paint;
  const corners = [
    [-0.58, -1],
    [0.58, -1],
    [1, -0.64],
    [1, 0.64],
    [0.58, 1],
    [-0.58, 1],
    [-1, 0.64],
    [-1, -0.64],
  ] as const;
  const plate = (d: number, w: number, h: number) =>
    corners.map(([u, v]) => [r + d + slope * h * v, y + h * v, w * u] as const);
  const edge = plate(-0.029, 0.263, 0.361);
  const face = plate(0.076, 0.223, 0.292);
  frame.ribbon(
    p.silver,
    [edge, face].map((row) => [...row, row[0]!].map((s) => polar(a, s))),
    [0.43, 0.98],
  );
  frame.face(p.iron, a, face.toReversed(), 0.69);
  frame.face(p.silver, a, [
    [r + 0.09 - slope * 0.183, y - 0.183, -0.068],
    [r + 0.09 + slope * 0.183, y + 0.183, -0.068],
    [r + 0.09 + slope * 0.183, y + 0.183, 0.068],
    [r + 0.09 - slope * 0.183, y - 0.183, 0.068],
  ]);
}

function shoulder(frame: Frame) {
  const p = frame.paint;
  frame.skin(
    p.dark,
    [
      [61, 126],
      [70, 129],
      [72, 141],
      [79.6, 154],
      [82, 157],
    ],
    { steps: 64 },
  );
  frame.band(p.iron, 69.6, 126.4, 0.87, 12, 192);
  frame.band(p.silver, 69.71, 126.73, 0.18, 0.44, 192);
  frame.band(p.iron, 72.4, 129.8, 1.5, 8, 192);
  frame.band(p.silver, 72.49, 129.39, 0.29, 0.51, 192);
  frame.band(p.iron, 84.1, 155.92, 2.3, 9, 192);
  frame.band(p.silver, 84.21, 156.61, 0.24, 0.41, 192);

  const spacing = turn / 32;
  for (let i = 0; i < 32; i++) {
    const a = i * spacing;
    const strake = i % 4 === 2;
    const profile = { angle: a, arc: spacing - 0.0045, steps: 6, tiles: 0.5, courses: 0.79 };
    frame.skin(
      strake ? p.slate : p.white,
      [
        [70.6, 131.4, 0.35],
        [72.6, 131.62, 0.69],
        [73.5, 132.25, 0.96],
        [73.8, 136.5],
        [74.7, 140.78],
        [76.7, 145.38],
        [80.6, 150.42],
        [82.14, 152.86, 0.85],
        [82.18, 153.34, 0.71],
        [79.05, 153.4, 0.38],
      ],
      profile,
    );
    frame.box(p.iron, a, [69.4, 128.19], 3.04, 2.88, 2.74);
    frame.box(p.silver, a, [70.8, 128.19], 1.94, 2.33, 0.37);
    frame.box(p.iron, a, [81.21, 154.15], 6.28, 2.62, 1.78);
    for (const side of [-1, 1]) {
      latch(frame, a + side * 0.073, 73.773, 136.12, 0.3 / 4.25);
      latch(frame, a + side * 0.072, 81.44, 151.75, 1.54 / 2.44);
    }
    if (!strake) continue;
    frame.skin(
      p.iron,
      [
        [73.9, 132.52],
        [74.3, 136.63],
        [75.29, 141.16],
        [77.4, 145.77],
        [81.47, 150.98],
        [82.39, 152.51],
      ],
      { ...profile, arc: 0.094 },
    );
    for (let k = 0; k < 7; k++) {
      const b = 138.9 + k * 0.8;
      frame.box(p.dark, a, [74.92 + k * 0.307, b], 5.6, 0.54, 1.09, -0.41);
      frame.box(p.silver, a, [75.39 + k * 0.307, b - 0.11], 5.54, 0.11, 0.41, -0.41);
    }
    frame.box(p.vermilion, a, [74.38, 134.97], 5.64, 0.62, 0.51);
  }
}

export function decks(frame: Frame) {
  const p = frame.paint;
  frame.skin(
    p.dark,
    [
      [59, 43],
      [65, 52],
      [68, 65],
      [58, 75],
      [58, 126],
      [70, 131],
      [77.5, 157],
      [77.5, 194],
      [88, 197],
      [89, 213],
      [89, 235],
      [86, 247],
    ],
    { steps: 64 },
  );
  frame.skin(
    p.slate,
    [
      [61.5, 45, 0.5],
      [64.5, 48],
      [68.9, 54],
      [70, 63],
      [69, 65, 0.64],
    ],
    { steps: 192, tiles: 14, courses: 0.8 },
  );
  locks(frame, 72, 70, -turn / 4, 24);
  frame.band(p.slate, 68, 75.57, 1.01, 11, 192);
  gallery(frame, 62.5, 76, 126, 24, 4);
  shoulder(frame);
  gallery(frame, 82, 157, 194, 30, 3);
  frame.band(p.slate, 88.2, 194.11, 1.27, 12, 192);
  locks(frame, 94, 200, turn / 4, 32);
  frame.skin(
    p.white,
    [
      [89, 205, 0.41],
      [91, 206, 0.8],
      [92.3, 209],
      [93, 230],
      [91.5, 240],
      [87, 246, 0.61],
    ],
    { tiles: 20, courses: 1.6, steps: 192 },
  );
  frame.band(p.iron, 92, 240, 1.34, 6, 192);
  frame.band(p.silver, 92.21, 240.31, 0.31, 0.64, 192);
  for (let i = 0; i < 16; i++) {
    const a = ((i + 1 / 3) * turn) / 16;
    if (i % 2) {
      frame.loft(p.iron, a, [
        [92, 209, 3.8, 1.6],
        [92.7, 215, 4.3, 2.8],
        [92.7, 231, 4.3, 2.8],
        [89.8, 242, 6.5, 5.2],
        [88.5, 250, 7, 5.4],
      ]);
      frame.box(p.dark, a, [94.12, 226], 3.32, 8.62, 0.13);
      for (let j = 0; j < 6; j++)
        frame.box(p.iron, a, [94.32, 222.7 + j * 1.3], 3.24, 0.78, 0.76, 0.49);
      continue;
    }
    frame.loft(p.slate, a, [
      [90, 205.4, 8.5, 1.1],
      [92, 211, 12, 5.6],
      [92, 231, 14.4, 5.6],
      [90.2, 241.8, 17, 8.1],
      [89.3, 247.8, 19, 7.6],
    ]);
    for (const side of [-1, 1]) {
      frame.strut(p.iron, a, [94.74, 211, side * 3.9], [94.74, 231, side * 4.9], 0.57, 0.85);
      frame.strut(p.iron, a, [94.74, 231, side * 4.9], [94.14, 243, side * 5.75], 0.57, 0.85);
    }
    frame.box(p.dark, a, [94.83, 214.4], 2.23, 2.94, 0.13);
    frame.box(p.iron, a, [94.93, 214.4], 1.94, 2.69, 0.13);
    frame.box(p.silver, a, [95.03, 214.24, 0.66], 0.14, 0.46, 0.12);
    frame.box(p.iron, a, [95, 216.11], 2.58, 0.36, 0.66);
    frame.box(p.warm, a, [95.1, 215.91], 1.22, 0.055, 0.27);
  }
}
