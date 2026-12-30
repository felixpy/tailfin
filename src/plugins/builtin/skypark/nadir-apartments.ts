import type { Frame } from './nadir-frame';
import { coating, course, shellPoint, hull } from './nadir-curve';
import { storey } from './nadir-residences';

interface Bay {
  low: number;
  high: number;
  azimuth: number;
  arc: number;
  phase: number;
}

export function bay(frame: Frame, shape: Bay) {
  const p = frame.paint;
  const { low, high, azimuth, arc, phase } = shape;
  const count = 32;
  const first = 5,
    last = 27;
  const height = (high - low) / count;
  const detail = low > 450 ? 21 : 15;
  const rows = Array.from({ length: count + 1 }, (_, i) => i);
  const corners = [0.048, 0.22, 0.56];
  const slots = [
    first,
    ...corners.map((u) => first + u),
    ...rows.slice(first + 1, last),
    ...corners.toReversed().map((u) => last - u),
    last,
  ];
  const perimeter = [...rows.slice(0, first), ...slots, ...rows.slice(last + 1)];
  const wall = coating(azimuth);
  function edge(i: number, offset = 0) {
    const t = (i - first) / (last - first);
    const v = i + ((1 - 2 * t) * offset) / height;
    const left = azimuth - arc / 2,
      right = azimuth + arc / 2;
    const s = Math.max(-1, Math.min(1, t * 2 - 1));
    const span = 0.427 - 0.136 * (1 - Math.sqrt(1 - Math.abs(s) ** 6));
    const center = 0.5;
    const margin = offset / ((right - left) * hull(low + v * height));
    return {
      y: low + v * height,
      left,
      right,
      a: course(left, right, center - span + margin),
      b: course(left, right, center + span - margin),
    };
  }
  function band(i: number, fraction: number, depth = 0, offset = 0) {
    const { y, a, b } = edge(i, offset);
    return shellPoint(course(a, b, fraction), y, depth);
  }
  function full(i: number, depth = 0, offset = 0, divisions = detail) {
    return Array.from({ length: divisions + 1 }, (_, k) => band(i, k / divisions, depth, offset));
  }
  for (const sign of [-1, 1]) {
    frame.ribbon(
      p.white,
      perimeter.map((i) => {
        const { y, left, right, a, b } = edge(i);
        const x = sign === 1 ? b : left;
        const z = sign === 1 ? right : a;
        const line = Array.from({ length: 6 }, (_, j) => shellPoint(course(x, z, j / 5), y));
        if (!Number.isInteger(i)) {
          const corner = (n: number) => {
            const row = edge(n);
            return shellPoint(sign === 1 ? row.right : row.left, row.y);
          };
          line[sign === 1 ? 5 : 0] = corner(Math.floor(i)).lerp(corner(Math.ceil(i)), i % 1);
        }
        return line;
      }),
      [],
      wall,
    );
  }
  frame.ribbon(
    p.white,
    rows.slice(0, first + 1).map((i) => full(i)),
    [],
    wall,
  );
  frame.ribbon(
    p.white,
    rows.slice(last).map((i) => full(i)),
    [],
    wall,
  );
  function loop(d: number, margin: number) {
    return [
      ...full(first, d, margin),
      ...slots.slice(1, -1).map((i) => band(i, 1, d, margin)),
      ...full(last, d, margin).toReversed(),
      ...slots
        .slice(0, -1)
        .toReversed()
        .map((i) => band(i, 0, d, margin)),
    ];
  }
  frame.ribbon(
    p.slate,
    [loop(0, 0), loop(-0.14, 0.22), loop(-0.11, 0.57), loop(0.14, 0.8)],
    [0.54, 0.96, 0.87, 0.72],
  );
  frame.ribbon(p.silver, [loop(0.14, 0.8), loop(0.19, 0.96), loop(0.36, 1.07)], [0.83, 0.92, 0.58]);
  frame.ribbon(
    p.iron,
    [loop(0.36, 1.07), loop(1.29, 1.16), loop(1.41, 1.32), loop(9.26, 1.3)],
    [0.64, 0.31, 0.46, 0.24],
  );
  frame.ribbon(
    p.pressureGlass,
    slots.map((i) => full(i, 1.49, 1.29)),
    [],
    (point, n) => {
      const shade = wall(point, n)[2];
      const bottom = low + first * height + 1.29;
      const head = low + last * height - 1.29;
      const reveal = Math.min(point.y - bottom, head - point.y);
      return [point.y - bottom, head - point.y, shade * (1 - 0.34 / (1 + (reveal / 1.6) ** 2))];
    },
  );
  const core = rows.slice(first, last + 1).filter((_, k) => k % 2 === 0 || k < 4 || k > 18);
  frame.ribbon(
    p.dark,
    core.map((i) => full(i, 8.92, 1.3, (detail * 2) / 3)),
  );
  for (let j = 1; j < detail; j++) {
    const f = j / detail;
    const seal = (j % 4 === 0 ? 0.21 : 0.083) / (arc * hull((low + high) / 2));
    frame.ribbon(
      p.iron,
      slots.map((i) => [band(i, f - seal, 1.36, 1.29), band(i, f + seal, 1.36, 1.29)]),
    );
    if (j % 3) continue;
    const panel = core.map((i) => [band(i, f, 2.86, 1.29), band(i, f, 9.12, 1.29)]);
    frame.ribbon(p.slate, panel);
    frame.ribbon(
      p.slate,
      panel.map((line) => line.toReversed()),
    );
  }
  const pitch = height - 2.6 / (last - first);
  const usable = (last - first) * pitch;
  const levels = Math.floor(usable / storey);
  const origin = first + ((usable - levels * storey) * 0.5) / pitch;
  const slab = (i: number, d: number) => full(i, d, 1.3, (detail * 2) / 3);
  let level = 0;
  for (let floor = 0; level < levels; floor++) {
    const hash = (floor * 11 + phase * 5) % 23;
    const hall = Math.min(levels - level, hash % 4 === 1 ? 2 : hash === 6 ? 3 : 1);
    const base = origin + (level * storey) / pitch;
    level += hall;
    const top = origin + (level * storey) / pitch;
    if (level < levels) {
      frame.ribbon(
        p.iron,
        [
          slab(top, 9.2),
          slab(top, 2.43),
          slab(top + 0.17 / pitch, 2.43),
          slab(top + 0.17 / pitch, 9.2),
        ],
        [0.21, 0.48, 0.49, 0.42],
      );
    }
    for (let j = 0; j < detail / 3; j++) {
      const seed = (hash + j * 17) % 13;
      if (seed % 4 === 0) continue;
      const center = (j * 3 + 1.5) / detail;
      const range = (hall > 1 ? 1.08 : 0.52 + 0.15 * (seed % 3)) / detail;
      const room = (i: number, d: number) => [
        band(i, center - range, d, 1.3),
        band(i, center + range, d, 1.3),
      ];
      const power = (hall > 1 ? 0.52 : 0.38) * (0.54 + (0.46 * seed) / 12);
      const offset = ((seed % 2 === 0 ? 1 : -1) * 0.47) / detail;
      const join = center + offset;
      const door = (i: number) => [
        band(i, join - 0.16 / detail, 7.94, 1.3),
        band(i, join + 0.16 / detail, 7.94, 1.3),
      ];
      frame.ribbon(p.dark, [door(base), door(base + 2.37 / pitch)]);
      if (seed % 3 !== 1) {
        const counter = (i: number, d: number) => [
          band(i, center - offset - 0.37 / detail, d, 1.3),
          band(i, center - offset + 0.37 / detail, d, 1.3),
        ];
        const surface = base + 1.04 / pitch;
        frame.ribbon(
          p.slate,
          [counter(base, 4.92), counter(surface, 4.92), counter(surface, 5.67)],
          [0.27, 0.82, 0.74],
        );
        frame.ribbon(p.ivory, [counter(surface - 0.028, 4.87), counter(surface, 4.87)]);
      }
      frame.ribbon(
        seed === 2 ? p.cool : p.warm,
        [
          room(base + 0.04, 8.21),
          room(top - 0.28, 8.28),
          room(top - 0.14, 7.29),
          room(top - 0.12, 6.57),
          room(top - 0.09, 5.29),
        ],
        [0.012, power * 0.32, power * 0.74, power, 0.039],
      );
    }
  }
}
