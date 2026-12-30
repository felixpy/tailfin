import type { Surfaces } from './corona-finishes';
import { type Section, radial, sweep } from './corona-geometry';

type Salon = readonly [
  start: number,
  end: number,
  radius: number,
  top: number,
  depth: number,
  height: number,
  decks: number,
];
const rooms: Salon[] = [
  [0.16, 1.76, 1525, -50.6, 21, 7.95, 2],
  [3.08, 4.35, 1517, -48.2, 12.7, 4.1, 1],
  [5.94, 8.47, 1523, -49.3, 21.8, 8.45, 1],
  [9.38, 10.47, 1517, -48.6, 14, 4.35, 1],
  [11.73, 13.86, 1523.5, -50, 19.8, 7.8, 2],
  [15.26, 16.7, 1517, -48.4, 12.1, 4.9, 1],
  [17.7, 20.36, 1522, -50.2, 18.7, 6.3, 1],
];

function glasshouse(
  s: Surfaces,
  a: number,
  span: number,
  r: number,
  y: number,
  d: number,
  h: number,
  index: number,
) {
  const count = Math.round((1510 * span) / (h > 5 ? 8.7 : 6.6));
  const row = 26 + (index % 4);
  const tint = index % 3 === 2 ? 0xb0bfc5 : index % 4 === 0 ? 0xdac3aa : 0xb7b3a9;
  sweep(
    s.suites,
    tint,
    [
      [r - 1.1, y + 1.65, 0.91],
      [r - d - 1.1, y - h + 1.65, 0.79],
    ],
    a,
    span,
    count,
    { u: count / 6, v: -1 / 32, shiftV: (row + 1) / 32 },
  );
  sweep(
    s.windscreen,
    0xffffff,
    [
      [r, y],
      [r - d, y - h],
    ],
    a,
    span,
    count,
  );
  const pitch = span / count;
  for (let i = 0; i <= count; i++) {
    const theta = a + i * pitch;
    const heavy = !i || i === count || i % 5 === 0;
    const w = heavy ? 0.39 : 0.12;
    const front = (v: number, x: number) => radial(theta, r - d * v + 0.04, y - h * v - 0.08, x);
    s.alloy.face(heavy ? 0xbfb6a4 : 0x777573, [
      front(0, -w),
      front(0, w),
      front(1, w),
      front(1, -w),
    ]);
    if (heavy)
      for (const sign of [-1, 1]) {
        const f = w * sign;
        const points = [
          front(0, f),
          front(1, f),
          radial(theta, r - d - 1.3, y - h + 1.8, f),
          radial(theta, r - 1.3, y + 1.8, f),
        ];
        s.paint.face(0xb4a68f, sign < 0 ? points : points.toReversed());
      }
    if (i === count || (i + index) % 4 === 2) continue;
    const t = 0.73 + 0.047 * ((i + index) % 3);
    const x = r - d * t - 0.37,
      level = y - h * t + 0.52;
    sweep(
      s.paint,
      (i + index) % 3 ? 0x785442 : 0x47605f,
      [
        [x + 0.17, level + 0.91],
        [x + 0.13, level + 0.19],
        [x - 0.18, level],
        [x - 0.91, level],
      ],
      theta + pitch * 0.08,
      pitch * ((i + index) % 2 ? 0.52 : 0.78),
      1,
    );
  }
}

