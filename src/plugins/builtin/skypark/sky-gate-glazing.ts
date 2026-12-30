import { type Works, slate, trim, lerp } from './sky-gate-works';
import type { Point } from './spec';

export function ovalWindow(
  w: Works,
  ring: number[],
  face: (angle: number, radius: number, depth: number) => Point,
  lip: number,
  plane: number,
  horizontal: number,
) {
  const center = face(0, 0, plane);
  const edge = face(horizontal, 1, plane);
  const dx = edge[0] - center[0],
    dz = edge[2] - center[2];
  const radius = Math.hypot(dx, dz);
  const inset = 1 - 0.39 / radius;
  const support = [
    [1.19, -0.55, 0x1d2831],
    [1.152, lip * 0.37, 0x687989],
    [1.059, lip - 0.22, 0xc1c6c5],
    [1, lip, 0x9faaa9],
    [inset, lip - 0.09, 0x47545c],
    [inset - 0.016, plane - 0.12, 0x16252e],
  ] as const;
  w.skin(
    'alloy',
    (_, i) => support[i]![2],
    ring,
    support.map((_, i) => i),
    (angle, i) => face(angle, support[i]![0], support[i]![1]),
    (angle, i) => [angle * radius, i * 0.62],
  );
  const pane = (angle: number, distance: number) =>
    face(angle, distance * inset, plane + 0.28 * (1 - distance ** 2));
  w.skin(
    'glass',
    (angle, distance) => {
      if (distance === 1) return 0x07141b;
      if (distance === 0.944) return 0x607b80;
      if (distance === 0.895) return 0x142938;
      const height = (pane(angle, distance)[1] - center[1]) / radius;
      return height > 0.27 ? 0x183144 : height < -0.27 ? 0x385667 : 0x244359;
    },
    ring,
    [0, 0.63, 0.895, 0.944, 1],
    pane,
    (angle, distance) => {
      const [x, y, z] = pane(angle, distance);
      const along = ((x - center[0]) * dx + (z - center[2]) * dz) / radius;
      return [center[0] + center[2] + along, y];
    },
  );
}

export function glazing(
  w: Works,
  run: number[],
  face: (z: number, h: number) => Point,
  levels: readonly number[],
  spanM: number,
  leaves: number,
) {
  const front = (z: number) => face(z, 0)[0];
  const arc = [0];
  for (const [i, z] of run.entries()) {
    if (!i) continue;
    const previous = run[i - 1]!;
    arc.push(arc[i - 1]! + Math.hypot(z - previous, front(z) - front(previous)));
  }
  const length = arc.at(-1)!;
  const bays = Math.round(length / spanM);
  const pitch = length / bays;
  const height = levels.at(-1)!;
  const rows = [0];
  for (let i = 1; i < levels.length; i++) {
    rows.push(rows[i - 1]! + Math.round((levels[i]! - levels[i - 1]!) / 4.65));
  }
  const point = (i: number, h: number, offset: number): Point => {
    const [x, y, z] = face(run[i]!, h);
    return [x + offset, y, z];
  };
  const along = run.map((_, i) => i);
  w.skin(
    'canopy',
    0xffffff,
    along,
    levels.map((_, i) => i),
    (i, j) => point(i, levels[j]!, 0),
    (i, j) => [(1248 * leaves * arc[i]!) / pitch, 912 * rows[j]!],
  );
  const stop = [
    [-0.34, 0.09, slate],
    [-0.31, -0.12, 0x35434b],
    [-0.17, -0.16, trim],
    [-0.14, -0.29, 0xb6b7ad],
    [0.14, -0.29, 0x929d9c],
    [0.17, -0.16, trim],
    [0.31, -0.12, 0x35434b],
    [0.34, 0.09, slate],
  ] as const;
  const profile = stop.map((_, j) => j);
  const factor = height > 20 ? 1 : 0.62;
  for (const h of levels) {
    const seat = Math.max(0.33 * factor, Math.min(height - 0.33 * factor, h));
    w.skin(
      'alloy',
      (_, j) => stop[j]![2],
      along,
      [0, 3, 4, 7],
      (i, j) => point(i, seat + stop[j]![0] * factor, stop[j]![1] * factor),
      (i, j) => [arc[i]!, j * 0.12],
    );
  }
  let segment = 0;
  for (let k = 1; k < bays; k++) {
    const station = k * pitch;
    while (arc[segment + 1]! < station) segment++;
    const t = (station - arc[segment]!) / (arc[segment + 1]! - arc[segment]!);
    const a = run[segment]!,
      b = run[segment + 1]!;
    const z = lerp(a, b, t);
    const theta = Math.atan2(front(b) - front(a), b - a);
    const mullion = (j: number, h: number): Point => {
      const [u, v] = stop[j]!;
      const x = lerp(face(a, h)[0], face(b, h)[0], t);
      return [
        x + factor * (Math.sin(theta) * u + Math.cos(theta) * v),
        face(a, h)[1],
        z + factor * (Math.cos(theta) * u - Math.sin(theta) * v),
      ];
    };
    w.skin(
      'alloy',
      (j) => stop[j]![2],
      profile,
      [0.22 * factor, height - 0.22 * factor],
      mullion,
      (j, h) => [j * 0.12, h],
    );
  }
}
