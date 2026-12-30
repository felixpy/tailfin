import { guard, jambs, seating } from './corona-balconies';
import type { Surfaces } from './corona-finishes';
import { casing, pitch, radial, sweep, type Skin, type Section } from './corona-geometry';

const sectors = [
  [6, 3],
  [26, 3],
  [44, 3],
  [64, 5],
  [80, 5],
  [97, 3],
  [114, 2],
] as const;
const step = pitch / 4;

export function resortBay(index: number) {
  for (const [center, extent] of sectors) {
    const delta = index - center;
    if (Math.abs(delta) <= extent) return { delta, extent };
  }
  return undefined;
}

export function suiteWindows(index: number, floor: number, bays: number, outer = false) {
  const row = floor === 3 ? 26 + (index % 4) : (index * 17 + floor * 7) % 26;
  return outer
    ? { u: bays / 6, v: -1 / 32, shiftV: (row + 1) / 32 }
    : { u: bays / 6, v: 1 / 32, shiftV: row / 32 };
}

function ribbon(skin: Skin, tint: number, a: number, profile: Section[]) {
  sweep(skin, tint, profile, a - step / 2, step, 8);
}

function infinityPool(s: Surfaces, a: number, rise: number) {
  ribbon(s.alloy, 0xb7945b, a, [
    [1100.78, rise - 9.23],
    [1100.48, rise - 9.04],
    [1100.48, rise - 8.73],
    [1100.91, rise - 8.67],
  ]);
  sweep(
    s.pool,
    0xffffff,
    [
      [1100.81, rise - 8.77, 0.43],
      [1100.81, rise - 7.95, 0.69],
      [1100.81, rise - 6.1, 1.09],
      [1100.81, rise - 5.26, 1.39],
      [1100.94, rise - 5.13, 1.51],
    ],
    a - step / 2,
    step,
    20,
    { u: 54, v: 3.64, shiftV: -3.64 },
  );
  sweep(
    s.pool,
    0xa0ebea,
    [
      [1100.94, rise - 5.13, 1.16],
      [1102, rise - 5.13],
      [1113.6, rise - 5.13, 0.84],
      [1114, rise - 5.13, 0.58],
    ],
    a - step / 2,
    step,
    20,
    { u: 54, v: 13.06 },
  );
  ribbon(s.paint, 0xe8deca, a, [
    [1113.55, rise - 5.4],
    [1113.55, rise - 4.93],
    [1114.84, rise - 4.93],
  ]);
  ribbon(s.paint, 0xbc9564, a, [
    [1114.84, rise - 4.93],
    [1115.38, rise - 4.93],
  ]);
  for (let i = 1; i < 8; i++)
    casing(s.alloy, 0x628786, a + step * (i / 8 - 0.5), 0, rise - 7.02, [
      [1100.72, 0.086, 3.63, 0.03],
      [1100.91, 0.087, 3.63, 0.03],
    ]);
}

function suite(
  s: Surfaces,
  a: number,
  floor: number,
  index: number,
  floorIndex: number,
  front: number,
  stepped: boolean,
) {
  const room = front + 3.9;
  const x = front;
  ribbon(s.paint, 0xece7d7, a, [
    [room + 1, floor - 0.58, 0.43],
    [x + 0.7, floor - 0.58, 0.91],
    [x + 0.16, floor - 0.44],
    [x, floor - 0.21],
    [x, floor + 0.07],
    [x + 0.25, floor + 0.18],
    [x + 0.88, floor + 0.18],
  ]);
  ribbon(s.paint, 0xb5a187, a, [
    [x + 0.88, floor + 0.18],
    [room + 0.4, floor + 0.18, 0.59],
  ]);
  const bays = 12;
  const rail = { angle: a, span: step, steps: 8, direction: -1, glass: x + 0.4 };
  guard(s, rail, floor + 0.18, bays * 2);
  jambs(s, rail, room, floor + 0.18, floor + 3.88, bays, stepped ? 1.34 : 0);
  seating(s, rail, floor + 0.18, bays);
  sweep(
    s.suites,
    0xffffff,
    [
      [room, floor + 0.08],
      [room, floor + 4.04],
    ],
    a - step / 2,
    step,
    12,
    suiteWindows(index, floorIndex, bays),
  );
  const div = step / 6;
  if (floorIndex === 2) {
    for (let j = 0; j < 6; j++) {
      if ((index + j) % 4 === 0) continue;
      const cut = a + div * (j - 2.5);
      casing(s.paint, (index + j) % 5 === 1 ? 0x819b98 : 0xe2d5ad, cut, 0, floor + 3.36, [
        [x + 0.48, 7.35, 0.217, 0.05],
        [room + 0.2, 7.58, 0.34, 0.07],
      ]);
      for (const sign of [-1, 1]) {
        const at = (r: number, h: number, b: number) => radial(cut, r, floor + h, sign * 2.734 + b);
        const brace = (w: number) => [
          at(room + 0.011, 2.3, w),
          at(room + 0.011, 2.53, w),
          at(x + 2.21, 3.257, w),
          at(x + 1.78, 3.257, w),
        ];
        const l = brace(-0.064),
          r = brace(0.064);
        s.alloy.face(0x736754, l.toReversed());
        s.alloy.face(0xa89269, r);
        s.alloy.face(0x97856c, [l[0]!, r[0]!, r[3]!, l[3]!]);
        s.alloy.face(0x8a7b67, [l[1]!, l[2]!, r[2]!, r[1]!]);
      }
      casing(s.alloy, 0x92836d, cut, 0, floor + 3.326, [
        [x + 0.431, 7.22, 0.087, 0.033],
        [x + 0.518, 7.26, 0.129, 0.037],
      ]);
    }
  }
}