function salon(s: Surfaces, profile: Salon, index: number, sign: number, bay: number) {
  const [start, end, r, y, d, h, decks] = profile;
  const a = (sign < 0 ? -end : start) * bay;
  const span = (end - start) * bay;
  const q = r - d;
  const b = y - h;
  const steps = Math.ceil((end - start) * 4);
  const trim: Section[] = [
    [r + 8, -46],
    [r + 6, y + 0.7],
    [r + 3, y - 0.26],
    [r - 0.24, y - 0.15],
    [r - 1.4, y + 2, 0.48],
  ];
  const keel: Section[] = [
    [q + 1, b + 2, 0.49],
    [q + 0.32, b + 0.04],
    [q - 1.4, b - 1.1],
    [q - 4.1, b - 1.35],
    [1496, b - 0.35],
    [1492, b + 1.3],
    [1483, -49.25],
    [1483, -44, 0.52],
  ];
  sweep(s.ceramic, 0xe4dfd2, trim, a, span, steps, { u: span * 23, v: 0.46 });
  sweep(s.ceramic, 0xd3d2cb, keel, a, span, steps, { u: span * 23, v: 0.94 });
  sweep(
    s.alloy,
    0xb69c76,
    [
      [q + 0.83, b + 0.23],
      [q + 0.57, b - 0.31],
      [q - 0.29, b - 0.95],
      [q - 2, b - 1.22],
    ],
    a,
    span,
    steps,
  );
  if (decks === 1) glasshouse(s, a, span, r, y, d, h, index);
  else {
    const u = d * 0.44;
    glasshouse(s, a, span, r, y, u, h * 0.5, index);
    glasshouse(s, a, span, r - u - 1.2, y - h * 0.5, d - u - 1.2, h * 0.5, index + 1);
    sweep(
      s.alloy,
      0xb8afa0,
      [
        [r - u + 0.62, y - h * 0.5 + 0.26],
        [r - u + 0.73, y - h * 0.5 - 0.16],
        [r - u - 2, y - h * 0.5 - 0.26],
        [r - u - 3, y - h * 0.5 + 0.73],
      ],
      a,
      span,
      steps,
    );
  }
  const shoulder: Section[] = [
    trim[0]!,
    trim[1]!,
    trim[2]!,
    [r - 0.4, y - 0.8],
    [q + 2, b - 0.22],
    keel[2]!,
    keel[3]!,
    keel[4]!,
    keel[5]!,
    keel[6]!,
  ];
  for (const side of [-1, 1]) {
    const theta = side < 0 ? a : a + span;
    const width = 0.00185;
    const pos = side < 0 ? theta - width : theta;
    sweep(s.ceramic, 0xc9c9c3, shoulder, pos, width, 1, { u: 0.042, v: 1.8 });
    const inside = theta + width * side;
    for (let i = 1; i < shoulder.length; i++) {
      const [x0, h0] = shoulder[i - 1]!,
        [x1, h1] = shoulder[i]!;
      const points = [
        radial(inside, x0, h0),
        radial(inside, x1, h1),
        radial(inside, x1, -41),
        radial(inside, x0, -41),
      ];
      s.alloy.face(0x8d8980, side < 0 ? points : points.toReversed());
    }
  }
}

function bridge(s: Surfaces, a: number, span: number) {
  const sill: Section[] = [
    [1525, -46.5],
    [1520, -49.5],
    [1514, -50.1],
    [1495, -50.3],
    [1488, -49.6],
    [1486, -47],
  ];
  sweep(s.ceramic, 0xc4c5c1, sill, a, span, Math.ceil(span * 120), { u: span * 23, v: 1.05 });
  for (const side of [-1, 1]) {
    const theta = side < 0 ? a : a + span;
    const profile = sill.map(([r, h]) => radial(theta, r, h));
    profile.push(radial(theta, 1486, -42), radial(theta, 1525, -42));
    s.alloy.face(0x8a8a81, side < 0 ? profile : profile.toReversed());
  }
}

export function salons(s: Surfaces, bay: number) {
  for (const sign of [-1, 1]) {
    rooms.forEach((room, i) => {
      salon(s, room, 2 * i + (sign < 0 ? 1 : 0), sign, bay);
      const start = room[1] + (i % 3 === 0 ? 0.17 : 0.073);
      const end = (rooms[i + 1]?.[0] ?? 22) - (i % 2 === 1 ? 0.27 : 0.09);
      bridge(s, (sign < 0 ? -end : start) * bay, (end - start) * bay);
    });
  }
  bridge(s, -0.092 * bay, 0.184 * bay);
}
