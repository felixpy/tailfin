import type { Material } from 'three/webgpu';
import { polar, turn, type Frame } from './nadir-frame';

function rose(frame: Frame, a: number) {
  const p = frame.paint;
  const centre = 836.32;
  const at = (r: number, depth: number, t: number) =>
    polar(a, [depth, centre + r * Math.cos(t), r * Math.sin(t)]);
  function rings(finish: Material, profile: [number, number][], tint: number[]) {
    frame.ribbon(
      finish,
      profile.map(([r, d]) => Array.from({ length: 73 }, (_, i) => at(r, d, (turn * i) / 72))),
      tint,
    );
  }
  rings(
    p.warm,
    [
      [0.31, 724.32],
      [1.91, 724.44],
      [4.91, 724.28],
      [5.88, 724.19],
    ],
    [1.04, 0.48, 0.73, 1.99],
  );
  rings(
    p.iron,
    [
      [5.6, 724.18],
      [5.6, 724.89],
      [5.71, 725],
      [6.15, 725],
      [6.23, 724.85],
      [6.23, 721.7],
    ],
    [0.2, 0.59, 0.8, 1, 0.79, 0.5],
  );
  rings(
    p.silver,
    [
      [5.88, 725],
      [5.96, 725.15],
      [6.13, 725.15],
      [6.15, 725],
    ],
    [0.55, 1, 0.92, 0.61],
  );
  rings(
    p.warm,
    [
      [6.21, 723.8],
      [6.28, 723.8],
      [6.61, 723.45],
    ],
    [1.8, 1.32, 0.09],
  );
  rings(
    p.slate,
    [
      [0.05, 725.59],
      [0.53, 725.58],
      [0.79, 725.27],
      [0.91, 724.12],
    ],
    [0.6, 1, 0.8, 0.35],
  );
  for (let i = 0; i < 3; i++) {
    const axis = (i * turn) / 3;
    const steps = 17;
    const sweep = (offset: number, d: number) =>
      Array.from({ length: steps }, (_, j) => {
        const t = j / (steps - 1);
        return at(0.67 + 4.96 * t, d, axis + 1.65 * Math.sqrt(t + 0.02) + offset * (1.28 - t));
      });
    frame.ribbon(
      p.iron,
      [sweep(0.37, 724.38), sweep(0.37, 724.92), sweep(-0.19, 724.92), sweep(-0.19, 724.36)],
      [0.52, 0.95, 0.85, 0.48],
    );
    frame.ribbon(p.silver, [sweep(0.38, 724.95), sweep(0.27, 724.97)], [0.81, 1]);
  }
}

export function arrivals(frame: Frame, a: number, step: number) {
  const p = frame.paint;
  const span = { angle: a, arc: 11 * step, steps: 33 };
  frame.skin(
    p.iron,
    [
      [721.6, 845.14],
      [723.5, 845.08],
      [724.68, 846.08],
      [725, 847.44],
      [725, 847.79],
      [721.3, 847.91],
    ],
    span,
  );
  frame.skin(
    p.silver,
    [
      [723.17, 845.04],
      [723.63, 845.04],
      [723.84, 845.32],
    ],
    span,
  );
  frame.skin(
    p.warm,
    [
      [722.84, 844.72, 0.46],
      [723.27, 844.98, 1.82],
      [723.28, 845.08, 1.86],
    ],
    span,
  );
  frame.skin(
    p.slate,
    [
      [731.37, 846.8],
      [732.53, 846.78],
      [733.15, 847.42],
      [732.92, 848.59],
      [731.37, 848.57],
    ],
    span,
  );
  frame.skin(
    p.warm,
    [
      [731.58, 846.75, 0.9],
      [732.37, 846.75, 1.32],
    ],
    span,
  );
  for (let i = -5; i <= 5; i++) {
    const b = a + i * step;
    const accent = Math.abs(i) % 2 === 1;
    for (let j = -2; j <= 2; j++) {
      const axis = b + (j * step) / 5;
      if (i === 0 || Math.abs(axis - a) < 0.0092) continue;
      frame.box(accent ? p.slate : p.iron, axis, [722.27, 837.09], 1.19, 16.48, 1.31);
      frame.strut(p.silver, axis, [722.97, 829.32], [722.97, 844.95], 0.16);
      frame.strut(p.iron, axis, [722.81, 841.69], [723.71, 845.46], 0.36, 0.42);
      frame.box(p.warm, axis, [723.31, 844.49], 0.81, 0.11, 0.38);
    }
    if (Math.abs(i) >= 1) {
      const sill = { angle: b, arc: step * 0.94, steps: 2 };
      frame.skin(
        p.iron,
        [
          [722.83, 834.27],
          [723.36, 834.33],
          [723.17, 834.88],
          [722.8, 834.91],
        ],
        sill,
      );
      frame.skin(
        p.warm,
        [
          [723.26, 834.47, 0.25],
          [723.39, 834.69, 1.07],
        ],
        sill,
      );
      frame.box(p.iron, b, [722.48, 825.67], 8.96, 5.53, 0.68);
      frame.box(p.warm, b, [722.91, 827.15], 8.36, 0.34, 0.31);
    }
    for (const s of [-1, 1]) {
      frame.box(p.silver, b, [722.93, 825.28, s * 4.51], 0.24, 6.2, 0.22);
      frame.box(p.slate, b, [724, 828.63, s * 3.49], 0.2, 1.33, 2.62);
      frame.box(p.iron, b, [728.07, 847.35, s * 2.49], 0.24, 0.85, 7.43);
    }
    frame.box(p.iron, b, [723.72, 828.79], 7.12, 0.44, 0.63);
    frame.box(p.warm, b, [723.73, 828.49], 6.46, 0.23, 0.25);
  }
  const door = { angle: a, arc: 0.0122, steps: 4 };
  frame.skin(
    p.glazing,
    [
      [723.39, 822.44],
      [723.39, 828.23],
    ],
    door,
  );
  for (let i = -3; i <= 3; i++) {
    frame.box(p.iron, a, [723.51, 825.36, 1.46 * i], 0.135, 5.87, 0.26);
    if (i === 0 || Math.abs(i) === 2)
      frame.box(p.silver, a, [723.69, 823.75, 1.46 * i], 0.12, 1.46, 0.18);
  }
  frame.box(p.slate, a, [723.52, 826.63], 8.86, 0.24, 0.26);
  frame.box(p.iron, a, [723.17, 837.16], 13.31, 16.18, 0.52);
  frame.box(p.ivory, a, [724.9, 827.86], 13.25, 0.49, 3.42);
  frame.box(p.warm, a, [726.36, 827.57], 12.56, 0.14, 0.31);
  for (const s of [-1, 1]) {
    frame.box(p.silver, a, [723.54, 833.92, 6.73 * s], 0.48, 22.88, 0.78);
    frame.strut(p.slate, a, [723.54, 830.4, s * 6.33], [726.38, 828.05, s * 6.33], 0.16);
    for (let j = 0; j < 3; j++) {
      frame.box(p.slate, a, [724.21, 824.14, 5.1 * s + j * 0.45 * s], 0.41, 3.4, 1.49);
      frame.box(p.warm, a, [724.98, 824.29, 5.1 * s + j * 0.45 * s], 0.12, 2.69, 0.12);
    }
  }
  rose(frame, a);
}
