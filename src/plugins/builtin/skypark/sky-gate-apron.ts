import { type Works, ivory, porcelain, trim, slate, span, lerp } from './sky-gate-works';
import { glazing } from './sky-gate-glazing';
import type { Point } from './spec';

const brass = 0xb19671;
const floor = -464;
const end = 3650;
const start = 1494;

function front(z: number) {
  const u = (z - start) / (end - start);
  return (
    2102 - 485 * Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.72) - 46 * Math.sin(2 * Math.PI * u)
  );
}

function sweep(w: Works, run: number[], base: number) {
  const girder = [
    [0, -14, 0x83796b],
    [6, -23, porcelain],
    [34, -36, porcelain],
    [96, -56, 0xbfbab1],
    [192, -63, 0x887c6a],
    [390, -48, 0x564e43],
    [513, -36, slate],
  ] as const;
  w.skin(
    'plate',
    (_, i) => girder[i]![2],
    run,
    girder.map((_, i) => i),
    (z, i) => [lerp(front(z), 2172, girder[i]![0] / 513), base + girder[i]![1], z],
    (z, i) => [z, girder[i]![0]],
  );
  for (let z = 1640; z < 3440; z += 91) {
    const x = front(z);
    const curve = [
      [x + 11, base - 24],
      [x + 57, base - 57],
      [x + 132, base - 75],
      [Math.max(x + 134, 1940), -549],
    ] as const;
    for (let j = 0; j < curve.length - 1; j++) {
      const [ax, ay] = curve[j]!,
        [bx, by] = curve[j + 1]!;
      w.beam('alloy', trim, [ax, ay, z], [bx, by, z], 7, 8);
    }
  }
  w.fascia(
    run,
    [
      [0, -14, 0xa9b0b0],
      [-3, -10, porcelain, true],
      [-3, -8.6, trim, true],
      [-0.6, -8.1, 0x34404a],
      [-0.6, -6.25, 0x293846, true],
      [-2, -5.81, 0xb0b9bd, true],
      [-2, -0.61, 0xdeddd4, true],
      [0, 0, trim, true],
      [9, 0, porcelain],
    ],
    (z, d, h) => [front(z) + d, base + h, z],
  );
  const band = [9, 16, 29, 65, 78, 95, 133, 214];
  w.skin(
    'paving',
    (_, d) => (d === 29 || d === 95 ? 0x986e49 : d >= 78 ? 0x7b6d5a : 0xd3bea2),
    run,
    band,
    (z, d) => [lerp(front(z) + 9, 2165, (d - 9) / 205), base, z],
  );
}

function tiers(w: Works, run: number[]) {
  const balcony = (level: number, d: number, deep: number, scale: number) => {
    const x = (z: number, v: number) => lerp(front(z) + d, front(z) + deep, v / 180);
    w.fascia(
      run,
      [
        [180, -5, 0x73533b],
        [24, -4.9, 0x9b7753],
        [6, -4.2, 0x84745d, true],
        [0.4, -3.68, 0x57616a, true],
        [-0.5, -3.2, 0xb5babb, true],
        [-1, -0.68, 0xe1ded6, true],
        [0, 0, porcelain, true],
        [15, 0, 0xc5b7a3],
        [180, 0, 0x96856c],
      ],
      (z, offset, h) => [x(z, offset), floor + level + h * scale, z],
    );
    w.skin('teak', 0xefe5d4, run, [0, 1], (z, v) => [
      x(z, 25 + v * 143),
      floor + level - 5.05 * scale,
      z,
    ]);
    if (level === 98) return;
    w.skin('crystal', 0xe4f7ff, run, [0, 1.35], (z, v) => [x(z, 2), floor + level + v, z]);
    w.skin('alloy', brass, run, [1.28, 1.39], (z, h) => [x(z, 2) - 0.07, floor + level + h, z]);
  };
  for (const [h, x] of [
    [0, 41],
    [28, 57],
    [57, 92],
  ] as const) {
    const y = floor + h;
    const top = h === 57 ? 93 : h + 25;
    w.skin(
      'rooms',
      (_, v) => (v === 0 ? 0x675f55 : v === 1 ? 0x6a6a62 : 0xe9d9bf),
      run,
      [0, 0.3, 0.75, 1],
      (z, v) => [front(z) + x + 42, y + v * (top - h), z],
      (z, v) => [z, v * Math.round((top - h) / 3.9) * 3.9],
    );
    const floors = Math.round((top - h) / 3.9);
    const edge = run.filter((_, i) => i % 3 === 0);
    for (let i = 2; i < floors; i += 2) {
      const level = y + (i * (top - h)) / floors;
      w.skin(
        'ceramic',
        (_, j) => (j === 0 ? 0x937356 : porcelain),
        edge,
        [0, 1, 2],
        (z, j) => [front(z) + x + (j === 0 ? 43 : 29), level + (j === 2 ? 0.36 : -0.28), z],
      );
      w.skin('crystal', ivory, edge, [0.31, 1.63], (z, dy) => [front(z) + x + 30, level + dy, z]);
    }
    for (let z = 1750; z < 3180; z += 16) {
      w.skin('teak', 0xdbcfbd, [0, 1, 2, 3], [0, top - h], (i, dy) => [
        front(z) + x + (i === 0 || i === 3 ? 43 : 36),
        y + dy,
        z + (i < 2 ? -0.54 : 0.54),
      ]);
    }
    if (h) balcony(h, x - 36, x + 62, 0.88);
  }
  balcony(98, -7, 183, 1.78);
}

