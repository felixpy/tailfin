import { cradle } from './nadir-cradle';
import { polar, type Frame, type Station } from './nadir-frame';
import { fanAngle, fans, sector } from './nadir-lift';
import { residence, storey } from './nadir-residences';
import { harbourWidth } from './nadir-hangars';
import { parapet, partition, seat, table } from './nadir-fittings';

const arc = sector - 2 * harbourWidth;
const bay = arc / 96;
const ports = 40;
const floors = [787.63, 805.06, 822.97, 846.12] as const;
const bridgeBase = floors[1] + 4 * storey;
const step = bay / 4;
const piers = [3, 6, 9, 12, 15, 17, 18, 20] as const;

function haunch(
  frame: Frame,
  angle: number,
  back: number,
  front: number,
  ceiling: number,
  w: number,
) {
  const p = frame.paint;
  const rise = 0.472;
  for (const s of [-1, 1]) {
    const line = (r: number): Station[] => [
      [r, ceiling - rise, s * w],
      [r, ceiling - rise * 0.293, s * (w + 0.293 * rise)],
      [r, ceiling, s * (w + rise)],
    ];
    const outer = line(front);
    frame.face(
      p.ivory,
      angle,
      [[front, ceiling, s * w], ...(s < 0 ? outer : outer.toReversed())],
      0.988,
    );
    const rows = [back, front].map((r) => line(r).map((v) => polar(angle, v)));
    frame.ribbon(
      p.ivory,
      s > 0 ? rows : rows.toReversed(),
      s > 0 ? [0.246, 0.764] : [0.764, 0.246],
    );
  }
}

function stile(
  frame: Frame,
  a: number,
  back: number,
  front: number,
  base: number,
  top: number,
  width: number,
) {
  if (width < 0.15) {
    partition(frame, a, back, front, base, top, width);
    return;
  }
  const x = width / 2;
  const fold = 0.049;
  const cheek = (y: number) => [
    polar(a, [back, y, -x]),
    polar(a, [front - fold, y, -x]),
    polar(a, [front, y, -x + fold]),
    polar(a, [front, y, x - fold]),
    polar(a, [front - fold, y, x]),
    polar(a, [back, y, x]),
  ];
  const seam = [back - front, 0, fold, width - fold, width, width + front - back];
  const tone = [0.302, 0.814, 1, 1, 0.814, 0.302];
  frame.ribbon(frame.paint.ivory, [cheek(base), cheek(top)], [0.914, 0.977], (_p, _n, i, j) => [
    seam[i]!,
    -8 - j * (top - base) * 0.15,
    tone[i]!,
  ]);
}

function cabins(frame: Frame, angle: number, base: number, block: number, tier: number) {
  const p = frame.paint;
  const front = 897.16 - (tier === 1 ? 0.69 : 0);
  const lean = -0.024;
  const glass = (h: number) => front - 1.63 - (h - 0.72) * lean;
  const span = { angle, arc: ports * step, steps: ports / 4 };
  const height = 4 * storey;
  frame.skin(
    p.cabin,
    [
      [glass(0), base, 0.94],
      [glass(height), base + height, 0.97],
    ],
    {
      ...span,
      tiles: ports / 32,
      courses: 4 / 8,
      windowOffset: [16 + 4 * tier, ports * block],
    },
  );
  for (let side = 0; side < ports; side += 20) {
    for (const pier of piers) {
      const i = side + pier;
      if (i === ports) continue;
      const a = angle + (i - ports / 2) * step;
      const main = pier === 6 || pier === 12 || pier === 20;
      const width = main ? 0.719 : pier === 17 || pier === 18 ? 0.138 : 0.308;
      const nose = front + (main ? 0.098 : 0.057);
      const rear = glass(0) - 0.087;
      stile(frame, a, rear, nose, base, base + height, width);
      if (main)
        for (let j = 1; j <= 4; j++) {
          haunch(
            frame,
            a,
            rear,
            nose - 0.042,
            base + j * storey - (j === 4 ? 0 : 0.28),
            width * 0.5,
          );
        }
    }
  }
  for (let i = 0; i < 4; i++) {
    const floor = base + i * storey;
    const inside = glass(i * storey) - 0.093;
    if (i > 0) {
      frame.skin(
        p.ivory,
        [
          [inside, floor - 0.28, 0.316],
          [front + 0.249, floor - 0.28, 0.847],
          [front + 0.186, floor, 1.072],
          [inside, floor, 0.524],
        ],
        { ...span, tiles: ports, courses: -1 },
      );
    }
    const blade = glass(i * storey + 2.781);
    frame.skin(
      p.iron,
      [
        [blade - 0.058, floor + 2.74, 0.25],
        [blade + 0.484, floor + 2.56, 0.953],
        [blade - 0.053, floor + 2.854, 0.598],
      ],
      span,
    );
    const rail = { ...span, tiles: ports * 2, courses: -2 };
    parapet(frame, rail, front - 0.032, floor);
    if (i !== (tier + 7 * block) % 4) continue;
    const cabin = (block * 11 + i * 13 + tier * 7) % ports;
    const a = angle + (cabin + 0.5 - ports / 2) * step;
    const r = glass(i * storey) + 0.62;
    for (const x of [-0.74, 0.74]) seat(frame, a, [r, floor, x], 0.59);
    table(frame, a, [r + 0.22, floor]);
  }
}

