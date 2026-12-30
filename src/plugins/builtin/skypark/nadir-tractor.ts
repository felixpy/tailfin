import { seat } from './nadir-fittings';
import type { Material } from 'three/webgpu';
import { polar, turn, type Frame } from './nadir-frame';

export function tractor(frame: Frame, a: number, x: number, r: number) {
  const p = frame.paint;
  const coat = p.ochre;
  const y = 792.52;
  const part = (
    skin: Material,
    u: number,
    h: number,
    z: number,
    w: number,
    t: number,
    d: number,
  ) => {
    frame.box(skin, a, [r + z, y + h, x + u], w, t, d);
  };
  frame.loft(
    p.iron,
    a,
    [
      [r, y + 0.36, 4.1, 11.45],
      [r, y + 0.54, 4.52, 12.26],
      [r, y + 1.86, 4.52, 12.26],
    ],
    x,
  );
  frame.loft(
    coat,
    a,
    [
      [r, y + 1.82, 5.17, 12.81],
      [r, y + 2.16, 5.18, 12.81],
      [r, y + 2.34, 4.96, 12.65],
    ],
    x,
  );
  for (const s of [-1, 1]) {
    for (const d of [-3.78, -1.82, 3.59]) {
      const axle = (along: number, radius: number) =>
        Array.from({ length: 17 }, (_v, i) => {
          const t = (i * turn) / 16;
          return polar(a, [
            r + d + radius * Math.cos(t),
            y + 0.92 - radius * Math.sin(t),
            x + s * along,
          ]);
        });
      const tyre = [
        axle(2.107, 0.92),
        axle(2.461, 0.92),
        axle(2.584, 0.843),
        axle(2.637, 0.709),
        axle(2.612, 0.532),
      ];
      frame.ribbon(p.dark, s > 0 ? tyre : tyre.toReversed());
      const rim = [axle(2.616, 0.586), axle(2.686, 0.493)];
      frame.ribbon(p.silver, s > 0 ? rim : rim.toReversed());
      frame.strut(
        p.slate,
        a,
        [r + d, y + 0.92, x + 2.565 * s],
        [r + d, y + 0.92, x + 2.68 * s],
        0.498,
      );
      frame.strut(
        p.iron,
        a,
        [r + d, y + 0.92, x + 2.68 * s],
        [r + d, y + 0.92, x + 2.72 * s],
        0.26,
      );
    }
    part(p.ivory, s * 2.592, 2.067, 0, 0.029, 0.103, 7.928);
    part(p.iron, s * 2.286, 1.114, 0.808, 0.092, 1.279, 2.11);
    for (let i = 0; i < 3; i++)
      part(p.slate, s * 2.369, 0.594 + 0.41 * i, 0.808, 0.248, 0.071, 1.83);
    part(p.iron, s * 1.57, 3.361, 5.302, 0.136, 0.136, 0.124);
    part(p.silver, s * 2.171, 2.741, 2.544, 0.168, 0.114, 0.62);
    frame.strut(
      p.iron,
      a,
      [r + 2.29, y + 3.325, x + s * 2.348],
      [r + 2.432, y + 4.674, x + s * 2.168],
      0.072,
      0.112,
    );
    frame.strut(
      p.slate,
      a,
      [r + 5.346, y + 3.395, x + s * 1.57],
      [r + 5.247, y + 3.841, x + s * 0.39],
      0.035,
      0.042,
    );
    part(p.iron, s * 1.6, 2.65, 2.95, 1.1, 0.75, 5.57);
    part(p.iron, s * 1.8, 1.56, 6.15, 1.1, 0.44, 0.17);
    part(p.warm, s * 1.8, 1.56, 6.26, 0.78, 0.31, 0.11);
    part(p.vermilion, s * 1.84, 1.61, -6.16, 0.74, 0.28, 0.28);
    part(coat, s * 1.51, 3.17, 2.96, 1.28, 0.33, 5.98);
  }
  part(p.iron, 0, 3.074, 3.23, 4.14, 0.418, 3.71);
  part(p.iron, 0, 3.968, 1.724, 3.412, 1.398, 0.075);
  part(p.dark, 0, 3.643, 4.712, 3.865, 0.621, 0.603);
  part(p.slate, 0, 3.936, 4.716, 3.907, 0.069, 0.629);
  part(p.dark, -0.671, 4.016, 4.611, 0.645, 0.184, 0.38);
  for (const s of [-1, 1]) {
    seat(frame, a, [r + 3.389, y + 3.284, x + s * 0.749], 0.728);
    part(p.dark, 0.749 * s, 4.31, 3.064, 0.439, 0.238, 0.154);
    frame.strut(
      p.iron,
      a,
      [r + 5.315, y + 3.292, x + 1.775 * s],
      [r + 5.048, y + 4.669, x + 1.642 * s],
      0.084,
      0.116,
    );
    frame.strut(
      p.iron,
      a,
      [r + 4.655, y + 3.299, x + 2.334 * s],
      [r + 4.457, y + 4.651, x + 2.161 * s],
      0.086,
      0.126,
    );
  }
  frame.loft(
    p.glazing,
    a,
    [
      [r + 3.41, y + 3.3, 4.67, 3.82],
      [r + 3.37, y + 4.68, 4.32, 3.35],
    ],
    x,
    0,
    false,
  );
  frame.loft(
    coat,
    a,
    [
      [r + 3.37, y + 4.624, 4.598, 3.787],
      [r + 3.37, y + 4.698, 4.793, 3.919],
      [r + 3.37, y + 4.897, 4.569, 3.726],
      [r + 3.37, y + 4.97, 4.34, 3.51],
    ],
    x,
  );
  for (const d of [-1, 1]) {
    for (const s of [-1, 1])
      frame.strut(
        p.silver,
        a,
        [r + 3.41 + 1.58 * d, y + 3.34, x + 2.09 * s],
        [r + 3.37 + 1.34 * d, y + 4.66, x + 1.93 * s],
        0.091,
      );
  }
  part(p.iron, 0, 2.71, -3.28, 4.67, 0.86, 5.33);
  for (let i = -3; i <= 3; i++) part(p.slate, 0, 3.17, -3.28 + 0.61 * i, 3.83, 0.18, 0.34);
  part(p.iron, 0, 1.16, 6.32, 1.93, 0.71, 0.87);
  for (const h of [0.914, 1.396]) part(p.slate, 0, h, 6.873, 0.744, 0.129, 0.603);
  frame.strut(p.silver, a, [r + 6.96, y + 0.76, x], [r + 6.96, y + 1.562, x], 0.123);
  frame.strut(p.iron, a, [r + 5.341, y + 3.318, x], [r + 5.066, y + 4.658, x], 0.083, 0.117);
  part(p.iron, 0, 5.09, 3.23, 2.15, 0.26, 0.53);
  part(p.warm, 0, 5.26, 3.23, 1.97, 0.16, 0.46);
}