function canopy(w: Works, run: number[]) {
  const glass = (z: number, h: number): Point => [front(z) + 1.8 + h * 0.173, floor + h, z];
  glazing(w, run, glass, [0, 26.5, 55.5, 91], 20.5, 6);
  for (const z of [start, end]) {
    const edge = (h: number) => glass(z, h);
    w.quad('alloy', slate, edge(0), [2162, floor, z], [2162, floor + 91, z], edge(91));
    w.beam('alloy', brass, edge(0), edge(91), 1.25, 1.2);
  }
  const stages = [
    [16, 0, 0, 2.62, 2.95],
    [19, 19, 0, 1.95, 1.73],
    [24, 51, 0, 2.19, 2.25],
    [25, 62, 0.76, 1.9, 3.9],
    [26.5, 73, 4.2, 1.59, 4.02],
    [28, 84, 12.6, 1.43, 4.67],
    [29, 90.2, 16.2, 1.87, 5.63],
  ] as const;
  const section = [
    [-1, 0],
    [-1, 0.62],
    [-0.57, 1],
    [0.59, 1],
    [1, 0.65],
    [1, 0],
    [-1, 0],
  ] as const;
  for (let z = 1564; z < 3590; z += 82) {
    const at = (d: number, h: number, shift = 0): Point => [
      front(z + shift) + d,
      floor + h,
      z + shift,
    ];
    w.block('alloy', brass, front(z) + 16.27, floor + 1.48, z, 6.9, 3.3, 6.85);
    for (const s of [-1, 1]) {
      const arm = (i: number, j: number): Point => {
        const [depth, h, offset, r, width] = stages[j]!;
        const [u, v] = section[i]!;
        return at(depth + u * r, h, s * (offset + v * width));
      };
      w.skin(
        'ceramic',
        (_, j) => (j === 0 || j === 6 ? trim : 0xc2c5c1),
        [0, 1, 2, 3, 4, 5],
        [0, 1, 2, 3, 4, 5, 6],
        arm,
        undefined,
        s < 0,
      );
      w.skin('ceramic', 0x919da1, [5, 6], [2, 3, 4, 5, 6], arm, undefined, s < 0);
      w.beam('alloy', brass, at(25, 89.4, s * 18), at(54, 89.4, s * 18), 7.1, 2.5);
    }
  }
}

function salon(w: Works) {
  for (const dz of [1922, 2148, 2510, 2756, 2892, 2984]) {
    for (const h of [0, 28]) {
      const level = floor + h;
      const offset = h === 0 ? 24 : 33;
      for (let i = 0; i < 5; i++) {
        const z = dz + i * 7.6;
        const x = front(z) + offset;
        for (const side of [-1, 1]) {
          const t = z + side * 1.33;
          w.block('teak', porcelain, x, level + 0.19, t, 3.86, 0.38, 0.87);
          w.block('ceramic', i % 2 ? 0xc3b093 : 0xdbcbbb, x, level + 0.49, t, 3.86, 0.25, 0.98);
          w.block('ceramic', 0xb29b79, x, level + 0.89, t + 0.39 * side, 3.86, 0.66, 0.22);
        }
        w.block('alloy', brass, x, level + 0.35, z, 0.38, 0.7, 0.46);
        w.block('teak', ivory, x, level + 0.72, z, 2.45, 0.1, 1.13);
      }
    }
  }
}

