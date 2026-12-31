import { type Works, ivory, porcelain, ink, slate, trim, span, turn, lerp } from './sky-gate-works';
import type { Point } from './spec';
import { spanX } from './sky-gate-span';

const driveStations = [2388, 3112];
export const drives = driveStations.map(spanX);
export const shaftY = -319;
export const shaftZ = 5082;

function nozzle(w: Works, x: number) {
  const azimuth = span(0, turn, 64);
  const casing = (a: number, r: number, z: number): Point => [
    x + r * Math.cos(a),
    shaftY + r * Math.sin(a),
    z,
  ];
  const ring = (shade: number, z: number, r: number, z1: number, r1: number) =>
    w.skin(
      'alloy',
      shade,
      azimuth,
      [0, 1],
      (u, t) => casing(u, lerp(r, r1, t), lerp(z, z1, t)),
      (u, t) => [u * r, t * Math.hypot(r1 - r, z1 - z)],
    );
  ring(ink, 4425, 342, 4560, 310);
  ring(0x222629, 4560, 310, 4678, 296);
  ring(0x746357, 4678, 296, 4722, 339);
  ring(slate, 4722, 339, 4758, 337);
  ring(ink, 4758, 337, 4776, 295);
  ring(0x24262a, 4776, 295, 4952, 302);
  ring(0x98877a, 4952, 302, 4982, 336);
  ring(slate, 4982, 336, 5024, 348);
  ring(0x665d55, 5024, 348, 5156, 352);
  ring(0x887569, 5156, 352, 5176, 360);
  ring(trim, 5176, 360, 5188, 357);
  ring(ink, 5188, 357, 5198, 323);
  ring(slate, 5198, 323, 5351, 301);
  ring(0xa9988e, 5351, 301, 5384, 303);
  ring(trim, 5384, 303, 5400, 282);
  ring(slate, 5400, 282, 5393, 264);
  ring(ink, 5393, 264, 5352, 252);
  ring(0x414b54, 5352, 252, 5320, 251);
  ring(0x1c232a, 5320, 251, 5220, 263);
  ring(0x040b14, 5220, 263, 5126, 258);
  ring(0x623c2d, 5126, 258, 5112, 247);
  ring(ink, 5112, 247, 5020, 230);
  ring(0x07111c, 5020, 230, 5011, 0);
  const seal = [
    [265, 5193],
    [253, 5207],
    [246, 5319],
    [255, 5338],
  ] as const;
  const rim = [
    [298, 5342],
    [308, 5354],
    [307, 5384],
    [280, 5398],
  ] as const;
  const heat = [
    [241, 5109, 0x281b12],
    [246, 5118, 0x512214],
    [251, 5129, 0x803519],
    [253, 5134, 0xb55321],
    [255, 5142, 0x722a0d],
    [256, 5161, 0x37160e],
    [259, 5196, 0x160e0b],
  ] as const;
  const throat = heat.map((_, j) => j);
  for (let i = 0; i < 32; i++) {
    const angle = (i * turn) / 32;
    const u = angle + 0.021;
    w.skin(
      'hot',
      (a, j) => (a === 0 || a === 1 ? 0x281910 : heat[j]![2]),
      [0, 0.17, 0.49, 0.81, 1],
      throat,
      (a, j) => casing(u + a * 0.155, heat[j]![0], heat[j]![1]),
    );
    w.skin('alloy', 0x785443, [angle, u], [0, 1, 2], (a, j) =>
      casing(a, [248, 248, 257][j]!, [5114, 5146, 5207][j]!),
    );
    w.skin('alloy', i % 2 === 0 ? trim : slate, [angle, u], [0, 1, 2, 3], (a, t) =>
      casing(a, seal[t]![0], seal[t]![1]),
    );
    w.skin('alloy', slate, [angle, angle + 0.009], [0, 1, 2, 3], (a, t) =>
      casing(a, rim[t]![0], rim[t]![1]),
    );
    if (i % 2 === 0) {
      const fin = (a: number, t: number): Point =>
        casing(
          angle + a * 0.355,
          lerp(354, 307, t) + Math.sin(Math.PI * a) * 9,
          lerp(5175, 5319 + 58 * Math.sin(Math.PI * a), t),
        );
      const fold = [0, 0.042, 0.16, 0.5, 0.84, 0.958, 1];
      w.skin(
        'alloy',
        (a, t) =>
          a === 0 || a === 1
            ? 0x4f575b
            : t === 1
              ? 0x7a675a
              : t === 0.91
                ? 0x788088
                : t === 0.86
                  ? 0x9da1a1
                  : i % 4
                    ? trim
                    : 0x939b9e,
        fold,
        [0, 0.3, 0.86, 0.91, 1],
        fin,
      );
      w.skin('alloy', slate, fold, [0, 1], (a, t) =>
        t === 0 ? fin(a, 1) : casing(angle + a * 0.355, 298, 5316 + 58 * Math.sin(Math.PI * a)),
      );
      for (const side of [0, 1]) {
        w.skin('alloy', ink, [0, 1], [0, 0.3, 0.86, 0.91, 1], (k, t) =>
          k === 0
            ? fin(side, t)
            : casing(angle + side * 0.355, lerp(339, 298, t), lerp(5175, 5316, t)),
        );
      }
      w.skin('alloy', slate, [0.05, 0.95], [0, 1], (a, t) =>
        casing(angle + a * 0.29, lerp(309, 319, t), lerp(4757, 4976, t)),
      );
    }
    if (i % 4 === 0) {
      const a = angle + 0.081;
      w.beam('alloy', 0x846c55, casing(a, 327, 4465), casing(a, 336, 4723), 29, 24);
      w.beam('alloy', trim, casing(a, 345, 4730), casing(a + 0.23, 347, 5004), 32, 22);
      w.beam('trim', ink, casing(a - 0.032, 324, 4810), casing(a + 0.092, 348, 4970), 31, 37);
    }
  }
}

