import { type Frame, turn } from './nadir-frame';
import { partition } from './nadir-fittings';
import { residence, storey } from './nadir-residences';

const start = 259.14;
const levels = 10;
const top = start + levels * storey;

function elevator(frame: Frame, a: number) {
  const p = frame.paint;
  frame.loft(
    p.iron,
    a,
    [
      [76.11, 255, 11.9, 13.2],
      [77.91, 259, 9.8, 11.5],
      [77.91, top, 9.8, 11.5],
      [76, top + 9.1, 8.7, 10.3],
    ],
    0,
  );
  frame.skin(
    p.glazing,
    [
      [83.86, start],
      [83.86, top],
    ],
    { angle: a, arc: 0.075, steps: 2 },
  );
  for (const s of [-1, 1])
    frame.box(p.silver, a, [83.53, (start + top) / 2, 3.29 * s], 0.47, top - start, 0.93);
  for (const y of [start + 3 * storey, start + 8 * storey]) {
    frame.box(p.iron, a, [83.81, y], 7.22, 1.2, 1.21);
    frame.box(p.warm, a, [84.43, y + 0.2], 2.73, 0.12, 0.12);
  }
}

export function shoulder(frame: Frame) {
  const p = frame.paint;
  frame.skin(
    p.slate,
    [
      [86.7, 241, 0.37],
      [91.8, 244, 0.62],
      [93.5, 248],
      [93.3, 251.7],
      [91.1, 254.6, 0.68],
      [85.9, start, 0.96],
      [79, start, 0.71],
      [68.1, start, 0.19],
    ],
    { steps: 96, tiles: 17, courses: 1.6 },
  );
  frame.skin(
    p.dark,
    [
      [68, 258],
      [68, top + 5],
      [71.7, top + 7.8],
      [72, top + 13],
    ],
    { steps: 80 },
  );
  for (let i = 0; i < 8; i++) {
    const a = ((i + 1 / 6) * turn) / 8;
    const pitch = (turn / 8 - 0.114) / 4;
    for (let j = 0; j < 4; j++)
      residence(frame, a + (j - 1.5) * pitch, 79.6, pitch, start, levels, i * 4 + j);
    partition(frame, a + 2 * pitch, 72.06, 79.78, start, top, 0.23);
    elevator(frame, a + turn / 16);
  }
  frame.skin(
    p.iron,
    [
      [68, top - 0.18, 0.27],
      [84.3, top - 0.19, 0.64],
      [86.32, top + 0.44, 0.97],
      [86.32, top + 1.36],
      [85.41, top + 1.75, 0.59],
      [69, top + 1.75, 0.22],
    ],
    { steps: 96 },
  );

  for (let i = 0; i < 8; i++) {
    const a = ((i + 1 / 6) * turn) / 8;
    frame.box(p.iron, a, [69.52, top + 4.4], 5.5, 5.8, 3.4);
    frame.box(p.silver, a, [71.25, top + 4.4], 2.62, 4.8, 0.16);
    frame.box(p.dark, a, [71.35, top + 4.27], 2.2, 4.4, 0.15);
    frame.box(p.warm, a, [71.51, top + 6.19], 1.78, 0.18, 0.37);
  }
}