function services(frame: Frame, angle: number, end: boolean) {
  const p = frame.paint;
  const width = (end ? 1 : 2) * bay;
  const bridge = angle === 0;
  const span = { angle, arc: width, steps: end ? 2 : 4 };
  const opening = { angle, arc: width - 4.3 / 897, steps: span.steps / 2 };
  frame.skin(
    p.dark,
    [
      [893.2, 785, 0.49],
      [893.2, 863, 0.46],
    ],
    span,
  );
  for (const side of [-1, 1]) {
    const a = angle + (side * width) / 2;
    const sections = bridge
      ? ([
          [785, bridgeBase],
          [floors[3], 863],
        ] as const)
      : ([[785, 863]] as const);
    const jamb = { angle: a - (side * 1.19) / 900, arc: 2.38 / 900, steps: 1 };
    for (const [start, finish] of sections) {
      partition(frame, a, 882, 900.2, start, finish, 0.61);
      frame.skin(
        p.ivory,
        [
          [894, start, 0.58],
          [900.1, start + 1.51],
          [901.4, start + 6],
          [901.4, finish - 5],
          [900.4, finish - 1.59],
          [894, finish - 0.05, 0.49],
        ],
        jamb,
      );
      frame.box(
        p.iron,
        a - (side * 1.24) / 899,
        [bridge ? 895.39 : 897.13, (start + finish) / 2],
        2.19,
        finish - start - 2.9,
        8.23,
      );
    }
  }
  for (const [base, top] of [
    [786, 804],
    [804, 821],
    [821, 845],
    [845, 862],
  ] as const) {
    if (bridge && base === 821) continue;
    const sill = bridge && base === 845 ? floors[3] : base;
    frame.skin(
      p.iron,
      [
        [893, sill - 0.1, 0.32],
        [900, sill + 0.12],
        [900, sill + 1.36],
        [893, sill + 1.42, 0.48],
      ],
      opening,
    );
    if (base === 821) {
      frame.skin(
        p.cabin,
        [
          [895.82, 822.4],
          [895.82, 845],
        ],
        {
          ...opening,
          tiles: (end ? 3 : 7) / 32,
          courses: 6 / 8,
        },
      );
      for (const s of [-1, 1]) {
        frame.box(p.slate, angle, [895.9, 833.7, s * (end ? 4.91 : 12.43)], 0.72, 22.6, 5.51);
        frame.box(p.warm, angle, [898.67, 833.7, s * (end ? 4.91 : 12.43)], 0.16, 16.22, 0.07);
      }
      continue;
    }
    const head = bridge && top === 821 ? bridgeBase - 1.315 : top - 0.7;
    for (let y = sill + 2; y < head; y += 1.574) {
      frame.skin(
        p.slate,
        [
          [897.46, y, 0.41],
          [899.32, y + 0.21, 0.94],
          [899.32, y + 0.38, 1],
          [897.62, y + 1.315, 0.48],
        ],
        opening,
      );
    }
  }
}

function facade(frame: Frame, a: number, index: number) {
  const p = frame.paint;
  const ring = { angle: a, arc, steps: 96, tiles: 41 };
  frame.skin(
    p.iron,
    [
      [888, 784, 0.34],
      [882, 793, 0.19],
      [882, 855, 0.18],
      [891, 863, 0.52],
    ],
    { ...ring, steps: 64 },
  );
  if (index === 0) cradle(frame, bay, bridgeBase, floors[3]);
  for (const [bottom, floor] of [
    [785, floors[0]],
    [floors[0] + 4 * storey, floors[1]],
    [floors[1] + 4 * storey, floors[2]],
    [floors[2] + 5 * storey, floors[3]],
    [floors[3] + 4 * storey, 863],
  ] as const) {
    const opening = index === 0 && (floor === floors[2] || floor === floors[3]);
    const bands = opening
      ? [-1, 1].map((side) => ({ ...ring, angle: side * 25 * bay, arc: 46 * bay, steps: 46 }))
      : [ring];
    for (const band of bands) {
      frame.skin(
        p.slate,
        [
          [881, bottom, 0.28],
          [897.6, bottom, 0.64],
          [899, bottom + 0.37],
          [899, floor - 0.38],
          [898.42, floor, 0.96],
          [882, floor, 0.34],
        ],
        band,
      );
      frame.skin(
        p.silver,
        [
          [898.81, floor - 0.61],
          [899.17, floor - 0.53],
          [899.17, floor - 0.29],
          [898.41, floor - 0.16],
        ],
        band,
      );
    }
  }
  for (let i = 0; i <= 8; i++) {
    const end = i === 0 || i === 8;
    const center = a + (i - 4) * 12 * bay;
    services(frame, center + (end ? (i === 0 ? 0.5 : -0.5) * bay : 0), end);
    if (i === 8) break;
    const b = center + 6 * bay;
    const block = index * 8 + i;
    cabins(frame, b, floors[0], block, 0);
    cabins(frame, b, floors[1], block, 1);
    cabins(frame, b, floors[3], block, 2);
    for (let j = 0; j < 10; j++) {
      const bearing = b + (j - 4.5) * bay;
      if (index === 0 && Math.abs(bearing) < 2 * bay) continue;
      residence(frame, bearing, 896.41, bay, floors[2], 5, block * 10 + j);
    }
  }
}

export function districts(frame: Frame) {
  for (let i = 0; i < fans; i++) facade(frame, fanAngle(i), i);
}
