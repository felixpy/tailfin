import { type Frame, polar } from './nadir-frame';
import { fans, sector } from './nadir-lift';
import { apron } from './nadir-quay';

export const harbourWidth = 216 / 900;
const sill = 824;

function opening(a: number, r: number, w: number, h: number, fillet: number) {
  const rim = [];
  for (let corner = 0; corner < 4; corner++) {
    const sx = corner === 0 || corner === 3 ? 1 : -1;
    const sy = corner < 2 ? 1 : -1;
    const x = sx * (w - fillet),
      y = sy * (h - fillet);
    const point = (u: number, v: number) => polar(a + u / 900, [r, sill + v]);
    for (let i = 0; i <= 6; i++) {
      const b = ((corner + i / 6) * Math.PI) / 2;
      rim.push(point(x + fillet * Math.cos(b), y + fillet * Math.sin(b)));
    }
    if (corner % 2 === 0)
      for (let i = 1; i < 24; i++) rim.push(point(x * (1 - (2 * i) / 24), h * sy));
  }
  rim.push(rim[0]!);
  return rim;
}

function harbour(frame: Frame, a: number) {
  const p = frame.paint;
  const profile = (
    material: typeof p.iron,
    sections: readonly (readonly [number, number, number, number, number?])[],
  ) =>
    frame.ribbon(
      material,
      sections.map(([r, w, h, f]) => opening(a, r, w, h, f)),
      sections.map((row) => row[4] ?? 1),
    );

  profile(p.slate, [
    [895, 216, 39, 0.1, 0.61],
    [899, 214, 38, 6],
    [901, 210, 37.4, 10],
  ]);
  profile(p.ivory, [
    [901, 210, 37.4, 10],
    [905, 207, 37, 13],
    [906, 205, 35.6, 14],
    [905.5, 204, 34.8, 13],
    [902, 203, 34, 12],
  ]);
  profile(p.dark, [
    [902, 203, 34, 12],
    [893, 202, 33.8, 12, 0.53],
    [878, 201, 33.5, 11, 0.56],
  ]);
  profile(p.slate, [
    [878, 201, 33.5, 11, 0.68],
    [854, 199, 33, 11, 0.59],
    [808, 197, 33, 11, 0.43],
    [717, 195, 33, 11, 0.28],
  ]);
  for (const r of [893, 872, 850, 819, 785, 746]) {
    const w = 195 + 0.037 * (r - 717);
    profile(p.iron, [
      [r + 2, w + 1, 34, 12],
      [r + 1, w - 1, 32, 11],
      [r - 1, w - 1.2, 31.8, 11],
      [r - 2, w + 1, 34, 12],
    ]);
  }
  apron(frame, a);
}

export function shipyards(frame: Frame) {
  for (let i = 0; i < fans; i++) harbour(frame, (i + 0.5) * sector);
}
