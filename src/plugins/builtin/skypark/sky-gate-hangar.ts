import { type Works, ivory, porcelain, ink, slate, trim, vermilion } from './sky-gate-works';
import { bay } from './sky-gate-flightdeck';

type Paint = Parameters<Works['beam']>[0];

function beam(
  w: Works,
  paint: Paint,
  color: number,
  u: number,
  h: number,
  d: number,
  width: number,
  height: number,
  depth: number,
) {
  w.beam(paint, color, bay(u - width / 2, h, d), bay(u + width / 2, h, d), depth, height);
}

function steel(cold: number, warm = 0) {
  const channel = (value: number) => Math.min(255, Math.round(value));
  return (
    (channel(77 + cold * 103 + warm * 160) << 16) |
    (channel(85 + cold * 113 + warm * 126) << 8) |
    channel(92 + cold * 130 + warm * 73)
  );
}

function frame(w: Works) {
  const arch = [
    [-1, 0],
    [-1, 0.67],
    [-0.96, 0.86],
    [-0.86, 1],
    [0.86, 1],
    [0.96, 0.86],
    [1, 0.67],
    [1, 0],
  ] as const;
  const rows = arch.map((_, i) => i);
  const lip = [
    [33, 226, slate],
    [33, 6, trim],
    [29, -5, porcelain],
    [19, -13, ivory],
    [8, -13, ivory],
    [5, -10, trim],
    [4, -7, vermilion],
    [0, -6, vermilion],
    [0, 0, slate],
  ] as const;
  w.skin(
    'plate',
    (_, j) => lip[j]![2],
    rows,
    lip.map((_, i) => i),
    (i, j) => {
      const [u, v] = arch[i]!;
      const [r, d] = lip[j]!;
      return bay(u * (179 + r), v * (91 + r), d);
    },
    (i, j) => [i * 69, lip[j]![1] - lip[j]![0]],
  );
  const web = [
    [-4, 0, slate],
    [-3, 3.6, trim],
    [1.3, 3.6, trim],
    [2.7, 5, porcelain],
    [4, 5, porcelain],
    [4.3, 0, slate],
  ] as const;
  for (const depth of [32, 107, 193]) {
    w.skin(
      'ceramic',
      (_, j) => web[j]![2],
      rows,
      web.map((_, i) => i),
      (i, j) => {
        const [u, v] = arch[i]!;
        const [d, r] = web[j]!;
        return bay(u * (180 - r), v * (92 - r), depth + d);
      },
    );
  }
  const tracks = [0, 14, 30, 50, 65, 96, 145, 160, 187, 226];
  const roof = [-153.94, -130, -107, -96, -71, -24, 24, 71, 96, 107, 130, 153.94];
  w.skin(
    'ceramic',
    (u, d) => steel(0.22 + 0.61 * Math.exp(-(((Math.abs(u) - 103) / 24) ** 2)) * Math.sin(d / 77)),
    roof,
    tracks,
    (u, d) => bay(u, 91, d),
  );
  for (const side of [-1, 1]) {
    const profile = [
      [179, 0],
      [179, 7],
      [179, 15],
      [179, 32],
      [179, 43],
      [179, 49],
      [179, 52],
      [179, 61],
      [171.84, 78.26],
      [153.94, 91],
    ] as const;
    w.skin(
      'ceramic',
      (d, i) => steel(0.29, Math.exp(-(((profile[i]![1] - 46) / 14) ** 2)) * Math.sin(d / 77)),
      tracks,
      profile.map((_, i) => i),
      (d, i) => bay(side * profile[i]![0], profile[i]![1], d),
    );
    const along = (u: number, h: number, d: number) => bay(u * side, h, d);
    w.beam('ceramic', trim, along(176, 54, 22), along(176, 54, 222), 7, 5);
    w.beam('light', 0xffe1b3, along(173, 51, 64), along(173, 51, 156), 1.7, 1.2);
    w.beam('ceramic', 0x756447, along(107, 88, 16), along(107, 88, 226), 6, 9);
    w.beam('light', 0xf7f1e1, along(102, 84, 51), along(102, 84, 185), 4, 1);
  }
  beam(w, 'ceramic', 0xd69b50, 0, 79, 152, 224, 9, 11);
  beam(w, 'alloy', slate, 0, 75, 152, 225, 1, 13);
  beam(w, 'ceramic', trim, -69, 77, 152, 29, 11, 19);
}

function sliders(w: Works) {
  for (const [center, d, color] of [
    [148, 7, 0x98a7b0],
    [167, 1, 0x657683],
  ] as const) {
    beam(w, 'ceramic', trim, 0, 84, d, 319, 5.8, 5.8);
    beam(w, 'alloy', ink, 0, 81.9, d - 2.8, 316, 2.1, 0.95);
    beam(w, 'ceramic', slate, 0, 0.08, d, 356, 0.18, 2.1);
    for (const j of [-1, 1]) beam(w, 'alloy', porcelain, 0, 0.18, d + j * 0.64, 355, 0.16, 0.51);
    for (const side of [-1, 1]) {
      const u = side * center;
      const width = center === 148 ? 22 : 20;
      const inner = u - (side * width) / 2;
      beam(w, 'ceramic', color, u, 40, d, width, 80, 4.5);
      for (const h of [9.5, 44, 68]) {
        beam(w, 'alloy', slate, u, h, d - 2.32, width, 0.93, 0.41);
      }
      beam(w, 'ceramic', ivory, u, 21, d - 2.38, width, 3.4, 0.46);
      beam(w, 'alloy', ink, inner, 40, d, 2.7, 80, 6);
      beam(w, 'ceramic', 0xf59e3f, inner + side * 1.87, 39, d - 2.75, 1.3, 65, 0.6);
      for (const h of [3.4, 78.6]) {
        beam(w, 'ceramic', slate, u, h, d, width - 2, 6.6, 6.4);
        beam(w, 'alloy', trim, u, h, d - 3.55, width - 5, 3.7, 1.1);
        for (const s of [-1, 1]) {
          beam(w, 'ceramic', 0xdc8d3a, u + s * 5, h, d - 4.41, 2.5, 2.6, 0.76);
        }
      }
    }
  }
}

