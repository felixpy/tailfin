import { polar, type Frame } from './nadir-frame';
import { decks } from './nadir-collar';
import type { Layout } from './spec';

function servicePier(frame: Frame, a: number, r: number, y: number, side: number) {
  const p = frame.paint;
  const x = side * 5.98;
  frame.loft(
    p.iron,
    a,
    [
      [r - 1.42, y - 2.32, 2.77, 2.16],
      [r - 0.94, y - 1.36, 2.96, 2.12],
      [r - 0.94, y + 5.91, 2.96, 2.12],
      [r - 1.37, y + 6.81, 2.72, 2.04],
    ],
    x,
  );
  frame.loft(
    p.ivory,
    a,
    [
      [r - 0.25, y - 1.62, 2.36, 0.59],
      [r - 0.25, y - 1.33, 2.66, 1.06],
      [r - 0.25, y + 5.83, 2.66, 1.06],
      [r - 0.51, y + 6.24, 2.45, 0.68],
    ],
    x,
  );
  frame.loft(
    p.vermilion,
    a,
    [
      [r - 0.24, y + 3.68, 2.72, 1.14],
      [r - 0.24, y + 4.01, 2.72, 1.14],
    ],
    x,
  );
  frame.box(p.iron, a, [r + 0.29, y + 2.24, x], 1.62, 2.02, 0.168);
  frame.box(p.dark, a, [r + 0.39, y + 2.24, x], 1.49, 1.89, 0.049);
  frame.box(p.silver, a, [r + 0.43, y + 3.1, x], 1.57, 0.11, 0.24);
  frame.box(p.warm, a, [r + 0.43, y + 2.97, x], 1.03, 0.116, 0.094);
  for (let j = 0; j < 6; j++)
    frame.box(p.slate, a, [r + 0.448, y + 1.53 + j * 0.205, x], 1.26, 0.082, 0.186, 0.27);
  frame.strut(
    p.silver,
    a,
    [r - 0.26, y - 1.81, 7.31 * side],
    [r - 0.26, y + 6.21, 7.31 * side],
    0.11,
  );
  for (const rise of [-1.41, 1.16, 3.54, 5.93]) {
    frame.box(p.iron, a, [r - 0.26, y + rise, 7.28 * side], 0.38, 0.121, 0.35);
    frame.strut(p.silver, a, [r + 0.071, y + rise, x], [r + 0.313, y + rise, x], 0.085);
  }
}

function exit(frame: Frame, a: number, r: number, y: number) {
  const p = frame.paint;
  frame.loft(p.iron, a, [
    [r - 3.37, y - 2.89, 14.37, 5.1],
    [r - 3.15, y - 2.61, 15.66, 6.01],
    [r - 3.15, y + 5.68, 15.66, 6.01],
    [r - 3.58, y + 6.68, 14.49, 5.81],
  ]);
  function bezel(depth: number, w: number, base: number, top: number, cut: number) {
    return [
      [-w + cut, base],
      [w - cut, base],
      [w, base + cut],
      [w, top - cut],
      [w - cut, top],
      [-w + cut, top],
      [-w, top - cut],
      [-w, base + cut],
      [-w + cut, base],
    ].map(([x, h]) => polar(a, [r + depth, y + h!, x!]));
  }
  frame.ribbon(
    p.slate,
    [
      bezel(-0.44, 4.82, -0.53, 4.94, 0.64),
      bezel(0.017, 4.54, -0.39, 4.76, 0.58),
      bezel(0.11, 4.46, -0.33, 4.66, 0.56),
      bezel(0.11, 4.15, -0.021, 4.32, 0.42),
      bezel(-0.13, 4.09, 0, 4.24, 0.4),
    ],
    [0.42, 0.91, 1, 0.88, 0.31],
  );
  frame.box(p.dark, a, [r - 0.158, y + 2.1], 8.27, 4.41, 0.138);
  frame.ribbon(
    p.iron,
    [
      bezel(-0.11, 2.41, -0.12, 3.36, 0.34),
      bezel(0.004, 2.14, -0.08, 3.17, 0.24),
      bezel(0.039, 1.46, -0.04, 2.77, 0.17),
      bezel(0.161, 1.39, -0.04, 2.72, 0.154),
      bezel(0.161, 1.31, 0.029, 2.64, 0.12),
      bezel(0.063, 1.26, 0.03, 2.55, 0.12),
    ],
    [0.37, 0.79, 0.76, 1, 0.92, 0.39],
  );
  frame.box(p.silver, a, [r + 0.19, y + 2.71], 2.84, 0.106, 0.26);
  frame.box(p.warm, a, [r + 0.178, y + 2.614], 2.39, 0.064, 0.117);
  frame.box(p.dark, a, [r + 0.04, y + 1.29], 2.62, 2.64, 0.098);
  frame.box(p.silver, a, [r + 0.097, y - 0.039], 3.04, 0.11, 0.403);
  frame.box(p.silver, a, [r - 0.008, y + 3.67], 5.86, 0.05, 0.19);
  for (const side of [-1, 1]) {
    const x = side * 0.614;
    frame.box(p.iron, a, [r + 0.095, y + 1.274, x], 1.205, 2.478, 0.081);
    frame.box(p.silver, a, [r + 0.127, y + 0.22, x], 1.083, 0.298, 0.043);
    frame.box(p.dark, a, [r + 0.141, y + 1.47, x], 1.023, 1.573, 0.057);
    frame.box(p.glass, a, [r + 0.172, y + 1.47, x], 0.926, 1.473, 0.036);
    frame.box(p.vermilion, a, [r + 0.195, y + 0.948, x], 0.93, 0.073, 0.012);
    frame.strut(
      p.silver,
      a,
      [r + 0.259, y + 0.917, 0.199 * side],
      [r + 0.259, y + 1.63, 0.199 * side],
      0.027,
    );
    for (const rise of [0.94, 1.61])
      frame.strut(
        p.iron,
        a,
        [r + 0.162, y + rise, 0.199 * side],
        [r + 0.26, y + rise, 0.199 * side],
        0.024,
      );
    frame.box(p.silver, a, [r + 0.139, y + 1.35, 1.417 * side], 0.065, 2.32, 0.127);
    frame.box(p.warm, a, [r + 0.201, y + 1.34, 1.417 * side], 0.036, 1.87, 0.035);
    frame.box(p.iron, a, [r - 0.03, y + 2.59, 3.18 * side], 1.478, 1.65, 0.136);
    frame.box(p.glass, a, [r + 0.039, y + 2.59, 3.18 * side], 1.336, 1.52, 0.06);
    for (let j = 0; j < 7; j++)
      frame.box(p.iron, a, [r + 0.024, y + 0.35 + j * 0.181, 3.18 * side], 1.53, 0.098, 0.26, 0.35);
    servicePier(frame, a, r, y, side);
  }
}

export function needle(frame: Frame, layout: Layout) {
  const p = frame.paint;
  decks(frame);
  for (const {
    origin: [x, y, z],
    yawRad,
  } of layout.exits)
    exit(frame, -yawRad, Math.hypot(x, z), y);
  frame.skin(
    p.iron,
    [
      [59, 4],
      [63, 54],
    ],
    { steps: 88, tiles: 12 },
  );
}
