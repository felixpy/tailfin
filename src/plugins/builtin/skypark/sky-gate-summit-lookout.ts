import { parterre } from './sky-gate-beds';
import { type Drum, brass, nacre, gunmetal } from './sky-gate-summit-ring';
import { tangent } from './sky-gate-summit-loggia';
import { type Works, ivory, ink, trim, slate, porcelain } from './sky-gate-works';
import type { Point } from './spec';

export function lookout(w: Works, drum: Drum, h: number, deck: number, r: number, slope: number) {
  const ring = drum.run;
  drum.profile(h, 8, deck, [
    [9, deck - 0.9, brass, 'alloy'],
    [9, deck - 2.6, 0xaaa19a, 'ceramic'],
    [9.67, deck - 2.6, ink, 'alloy'],
    [9.86, deck - 2.85, trim, 'alloy'],
    [10.09, deck - 3.5, porcelain, 'plate'],
    [12.13, deck - 4.5, ivory, 'plate'],
    [12.75, deck - 5.11, slate, 'alloy'],
    [13, deck - 5.19, nacre, 'ceramic'],
    [13, r + 10.8, 0xc9bda3, 'paving'],
    [13, r + 10.51, brass, 'alloy'],
    [13, r + 4, ivory, 'teak'],
    [13, r, 0xcdbda1, 'paving'],
  ]);
  const rim = deck - 5.6;
  drum.profile(h, 13, rim, [
    [13.34, rim, gunmetal, 'alloy'],
    [13.35, rim - 0.33, brass, 'alloy'],
    [13, rim - 0.33, slate, 'alloy'],
  ]);
  drum.course(h + 13.33, rim - 0.14, h + 14.1, rim - 0.14, 'pavilion', 0xc7d6e1);
  drum.profile(h, 14.05, rim - 0.03, [
    [14.15, rim - 0.03, trim, 'alloy'],
    [14.15, rim - 0.26, brass, 'alloy'],
    [14.05, rim - 0.26, slate, 'alloy'],
  ]);

  const at = (a: number, y: number, d: number) => drum.at(a, h + 13 + y, r + d);
  const courses = [
    [0, 10, slate, 'alloy'],
    [0.25, 10, brass, 'alloy'],
    [0.32, 9.84, ink, 'alloy'],
    [8.06, 10.52, 0xe3f1f3, 'pavilion'],
    [8.06, 11.2, gunmetal, 'alloy'],
    [8.34, 11.5, 0xffd090, 'light'],
    [8.47, 11.74, brass, 'alloy'],
    [8.86, 11.71, nacre, 'plate'],
    [9.41, 10.2, ivory, 'plate'],
    [9.54, 9.56, nacre, 'plate'],
    [9.54, -9.54 * slope, 0xbdb6a6, 'plate'],
  ] as const;
  for (const [i, n] of [
    [2, 10],
    [16, 8],
    [31, 10],
    [44, 8],
  ] as const) {
    const run = ring.slice(i, i + n + 1);
    const point = (a: number, j: number) => at(a, courses[j]![0], courses[j]![1]);
    const arc = w.course(run, (a) => point(a, 2));
    const width = arc(run[n]!);
    const lites = Math.round(width / 3.85);
    for (let j = 1; j < courses.length; j++) {
      const [, , tint, finish] = courses[j]!;
      w.skin(finish, tint, run, [j - 1, j], point, (a, k) =>
        finish === 'pavilion'
          ? [((arc(a) / width) * lites * 1248) / 112, ((k === j ? 2 : 0) * 912) / 84]
          : [arc(a), courses[k]![1]],
      );
    }
    const soffit = [
      [8.06, 10.52, gunmetal],
      [8.06, 9.46, nacre],
      [8.18, 9.36, trim],
      [8.18, 9.03, brass],
      [8.06, 8.93, trim],
      [8.06, -8.06 * slope, ivory],
    ] as const;
    for (let j = 1; j < soffit.length; j++)
      w.skin(
        j === 3 ? 'light' : j === 5 ? 'teak' : 'alloy',
        j === 3 ? 0xffd389 : soffit[j]![2],
        run,
        [j - 1, j],
        (a, k) => at(a, soffit[k]![0], soffit[k]![1]),
      );
    for (const a of [run[0]!, run[n]!]) {
      w.skin('alloy', trim, [3, 4, 5, 6, 7, 8, 9, 10], [0, 1], (j, v) =>
        v ? point(a, j) : at(a, 8.06, -8.06 * slope),
      );
      w.skin(
        'pavilion',
        0xc9e2ee,
        [0, 1],
        [0, 8.06],
        (u, y) => at(a, y, u ? 10.0 + 0.0645 * y : -slope * y),
        (u, y) => [u * 34, y * 2.65],
      );
      w.beam('alloy', brass, at(a, 0, -0.25), at(a, 0, 10.13), 0.43);
    }
    for (let j = 0; j <= n; j++) {
      const a = run[j]!;
      w.beam(
        'alloy',
        j === 0 || j === n ? porcelain : trim,
        at(a, -0.04, 9.9),
        at(a, 8.25, 10.45),
        0.49,
        0.68,
      );
      w.beam('alloy', brass, at(a, 7.94, 10.39), at(a, 7.94, -slope * 7.94), 0.38, 0.32);
      if (j === n || (i + j) % 4 !== 1) continue;
      const p = at(a, 0, 7.4),
        q = at(run[j + 1]!, 0, 7.4);
      const origin: Point = [(p[0] + q[0]) * 0.5, p[1], (p[2] + q[2]) * 0.5];
      const { at: local } = tangent(origin, q);
      const key = i * 513 + j * 19 + (drum.x > 0 ? 417 : 27);
      parterre(w, local, 7.4, 1.37, 6.47, key);
    }
  }
}