function entrance(w: Works, u: number) {
  const box = (
    paint: Paint,
    color: number,
    h: number,
    d: number,
    width: number,
    height: number,
    depth: number,
  ) => beam(w, paint, color, u, h, d, width, height, depth);
  box('ceramic', 0xc67536, 4.6, -16.2, 15.8, 9.2, 7.1);
  box('ceramic', 0x374952, 3.6, -19.82, 13.1, 7.2, 0.75);
  box('ceramic', 0xd79954, 2.1, -20.32, 7.2, 4.2, 0.44);
  box('ceramic', ink, 1.28, -20.57, 3.28, 2.56, 0.42);
  for (const s of [-1, 1]) {
    const door = (x: number, h: number) => bay(u + s * x, h, -20.81);
    w.quad('glass', 0x45565f, door(0.04, 0.1), door(1.48, 0.1), door(1.48, 2.46), door(0.04, 2.46));
    w.beam('alloy', ivory, door(0.14, 1.06), door(1.46, 1.06), 0.08);
    for (const d of [-21, -28]) {
      beam(w, 'ceramic', 0xd7903e, u + s * 5.3, 0.57, d, 0.42, 1.14, 0.42);
      beam(w, 'ceramic', ivory, u + s * 5.3, 0.92, d, 0.46, 0.23, 0.46);
    }
    w.beam('alloy', trim, bay(u + 7 * s, 3.9, -19.7), bay(u + 7 * s, 7.05, -25.9), 0.6, 0.4);
  }
  box('ceramic', ivory, 7.57, -23.5, 18.7, 1.1, 9.2);
  box('light', 0xffe8bf, 6.95, -26.9, 13.6, 0.27, 0.9);
  box('light', 0xffefd9, 4.85, -20.38, 5.1, 0.52, 0.64);
  w.skin(
    'ceramic',
    (_, d) => (d < -29 ? 0x656c73 : 0xd8bf8f),
    [-6, 6],
    [-45, -32, -27, -19.8],
    (x, d) => bay(u + x, 0.084, d),
  );
}

function workshop(w: Works) {
  const back = [
    -180, -151, -133, -115, -101, -89, -70, -42, -16, 0, 16, 42, 70, 89, 101, 115, 133, 151, 180,
  ];
  const levels = [0, 9, 18, 30, 36, 43, 48, 52, 57, 60, 71, 87, 91];
  w.skin(
    'ceramic',
    (u, h) => {
      const drop = 54 - h;
      const radius = 13 + Math.max(0, drop) * 0.49;
      const cone = Math.exp(-(((Math.abs(u) - 101) / radius) ** 2) - (drop / 36) ** 2);
      return steel(
        0.19 + 0.51 * Math.exp(-(((h - 31) / 21) ** 2) - (u / 43) ** 2),
        cone * (h > 54 ? 0.08 : 1.08),
      );
    },
    back,
    levels,
    (u, h) => bay(u, h, 225.8),
  );
  for (const s of [-1, 1]) {
    for (const pos of [57, 143]) {
      const u = s * pos;
      beam(w, 'ceramic', 0x394855, u, 39, 222, 7.8, 78, 9);
      beam(w, 'ceramic', trim, u, 39, 216, 10.6, 78, 3.4);
      beam(w, 'ceramic', 0x738591, u, 7, 214, 14.5, 14, 6.4);
    }
    const lamp = s * 101;
    beam(w, 'ceramic', slate, lamp, 56, 220, 39, 4.6, 12);
    beam(w, 'light', 0xffddae, lamp, 53.6, 215, 30, 1.73, 3);
    beam(w, 'ceramic', 0xb7b8ac, lamp, 22, 220, 80, 2.45, 13.6);
    beam(w, 'alloy', trim, lamp, 24.6, 213.7, 80, 0.42, 0.56);
    for (const x of [65, 86, 111, 136]) beam(w, 'alloy', trim, x * s, 23.7, 213.7, 0.37, 2.2, 0.38);
    beam(w, 'ceramic', 0xeaa651, s * 36, 13, 217, 4.9, 26, 10);
    beam(w, 'ceramic', 0x384a57, s * 16.6, 12, 219, 32.6, 24, 6);
    beam(w, 'ceramic', 0x66798a, s * 16.6, 14, 215.8, 29, 14.8, 0.74);
    beam(w, 'alloy', trim, s * 16.6, 5, 215.8, 29, 0.72, 0.88);
  }
  beam(w, 'ceramic', trim, 0, 27, 218, 83, 5.2, 13);
  beam(w, 'light', 0xf3f5ff, 0, 24.6, 211, 45, 1.13, 2);
}

export function hangar(w: Works) {
  frame(w);
  sliders(w);
  workshop(w);
  for (const side of [-1, 1]) entrance(w, side * 192.4);
}
