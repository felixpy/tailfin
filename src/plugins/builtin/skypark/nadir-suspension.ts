import type { Frame } from './nadir-frame';
import { shoulder } from './nadir-shoulder';
import { terraces } from './nadir-terraces';

function transferRing(frame: Frame) {
  const p = frame.paint;
  frame.skin(
    p.iron,
    [
      [69, 302.7, 0.28],
      [84, 303.8, 0.61],
      [95, 305.6, 0.78],
      [101, 307, 0.94],
      [104.1, 309],
      [104.4, 311.1],
      [103.7, 312.7, 0.81],
    ],
    { steps: 120 },
  );
  frame.skin(
    p.slate,
    [
      [103.7, 312.7, 0.84],
      [101.9, 314.3, 0.95],
      [96.7, 315.66],
      [88, 316.12, 0.79],
      [54, 316.16, 0.61],
      [0, 316.46, 0.57],
    ],
    { steps: 120, tiles: 22, courses: 4 },
  );
  frame.band(p.silver, 104.49, 310.76, 0.71, 1.1, 120);
}

export function suspension(frame: Frame) {
  const p = frame.paint;
  shoulder(frame);
  transferRing(frame);
  terraces(frame);
  frame.skin(
    p.iron,
    [
      [360, 733.3, 0.58],
      [369, 734.3, 0.7],
      [374, 735.8, 0.78],
      [373, 740, 0.45],
    ],
    { steps: 192, tiles: 48 },
  );
  frame.band(p.silver, 373.4, 735.55, 0.8, 5, 192);
}
