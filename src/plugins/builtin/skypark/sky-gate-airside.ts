import { type Works, ivory, porcelain, ink, slate, trim, span, lerp } from './sky-gate-works';
import { bay, floor, flightDeck, landing } from './sky-gate-flightdeck';
import { hangar } from './sky-gate-hangar';
import type { Point } from './spec';

function watchRoom(w: Works) {
  const run = [-149, -134, -118, -96, 96, 118, 134, 149];
  const at = (u: number, h: number, d: number) =>
    bay(u, h, d + Math.max(0, Math.abs(u) - 96) ** 2 * 0.024);
  const cove = [
    [-9, 130, slate],
    [-49, 130, trim],
    [-56, 132, porcelain],
    [-57, 135, ivory],
    [-55, 136, trim],
    [-52, 137, slate],
    [-52, 144, slate],
    [-60, 145, trim],
    [-60, 146, porcelain],
    [-55, 147, slate],
    [-63, 159, ink],
    [-68, 159, trim],
    [-69, 162, ivory],
    [-63, 166, porcelain],
    [-4, 166, slate],
  ] as const;
  w.skin(
    'ceramic',
    (_, i) => cove[i]![2],
    run,
    cove.map((_, i) => i),
    (u, i) => at(u, cove[i]![1], cove[i]![0]),
  );
  w.skin('glass', 0x203649, run, [0, 1], (u, v) => at(u, 147 + 12 * v, -55.5 - 8 * v));
  w.skin('glass', 0x334651, run, [137.1, 143.9], (u, h) => at(u, h, -52.6));
  for (const u of span(-96, 96, 12)) {
    w.beam('alloy', trim, at(u, 146.5, -55.4), at(u, 159.5, -64), 1.13, 1.54);
    w.beam('alloy', slate, at(u, 136.5, -52.8), at(u, 144.6, -52.8), 0.94);
  }
  for (const s of [-1, 1]) {
    w.beam('alloy', porcelain, at(96 * s, 146, -55), at(96 * s, 160, -64), 3.2, 3.9);
    w.beam('light', 0xd6b481, at(s * 26, 144.8, -59.2), at(s * 83, 144.8, -59.2), 0.88, 0.48);
  }
}

function terminal(w: Works) {
  const path = [
    [2159, 369],
    [1834, 421],
    [1591, 497],
    [1474, 574],
    [1444, 639],
    [1444, 690],
    [1483, 757],
    [1758, 1124],
    [1804, 1227],
    [1840, 1350],
    [1942, 1430],
    [2101, 1494],
    [2162, 1494],
  ] as const;
  const rows = path.map((_, i) => i);
  const top = [
    [2162, -7, slate],
    [37, -8, trim],
    [5, -5, porcelain],
    [0, 0, ivory],
    [1, 6, porcelain],
    [17, 7, trim],
    [36, 8, slate],
    [39, 37, slate],
    [0, 38, porcelain],
    [-3, 44, ivory],
    [0, 51, porcelain],
    [11, 54, trim],
    [2162, 91, slate],
  ] as const;
  const along = (i: number, x: number, h: number): Point => [
    path[i]![0] + x,
    floor + 126 + h,
    path[i]![1],
  ];
  w.skin(
    'ceramic',
    (_, j) => top[j]![2],
    rows,
    top.map((_, j) => j),
    (i, j) => {
      const [x, h] = top[j]!;
      return x === 2162 ? [x, floor + 126 + h, path[i]![1]] : along(i, x, h);
    },
  );
  for (const h of [7.3, 22.3]) {
    w.skin('glass', 0x273843, rows, [0, 1], (i, v) => along(i, 32 - 4 * v, h + 15.6 * v));
  }
  w.skin(
    'ceramic',
    (_, i) => (i === 0 ? trim : porcelain),
    rows,
    [0, 1, 2],
    (i, j) => along(i, j === 0 ? 39 : 21, j === 2 ? 22.9 : 20.9),
  );
  watchRoom(w);
  for (const i of [3, 5, 7, 8, 10]) {
    w.beam('alloy', trim, along(i, 26, 6), along(i, 29, 39), 4, 5);
  }
  for (const s of [-1, 1]) {
    const [x, , z] = bay(182 * s, 0, 14);
    const wall = (t: number, h: number, d: number): Point => {
      const bend = s === -1 ? Math.min(t, 1 - t) : 0;
      return [
        lerp(x, 2162, t) + d * Math.min(1, t * 13) - bend * 250,
        floor + h,
        lerp(z, s === -1 ? 390 : 1488, t) - bend * 136,
      ];
    };
    const stations = [0, 0.083, 0.14, 0.5, 0.74, 0.79, 1];
    const reveal = [
      [0, 0, slate],
      [9, 0, trim],
      [19, 0, porcelain],
      [45, 0, porcelain],
      [49, 4, trim],
      [49, 17, slate],
      [73, 17, ink],
      [73, -1, trim],
      [77, -4, porcelain],
      [103, -4, porcelain],
      [120, -23, trim],
    ] as const;
    w.skin(
      'plate',
      (_, j) => reveal[j]![2],
      stations,
      reveal.map((_, j) => j),
      (t, j) => wall(t, reveal[j]![0], reveal[j]![1]),
      (t, j) => [t * 660, reveal[j]![0]],
    );
    w.skin(
      'rooms',
      ivory,
      [0.11, 0.5, 0.77],
      [0, 18.4],
      (t, h) => wall(t, 52 + h, 15),
      (t, h) => [660 * t, (h * 19.5) / 18.4],
    );
    for (const t of [0.12, 0.775]) {
      w.beam('alloy', trim, wall(t, 0, -3), wall(t, 119, -11), 14, 20);
    }
  }
}

