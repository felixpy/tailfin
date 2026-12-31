import type { Point } from './spec';
import { backing } from './sky-gate-terminal';
import { type Works, ink, ivory, porcelain, slate, span, trim, turn } from './sky-gate-works';

export const pivot = { x: 254, y: 631 };

const bronze = 0xbe965e;
const steel = 0x69787e;
const rim = span(0, turn, 32);

export function springer(w: Works, side: number, station: number) {
  const local = (x: number, y: number, z: number): Point => [
    side * (pivot.x + x),
    pivot.y + y,
    station + z,
  ];
  w.block('alloy', ink, side * backing, pivot.y, station, 8, 82, 106);
  w.block('alloy', trim, side * (backing - 7), pivot.y, station, 9, 84, 110);
  w.block('alloy', slate, side * (backing - 12), pivot.y, station, 6, 78, 99);

  const curve = span(turn / 4, (3 * turn) / 4, 16);
  const angles = [-1, ...curve, -2, -1];
  const perimeter = angles.map((_, i) => i);
  const profile = [
    [-44, 35, trim],
    [-41, 38, porcelain],
    [-36, 38, ivory],
    [-34, 36, steel],
    [34, 36, slate],
    [36, 38, steel],
    [41, 38, ivory],
    [44, 35, porcelain],
  ] as const;
  const edge = (index: number, r: number, depth: number) => {
    const a = angles[index]!;
    if (a < 0) return local(37, a === -1 ? r : -r, depth);
    return local(r * Math.cos(a), r * Math.sin(a), depth);
  };
  const distance = w.course(perimeter, (i) => edge(i, 36, 0));
  for (let i = 1; i < profile.length; i++) {
    w.skin(
      'alloy',
      profile[i]![2],
      perimeter,
      [i - 1, i],
      (a, j) => edge(a, profile[j]![1], profile[j]![0]),
      (a, j) => [distance(a), profile[j]![0]],
      side < 0,
    );
  }
  for (const hand of [-1, 1]) {
    const flip = side * hand < 0;
    w.skin(
      'alloy',
      porcelain,
      perimeter,
      [0, 1],
      (a, j) => (j ? local(0, 0, 44 * hand) : edge(a, 35, 44 * hand)),
      (a, j) => [distance(a), j * 35],
      flip,
    );
    const ring = (
      ox: number,
      oy: number,
      depth: number,
      r: number,
      end: number,
      radius: number,
      tint: number,
      steps = rim,
    ) =>
      w.skin(
        'alloy',
        tint,
        steps,
        [0, 1],
        (a, j) => {
          const size = j ? radius : r;
          return local(ox + Math.cos(a) * size, oy + Math.sin(a) * size, (j ? end : depth) * hand);
        },
        (a, j) => [a * r, j * Math.hypot(end - depth, radius - r)],
        flip,
      );
    ring(0, 0, 42, 30, 45, 30, slate);
    ring(0, 0, 45, 30, 46, 28.9, bronze);
    ring(0, 0, 46, 28.9, 46.2, 27.6, trim);
    ring(0, 0, 46.2, 27.6, 46, 26.8, ink);
    ring(0, 0, 46, 26.8, 46, 17, steel);
    ring(0, 0, 46, 17, 45, 16, ink);
    ring(0, 0, 45, 16, 48, 15, slate);
    ring(0, 0, 48, 15, 49.5, 13, trim);
    ring(0, 0, 49.5, 13, 49.5, 11, steel);
    ring(0, 0, 49.5, 11, 48.7, 10.4, ink);
    ring(0, 0, 48.7, 10.4, 49.4, 9.8, bronze);
    ring(0, 0, 49.4, 9.8, 50.8, 0, porcelain);
    const hex = span(0, turn, 6);
    for (let i = 0; i < 12; i++) {
      const a = (i * turn) / 12;
      const x = 22 * Math.cos(a),
        y = 22 * Math.sin(a);
      ring(x, y, 45.6, 1.5, 46.35, 1.28, ink, hex);
      ring(x, y, 46.35, 1.28, 46.88, 1.03, bronze, hex);
      ring(x, y, 46.88, 1.03, 46.88, 0, trim, hex);
    }
  }
}
