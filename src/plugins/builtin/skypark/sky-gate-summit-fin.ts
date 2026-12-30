import type { Point } from './spec';
import { skylights } from './sky-gate-summit-gardens';
import { lookout } from './sky-gate-summit-lookout';
import { yardarm } from './sky-gate-summit-yardarm';
import { type Works, ivory, porcelain, ink, slate, trim, span, turn, lerp } from './sky-gate-works';
import { brass, nacre, gunmetal, facade, rotunda, type Drum } from './sky-gate-summit-ring';

function fairing(w: Works, x: number, y: number, z: number) {
  const stem = [
    [-0.5, -117, 139, 81, 0],
    [3, -116, 139, 81, 0],
    [6, -112, 138, 80, 0],
    [9, -106, 137, 77, 0],
    [15, -85, 133, 70, 4],
    [24, -59, 132, 65, 11],
    [42, -22, 135, 60, 27],
    [66, 21, 144, 56, 59],
    [92, 76, 161, 49, 102],
    [119, 135, 193, 40, 153],
    [138, 185, 234, 35, 204],
    [155, 239, 282, 29, 255],
    [166, 294, 331, 21, 305],
    [171, 334, 356, 13, 345],
    [173, 358, 366, 6.8, 368],
    [173.5, 365, 369, 2.05, 375],
  ] as const;
  const side = Math.sign(x);
  const station = (u: number, i: number): Point => {
    const [rise, lead, trail, beam, cant] = stem[i]!;
    const t = (1 - Math.cos(u)) * 0.5;
    return [
      x + side * cant + Math.sin(u) * beam * (1.21 - 0.53 * t),
      y + rise,
      z + lerp(lead, trail, t),
    ];
  };
  const rows = stem.map((_, i) => i);
  const width = span(0, turn, 24);
  const down = w.course(rows, (i) => station(0, i));
  const across = w.course(width, (u) => station(u, 6));
  const uv = (u: number, i: number): [number, number] => [across(u), down(i)];
  for (const [a, b, finish, tint] of [
    [0, 1, 'alloy', ink],
    [1, 2, 'alloy', brass],
    [2, 3, 'alloy', trim],
  ] as const)
    w.skin(finish, tint, width, [a, b], station, uv, true);
  for (const [a, b, finish, tint] of [
    [0, 1, 'alloy', porcelain],
    [1, 11, 'plate', ivory],
    [11, 13, 'alloy', 0x596974],
    [13, 23, 'plate', ivory],
    [23, 24, 'alloy', porcelain],
  ] as const)
    w.skin(finish, tint, width.slice(a, b + 1), rows.slice(3), station, uv, true);
  const point: Point = [x + side * 378, y + 173.6, z + 370];
  w.skin('alloy', trim, width, [0, 1], (u, j) => (j ? point : station(u, 15)), undefined, true);

  const panels: [Point, Point, Point][] = [];
  for (let i = 3; i < 9; i++)
    for (let j = 1; j < width.length; j++) {
      const u = width[j - 1]!,
        v = width[j]!;
      const a = station(u, i),
        b = station(v, i),
        c = station(v, i + 1),
        d = station(u, i + 1);
      panels.push([a, b, d], [b, c, d]);
    }
  return ([px, , pz]: Point) => {
    for (const [a, b, c] of panels) {
      const dx = b[0] - a[0],
        dz = b[2] - a[2],
        ex = c[0] - a[0],
        ez = c[2] - a[2];
      const det = dx * ez - dz * ex;
      if (Math.abs(det) < 0.0001) continue;
      const u = ((px - a[0]) * ez - (pz - a[2]) * ex) / det;
      const v = (dx * (pz - a[2]) - dz * (px - a[0])) / det;
      if (u >= 0 && v >= 0 && u + v <= 1) return a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]);
    }
    throw new Error('Mast flashing is outside the terminal fairing');
  };
}

