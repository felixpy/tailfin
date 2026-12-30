import type { Matrix4 } from 'three/webgpu';
import { type Works, ink, ivory, porcelain, slate, trim, span, turn, lerp } from './sky-gate-works';
import { bayWidth, cabins, promenadeDeck } from './sky-gate-cabins';
import { hullShift } from './sky-gate-span';
import { CellPlacement } from './proximity';
import { suitePitch } from './sky-gate-loggias';
import { promenade } from './sky-gate-apron';
import type { Point } from './spec';

const bulkhead = 2160;
const champagne = 0xb3a28b;
const smoke = 0x596464;

function fittings(placements: Matrix4[]) {
  return (
    a: Point,
    b: Point,
    rise: number,
    floors: number,
    cell: (floor: number) => readonly [number, number],
  ) => {
    const c = (b[0] - a[0]) / bayWidth;
    const s = (b[2] - a[2]) / bayWidth;
    const width = Math.hypot(c, s);
    if (s < 0.74) return;
    for (let i = 0; i < floors; i++) {
      if (i > 2 && i !== Math.min(floors - 1, 13)) continue;
      placements.push(
        new CellPlacement(...cell(i)).set(
          c,
          0,
          -s / width,
          (a[0] + b[0]) / 2 - hullShift,
          0,
          rise / suitePitch,
          0,
          a[1] + rise * i,
          s,
          0,
          c / width,
          (a[2] + b[2]) / 2,
          0,
          0,
          0,
          1,
        ),
      );
    }
  };
}

function returns(w: Works) {
  const arc = span(-3712, 3712, 26);
  w.skin(
    'alloy',
    slate,
    arc,
    [-562, 343],
    (z, y) => [bulkhead, y, z],
    (z, y) => [z, y],
  );
  for (const s of [-1, 1]) {
    w.block('plate', porcelain, 2055, -110, s * 3708, 228, 894, 38);
    w.block('alloy', trim, 1952, -110, s * 3676, 21, 867, 29);
  }
  for (const [y, h] of [
    [-551, 1],
    [337, -1],
  ] as const) {
    const fold = [
      [2215, -10],
      [2048, -10],
      [1972, -6],
      [1940, 10],
      [1940, 25],
      [1950, 31],
      [2050, 37],
      [2164, 48],
    ] as const;
    w.skin(
      'plate',
      (_, i) => (i === 4 ? champagne : i >= 5 ? smoke : porcelain),
      arc,
      fold.map((_, i) => i),
      (z, i) => [fold[i]![0], y + h * fold[i]![1], z],
      (z, i) => [z, i * 30],
    );
  }
}

function ribbon(
  w: Works,
  z0: number,
  z1: number,
  base: number,
  height: number,
  depth: number,
  index: number,
  doors: Matrix4[],
) {
  const arc = [0, 0.003, 0.014, 0.044, 0.097, 0.19, 0.331];
  const run = [...arc, 0.5, ...arc.toReversed().map((u) => 1 - u)];
  const front = (u: number, d: number) => {
    const k = Math.abs(2 * u - 1);
    const bend = 1 - Math.sqrt(Math.max(0, 1 - k ** 8));
    return (
      depth + (2110 - depth) * bend + 17 * Math.sin(6.28 * u + index) * Math.sin(Math.PI * u) - d
    );
  };
  const at = (u: number, y: number, d: number): Point => [front(u, d), y, lerp(z0, z1, u)];
  const split =
    index % 3 === 0 ? [0, 0.39, 1] : index % 3 === 1 ? [0, 0.61, 1] : [0, 0.29, 0.69, 1];
  for (let i = 0; i < split.length - 1; i++) {
    const low = base + height * split[i]!,
      high = base + height * split[i + 1]!;
    const recess = 16 * i + 7 * (index % 3);
    const reach = (index + i) % 3 === 0 ? 49 : 34;
    w.fascia(
      run,
      [
        [-51, low - 8, smoke],
        [5, low - 8, 0x8b7e6a],
        [reach - 7, low - 5, 0x6c716f, true],
        [reach - 1.2, low - 1.5, 0xb3b7b4, true],
        [reach - 1.2, low - 0.4, 0x53626a, true],
        [reach, low, porcelain, true],
        [reach, low + 5, 0xe6e4dc, true],
        [reach - 4, low + 6.5, porcelain, true],
        [reach - 5, low + 6.5, porcelain],
      ],
      (u, d, y) => (d === -51 ? [bulkhead + 4, y, lerp(z0, z1, u)] : at(u, y, d - recess)),
    );
    const fascia = high - 8;
    const street = low + 6.5;
    const deck = (u: number, h: number, d: number) => at(u, street + h, d - recess);
    cabins(w, run, deck, {
      height: fascia - street,
      lobby: true,
      flip: false,
      offset: 17 * index + 11 * i,
      joinery: fittings(doors),
    });
    promenadeDeck(w, run, deck, reach - 5, false);
    w.skin('crystal', 0xdae6eb, run, [0, 1.31], (u, h) => at(u, street + h, reach - recess - 6));
    w.skin('alloy', champagne, run, [1.27, 1.4], (u, h) =>
      at(u, street + h, reach - recess - 5.95),
    );
    if (i === split.length - 2) {
      w.fascia(
        run,
        [
          [0, fascia, 0x74624d],
          [reach - 2, fascia, 0x867c6b, true],
          [reach + 1, fascia + 1.9, 0x5f6665, true],
          [reach + 2, fascia + 2.4, porcelain, true],
          [reach + 2, high - 1, 0xd8d9d5, true],
          [reach, high, porcelain, true],
          [-50, high, smoke],
        ],
        (u, d, y) => (d === -50 ? [bulkhead + 4, y, lerp(z0, z1, u)] : at(u, y, d - recess)),
      );
    }
    for (const cap of [0, 1]) {
      const end = at(cap, low, reach - recess);
      w.block(
        'alloy',
        smoke,
        (bulkhead + end[0]) / 2,
        (low + high) / 2,
        end[2],
        bulkhead + 6 - end[0],
        high - low + 3,
        12,
      );
    }
  }
  const side = index % 2 === 0 ? 0 : 1;
  const z = lerp(z0, z1, side);
  w.block('ceramic', porcelain, 2077, base + height / 2, z, 177, height + 26, 47);
  w.block('teak', 0xe8ded2, 1976, base + height / 2, z, 36, height + 23, 33);
  const shaftHeight = height + 22;
  w.skin(
    'rooms',
    0xe9d5bb,
    [-13.2, 13.2],
    [0, shaftHeight],
    (u, v) => [1957, base - 11 + v, z + u],
    (u, v) => [u + 13.2, (v * Math.round(shaftHeight / 3.9) * 3.9) / shaftHeight],
  );
  for (const s of [-1, 0, 1]) {
    w.block(
      'alloy',
      s === 0 ? slate : champagne,
      1956,
      base + height / 2,
      z + s * 14,
      9,
      height + 23,
      s === 0 ? 0.87 : 2.6,
    );
  }
  for (const v of split) {
    w.block('trim', porcelain, 1955, base + v * height, z, 11, 1.3, 33);
  }
}

