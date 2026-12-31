import { bayWidth, storey } from './sky-gate-cabins';
import { galleryStarts } from './sky-gate-summit-loggia';
import { type Drum, brass, nacre } from './sky-gate-summit-ring';
import { type Works, ink, ivory, lerp, porcelain, slate, span, trim } from './sky-gate-works';
import type { Point } from './spec';

export function skylights(w: Works, lower: Drum, hall: Drum, h: number, deck: number) {
  const at = (a: number, t: number, d = 0): Point => {
    const p = lower.at(a, h + 3, 250);
    const q = hall.at(a, h + 8, deck);
    return [lerp(p[0], q[0], t), lerp(p[1], q[1], t) + d, lerp(p[2], q[2], t)];
  };
  w.skin('plate', nacre, hall.run, [0, 1], at, (a, v) => {
    const [x, , z] = at(a, v);
    return [x, z];
  });
  const inner = lower.x > 0 ? 0 : 28;
  const sector = (f: number) => hall.run[(f + inner) % 56]!;
  for (const [offset, count] of [
    [4, 9],
    [14, 7],
    [35, 7],
    [43, 9],
  ] as const) {
    const stations = span(0, count, count).map((i) => sector(offset + i));
    const profile = [
      [0.2, -0.5, ink],
      [0.21, 2.1, trim],
      [0.225, 2.5, brass],
      [0.255, 2.42, slate],
      [0.43, 4.7, 0x234458],
      [0.59, 5.7, 0x162b40],
      [0.62, 5.68, slate],
      [0.63, 5.1, trim],
      [0.64, -0.5, ink],
    ] as const;
    const point = (a: number, i: number) => at(a, profile[i]![0], profile[i]![1]);
    const length = w.course(stations, (a) => point(a, 4));
    const row = profile.map((_, i) => i);
    const across = w.course(row, (i) => point(stations[0]!, i));
    for (const [start, end, material] of [
      [0, 3, 'alloy'],
      [3, 5, 'glass'],
      [5, 8, 'alloy'],
    ] as const) {
      w.skin(
        material,
        (_, i) => profile[i]![2],
        stations,
        row.slice(start, end + 1),
        point,
        (a, i) => [length(a), across(i)],
      );
    }
    for (let i = 0; i < stations.length; i++) {
      const a = stations[i]!;
      const adjacent = stations[i === count ? i - 1 : i + 1]!;
      const width = (i === 0 || i === count ? 3.4 : 1.2) / Math.abs(length(adjacent) - length(a));
      w.skin(
        'alloy',
        i === 0 || i === count ? porcelain : trim,
        [0, 1, 2, 3],
        row,
        (k, j) => {
          const u = point(a, j);
          const v = point(adjacent, j);
          const t = k > 1 ? width : 0;
          const d = k === 1 || k === 2 ? 0.34 : -0.12;
          return [lerp(u[0], v[0], t), u[1] + d, lerp(u[2], v[2], t)];
        },
        (k, j) => [k, across(j)],
        i === count,
      );
      if (i === 0 || i === count)
        w.skin(
          'alloy',
          slate,
          [0, 1],
          row,
          (v, j) => (v ? point(a, j) : at(a, profile[j]![0])),
          (v, j) => [v * 5, across(j)],
          i !== count,
        );
    }
  }
}