function mast(w: Works, x: number, y: number, z: number, seat?: (p: Point) => number) {
  const pole = rotunda(w, x, z, 1, 20);
  const h = seat ? 222 : 126;
  if (seat) {
    const rim = [
      [28, -1.3, ink],
      [28, 1.23, gunmetal],
      [26, 1.69, brass],
      [23, 1.84, trim],
      [21, 4.32, porcelain],
      [16.4, 66, nacre],
    ] as const;
    const at = (a: number, j: number): Point => {
      const [r, rise] = rim[j]!;
      const p = pole.at(a, y, r);
      return [p[0], (j === 5 ? y : seat(p)) + rise, p[2]];
    };
    for (let i = 1; i < rim.length; i++)
      w.skin('alloy', rim[i]![2], pole.run, [i - 1, i], at, (a, j) => [a * 25, at(a, j)[1]]);
  } else
    pole.profile(y, -1, 26, [
      [3, 26, slate, 'alloy'],
      [4, 25, brass, 'alloy'],
      [14, 21, nacre],
      [15, 21, gunmetal, 'alloy'],
      [27, 18, slate, 'alloy'],
      [28, 19, brass, 'alloy'],
    ]);
  const start = seat ? 66 : 28;
  const radius = seat ? 16.4 : 19;
  pole.profile(y, start, radius, [
    [h * 0.42, 11, ivory],
    [h * 0.44, 13, trim, 'alloy'],
    [h * 0.45, 13, brass, 'alloy'],
    [h * 0.49, 13, slate, 'alloy'],
    [h * 0.5, 10, brass, 'alloy'],
    [h * 0.59, 8, nacre],
    [h * 0.599, 8, gunmetal, 'alloy'],
    [h * 0.69, 6, ivory],
    [h * 0.69, 11, trim, 'alloy'],
    [h * 0.719, 11, slate, 'alloy'],
    [h * 0.724, 5, brass, 'alloy'],
    [h * 0.832, 3.4, porcelain, 'alloy'],
    [h * 0.846, 4.6, gunmetal, 'alloy'],
    [h * 0.86, 3.4, trim, 'alloy'],
    [h - 12, 2.56, porcelain, 'alloy'],
    [h - 11, 4.3, slate, 'alloy'],
    [h - 8, 4.3, trim, 'alloy'],
    [h - 7, 3.5, brass, 'alloy'],
    [h - 2.7, 3.5, 0xff4823, 'pulse'],
    [h - 1.6, 3.56, gunmetal, 'alloy'],
    [h, 1.32, trim, 'alloy'],
    [h, 0.32, slate, 'alloy'],
    [h + 5.4, 0, trim, 'alloy'],
  ]);
  yardarm(w, pole, y, h, start, radius);
}

function lantern(w: Works, drum: Drum, h: number, forward: boolean) {
  const cap = forward ? 94 : 109;
  const base = forward ? 138 : 164;
  const neck = forward ? 101 : 58;
  const meridian = [
    [base, 0],
    [lerp(base, neck, 0.24), 0.45],
    [lerp(base, neck, 0.59), 0.82],
    [neck, 1],
  ] as const;
  const bottom = forward ? 73 : 58;
  const curve = (u: number, i: number, d = 0) => {
    const [r, v] = meridian[i]!;
    return drum.at(u, h + lerp(bottom, cap, v) + d, r);
  };
  const arc = w.course(drum.run, (u) => curve(u, 1));
  const ribs = [0, 1, 2, 3];
  const slope = w.course(ribs, (i) => curve(0, i));
  w.skin('glass', 0x28506d, drum.run, ribs, curve, (u, i) => [arc(u), slope(i)]);
  for (let i = 0; i < drum.run.length - 1; i += 2) {
    const u = drum.run[i]!;
    const post = forward ? 0.011 : 0.014;
    const batten = [
      [-1, -1],
      [-1, 0.58],
      [-0.72, 1],
      [0.72, 1],
      [1, 0.58],
      [1, -1],
    ] as const;
    w.skin(
      'alloy',
      (j) => (j === 2 || j === 3 ? nacre : trim),
      batten.map((_, j) => j),
      ribs,
      (j, k) => {
        const [sign, t] = batten[j]!;
        const a = curve(u, k, t * 1.15);
        const b = curve(
          drum.run[(i + Math.sign(sign) + drum.run.length - 1) % (drum.run.length - 1)]!,
          k,
          t * 1.15,
        );
        const f = (post * Math.abs(sign) * (drum.run.length - 1)) / turn;
        return [lerp(a[0], b[0], f), a[1], lerp(a[2], b[2], f)];
      },
      (j, k) => [j, slope(k)],
    );
  }
  drum.profile(h, cap, neck, [
    [cap + 1.5, neck, brass, 'alloy'],
    [cap + 4, neck - 3, porcelain],
    [cap + 6, neck - 10, ivory],
    [cap + 6, 0, ivory],
  ]);
  const seat = forward ? fairing(w, drum.x, h + cap + 6, drum.z) : undefined;
  mast(
    w,
    drum.x - (forward ? Math.sign(drum.x) * 16 : 0),
    h + cap + 6,
    drum.z + (forward ? 29 : 0),
    seat,
  );
}

export function observatory(w: Works, lower: Drum, height: number) {
  const forward = lower.z < 0;
  const hall = rotunda(w, lower.x + Math.sign(lower.x) * 59, lower.z, 1.56, 56);
  const deck = forward ? 176 : 184;
  skylights(w, lower, hall, height, deck);
  const base = forward ? 157 : 163;
  const head = forward ? 136 : 155;
  const top = forward ? 57 : 46;
  lookout(w, hall, height, deck, base, (base - head) / (top - 13));
  facade(w, hall, height + 13, base, height + top, head, true);
  hall.profile(height, top, head, [
    [top, head + 8, 0x3c4c53, 'alloy'],
    [top + 0.8, head + 10, 0xffc781, 'light'],
    [top + 2, head + 12, gunmetal, 'alloy'],
    [top + 3.4, head + 13, brass, 'alloy'],
    [top + 6, head + 13, porcelain],
    [top + 10, head + 10, nacre],
    [forward ? 72 : 57, head + (forward ? 3 : 10), ivory],
    [forward ? 73 : 58, forward ? 138 : 164, slate, 'alloy'],
  ]);
  lantern(w, hall, height, forward);
}
