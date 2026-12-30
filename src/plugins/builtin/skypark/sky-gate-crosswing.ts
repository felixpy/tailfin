import { type Works, porcelain, ivory, ink, slate, trim, lerp, span } from './sky-gate-works';
import type { Point } from './spec';

function chord(rear: boolean, t: number, v: number, h: number): Point {
  const sweep = t * t * (2 - t);
  const z = rear ? -3540 - 332 * sweep : -4460 + 219 * sweep;
  const width = rear ? 106 + 39 * t : 177 + 72 * t;
  const cap = 499 - 27 * t * t;
  const belly = (rear ? 363 : 288) - (rear ? 426 : 293) * t ** 3.25;
  return [t * 2180, lerp(belly, cap, h), z + width * v];
}

function carryThrough(w: Works, rear: boolean) {
  const cross = span(0, 1, 36);
  const side = rear ? 1 : -1;
  const reveal = [
    [1, 0.84, ivory],
    [0.988, 0.79, porcelain],
    [0.951, 0.773, trim],
    [0.802, 0.773, slate],
    [0.783, 0.729, ink],
    [0.783, 0.544, ink],
    [0.822, 0.482, slate],
    [0.959, 0.464, trim],
    [0.972, 0.441, porcelain],
  ] as const;
  const inward = [
    [1, 0.84, porcelain],
    [0.988, 0.736, ivory],
    [0.958, 0.705, trim],
    [0.767, 0.705, slate],
    [0.742, 0.631, ink],
    [0.742, 0.441, ink],
    [0.781, 0.382, slate],
    [0.907, 0.358, trim],
  ] as const;
  const shape = [
    [-1, 0.89, porcelain],
    ...(rear
      ? inward.map(([v, h, c]) => [-v, h, c] as const)
      : reveal.map(([v, h, c]) => [-v, h, c] as const)),
    [-0.902, 0.28, ivory],
    [-0.831, 0.145, ivory],
    [-0.659, 0.033, porcelain],
    [-0.574, 0, porcelain],
    [-0.407, 0, porcelain],
    [-0.366, 0.029, trim],
    [-0.346, 0.152, slate],
    [-0.281, 0.223, ink],
    [-0.116, 0.223, ink],
    [-0.106, 0.158, trim],
    [0.106, 0.158, trim],
    [0.116, 0.223, ink],
    [0.281, 0.223, ink],
    [0.346, 0.152, slate],
    [0.366, 0.029, trim],
    [0.407, 0, porcelain],
    [0.574, 0, porcelain],
    [0.659, 0.033, porcelain],
    [0.831, 0.145, ivory],
    [0.902, 0.28, ivory],
    ...(rear ? reveal.toReversed() : inward.toReversed()),
    [1, 1, porcelain],
    [-1, 1, porcelain],
    [-1, 0.89, porcelain],
  ] as const;
  const at = (t: number, v: number, h: number) => chord(rear, t, v, h);
  const rows = shape.map((_, i) => i);
  w.skin(
    'plate',
    (_, i) => shape[i]![2],
    cross,
    rows,
    (t, i) => at(t, shape[i]![0], shape[i]![1]),
    (t, i) => [t * 2180, i * 52],
  );
  const line = (t: number, height: number, depth: number): Point => {
    const [x, y, z] = at(t, side * depth, 0.635);
    return [x, y + height, z];
  };
  const run = cross.filter((t) => t <= 0.92);
  const transfer = (t: number, depth: number, height: number): Point => {
    const [x, y, z] = at(t, -side * depth, 0.526);
    return [x, y + height, z];
  };
  w.skin(
    'rooms',
    ivory,
    run,
    [-9.2, 9.2],
    (t, h) => transfer(t, 0.766, h),
    (t, h) => [t * 2180, h + 9.2],
    rear,
  );
  for (const h of [-10, 10]) {
    w.skin('alloy', trim, run, [0, 1, 2], (t, i) =>
      transfer(t, i === 0 ? 0.727 : 0.898, h + Math.sign(h) * (i === 2 ? 2.3 : 0)),
    );
  }
  w.skin(
    'rooms',
    ivory,
    run,
    [-9.2, 9.2],
    (t, h) => line(t, h, 0.8),
    (t, h) => [t * 2180, h + 9.2],
    !rear,
  );
  for (const h of [-10, 10]) {
    w.skin('alloy', trim, run, [0, 1, 2], (t, i) =>
      line(t, h + i * Math.sign(h) * 1.24, i === 2 ? 0.774 : 0.858),
    );
  }
  const rib = [
    [-1, 0],
    [-1, 0.75],
    [-0.73, 1],
    [0.73, 1],
    [1, 0.75],
    [1, 0],
    [-1, 0],
  ] as const;
  const stations = [
    [0.36, 1.41],
    [0.46, 1.13],
    [0.54, 0.84],
    [0.67, 0.75],
    [0.76, 1],
    [0.835, 1.6],
  ] as const;
  for (const [root, rake] of [
    [0.281, 0.047],
    [0.644, 0.08],
    [0.87, -0.042],
  ] as const) {
    w.skin(
      'alloy',
      (i) => (i === 2 || i === 3 ? porcelain : trim),
      rib.map((_, i) => i),
      stations.map((_, i) => i),
      (i, j) => {
        const [h, width] = stations[j]!;
        const [u, v] = rib[i]!;
        const t = root + rake * ((h - 0.36) / 0.475) + u * width * 0.012;
        const face = j === 0 ? 0.884 : j === stations.length - 1 ? 0.973 : 1.015;
        return at(t, side * lerp(0.757, face, v), h);
      },
    );
  }
  for (const cut of [0.365, 0.756]) {
    w.skin('alloy', trim, [cut - 0.003, cut + 0.003], rows, (t, i) => {
      const [x, y, z] = at(t, shape[i]![0], shape[i]![1]);
      return [x, y - 2.1, z + shape[i]![0] * 3];
    });
  }
}