function housing(w: Works) {
  const sections = [
    [3800, 457, 126, 64, ivory],
    [4120, 454, 108, 67, ivory],
    [4320, 447, 86, 90, ivory],
    [4570, 428, 65, 117, ivory],
    [4715, 416, 53, 136, ivory],
    [4770, 411, 48, 144, porcelain],
    [4781, 408, 47, 144, trim],
    [4791, 411, 46, 146, porcelain],
    [4910, 396, 33, 152, 0xbdb9b0],
    [4980, 388, 29, 159, 0xb6b8b5],
    [5005, 380, 20, 164, trim],
    [5022, 368, 14, 167, slate],
    [5024, 362, 0, 167, ink],
    [5014, 349, 0, 167, slate],
    [4980, 344, 0, 157, ink],
  ] as const;
  const splits = [-0.72, -0.48, -0.18, 0.13, 0.42, 0.66, 0.82];
  const arc = [
    ...span(-1, 1, 60).filter((u) => splits.every((s) => Math.abs(u - s) > 0.008)),
    ...splits.flatMap((u) => [u - 0.005, u - 0.002, u + 0.002, u + 0.005]),
  ].toSorted((a, b) => a - b);
  const joint = (u: number, i: number) =>
    i >= 7 && i <= 10 && splits.some((s) => Math.abs(u - s) < 0.003);
  for (const side of [-1, 1]) {
    const point = (u: number, i: number, raised = 0): Point => {
      const [z, r, h, sweep] = sections[i]!;
      const a = u * Math.acos(Math.max(-1, -362 / r));
      const b = Math.sin(a);
      const crown = h * (0.52 + 0.33 * b + 0.15 * b ** 2);
      return [
        2750 + side * (362 + (r + raised) * Math.cos(a)),
        shaftY + b * (r + crown + raised),
        z + sweep * b - 16 * Math.cos(a),
      ];
    };
    for (const [first, last] of [
      [0, 6],
      [6, 10],
      [10, 14],
    ] as const) {
      w.skin(
        first === 0 ? 'plate' : 'alloy',
        (u, i) => (joint(u, i) ? slate : sections[i]![4]),
        arc,
        span(first, last, last - first),
        (u, i) => point(u, i, joint(u, i) ? -2.4 : 0),
        (u, i) => [u * 1090, sections[i]![0]],
        side < 0,
      );
    }
    for (const sign of [-1, 1]) {
      const a = sign * 0.27;
      const t = span(0, 1, 12);
      const edge = (f: number, v: number, d: number): Point => {
        const u = a + v * 0.086 + f * 0.051;
        const front = point(u, 3, d);
        const rear = point(u, 5, d);
        return [lerp(front[0], rear[0], f), lerp(front[1], rear[1], f), lerp(front[2], rear[2], f)];
      };
      const run = [-1, -0.965, -0.935, ...span(-0.9, 0.9, 8), 0.935, 0.965, 1];
      const base = [-0.012, 0, ...t.slice(1, -1), 1, 1.012];
      const surround = (f: number, v: number) => Math.min(1 - Math.abs(v), f, 1 - f);
      w.skin(
        'alloy',
        (f, v) => (surround(f, v) < 0 ? ink : surround(f, v) < 0.044 ? trim : slate),
        base,
        run,
        (f, v) => {
          const margin = surround(f, v);
          return edge(f, v, Math.abs(v) === 1 || margin < 0 ? -4 : margin < 0.04 ? 8 : 4);
        },
      );
      for (const f of [0.13, 0.29, 0.45, 0.61, 0.77]) {
        w.skin(
          'alloy',
          (i) => (i < 2 ? trim : i === 2 ? porcelain : slate),
          [0, 1, 2, 3, 4],
          run.slice(3, -3),
          (i, v) =>
            edge(
              f + [0, 0.045, 0.062, 0.093, 0.14][i]!,
              v,
              Math.abs(v) > 0.89 ? 2 : [0, 15, 17, 13, 0][i]!,
            ),
        );
      }
    }
  }
}

