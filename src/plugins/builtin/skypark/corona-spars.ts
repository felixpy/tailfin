import type { Surfaces } from './corona-finishes';
import { type Section, casing, radial, sweep, tone } from './corona-geometry';
import { salons } from './corona-salons';

const outer: Section[] = [
  [1520, -45, 0.36],
  [1515, -43.5, 0.48],
  [1498, -43.6, 0.39],
  [1491, -46, 0.73],
  [1489, -48, 0.84],
];
const shoulder: Section[] = [
  [1494, -45.3, 0.48],
  [1488, -48.8],
  [1483, -50.4],
  [1460, -52.2],
  [1454, -51.4],
  [1451, -48.2, 0.83],
  [1451, -24, 0.32],
];

function outerSpar(s: Surfaces, i: number, bay: number) {
  const a = i * bay;
  const k = Math.floor(Math.abs(i + 0.5));
  const offset = k % 3 === 1 ? 0.15 : 0;
  sweep(s.alloy, 0x60676a, outer, a, bay, 4);
  sweep(s.ceramic, k % 4 === 3 ? 0xc4c3b9 : 0xd4d4cc, shoulder, a, bay, 4, {
    v: 1.7,
    shiftV: offset,
  });
  if (k >= 14)
    sweep(
      s.ceramic,
      0xaaaead,
      [
        [1451, -48.4],
        [1443, -45.5],
        [1438, -41],
        [1434, -30],
        [1428, -17, 0.47],
      ],
      a,
      bay,
      4,
    );
}

function innerSpar(s: Surfaces, i: number, bay: number) {
  const a = i * bay;
  const k = Math.floor(Math.abs(i + 0.5));
  const offset = (k % 4) * 0.16;
  sweep(
    s.ceramic,
    k % 5 === 2 ? 0xc0bfb7 : 0xd8d8d0,
    [
      [1248, -19, 0.4],
      [1248, -43, 0.71],
      [1243, -47.5],
      [1239, -48.9],
      [1225, -48.8],
      [1217, -46.2],
      [1213, -42.6, 0.72],
      [1213, -39, 0.4],
    ],
    a,
    bay,
    4,
    { v: 1.46, shiftV: offset },
  );
  sweep(
    s.carbon,
    0x39484e,
    [
      [1214, -39, 0.36],
      [1209, -37.6],
      [1191, -36],
      [1187, -36, 0.63],
    ],
    a,
    bay,
    4,
  );
  if (k % 5 !== 2) {
    sweep(
      s.suites,
      k % 3 ? 0x687c87 : 0x91897a,
      [
        [1207, -38.1],
        [1200.1, -39.6],
      ],
      a + 0.003,
      bay - 0.006,
      6,
      { u: 1, v: -1 / 32, shiftV: ((((i + 18) * 3) % 26) + 1) / 32 },
    );
    sweep(
      s.alloy,
      0xb1a393,
      [
        [1200.8, -39.5],
        [1200, -40.4],
        [1196, -40.4],
        [1195, -35],
      ],
      a + 0.002,
      bay - 0.004,
      4,
    );
  }
  sweep(
    s.ceramic,
    0xbcbfbe,
    [
      [1191, -35.2, 0.65],
      [1189, -39.8],
      [1185, -40.4],
      [1175, -39.7],
      [1153, -33],
      [1136, -26],
      [1127, -18, 0.54],
    ],
    a,
    bay,
    4,
    { v: 2, shiftV: offset },
  );
  const wide = k % 5 === 2;
  casing(s.alloy, wide ? 0xb5b6b2 : 0x797c7b, a + (wide ? 0.5 : 0) * bay, 0, -37.5, [
    [1174, wide ? 24 : 5, 5.6, 1.3],
    [1190, wide ? 18 : 3, 9.5, 1],
    [1211, wide ? 19 : 3, 15, 1],
    [1227, wide ? 25 : 6, 21, 1.6],
  ]);
}

