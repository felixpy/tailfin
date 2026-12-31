import { turn, type Frame } from './nadir-frame';
import { hull, visibility } from './nadir-curve';
import { bay } from './nadir-apartments';

const decks = [
  [373, 490, 6],
  [504, 614, 8],
] as const;

export function terraces(frame: Frame) {
  const p = frame.paint;
  const backing = Array.from({ length: 25 }, (_, i) => {
    const y = 311 + i * 18;
    return [hull(y) - 12, y] as const;
  });
  frame.skin(p.dark, backing, { steps: 48 });
  for (const [from, to] of [
    [311, 373],
    [490, 504],
    [614, 734],
  ] as const) {
    const levels = Math.ceil((to - from) / (to === 734 ? 3.8 : 5));
    const rows = Array.from({ length: levels + 1 }, (_, i) => {
      const y = from + (to - from) * (i / levels);
      return [hull(y), y, visibility(y)] as const;
    });
    frame.skin(p.white, rows, {
      steps: to === 734 ? 192 : 128,
      tiles: 32,
      courses: (to - from) / 52,
    });
  }
  for (const [low, high, count] of decks) {
    const arc = turn / count;
    for (let i = 0; i < count; i++) bay(frame, { low, high, arc, azimuth: i * arc, phase: i * 5 });
  }
  for (const y of [368, 496, 618]) {
    const r = hull(y);
    frame.skin(
      p.iron,
      [
        [r - 3, y - 3],
        [r + 1.9, y - 2.1],
        [r + 2.1, y + 1.7],
        [r - 1, y + 3.1],
      ],
      { steps: 144 },
    );
    frame.band(p.silver, r + 2.21, y - 1.35, 0.56, 1.9, 144);
  }
}
