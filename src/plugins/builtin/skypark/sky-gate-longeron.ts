import { type Works, ivory, porcelain, ink, slate, trim, span, turn } from './sky-gate-works';
import { aerial } from './sky-gate-crown';
import { hullShift } from './sky-gate-span';
import {
  cap,
  champagne,
  framework,
  length,
  origin,
  point,
  run,
  spring,
} from './sky-gate-longeron-frame';
import { gallery } from './sky-gate-longeron-gallery';
import type { Point } from './spec';

function chords(w: Works, side: number) {
  const shoe = [
    [68, 451, slate],
    [68, 449, porcelain],
    [169, 449, porcelain],
    [170, 458, porcelain],
    [159, 470, trim],
  ] as const;
  const lip = [
    [159, -39, trim],
    [138, -27, porcelain],
    [137, -20, ivory],
    [140, -15, trim],
    [140, -11, slate],
    [132, -9, slate],
    [132, -5, porcelain],
    [129, -2, ivory],
    [126, 0, porcelain],
    [124, 0, ivory],
    [123.7, -0.8, slate],
    [122.7, -0.8, ink],
    [122.5, 0, trim],
    [80, 0, trim],
    [79, 0, ink],
    [78, 0, slate],
    [77, 0, trim],
    [73, -3, slate],
    [68, -21, slate],
  ] as const;
  const capSection = [
    [0, -52, trim],
    [72, -52, slate],
    [78, -60, ink],
    [122.4, -60, ink],
    [124.2, -58.2, slate],
    [124.2, -53.7, trim],
    [122, -48, porcelain],
    [119, -45, trim],
    [115, -43, slate],
    [115, -39, ink],
    [121, -38, champagne],
    [123, -36, champagne],
    [123, -33, porcelain],
    [117, -12, ivory],
    [105, -6, ivory],
    [89, -3, porcelain],
    [57, 0, ivory],
    [53, -2, trim],
    [53, -9, slate],
    [46, -12, ink],
    [0, -12, slate],
  ] as const;
  const beam = (
    profile: readonly (readonly [number, number, number])[],
    f: (t: number, i: number) => number,
    material: 'plate' | 'alloy' | 'light',
  ) => {
    const rows = profile.map((_, i) => i);
    const at = (t: number, i: number) => point(t, side * profile[i]![0], f(t, i));
    const arc = w.course(rows, (i) => at(0.5, i));
    w.skin(
      material,
      (_, i) => profile[i]![2],
      run,
      rows,
      at,
      (t, i) => [t * length, arc(i)],
      side > 0,
    );
  };
  beam(shoe, (_, j) => shoe[j]![1], 'plate');
  beam(lip.slice(0, 7), (t, j) => spring(t) + lip[j]![1], 'alloy');
  beam(lip.slice(6), (t, j) => spring(t) + lip[j + 6]![1], 'plate');
  beam(
    [
      [68, -21, ink],
      [68, 451, slate],
    ],
    (t, j) => (j ? 451 : spring(t) - 21),
    'alloy',
  );
  beam(
    [
      [159, 470, porcelain],
      [159, -39, porcelain],
    ],
    (t, j) => (j ? spring(t) - 39 : 470),
    'plate',
  );
  beam(
    [
      [115, -40.5, 0x876343],
      [121, -38, 0xe4b26e],
    ],
    (t, j) => cap(t) - (j ? 38 : 40.5),
    'light',
  );
  beam(capSection.slice(0, 3), (t, j) => cap(t) + capSection[j]![1], 'alloy');
  beam(capSection.slice(2, 4), (t, j) => cap(t) + capSection[j + 2]![1], 'plate');
  beam(capSection.slice(3, 13), (t, j) => cap(t) + capSection[j + 3]![1], 'alloy');
  beam(capSection.slice(12), (t, j) => cap(t) + capSection[j + 12]![1], 'plate');
}

function pier(w: Works, t: number) {
  const z = point(t, 0, 0)[2];
  const y = cap(t);
  const orbit = span(0, turn, 36);
  const profile = [
    [423 - y, 184, 184, slate],
    [-193, 168, 163, porcelain],
    [-132, 157, 154, ivory],
    [-84, 152, 151, ivory],
    [-66, 152, 152, porcelain],
    [-61, 149, 151, trim],
    [-55, 149, 150, slate],
    [-51, 152, 150, trim],
    [-18, 149, 158, porcelain],
    [1, 138, 166, ivory],
    [12, 126, 166, ivory],
    [18, 118, 156, trim],
    [19, 112, 145, slate],
    [24, 112, 145, ink],
    [24, 108, 142, ink],
    [45, 106, 141, trim],
    [45, 116, 151, champagne],
    [49, 116, 151, champagne],
    [61, 105, 143, porcelain],
    [69, 71, 99, porcelain],
    [72, 0, 0, trim],
  ] as const;
  const section = (a: number, j: number): Point => {
    const [h, x, r] = profile[j]!;
    return [origin + Math.sin(a) * x, y + h, z + Math.cos(a) * r];
  };
  const levels = profile.map((_, i) => i);
  const depth = w.course(levels, (i) => section(0, i));
  const wallArc = w.course(orbit, (a) => section(a, 14));
  const scale = (Math.round(wallArc(turn) / 8.2) * 8.2) / wallArc(turn);
  for (const [f, l, finish] of [
    [0, 4, 'plate'],
    [4, 7, 'alloy'],
    [7, 11, 'plate'],
    [11, 14, 'alloy'],
    [14, 15, 'rooms'],
    [15, 18, 'alloy'],
    [18, 20, 'plate'],
  ] as const) {
    w.skin(
      finish,
      (_, j) => (finish === 'rooms' ? ivory : profile[j]![3]),
      orbit,
      levels.slice(f, l + 1),
      section,
      (a, i) => {
        if (f === 18) {
          const [x, , along] = section(a, i);
          return [along, x];
        }
        return [wallArc(a) * scale, finish === 'rooms' ? (i - f) * 19.5 : depth(i)];
      },
    );
  }
  aerial(w, origin, y + 72, z, 164);
}

function build(w: Works) {
  for (const side of [-1, 1]) {
    chords(w, side);
    framework(w, side);
    gallery(w, side);
  }
  const glass = (t: number, x: number, rise = 0) => point(t, x, cap(t) - 8 - x * x * 0.001 + rise);
  const mullions = [-53, -28, 0, 28, 53];
  w.skin('glass', 0x284457, run, mullions, glass, (t, x) => [t * length, x]);
  const clamp = [
    [-3.7, -0.5, ink],
    [-3.5, 1.7, trim],
    [-2.9, 2.1, porcelain],
    [2.9, 2.1, porcelain],
    [3.5, 1.7, trim],
    [3.7, -0.5, ink],
  ] as const;
  const section = clamp.map((_, i) => i);
  for (const [i, t] of span(0, 1, (run.length - 1) * 2).entries()) {
    const k = i % 4 === 0 ? 1 : 0.26;
    w.skin(
      'alloy',
      (j) => clamp[j]![2],
      section,
      mullions,
      (j, x) => {
        const [z, y] = clamp[j]!;
        return glass(t + (k * z) / length, x, k * y);
      },
    );
    if (i % 4 === 0)
      w.beam('alloy', slate, point(t, -108, cap(t) - 52), point(t, 108, cap(t) - 52), 26, 9);
  }
  pier(w, 0);
  pier(w, 1);
}

export function dorsal(w: Works) {
  w.cantilever(hullShift, build);
}
