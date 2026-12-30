import { type Works, span, ivory, porcelain, slate, trim, lerp } from './sky-gate-works';
import type { Point } from './spec';

export function quarters(w: Works) {
  const stations = [
    [790, -4090, 647, 561],
    [856, -4130, 598, 490],
    [890, -4110, 543, 445],
    [909, -4060, 526, 437],
    [924, -4030, 501, 425],
    [936, -3990, 504, 421],
    [947, -3980, 482, 413],
    [965, -3950, 388, 386],
    [973, -3946, 0, 0],
  ] as const;
  const point = (u: number, i: number, d = 0): Point => {
    const [y, z, rx, rz] = stations[i]!;
    const sweep = Math.max(0, -Math.cos(u)) ** 3;
    return [Math.sin(u) * (rx + d), y, z - Math.cos(u) * (rz + d) * (1 + 0.47 * sweep)];
  };
  const arc = span(0, Math.PI, 56);
  for (let i = 0; i < stations.length - 1; i++) {
    w.skin(
      i === 2 || i === 3 ? 'glass' : 'plate',
      i === 2 || i === 3 ? 0x153143 : ivory,
      arc,
      [i, i + 1],
      (a, j) => point(a, j),
      (a, j) => [a * 484, stations[j]![0]],
      true,
    );
  }
  w.windows(
    (u, v, d) => {
      const a = point(u * Math.PI, 2, d * 0.65);
      const b = point(u * Math.PI, 4, d * 0.65);
      const f = 0.5 + v / 34;
      return [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
    },
    15.5,
    36,
    true,
  );
  const x = 188;
  w.barrel('alloy', slate, x, -4120, 937, 81, 980, 75, 20);
  w.barrel('plate', porcelain, x, -4120, 980, 75, 1002, 67, 20);
  w.barrel('plate', ivory, x, -4120, 1002, 67, 1018, 45, 20);
  w.barrel('plate', ivory, x, -4120, 1018, 45, 1028, 0, 20);
  w.beam('alloy', trim, [425, 920, -4040], [466, 975, -3950], 11, 17);
  w.block('alloy', porcelain, 466, 975, -3950, 85, 6, 14);
}