function enclosure(s: Surfaces, a: number) {
  sweep(
    s.windscreen,
    0xffffff,
    [
      [1100.35, -8.93],
      [1100.23, -5],
      [1100.18, -0.45],
      [1100.23, 4],
      [1100.35, 8.2],
    ],
    a - step / 2,
    step,
    12,
    { smooth: true },
  );
  for (const floor of [-4.99, -0.53, 3.93]) {
    sweep(
      s.alloy,
      0x928775,
      [
        [1100.42, floor - 0.084],
        [1100.113, floor - 0.052],
        [1100.113, floor + 0.061],
        [1100.42, floor + 0.081],
      ],
      a - step / 2,
      step,
      12,
    );
  }
  sweep(
    s.alloy,
    0x887259,
    [
      [1100.58, -9.137],
      [1100.108, -9.08],
      [1100.043, -9.014],
      [1100.043, -8.86],
      [1100.089, -8.79],
      [1100.56, -8.79],
    ],
    a - step / 2,
    step,
    12,
  );
  for (let i = 0; i < 12; i++) {
    const post = a + step * (i / 12 - 0.5);
    const halfWidth = i % 2 === 0 ? 0.079 : 0.046;
    const frame: Section[] = [
      [1100.47, -8.92],
      [1100.022, -8.92],
      [1100.022, 8.21],
      [1100.47, 8.21],
    ];
    sweep(
      s.alloy,
      i % 2 === 0 ? 0xa39a84 : 0x536068,
      frame,
      post - halfWidth / 1100,
      (2 * halfWidth) / 1100,
      1,
    );
    for (const sign of [-1, 1]) {
      const side = frame.map(([r, h]) => radial(post + (sign * halfWidth) / 1100, r, h));
      s.alloy.face(0x4c5051, sign < 0 ? side : side.toReversed());
    }
  }
}

export function terraces(
  s: Surfaces,
  index: number,
  zone: NonNullable<ReturnType<typeof resortBay>>,
  rim: { span: number; facets: number; bottom: Section; top: Section },
) {
  const a = index * step;
  const trim = (skin: Skin, tint: number, profile: Section[]) =>
    sweep(skin, tint, profile, a - rim.span / 2, rim.span, rim.facets);
  const { delta, extent } = zone;
  const pool = Math.abs(delta) <= (extent === 5 ? 1 : 0);
  const x = pool ? 1114.5 : 1100.52 + Math.max(0, extent - Math.abs(delta)) * 0.84;
  const raised = pool && delta !== 0;
  if (pool) {
    const rise = raised ? 4.46 : 0;
    const lip: Section[] = [
      [1100.12, rise - 9.32],
      [1100.46, rise - 9.07],
      [1100.82, rise - 9.05],
    ];
    if (raised) ribbon(s.paint, 0xd6d5c6, a, [[1119, rise - 10.1], [1100.12, rise - 10.1], ...lip]);
    else trim(s.paint, 0xd6d5c6, [rim.bottom, ...lip]);
    infinityPool(s, a, rise);
  }
  if (!pool || raised) {
    trim(s.paint, 0xe2dccc, [
      rim.bottom,
      [1100.04, -9.2],
      [1100.83, -8.61],
      [1102.43, -8.36],
      [1108, -8.36],
    ]);
    sweep(
      s.suites,
      0xb3ccd4,
      [
        [1104, -8.4],
        [1104, -5.11],
      ],
      a - step / 2,
      step,
      9,
      suiteWindows(index, 3, 6),
    );
  }
  const start = raised ? 1 : 0;
  for (let row = start; row < 3; row++) {
    const front = pool ? x - 0.54 * (row - start) : x + 0.98 * row;
    suite(s, a, -5.08 + 4.46 * row, index, row, front, !pool && row < 2);
  }
  enclosure(s, a);
  trim(s.paint, 0xb8a17d, [
    [1123.7, 7.7],
    [1101, 7.7],
    [1100.14, 7.93],
    [1100.08, 8.07],
  ]);
  trim(s.alloy, 0xaf9568, [
    [1100.08, 8.07],
    [1100.08, 8.25],
    [1100.14, 8.25],
  ]);
  trim(s.paint, 0xb8a17d, [[1100.14, 8.25], rim.top]);
  for (const sign of [-1, 1]) {
    const cut = a + sign * (step / 2 - 0.00028);
    const edge = Math.abs(delta + sign * 0.5) > extent;
    const edgeX = edge ? 1100.06 : pool ? 1100.6 : x;
    casing(s.paint, edge ? 0xe0ddcc : 0xd8cfba, cut, 0, -0.83, [
      [edgeX, 0.59, 18.19, 0.16],
      [edgeX + 0.68, 0.62, 18.55, 0.18],
      [1124.2, 0.69, 18.6, 0.18],
    ]);
  }
}
