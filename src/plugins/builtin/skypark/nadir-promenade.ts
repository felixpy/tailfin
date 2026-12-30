import { turn, type Frame } from './nadir-frame';
import { galleryWindows } from './nadir-windows';

export function promenade(frame: Frame) {
  const p = frame.paint;
  galleryWindows(frame, 64.8, 5.08, 23.82, 24, 2);
  frame.band(p.ivory, 65.12, 14.45, 0.73, 2.41, 96);
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) * turn) / 24;
    frame.box(p.iron, a, [64.32, 14.45], 0.73, 18.74, 1.49);
    frame.box(p.silver, a, [65.13, 14.45], 0.26, 18.74, 0.26);
  }
}