function boardingPier(w: Works) {
  const base = 1682;
  const pier = (x: number, h: number, d: number): Point => [
    base + x,
    floor + h,
    1190 + d + 0.16 * (1895 - base - x),
  ];
  const cross = [
    [-21, 18, slate],
    [-28, 20, porcelain],
    [-28, 23, ivory],
    [-22, 24, trim],
    [-24, 37, trim],
    [-31, 37, porcelain],
    [-30, 40, ivory],
    [-22, 42, porcelain],
    [22, 42, porcelain],
    [30, 40, ivory],
    [31, 37, porcelain],
    [24, 37, trim],
    [22, 24, trim],
    [28, 23, ivory],
    [28, 20, porcelain],
    [21, 18, slate],
    [-21, 18, slate],
  ] as const;
  const rows = cross.map((_, i) => i);
  const run = [0, 61, 140, 218, 278];
  w.skin(
    'ceramic',
    (_, i) => cross[i]![2],
    run,
    rows,
    (x, i) => pier(x, cross[i]![1], cross[i]![0]),
  );
  w.skin('alloy', trim, rows, [0, 1], (i, t) =>
    pier(0, lerp(29, cross[i]![1], t), cross[i]![0] * t),
  );
  w.skin(
    'rooms',
    porcelain,
    [-21, 21],
    [24.3, 36.3],
    (d, h) => pier(-0.45, h, d),
    (d, h) => [d + 21, ((h - 24.3) * 3.9) / 4],
  );
  for (const s of [-1, 1]) {
    w.skin(
      'rooms',
      porcelain,
      run,
      [0, 1],
      (x, t) => pier(x, 24.25 + t * 12, s * (22.9 + 2 * t)),
      (x, t) => [x, t * 3 * 3.9],
    );
    for (const x of run.slice(1, -1)) {
      w.beam('alloy', trim, pier(x, 22, s * 23), pier(x, 38, s * 25), 2.4);
    }
  }
  const core = [
    [-1, -0.56],
    [-0.77, -1],
    [0.79, -1],
    [1, -0.61],
    [1, 0.61],
    [0.79, 1],
    [-0.77, 1],
    [-1, 0.56],
    [-1, -0.56],
  ] as const;
  const profile = [
    [0, 1, slate],
    [1.4, 1, trim],
    [3, 0.92, porcelain],
    [14, 0.92, porcelain],
    [18, 1.04, trim],
    [20, 1.06, trim],
  ] as const;
  w.skin(
    'plate',
    (_, j) => profile[j]![2],
    core.map((_, i) => i),
    profile.map((_, j) => j),
    (i, j) => {
      const [u, v] = core[i]!;
      const [h, k] = profile[j]!;
      return pier(35 + 31 * u * k, h, 22 * v * k);
    },
  );
  w.block('alloy', trim, base + 5, floor + 5.4, pier(5, 0, 0)[2], 5, 10.8, 18);
  w.quad('glass', ink, pier(2.3, 0, -7), pier(2.3, 0, 7), pier(2.3, 10, 7), pier(2.3, 10, -7));
  w.beam('alloy', trim, pier(2, 11, -11), pier(2, 11, 11), 11, 1.2);
}

export function airside(w: Works) {
  flightDeck(w);
  landing(w);
  hangar(w);
  terminal(w);
  boardingPier(w);
}
