import type { Surfaces } from './corona-finishes';
import { type Section, casing, radial, sweep, tau, tone } from './corona-geometry';
import { spars } from './corona-spars';

const bay = tau / 160;
const storey = 3.95;
const setback = 3.68;
const lintel = -35.9;
const edge = 1570;
const floors = 3;

const joint = (level: number): Section => [
  edge - level * setback + 0.31,
  lintel - level * storey - 0.07,
];

function landing(s: Surfaces, a: number, span: number) {
  const r = edge - 4.4;
  const level = lintel - storey;
  const cap = r + 0.93;
  sweep(
    s.paint,
    0xc8b391,
    [
      [r - 0.15, level + 0.22],
      [r + 0.13, level - 0.06],
      [r - 0.1, level - 0.21],
      [r - 1.4, level - 0.21, 0.42],
    ],
    a,
    span,
    4,
  );
  sweep(
    s.alloy,
    0xbd9f74,
    [
      [cap - 0.07, level + 1.06],
      [cap + 0.03, level + 1.01],
      [cap + 0.03, level + 0.89],
      [cap - 0.1, level + 0.86],
    ],
    a,
    span,
    4,
  );
  for (let i = 0; i < 15; i++) {
    const theta = a + span * ((i + 0.5) / 15);
    sweep(
      s.paint,
      0x9a9182,
      [
        [cap, level + 1],
        [r, level],
      ],
      theta - 0.000032,
      0.000064,
      1,
    );
  }
}

function rooms(s: Surfaces, index: number, a: number, span: number, floor: number, hall: boolean) {
  const top = lintel - floor * storey;
  const r = edge - floor * setback;
  const drops = hall ? 2 : 1;
  const h = storey * drops;
  const d = setback * drops;
  const size = hall ? 5 : 9;
  const row = hall ? 30 + (index % 2) : (91 + 17 * index + 11 * floor) % 26;
  const tint = hall ? 0xb8d3ea : (row + floor) % 4 === 1 ? 0xafb3ae : 0xaaa28f;
  const wall: Section[] = [
    [r - 1.75, top - 0.18, 0.84],
    [r - d - 0.84, top - h + 0.16, hall ? 1.13 : 0.81],
  ];
  sweep(s.suites, tint, wall, a, span, size, {
    u: size / 6,
    v: -1 / 32,
    shiftV: (row + 1) / 32,
  });
  sweep(
    s.windscreen,
    0xffffff,
    [
      [r - 0.32, top - 0.34],
      [r - d + 0.56, top - h + 0.28],
    ],
    a,
    span,
    size,
  );
  sweep(
    s.paint,
    0xe3dfd3,
    [
      floor === 0 ? [r + 0.03, top + 0.15] : joint(floor),
      [r + 0.41, top - 0.15],
      [r + 0.22, top - 0.4],
      [r - 1.97, top - 0.4, 0.65],
    ],
    a,
    span,
    4,
  );
  const sill: Section[] = [
    [r - d + 0.67, top - h + 0.45],
    [r - d + 0.78, top - h + 0.23],
  ];
  if (floor + drops === floors)
    sill.push([r - d + 0.29, top - h - 0.08], [r - d - 1.08, top - h - 0.08, 0.47]);
  else sill.push(joint(floor + drops));
  sweep(s.alloy, 0x998364, sill, a, span, 4);
  if (hall) landing(s, a, span);
  else
    for (let i = 0; i < size; i++) {
      const pick = (index * 31 + floor * 19 + i * 7) % 17;
      if (pick > 4) continue;
      const width = span / size;
      const length = width * [0.27, 0.46, 0.63, 0.18, 0.83][pick]!;
      const theta = a + width * i + (pick % 2 ? width - length : 0);
      sweep(
        s.paint,
        pick === 3 ? 0x586972 : 0xab9881,
        [
          [r - 0.99, top - 0.23],
          [r - d - 0.24, top - h + 0.31],
        ],
        theta,
        length,
        1,
      );
    }
  for (let i = 1; i < size; i++) {
    const position = a + (i * span) / size;
    const x = hall ? 0.28 : 0.132;
    const point = (u: number, y: number, t: number) => radial(position, u, y, t);
    const out = [
      point(r - 0.2, top - 0.25, -x),
      point(r - 0.2, top - 0.25, x),
      point(r - d + 0.59, top - h + 0.27, x),
      point(r - d + 0.59, top - h + 0.27, -x),
    ];
    const back = [
      point(r - 1.91, top - 0.25, -x),
      point(r - 1.91, top - 0.25, x),
      point(r - d - 1.03, top - h + 0.27, x),
      point(r - d - 1.03, top - h + 0.27, -x),
    ];
    s.alloy.face(hall ? 0xbc9f78 : 0x82837d, out);
    for (const side of [1, 3]) {
      const j = (side + 1) % 4;
      s.paint.face(0xc7bda9, [out[j]!, out[side]!, back[side]!, back[j]!]);
    }
  }
}