export function galleries(w: Works, doors: Matrix4[]) {
  returns(w);
  const belts = [
    [-450, 211, 1942, [-3658, -2570, -805, 384]],
    [-189, 192, 1925, [-3658, -1746, -382, 864, 2308, 3655]],
    [53, 221, 1957, [-3655, -2376, -648, 1179, 2850, 3655]],
  ] as const;
  for (const [j, [y, h, depth, cuts]] of belts.entries()) {
    for (let i = 1; i < cuts.length; i++) {
      ribbon(
        w,
        cuts[i - 1]! + 27,
        cuts[i]! - 27,
        y,
        h,
        depth + 31 * Math.cos(i * 2 + j),
        i + 3 * j,
        doors,
      );
    }
  }
  for (const y of [-213, 29]) {
    const stations = span(-3690, 3690, 48);
    const edge = (z: number) => 1888 + 56 * Math.cos(z / 800 + y * 0.003);
    w.fascia(
      stations,
      [
        [2165, -33, 0x5f564a],
        [1995, -33, 0x63594b],
        [66, -25, 0x887660, true],
        [10, -21, 0x998d7a, true],
        [1.4, -14, 0xd9d9d1, true],
        [1.4, -11, 0x54636b, true],
        [0, -10.3, porcelain, true],
        [0, 3, 0xe3e2dc, true],
        [4, 8, porcelain],
        [18, 10, porcelain, true],
        [80, 11, smoke],
        [2165, 18, smoke],
      ],
      (z, d, h) => [d > 1000 ? d : edge(z) + d, y + h, z],
    );
    w.skin('teak', 0xebd3bf, stations, [0, 1], (z, v) => [edge(z) + v * 4, y - 10 + v * 8, z]);
  }
  promenade(w);
}

export function belly(w: Works) {
  const circle = span(0, turn, 48);
  for (const z of [-3050, 3260]) {
    const ring = (a: number, r: number, y: number): Point => [
      2710 + Math.cos(a) * (r + 0.025 * Math.sin(a) * r),
      y,
      z + 1.31 * r * Math.sin(a),
    ];
    const lip = [
      [483, -971, ivory],
      [441, -1011, ivory],
      [361, -1055, ivory],
      [284, -1091, porcelain],
      [223, -1112, porcelain],
      [211, -1116.5, trim],
      [204, -1115, trim],
      [197, -1109, slate],
      [194, -1099, slate],
      [202, -1061, ink],
      [0, -1061, slate],
    ] as const;
    for (const [start, end] of [
      [0, 5],
      [5, 10],
    ] as const) {
      w.skin(
        start === 0 ? 'plate' : 'alloy',
        (_, j) => lip[j]![2],
        circle,
        span(start, end, 5),
        (a, j) => ring(a, lip[j]![0], lip[j]![1]),
        (a, j) => [a * 302, j * 49],
      );
    }
    for (let j = -4; j <= 4; j++) {
      const x = j * 38;
      const spanZ = 1.31 * Math.sqrt(197 ** 2 - x * x);
      w.skin(
        'alloy',
        (i) => (i === 1 ? trim : slate),
        [0, 1, 2],
        [-1, 1],
        (i, v) => [2710 + x + [13, 6, -15][i]!, [-1100, -1106, -1060][i]!, z + v * (spanZ + 11)],
      );
    }
    w.block('alloy', trim, 2710, -1101, z, 409, 14, 17);
  }
  const rail = [
    [-2600, -988, 57],
    [-2400, -1069, 139],
    [-1580, -1091, 184],
    [-540, -1086, 200],
    [880, -1087, 179],
    [2030, -1090, 161],
    [2480, -1064, 114],
    [2810, -988, 51],
  ] as const;
  const curve = span(-1, 1, 14);
  w.skin(
    'plate',
    (_, v) => (Math.abs(v) < 0.16 ? porcelain : ivory),
    rail.map((_, i) => i),
    curve,
    (i, v) => {
      const [z, depth, r] = rail[i]!;
      return [2710 + r * v, lerp(depth, -1017, v * v), z];
    },
    (i, v) => [rail[i]![0], v * 192],
  );
}
