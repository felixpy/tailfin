import { arrivals } from './nadir-arrivals';
import { parapet, partition, seat, table } from './nadir-fittings';
import type { Frame } from './nadir-frame';

export const bayStep = 0.0146;
export const skyBays = 11;
export const reveal = (skyBays * bayStep) / 2;

export function sideGalleries(a: number, end: number) {
  const angle = (end + reveal) / 2;
  return [-1, 1].map((side) => ({
    angle: a + side * angle,
    arc: end - reveal,
    steps: 16,
  }));
}

function lounge(frame: Frame, a: number, side: number) {
  const p = frame.paint;
  const arc = bayStep * 4;
  const angle = a + side * bayStep * 3.5;
  const span = { angle, arc, steps: 12 };
  const floor = 829.16;
  frame.skin(
    p.iron,
    [
      [722, floor - 0.62, 0.23],
      [730.64, floor - 0.62, 0.47],
      [731.3, floor - 0.35],
      [731.3, floor],
      [722, floor, 0.59],
    ],
    span,
  );
  frame.skin(
    p.ivory,
    [
      [731.28, floor - 0.31],
      [731.34, floor],
    ],
    span,
  );
  frame.skin(
    p.warm,
    [
      [730.32, floor - 0.64, 0.62],
      [730.75, floor - 0.64, 1.26],
    ],
    span,
  );
  parapet(frame, span, 731.12, floor);
  for (const sign of [-1, 1]) {
    const b = angle + (sign * arc) / 2;
    partition(frame, b, 722.2, 731.31, floor - 0.62, floor + 1.16, 0.32);
    frame.box(p.ivory, b, [726.73, floor + 1.17], 0.34, 0.06, 9.17);
  }
  for (let i = 0; i < 4; i++) {
    const b = angle + (i - 1.5) * bayStep;
    frame.box(p.iron, b, [724.13, 825.42], 0.53, 6.44, 2.21);
    frame.box(p.silver, b, [725.25, 825.27], 0.32, 6.1, 0.19);
    for (const [r, y] of [
      [729.59, floor],
      [736.04, 822.2],
    ] as const) {
      for (const x of [-2.7, 2.7]) {
        seat(frame, b, [r, y, x], 3.01);
        table(frame, b, [r + 0.92, y, x]);
      }
      frame.box(p.iron, b, [r, y + 0.58], 0.97, 1.16, 0.89);
      frame.box(p.ivory, b, [r, y + 1.18], 1.07, 0.06, 0.97);
      frame.box(p.warm, b, [r + 0.45, y + 1.07], 0.81, 0.043, 0.057);
    }
  }
}

export function conservatory(frame: Frame, a: number) {
  const p = frame.paint;
  const bay = { angle: a, arc: 2 * reveal, steps: skyBays * 4 };
  const roof: readonly (readonly [number, number])[] = [
    [742, 822.14],
    [742, 840],
    [741, 843.2],
    [738, 846.3],
    [733, 848.41],
    [731, 848.41],
  ];
  frame.skin(p.glazing, roof, bay);
  arrivals(frame, a, bayStep);
  frame.skin(
    p.warm,
    [
      [721.34, 822.4, 0.09],
      [721.34, 825.02, 0.45],
      [721.34, 826.15, 0.24],
      [721.34, 830.92, 0.065],
      [721.34, 836.61, 0.27],
      [721.34, 843.06, 0.68],
      [722.61, 846, 0.78],
      [723.7, 847.05, 1.35],
    ],
    bay,
  );
  frame.skin(
    p.cool,
    [
      [723.63, 847.03, 0.93],
      [724.3, 847.75, 1.9],
      [730.72, 847.75, 1.26],
      [732.8, 847.67, 0.59],
    ],
    bay,
  );
  frame.skin(
    p.iron,
    [
      [723.6, 828.1],
      [723.6, 829.2],
      [721.2, 829.5],
    ],
    bay,
  );
  frame.skin(
    p.slate,
    [
      [741.9, 839.9],
      [742.2, 840],
      [742.2, 840.31],
      [741.9, 840.41],
    ],
    bay,
  );
  frame.skin(
    p.ivory,
    [
      [741.99, 822.36],
      [743.13, 822.41],
      [743.13, 822.89],
      [742, 823.01],
    ],
    bay,
  );
  for (let i = 0; i <= skyBays; i++) {
    const b = a - reveal + i * bayStep;
    const edge = i === 0 || i === skyBays;
    frame.box(p.iron, b, [722.4, 834.85], edge ? 2 : 0.66, 25.2, 2.16);
    for (let j = 1; j < roof.length; j++) {
      const prev = roof[j - 1]!,
        next = roof[j]!;
      frame.strut(edge ? p.ivory : p.silver, b, prev, next, edge ? 1.41 : 0.34, edge ? 1.68 : 0.52);
    }
    frame.strut(p.iron, b, [722.8, 846.86], [733.05, 848.12], 0.62, 0.92);
    if (!edge) {
      frame.strut(p.iron, b, [722.87, 842.71], [727.3, 847.26], 0.31);
      frame.box(p.warm, b, [742.09, 823.71], 0.54, 0.16, 0.68);
    }
  }
  for (const side of [-1, 1]) {
    lounge(frame, a, side);
    const b = a + side * reveal;
    frame.box(p.iron, b, [730.2, 835.35], 1.18, 26.71, 17.49);
    frame.strut(p.ivory, b, [739.1, 822.19], [742, 840.21], 1.2, 1.43);
  }
}