const back: Section[] = [
  [1453, -47, 0.5],
  [1407, -45.9, 0.82],
  [1382, -44, 0.46],
  [1348, -41.5, 0.62],
  [1307, -39.4, 0.63],
  [1246, -38.4, 0.51],
];
const frontPlate: Section[] = [
  [1454, -46.7, 0.58],
  [1449, -49.6],
  [1438, -50.3],
  [1407, -49.6],
  [1390, -48.2],
  [1385, -46],
  [1385, -42, 0.53],
];
const rearPlate: Section[] = [
  [1344, -39, 0.48],
  [1341, -45.6],
  [1334, -47.8],
  [1308, -49.1],
  [1270, -47.7],
  [1257, -44.5],
  [1246, -43, 0.6],
];
function saddle(s: Surfaces, i: number, bay: number) {
  const a = i * bay;
  const k = Math.floor(Math.abs(i + 0.5));
  const seam = k % 3 === 1 ? 0.003 : 0.00065;
  const shell = tone(0xc8cbca, 0.92 + 0.09 * Math.sin(i * 4.77));
  sweep(s.alloy, 0x525d62, back, a, bay, 4, { v: 6 });
  sweep(s.ceramic, shell, frontPlate, a + seam, bay - 2 * seam, 4, { v: 2.35, shiftV: i * 0.31 });
  sweep(s.ceramic, k === 2 ? 0xb3b5b3 : shell, rearPlate, a + 0.0006, bay - 0.0012, 4, {
    v: 3.25,
    shiftV: 0.28 * i,
  });
  if (k === 0 || k === 3 || k === 5 || k === 13) {
    sweep(
      s.ceramic,
      k === 3 ? 0xacaea9 : 0xc6c8c1,
      [
        [1396, -47.8],
        [1390, -49.2],
        [1381, -49.6],
        [1358, -49.25],
        [1341, -48.3],
        [1334, -46.2],
      ],
      a + seam,
      bay - 2 * seam,
      4,
      { v: 1.91 },
    );
    return;
  }
  sweep(
    s.alloy,
    0xac9a7c,
    [
      [1379, -43],
      [1378, -46.2],
      [1375, -46.6],
      [1373, -42],
    ],
    a,
    bay,
    4,
  );
  sweep(
    s.alloy,
    0xa9b3b4,
    [
      [1358, -40],
      [1354, -45.7],
      [1349, -45.7],
      [1348, -40],
    ],
    a,
    bay,
    4,
  );
  for (let j = 1; j <= 3; j++)
    casing(s.alloy, j === 2 ? 0xb8bcb9 : 0x7b8082, a + (bay * j) / 4, 0, -43, [
      [1336, 4.5, 8.5, 1.06],
      [1359, 2.1, 6, 0.65],
      [1386, 3, 7.4, 0.73],
      [1393, 4.2, 9.8, 1.2],
    ]);
}

function arch(s: Surfaces, a: number, heavy: boolean) {
  const w = heavy ? 15 : 4.5;
  casing(s.ceramic, heavy ? 0xd8d7ce : 0x9da09e, a, 0, -42.5, [
    [1219, w + 3, 8.8, 2],
    [1244, w + 12, 19.6, 3],
    [1285, w + 3, 22.8, 2.4],
    [1340, w, 18.9, 1.9],
    [1404, w, 20.8, 1.9],
    [1446, w + 10, 24, 3],
    [1484, w + 4, 12, 2.5],
  ]);
  if (heavy)
    casing(s.alloy, 0x807c70, a, 0, -50, [
      [1242, 10, 3, 1],
      [1285, 7, 9, 1.1],
      [1339, 6, 5.5, 0.9],
      [1410, 6, 7, 0.9],
      [1442, 10, 11, 1.4],
      [1467, 11, 2.7, 0.8],
    ]);
}

export function spars(s: Surfaces, bay: number) {
  salons(s, bay);
  for (let i = -22; i < 22; i++) {
    outerSpar(s, i, bay);
    const k = Math.floor(Math.abs(i + 0.5));
    if (k < 14) innerSpar(s, i, bay);
    if (k < 6 || (k >= 12 && k < 14)) saddle(s, i, bay);
  }
  for (const i of [-14, -12, -6, -4, -3, -2, 0, 2, 3, 4, 6, 12, 14])
    arch(s, i * bay, i !== 0 && (Math.abs(i) % 3 === 0 || Math.abs(i) === 14));
  for (const sign of [-1, 1]) {
    const a = sign * 22 * bay;
    const rim: Section[] = [
      [1593, -10],
      [1588, -20],
      [1581, -28],
      [1576, -32.5],
      [1570, -35.7],
      [1560.1, -47.58],
      [1558.7, -48.62],
      [1554, -49.45],
      [1544.5, -49.68],
      [1536, -48.9],
      [1521, -47.1],
      ...outer.slice(0, 3),
      ...shoulder.slice(0, 5),
      [1443, -45.5],
      [1438, -41],
      [1434, -30],
      [1428, -17],
    ];
    for (let i = 1; i < rim.length; i++) {
      const [r, h] = rim[i - 1]!;
      const [q, y] = rim[i]!;
      const side = [radial(a, r, h), radial(a, q, y), radial(a, q, -9), radial(a, r, -9)];
      s.alloy.face(0x8b8d89, sign < 0 ? side : side.toReversed());
    }
  }
}