export function propulsors(w: Works) {
  housing(w);
  for (const x of driveStations) nozzle(w, x);
}

export function impeller(w: Works) {
  const point = (a: number, r: number, z: number): Point => [r * Math.cos(a), r * Math.sin(a), z];
  for (let i = 0; i < 23; i++) {
    const theta = (i * turn) / 23;
    w.skin(
      'rotor',
      (u, v) =>
        u === 1
          ? 0x26333b
          : v < 0.17
            ? slate
            : v > 0.97
              ? 0x574e46
              : u < 0.04
                ? 0xaca79c
                : u < 0.24
                  ? 0x77818b
                  : 0x53616c,
      [0, 0.037, 0.065, 0.22, 0.5, 0.77, 0.96, 1],
      span(0, 1, 11),
      (u, v) => {
        const angle = theta + Math.pow(v, 1.8) * 0.36 + u * 0.258;
        return point(
          angle,
          57 + 174 * v,
          32 -
            57 * u +
            19 * Math.sin(v * Math.PI) +
            12 * Math.sin(u * Math.PI) -
            (u === 0 ? 1.6 : 0),
        );
      },
    );
  }
  const hub = [
    [-44, 64, ink],
    [48, 74, slate],
    [54, 75, trim],
    [60, 75, 0x928677],
    [63, 73, 0x4c4640],
    [65, 69, ink],
    [68, 69, ink],
    [70, 72, 0x978b77],
    [75, 72, 0x666764],
    [93, 69, 0x626768],
    [108, 62, 0x566168],
    [121, 52, slate],
    [132, 40, slate],
    [140, 27, 0x2f383e],
    [144, 13, 0x2b3339],
    [144, 9, trim],
    [142, 7, ink],
    [142, 0, ink],
  ] as const;
  w.skin(
    'rotor',
    (k, j) => (j >= 9 && j <= 14 && Math.abs(k) <= 1 ? 0xf7ecd4 : hub[j]![2]),
    span(-34, 34, 68),
    hub.map((_, j) => j),
    (k, j) => {
      const [z, r] = hub[j]!;
      const sweep = Math.max(0, Math.min(6, j - 8)) * 0.202;
      const half = 4.64 / Math.max(r, 13);
      const angle =
        Math.abs(k) <= 1
          ? k * half
          : Math.sign(k) * lerp(half + 0.019, Math.PI, (Math.abs(k) - 2) / 32);
      return point(Math.PI + angle + sweep, r, z);
    },
  );
}
