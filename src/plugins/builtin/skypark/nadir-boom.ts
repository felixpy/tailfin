import { polar, turn, type Frame, type Station } from './nadir-frame';

type Point = readonly [x: number, y: number];

export function hoist(frame: Frame, a: number, side: number, reach: number) {
  const p = frame.paint;
  const station = (x: number, y: number, z = 0): Station => [reach + z, y, side * x];
  const post = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material: typeof p.iron = p.slate,
  ) => frame.box(material, a, station(x, y, z), w, h, d);
  const bar = (
    material: typeof p.iron,
    start: Point,
    end: Point,
    z: number,
    r: number,
    w?: number,
  ) => frame.strut(material, a, station(...start, z), station(...end, z), r, w);
  const axle = (finish: typeof p.iron, [x, y]: Point, near: number, far: number, r: number) =>
    frame.strut(finish, a, station(x, y, near), station(x, y, far), r);
  function ram(start: Point, stop: Point, z: number, size: number) {
    const point = (t: number): Point => [
      start[0] + (stop[0] - start[0]) * t,
      start[1] + (stop[1] - start[1]) * t,
    ];
    bar(p.silver, start, stop, z, size * 0.63);
    bar(p.iron, start, point(0.6), z, size);
    for (const k of [0.03, 0.51, 0.59]) bar(p.slate, point(k), point(k + 0.038), z, size * 1.18);
    for (const k of [start, stop]) {
      axle(p.iron, k, z - size, z + size, 1.43 * size);
      axle(p.silver, k, z + size, z + size + 0.3, 0.81 * size);
    }
  }

  const foot: Point = [131, 804],
    elbow: Point = [118, 836.7],
    wrist: Point = [78, 822];
  function spar(head: Point, tip: Point, r0: number, r1: number, z: number, thickness: number) {
    const dx = tip[0] - head[0],
      dy = tip[1] - head[1],
      length = Math.hypot(dx, dy);
    const pos = (t: number, u: number): Point => {
      const h = u * (r0 * (1 - t) + r1 * t);
      return [head[0] + dx * t - (dy * h) / length, head[1] + dy * t + (dx * h) / length];
    };
    const lines = [0, 0.094, 0.19, 0.73, 0.907, 1];
    const lip = [1, 0.94, 0.86, 0.74, 0.89, 1];
    const ring = [
      [-1, 0.71],
      [-0.84, 1],
      [0.84, 1],
      [1, 0.71],
      [1, -0.71],
      [0.84, -1],
      [-0.84, -1],
      [-1, -0.71],
      [-1, 0.71],
    ] as const;
    frame.ribbon(
      p.slate,
      lines.map((t, i) =>
        ring.map(([u, d]) => polar(a, station(...pos(t, u * lip[i]!), z - side * d * thickness))),
      ),
    );
    const forward = z + thickness;
    for (const e of [-1, 1]) {
      bar(p.ivory, pos(0.08, e * 0.84), pos(0.9, e * 0.72), forward, 0.34, 0.52);
      bar(p.iron, pos(0.125, e * 0.59), pos(0.88, e * 0.47), forward + 0.02, 0.28);
    }
    bar(p.iron, pos(0.16, 0), pos(0.835, 0), forward + 0.01, r1 * 0.61, 0.31);
    for (let i = 0; i < 5; i++) {
      const t = 0.19 + i * 0.137;
      bar(p.silver, pos(t, -0.33), pos(t + 0.05, 0.33), forward + 0.23, 0.12);
    }
  }

  frame.loft(
    p.iron,
    a,
    [
      [reach, 792.52, 37, 23],
      [reach, 794, 37, 23],
      [reach, 795.1, 31, 20],
    ],
    131 * side,
  );
  frame.loft(
    p.slate,
    a,
    [
      [reach, 795, 30, 17],
      [reach, 797, 24, 17],
      [reach, 803, 14, 16],
      [reach, 806, 9, 12],
    ],
    131 * side,
  );
  post(131, 794.5, 0, 33, 0.55, 20, p.vermilion);
  for (let d = -1; d <= 1; d += 2) {
    post(131, 793, d * 10.8, 33, 1.25, 1.81, p.iron);
    for (let i = -6; i <= 6; i++) post(131 + 2.35 * i, 793.73, d * 10.8, 1.21, 0.24, 1.77, p.ivory);
    spar(foot, elbow, 4.4, 4.1, d * 5, 1.46);
    spar(elbow, wrist, 3.71, 2.4, d * 2, 1.32);
    bar(p.slate, [116.46, 794.67], [119, 797], d * 5, 2.64, 3.65);
    bar(p.slate, [123.8, 795.5], [119, 797], d * 5, 2.33, 3.48);
    ram([119, 797], [110, 834], d * 5, 1.34);
    ram([135, 800], [124, 824], d * 7.28, 1.11);
    bar(p.iron, [119, 838], [111, 833.6], d * 4.6, 1.74, 2.2);
  }
  ram([117, 839.1], [89, 830], 4.33, 0.93);
  bar(p.slate, [91, 826.6], [89, 830], 3.7, 1.21, 1.53);
  for (const pivot of [foot, elbow, wrist]) {
    const r = pivot === wrist ? 3.08 : 4.7;
    const depth = pivot === wrist ? 3.82 : 7.55;
    axle(p.iron, pivot, -depth, depth, r);
    for (const sign of [-1, 1]) {
      const end = sign * depth;
      axle(p.silver, pivot, end, end + sign * 0.32, 0.83 * r);
      axle(p.dark, pivot, end + sign * 0.32, end + sign * 0.5, 0.64 * r);
      axle(p.slate, pivot, end + sign * 0.5, end + sign * 0.75, 0.49 * r);
      axle(p.iron, pivot, end + sign * 0.75, end + sign * 0.92, 0.25 * r);
      for (let j = 0; j < 8; j++) {
        const phi = (j * turn) / 8;
        post(
          pivot[0] + Math.sin(phi) * r * 0.73,
          pivot[1] + Math.cos(phi) * r * 0.73,
          end + sign * 0.426,
          0.203,
          0.203,
          0.31,
          p.iron,
        );
      }
    }
  }
  for (const x of [76.4, 79.6]) {
    bar(p.silver, [x, 822], [x, 814], 0, 0.6);
    bar(p.iron, [x, 822], [x, 818], 0, 1.02);
  }
  post(78, 814, 0, 10.8, 1.32, 6, p.iron);
  post(78, 814.85, 0, 7.6, 0.86, 5, p.slate);
  post(78, 813.76, 0, 4.5, 0.81, 6.43, p.vermilion);
  for (const d of [-1, 1]) {
    bar(p.ivory, [78 + 4.9 * d, 814], [78 + 5.7 * d, 811.9], 0, 0.94, 4.39);
    post(78 + 5.7 * d, 811.88, 0, 1.38, 0.85, 4.6, p.dark);
    frame.box(p.warm, a, station(78, 813.2, d * 2), 4, 0.45, 1.1);
  }
}