function core(s: Surfaces, a: number, span: number, wide: boolean) {
  const r = wide ? 1572.4 : 1570.7;
  sweep(
    s.ceramic,
    wide ? 0xd2d1c8 : 0xb2b0a9,
    [
      [r - 5, -29, 0.8],
      [r, -35],
      [r - 0.4, -38],
      [r - 5, -44.8],
      [1559, -49],
      [1550, -49.6],
      [1548, -45, 0.53],
    ],
    a,
    span,
    3,
    { u: wide ? 0.56 : 0.12, v: 0.57 },
  );
  for (const theta of [a, a + span]) {
    const wall = [
      [1551, -34],
      [r, -35],
      [r - 0.4, -38],
      [r - 5, -44.8],
      [1559, -49],
      [1550, -49.6],
    ] as const;
    const polygon = wall.map(([radius, y]) => radial(theta, radius, y));
    s.alloy.face(0x88837b, theta === a ? polygon : polygon.toReversed());
  }
  if (!wide) return;
  const middle = a + span / 2;
  sweep(
    s.glass,
    0x354a56,
    [
      [r + 0.19, -35.5],
      [r - 0.11, -38.2],
      [r - 4.48, -44.88],
      [1559.8, -49.22],
    ],
    middle - 0.0045,
    0.009,
    3,
  );
  for (const off of [-0.0022, 0.0022])
    sweep(
      s.alloy,
      0x9e9b94,
      [
        [r + 0.32, -35.5],
        [r + 0.03, -38.2],
        [r - 4.37, -45],
        [1559.8, -49.36],
      ],
      middle + off - 0.00013,
      0.00026,
      1,
    );
  for (const sign of [-1, 1])
    casing(s.alloy, 0x9b886f, middle + sign * 0.005, 0, -43.15, [
      [1559, 1.18, 10.82, 0.4],
      [1567.5, 1.3, 4.17, 0.43],
      [1570, 1.03, 1.5, 0.26],
    ]);
}

function residential(s: Surfaces, index: number) {
  const a = index * bay;
  const k = Math.floor(Math.abs(index + 0.5));
  const hall = k === 0 || k === 4 || k === 9 || k === 18;
  const transport = k === 2 || k === 7 || k === 12 || k === 16 || k === 21;
  const seam = transport ? 0.012 : 0.0024;
  const turns = transport ? 0.0021 : 0;
  const shell = tone(k % 4 === 1 ? 0xc8c9c8 : 0xdcdbd5, 0.9 + 0.065 * Math.sin(index * 1.7));
  sweep(
    s.ceramic,
    shell,
    [
      [1593, -10, 0.49],
      [1588, -20],
      [1581, -28],
      [1576, -32.5],
      [1572, -35.3],
      [1570, -35.7],
      [1568, -35.2, 0.46],
    ],
    a,
    bay,
    5,
    { u: 1, v: 1 },
  );
  const unit = a + seam;
  core(s, a, seam, transport);
  const clear = bay - seam - turns;
  if (transport) core(s, unit + clear, turns, false);
  for (let f = 0; f < floors; f++) {
    const double = hall && f === 0;
    rooms(s, index + 22, unit, clear, f, double);
    if (double) f++;
  }
  sweep(
    s.ceramic,
    shell,
    [
      [1560.1, -47.58, 0.8],
      [1558.7, -48.62],
      [1554, -49.45],
      [1544.5, -49.68],
      [1536, -48.9],
      [1521, -47.1, 0.81],
      [1519, -45.7, 0.64],
    ],
    a,
    bay,
    4,
    { u: 1, v: 1.25 },
  );
}

export function galleries(s: Surfaces) {
  spars(s, bay);
  for (let i = -22; i < 22; i++) residential(s, i);
}