function readingRoom(w: Works, drum: Drum, bays: number[], h: number, base: number, start: number) {
  const at = (a: number, rise: number, r: number) => drum.at(a, h + 1.8 + rise, base + r);
  const arc = w.course(bays, (a) => at(a, 0, 16));
  const width = arc(bays.at(-1)!);
  const cells = Math.round(width / bayWidth);
  const dy = 2 * storey;
  w.skin(
    'rooms',
    0xffedc4,
    bays,
    [0, dy],
    (a, y) => at(a, y, 16),
    (a, y) => [bayWidth * (start + (cells * arc(a)) / width), y],
  );
  const cornice = [
    [dy, 16, ink, 'alloy'],
    [dy, 16.7, brass, 'alloy'],
    [dy + 0.16, 16.7, 0xffd096, 'light'],
    [dy + 0.24, 17.5, slate, 'alloy'],
    [9.49, 18.6, ivory, 'teak'],
    [9.88, 20, brass, 'alloy'],
    [9.92, 24, ivory, 'teak'],
    [9.97, 24.24, 0xffdeac, 'light'],
    [10.2, 28.5, ivory, 'teak'],
  ] as const;
  for (let i = 1; i < cornice.length; i++)
    w.skin(
      cornice[i]![3],
      cornice[i]![2],
      bays,
      [i - 1, i],
      (a, j) => at(a, cornice[j]![0], cornice[j]![1]),
      (a, j) => [arc(a), cornice[j]![1]],
    );
  const bench = [
    [0, 23.8, ink],
    [0.36, 23.8, trim],
    [0.4, 23.88, nacre],
    [0.47, 23.88, ivory],
    [0.47, 23.38, ivory],
    [1.05, 23.22, nacre],
    [1.05, 23.13, brass],
    [0, 23.13, slate],
  ] as const;
  for (let i = 1; i < bays.length; i++) {
    const a = bays[i - 1]!,
      b = bays[i]!;
    const sample = (u: number, y: number, r: number): Point => {
      const p = at(a, y, r),
        q = at(b, y, r);
      return [lerp(p[0], q[0], u), p[1], lerp(p[2], q[2], u)];
    };
    const seg = bench.map((_, j) => j);
    const seat = (u: number, j: number) => sample(u, bench[j]![0], bench[j]![1]);
    for (const u of [0.25, 0.75]) {
      const half = 3.4 / (arc(b) - arc(a));
      const pair = [u - half, u + half];
      w.skin('teak', (_, j) => bench[j]![2], pair, seg, seat);
      for (const end of pair)
        w.skin('alloy', brass, seg, [0, 1], (j, v) => (v ? seat(end, j) : sample(end, 0.25, 23.3)));
    }
    for (const u of [0.33, 0.67])
      w.beam('alloy', brass, sample(u, 0, 26), sample(u, 10.2, 28.5), 0.19);
    w.beam('alloy', slate, sample(0.5, 0, 17.1), sample(0.5, 8.8, 17.1), 0.67);
  }
}

export function overlook(w: Works, drum: Drum, h: number, base: number) {
  const section = [
    [9.2, 0, trim, 'alloy'],
    [29, 0, ink, 'alloy'],
    [29, 1, slate, 'alloy'],
    [28, 1.8, brass, 'alloy'],
    [26, 1.8, trim, 'alloy'],
    [28.5, 12, 0x284662, 'summitGlass'],
    [29.8, 12, ink, 'alloy'],
    [30.4, 12.19, 0xffc682, 'light'],
    [30.4, 14, porcelain, 'alloy'],
    [29, 15.6, ivory, 'plate'],
    [25, 16, nacre, 'plate'],
    [10, 16, nacre, 'plate'],
    [9, 14, porcelain, 'alloy'],
    [9, 0, slate, 'alloy'],
  ] as const;
  for (const i of galleryStarts) {
    const bays = drum.run.slice(i, i + 6);
    const step = (a: number, j: number) => drum.at(a, h + section[j]![1], base + section[j]![0]);
    const length = w.course(bays, (a) => step(a, 5));
    for (let j = 2; j < section.length; j++) {
      const [, , tint, finish] = section[j]!;
      w.skin(finish, tint, bays, [j - 1, j], step, (a, k) =>
        finish === 'summitGlass' ? [(length(a) * 1248) / 4.1, (k - j + 1) * 912] : [length(a), k],
      );
    }
    w.skin('teak', 0xc6ac85, bays, [16, 26], (a, r) => drum.at(a, h + 1.8, base + r));
    const profile = section.map((_, j) => j);
    for (const a of [bays[0]!, bays.at(-1)!]) {
      w.skin('alloy', trim, profile, [0, 1], (j, k) =>
        k ? step(a, j) : drum.at(a, h + 7, base + 14),
      );
    }
    for (const a of bays) w.beam('alloy', porcelain, step(a, 4), step(a, 5), 0.89, 1.4);
    readingRoom(w, drum, bays, h, base, i);
  }
}
