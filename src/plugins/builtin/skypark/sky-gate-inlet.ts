import { ivory, porcelain, slate, trim, ink, span, turn, lerp, type Works } from './sky-gate-works';
import type { Point } from './spec';
import { spanX } from './sky-gate-span';

const mid = -544;
const half = 248;
const throatX = 2764;
const throatY = -483;
export const fans = [throatX - 265, throatX + 265].map(spanX);
export const intakeY = throatY;
export const intakeZ = -4278;
export const inletRows = span(-Math.PI / 2, Math.PI / 2, 30).map((t) => mid + half * Math.sin(t));
export function mouth(y: number) {
  const h = Math.min(1, Math.abs((y - mid) / half));
  return 1.075 * Math.max(0, 1 - h * h) ** 0.34;
}

export function inlet(w: Works, levels: number[], bow: (theta: number, y: number) => Point) {
  const rows = levels.filter((y) => y >= mid - half && y <= mid + half);
  const run = rows.map((_, i) => i);
  const plate = [
    [0, 0, 0, ivory],
    [0.012, 6, 7, porcelain],
    [0.016, 8, 9, 0x88969b],
    [0.019, 13, 9, 0x3c4c53],
    [0.023, 16, 10, 0x38474f],
    [0.026, 15, 12, 0xa6afae],
    [0.042, 28, 19, 0xb2bab9],
    [0.062, 51, 24, 0x76838b],
    [0.083, 93, 26, slate],
    [0.15, 154, 22, 0x35404a],
    [0.37, 210, 12, 0x232e36],
    [0.71, 0, 0, 0x28353d],
    [1, 0, 0, slate],
  ] as const;
  const lips: Point[][] = [];
  for (const side of [-1, 1]) {
    const wall = (i: number, j: number): Point => {
      const y = rows[i]!;
      const q = (y - mid) / half;
      const width = mouth(y) / 1.075;
      const [x, h, z] = bow(side * mouth(y), y);
      const [t, recess, roll] = plate[j]!;
      const aft = lerp(z, -4550, t);
      return [
        lerp(x, throatX + side * 531 * width, t) - side * width * roll,
        lerp(h, throatY + q * 215, t) - q * roll,
        aft + recess * (1 - t) * Math.min(1, (-4550 - z) / 400),
      ];
    };
    if (side < 0) for (const i of [0, rows.length - 1]) lips.push(plate.map((_, j) => wall(i, j)));
    for (const profile of [
      [0, 1, 2],
      [2, 3, 4, 5],
      [5, 6, 7, 8, 9, 10, 11, 12],
    ]) {
      w.skin(
        'alloy',
        (_, j) => plate[j]![3],
        run,
        profile,
        wall,
        (i, j) => [rows[i]!, wall(i, j)[2]],
        side < 0,
      );
    }
    const throat = run.map((i) => wall(i, plate.length - 1));
    for (const y of span(1, -1, 21).slice(1)) throat.push([throatX, throatY + y * 215, -4550]);
    const fan = throatX + side * 265;
    const overlap = throat.map((_, i) => i);
    const angle = (i: number) => Math.atan2(throat[i]![1] - throatY, throat[i]![0] - fan);
    const stator = (a: number, r: number, z: number): Point => [
      fan + r * Math.cos(a),
      throatY + r * Math.sin(a),
      z,
    ];
    const flare = (i: number, r: number, z: number) => stator(angle(i), r, z);
    w.skin(
      'alloy',
      (_, j) => [slate, 0x65737a, trim, 0x62707a, ink][j]!,
      overlap,
      [0, 1, 2, 3, 4],
      (i, j) => {
        if (j === 0) return throat[i]!;
        if (j === 1) return flare(i, 202, -4478);
        if (j === 2) return flare(i, 191, -4457);
        if (j === 3) return flare(i, 184, -4431);
        return flare(i, 182, -4327);
      },
    );
    const circle = span(0, turn, 56);
    w.skin('alloy', slate, circle, [0, 1], (a, t) => stator(a, 182 + 5 * t, -4329 + 110 * t));
    w.skin('alloy', ink, circle, [0, 1], (a, t) => stator(a, 187 * t, -4219));
    const bearing = [
      [0, -4475, slate],
      [11, -4474, trim],
      [25, -4468, 0x69737b],
      [36, -4460, 0x67727b],
      [44, -4451, 0x646f78],
      [49, -4442, trim],
      [50, -4440, 0x937c61],
      [50, -4437, 0xc3a373],
      [50, -4436, ink],
      [49, -4434, ink],
      [51, -4432, trim],
      [52, -4429, slate],
      [53, -4402, slate],
      [52, -4398, ink],
      [44, -4395, ink],
      [0, -4395, ink],
    ] as const;
    w.skin(
      'alloy',
      (_, i) => bearing[i]![2],
      circle,
      bearing.map((_, i) => i),
      (a, i) => stator(a, bearing[i]![0], bearing[i]![1]),
    );
    const blade = [
      [-0.027, 23, slate],
      [-0.048, 10, slate],
      [-0.027, 3, 0x6d7880],
      [0, 0, 0xb2b5ae],
      [0.029, 3, trim],
      [0.037, 10, slate],
      [0.01, 23, slate],
      [-0.027, 23, slate],
    ] as const;
    for (const j of [0, 1, 2, 3, 4]) {
      const a = (j * turn) / 5 + Math.PI * 0.5;
      const point = (r: number, k: number): Point => {
        const [sweep, chord] = blade[k]!;
        const fillet = 1 + 2.5 * (1 - r) ** 18 + 0.45 * r ** 15;
        return stator(
          a - 0.16 * (1 - r) + sweep * fillet,
          48 + r * 140,
          -4427 + chord + 36 * r * r,
        );
      };
      w.skin(
        'alloy',
        (_, k) => blade[k]![2],
        [0, 0.038, 0.1, 0.22, 0.43, 0.76, 0.9, 0.95, 1],
        blade.map((_, i) => i),
        point,
      );
    }
  }
  const lipY = (side: number, z: number) => {
    const points = lips[side < 0 ? 0 : 1]!;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!,
        b = points[i]!;
      if (z <= b[2]) return lerp(a[1], b[1], (z - a[2]) / (b[2] - a[2]));
    }
    return points.at(-1)![1];
  };
  const keel = [
    [-5031, 0, 0xb5bfc1],
    [-5025, 7, trim],
    [-5008, 12, 0x53616c],
    [-4937, 16, slate],
    [-4862, 19, slate],
    [-4768, 21, 0x36434e],
    [-4690, 20, 0x26313a],
    [-4610, 13, 0x26313a],
    [-4550, 0, ink],
  ] as const;
  const shoulder = [0, 0.22, 0.48, 0.66, 0.78, 0.854, 0.912, 0.95, 0.975, 0.99, 1.014];
  const fairing = [
    ...shoulder
      .slice(1)
      .toReversed()
      .map((h) => -h),
    ...shoulder,
  ];
  for (const s of [-1, 1]) {
    w.skin(
      'alloy',
      (i, h) => (Math.abs(h) > 0.986 ? ink : Math.abs(h) > 0.962 ? trim : keel[i]![2]),
      keel.map((_, i) => i),
      fairing,
      (i, h) => {
        const v = Math.abs(h);
        const [station, radius] = keel[i]!;
        const z = station - (h < 0 ? 48 : 61) * v ** 4 * Math.min(1, (-4550 - station) / 303);
        const flare = Math.max(0, (v - 0.65) / 0.35) ** 4;
        return [throatX + s * radius * (1 + 2.84 * flare), lerp(throatY, lipY(h, z), v), z];
      },
    );
  }
}