function bearing(w: Works, rear: boolean, station: number, width: number) {
  const edge = [
    [0.39, 0.28, slate],
    [0.4, 0.03, trim],
    [0.49, -0.045, porcelain],
    [0.65, -0.045, porcelain],
    [0.85, 0.023, trim],
    [1.035, 0.157, trim],
    [1.064, 0.223, porcelain],
    [1.064, 0.341, porcelain],
    [0.979, 0.393, trim],
    [0.64, 0.393, slate],
    [0.39, 0.28, slate],
  ] as const;
  const side = rear ? -1 : 1;
  const bands = [-1, -0.89, -0.76, 0.76, 0.89, 1];
  w.skin(
    'ceramic',
    (u, i) => (Math.abs(u) === 0.89 ? slate : edge[i]![2]),
    bands,
    edge.map((_, i) => i),
    (u, i) => {
      const t = station + width * u;
      const [v, h] = edge[i]!;
      if (Math.abs(u) === 1) return chord(rear, t, side * 0.52, 0.277);
      const lift = Math.abs(u) === 0.89 ? 0.926 : 1;
      return chord(rear, t, side * lerp(0.49, v, lift), lerp(0.29, h, lift));
    },
  );
}

function diaphragms(w: Works) {
  bearing(w, false, 0.06, 0.049);
  bearing(w, false, 0.4755, 0.087);
  bearing(w, false, 0.786, 0.049);
  for (const t of [0.276, 0.661]) bearing(w, true, t, 0.063);
  const section = [
    [-1, 0.81],
    [-0.79, 1],
    [0.79, 1],
    [1, 0.81],
    [1, 0.55],
    [0.72, 0.46],
    [0.72, -0.57],
    [1, -0.57],
    [1, -0.78],
    [0.64, -1],
    [-0.64, -1],
    [-1, -0.78],
    [-1, -0.57],
    [-0.72, -0.57],
    [-0.72, 0.46],
    [-1, 0.55],
    [-1, 0.81],
  ] as const;
  const stations = [
    [0, 2.25],
    [0.12, 1.54],
    [0.26, 1.05],
    [0.53, 0.92],
    [0.78, 1.08],
    [0.9, 1.42],
    [1, 2.18],
  ] as const;
  for (const [from, to] of [
    [0.06, 0.276],
    [0.443, 0.276],
    [0.508, 0.661],
    [0.786, 0.661],
  ] as const) {
    const p = chord(false, from, 0.48, 0.306),
      q = chord(true, to, -0.49, 0.306);
    const dx = q[0] - p[0],
      dz = q[2] - p[2],
      length = Math.hypot(dx, dz);
    w.skin(
      'alloy',
      (_, j) =>
        j === 6 || j === 5 || j === 13 || j === 14 ? slate : j === 9 || j === 10 ? porcelain : trim,
      stations.map((_, i) => i),
      section.map((_, j) => j),
      (i, j) => {
        const [t, flare] = stations[i]!;
        const [u, v] = section[j]!;
        if (t === 0 || t === 1) {
          const end = chord(t === 1, lerp(from, to, t) + u * 0.025, t === 1 ? -0.49 : 0.48, 0.35);
          return [end[0], end[1] + v * 26 * Math.sqrt(flare), end[2]];
        }
        const shift = (u * 26 * flare) / length;
        return [
          lerp(p[0], q[0], t) + dz * shift,
          lerp(p[1], q[1], t) + v * 26 * Math.sqrt(flare),
          lerp(p[2], q[2], t) - dx * shift,
        ];
      },
      (i, j) => [stations[i]![0] * length, j * 14],
    );
  }
}

export function crosswing(w: Works) {
  carryThrough(w, false);
  carryThrough(w, true);
  diaphragms(w);
}
