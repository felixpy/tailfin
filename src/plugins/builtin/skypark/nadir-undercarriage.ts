import { polar, turn, type Frame } from './nadir-frame';
import { at } from './nadir-apron-layout';

export type Ring = readonly [u: number, halfWidth: number, halfHeight: number, y: number];

export const hull: readonly Ring[] = [
  [-30, 0.08, 0.11, 2.29],
  [-29, 0.81, 0.78, 2.21],
  [-23, 1.98, 1.66, 1.48],
  [-18, 2.78, 2.51, 0.76],
  [-13, 3.31, 3.33, 0.15],
  [-8, 3.43, 3.57, 0],
  [12, 3.43, 3.57, 0],
  [17, 3.39, 3.54, -0.02],
  [21, 3.25, 3.37, -0.14],
  [24, 2.92, 2.88, -0.42],
  [27, 2.25, 2.05, -0.84],
  [29, 1.31, 1.2, -1.07],
  [30, 0.46, 0.43, -1.18],
  [30.12, 0.012, 0.012, -1.18],
];

function section(u: number) {
  const i = hull.findIndex(([x]) => x >= u);
  const [x0, w0, h0, y0] = hull[i - 1]!;
  const [x1, w1, h1, y1] = hull[i]!;
  const t = (u - x0) / (x1 - x0);
  return [w0 + (w1 - w0) * t, h0 + (h1 - h0) * t, y0 + (y1 - y0) * t] as const;
}

export function windows(frame: Frame, a: number, sign: number) {
  const p = frame.paint;
  const wrap = (u: number, angle: number, raise: number) => {
    const [w, h, y] = section(u);
    return polar(a, at(u, y + (h + raise) * Math.sin(angle), sign * (w + raise) * Math.cos(angle)));
  };
  const screen = [
    [20.54, 0.115, 20.71, 0.43],
    [21.96, 0.129, 21.84, 0.508],
    [23.5, 0.21, 23.04, 0.65],
    [24.63, 0.31, 23.77, 0.751],
    [26.35, 0.72, 24.98, 1.09],
    [27.74, 1.545, 25.36, 1.548],
  ] as const;
  for (let j = 1; j < screen.length; j++) {
    const left = screen[j - 1]!,
      right = screen[j]!;
    for (const border of [true, false]) {
      const along = border ? 0.018 : 0.061;
      const rise = border ? 0.036 : 0.062;
      const rows = Array.from({ length: 6 }, (_, i) => {
        const v = 1 - along - ((1 - 2 * along) * i) / 5;
        return Array.from({ length: 7 }, (__, k) => {
          const t = along + ((1 - 2 * along) * k) / 6;
          const u =
            (left[0] * (1 - t) + right[0] * t) * (1 - v) + (left[2] * (1 - t) + right[2] * t) * v;
          const phi =
            (left[1] * (1 - t) + right[1] * t) * (1 - v) + (left[3] * (1 - t) + right[3] * t) * v;
          return wrap(u, phi, rise);
        });
      });
      frame.ribbon(border ? p.iron : p.glass, sign > 0 ? rows : rows.toReversed());
    }
  }

  function patch(u: number, y: number, w: number, h: number, d: number, skin: typeof p.iron) {
    const cuts = [-1, -0.9, -0.6, 0.6, 0.9, 1];
    const rows = cuts.map((s) => {
      const f = Math.abs(s) === 1 ? 0.61 : Math.abs(s) === 0.9 ? 0.895 : 1;
      const x = u + s * w;
      const [, v, z] = section(x);
      const slices = h < 0.5 ? [-1, 0, 1] : [-1, -0.61, 0, 0.61, 1];
      return slices.map((k) => wrap(x, Math.asin((y + sign * k * h * f - z) / v), d));
    });
    frame.ribbon(skin, rows);
  }

  for (let j = -11; j <= 16; j++) {
    if (j === 9 || j === 10 || j === -8 || j === -9) continue;
    patch(j, 0.78, 0.31, 0.417, 0.036, p.silver);
    patch(j, 0.78, 0.242, 0.341, 0.061, p.glass);
  }
  for (const u of [-8.5, 9.5, 18.37]) {
    patch(u, 0.429, 0.861, 1.45, 0.085, p.iron);
    patch(u, 0.429, 0.78, 1.37, 0.116, p.white);
    patch(u, 0.863, 0.252, 0.341, 0.141, p.glass);
    patch(u + 0.31, 0.37, 0.171, 0.05, 0.152, p.iron);
    patch(u, -0.58, 0.71, 0.16, 0.148, p.vermilion);
  }
}

export function carriage(frame: Frame, a: number) {
  const p = frame.paint;
  function wheel(u: number, y: number, x: number, r: number) {
    const axle = (s: number, w: number) =>
      Array.from({ length: 21 }, (_, i) => {
        const t = (i * turn) / 20;
        return polar(a, at(u + w * r * Math.cos(t), y - w * r * Math.sin(t), x + s * r));
      });
    frame.ribbon(p.dark, [
      axle(-0.287, 0.434),
      axle(-0.324, 0.638),
      axle(-0.29, 0.86),
      axle(-0.193, 1),
      axle(0.193, 1),
      axle(0.29, 0.86),
      axle(0.324, 0.638),
      axle(0.287, 0.434),
    ]);
    frame.strut(p.iron, a, at(u, y, x - 0.356 * r), at(u, y, x + 0.356 * r), 0.44 * r);
    for (const side of [-1, 1]) {
      const ring = [axle(side * 0.26, 0.489), axle(side * 0.346, 0.521), axle(side * 0.365, 0.412)];
      frame.ribbon(p.silver, side > 0 ? ring : ring.toReversed());
      frame.strut(
        p.slate,
        a,
        at(u, y, x + side * 0.35 * r),
        at(u, y, x + side * 0.389 * r),
        0.22 * r,
      );
    }
  }
  for (const s of [-1, 1]) {
    frame.strut(p.iron, a, at(-1.89, -0.8, 5 * s), at(-2.85, -4.65, 5 * s), 0.376);
    frame.strut(p.silver, a, at(-2.79, -4.37, 5 * s), at(-2.91, -5.73, 5 * s), 0.261);
    frame.strut(p.slate, a, at(-0.2, -2.47, 2.21 * s), at(-2.83, -4.19, 5 * s), 0.15);
    frame.strut(p.iron, a, at(-3.8, -5.73, 5 * s), at(-2.02, -5.73, 5 * s), 0.199);
    for (const u of [-3.93, -1.89]) {
      frame.strut(p.iron, a, at(u, -5.73, 4.49 * s), at(u, -5.73, 5.51 * s), 0.182);
      for (const x of [4.58, 5.42]) wheel(u, -5.73, x * s, 0.95);
    }
    wheel(19.18, -5.97, 0.37 * s, 0.71);
    frame.strut(p.iron, a, at(17.1, -3, 1.14 * s), at(19.11, -4.92), 0.117);
  }
  frame.strut(p.iron, a, at(19, -3), at(19.13, -4.91), 0.285);
  frame.strut(p.silver, a, at(19.09, -4.74), at(19.18, -5.97), 0.194);
  frame.strut(p.iron, a, at(19.18, -5.97, -0.43), at(19.18, -5.97, 0.43), 0.147);
}