function crown(w: Works, run: number[]) {
  const strip = (z: number, d: number, y: number): Point => [front(z) + d, floor + y, z];
  w.fascia(
    run,
    [
      [-7, 98, 0x717c80, true],
      [-6.3, 98.65, slate, true],
      [-6.3, 99.2, slate, true],
      [-7, 99.45, 0xd6d1c5, true],
      [-7, 101.8, 0xe5e2d8, true],
      [-2, 103, porcelain, true],
      [12, 103, trim, true],
      [12, 101.5, slate],
      [18, 101.5, slate, true],
      [18, 103, trim, true],
      [98, 103, 0xaf9c7b],
      [108, 105, 0x97866e],
      [117, 109, brass],
      [125, 114, slate],
      [145, 123, slate],
    ],
    strip,
  );
  w.skin('teak', 0xdfd5c5, run, [0, 1], (z, i) => strip(z, 19 + 79 * i, 103.12));
  glazing(w, run, (z, h) => strip(z, 1.8 + (h * 3) / 13, 103 + h), [0, 13], 14.4, 4);
  for (const [from, to] of [
    [1680, 2070],
    [2142, 2580],
    [2690, 3140],
    [3235, 3570],
  ] as const) {
    const stations = span(from, to, 28);
    const curve = (z: number) =>
      Math.max(0, Math.sin(((z - from) * Math.PI) / (to - from))) ** 0.63;
    const at = (z: number, h: number, d: number): Point => strip(z, 99 - 62 * curve(z) + d, h);
    w.skin('crystal', 0xe6eee5, stations, [103, 130], (z, h) => at(z, h, 0.85 + (h - 103) * 0.15));
    const lip = [
      [46, 130, 0x5f4736],
      [0, 130, 0x8f7354],
      [-3, 131, brass],
      [-4, 134, ivory],
      [-2, 136, porcelain],
      [14, 136, 0xb0a28f],
      [158, 132, 0x655b4d],
    ] as const;
    const edge = (z: number, i: number) =>
      i === lip.length - 1 ? strip(z, 145.5, lip[i]![1]) : at(z, lip[i]![1], lip[i]![0]);
    const profile = lip.map((_, i) => i);
    w.skin('ceramic', (_, j) => lip[j]![2], stations, profile, edge);
    for (const z of [from, to]) {
      w.skin('ceramic', porcelain, profile.slice(1), [0, 1], (i, v) =>
        v === 0 ? edge(z, 0) : edge(z, i),
      );
      const turn = [
        [120, 9],
        [106, 9],
        [102, 7],
        [101, 4],
        [102, 1.5],
        [106, 0],
        [120, 0],
        [146, 0],
      ] as const;
      const face = (i: number, h: number): Point =>
        strip(z + (z === from ? 1 : -1) * turn[i]![1], turn[i]![0], h);
      w.skin(
        'teak',
        porcelain,
        turn.map((_, i) => i),
        [103, 130.2],
        face,
      );
      w.beam('alloy', brass, face(5, 103), face(5, 130), 0.85, 1.3);
    }
    w.skin('teak', 0xe7cbb2, stations, [0, 1], (z, d) => at(z, 129.8, 5 + 38 * d));
    w.skin(
      'rooms',
      (_, v) => (v === 1 ? 0x34454f : 0xa99378),
      stations,
      [0, 0.53, 1],
      (z, h) => at(z, 103 + 27 * h, 24),
      (z, h) => [z, 7 * 3.9 * h],
    );
    for (let z = from + 8; z < to; z += 24.5) {
      const foot = at(z, 103, 0.9);
      const head = at(z, 131, 5);
      w.beam('alloy', brass, foot, head, 1.3, 1.4);
      w.beam('teak', ivory, at(z, 104, 20), at(z, 131, 20), 3.2, 3.8);
    }
  }
  const band = [0, 0.06, 0.48, 0.89, 1];
  w.skin(
    'rooms',
    (_, v) => (v === 0 ? 0x53626c : v === 1 ? 0x364049 : 0xb9c2bf),
    run,
    band,
    (z, v) => [front(z) + 145 + 0.8 * v, floor + 123 + v * 86, z],
    (z, v) => [z, v * 22 * 3.9],
  );
  const rows = run.filter((_, i) => i % 3 === 0);
  for (const h of [131, 150, 170, 190]) {
    w.skin(
      'ceramic',
      (_, i) => (i === 0 ? brass : porcelain),
      rows,
      [0, 1, 2],
      (z, i) => strip(z, i === 0 ? 150 : 138, h + (i === 2 ? 0.54 : -0.39)),
    );
  }
  w.fascia(
    run,
    [
      [145.8, 209, slate],
      [125, 207, 0x6d4d36, true],
      [111, 208, 0x776b59, true],
      [109, 210, porcelain, true],
      [109, 218, 0xe6e2d8, true],
      [129, 226, porcelain, true],
      [315, 227, slate],
    ],
    (z, d, h) => [d === 315 ? 2176 : front(z) + d, floor + h, z],
  );
  for (let z = 1825; z < 3240; z += 68)
    w.beam(
      'alloy',
      brass,
      [front(z) + 141, floor + 121, z],
      [front(z) + 143, floor + 212, z],
      5.8,
      1.1,
    );
}

export function promenade(w: Works) {
  const run = span(0, 1, 90).map((t) =>
    lerp(start, end, lerp(t, (1 - Math.cos(Math.PI * t)) / 2, 0.56)),
  );
  sweep(w, run, floor);
  tiers(w, run);
  canopy(w, run);
  salon(w);
  crown(w, run);
}
