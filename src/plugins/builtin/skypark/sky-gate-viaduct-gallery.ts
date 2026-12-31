import { bayWidth } from './sky-gate-cabins';
import { braces, footShade } from './sky-gate-viaduct-braces';
import { banks, hallStation } from './sky-gate-viaduct-light';
import { liftBank } from './sky-gate-terminal-vestibule';
import { ribbon, type Route } from './sky-gate-walks';
import { type Works, ivory, porcelain, ink, slate, trim, span, lerp } from './sky-gate-works';

export const champagne = 0xd0ae79;
export const pewter = 0x8c9593;
export const iron = 0x4e5d63;
export const nacre = 0xebe7dc;
export const halfBridge = 540;
const lowerSill = -23;
const floorFinish = 0.17;
export const endScale = 0.882;

type Finish = Parameters<Works['skin']>[0];
type Fold = readonly [rise: number, reach: number, tint: number, finish?: Finish];

export function shell(
  w: Works,
  path: Route,
  run: number[],
  section: readonly Fold[],
  flip: boolean,
) {
  for (let i = 1; i < section.length; i++) {
    const [h, d] = section[i - 1]!;
    const [k, e, tint, finish] = section[i]!;
    ribbon(w, path, run, finish ?? 'plate', tint, h, d, k, e, flip);
  }
}

function passage(
  w: Works,
  path: Route,
  run: number[],
  flank: number,
  bottom: number,
  top: number,
  depth: number,
  arc: (u: number) => number,
  count: number,
) {
  const at: Route = (u, h, d) => path(u, h, flank * d);
  const flip = flank < 0;
  shell(
    w,
    at,
    run,
    [
      [bottom + floorFinish, 0, ink],
      [bottom + floorFinish, depth - 12, nacre, 'ceramic'],
      [bottom + floorFinish, depth - 11.67, champagne, 'alloy'],
    ],
    !flip,
  );
  const pitch = arc(run.at(-1)!) / count;
  const distances = run.map(arc);
  const samples = [...distances];
  for (let n = 1; n < count; n++)
    for (const side of [-1, 1])
      for (const x of [3.42, 3.596, 4.28]) samples.push(n * pitch + side * x);
  const marks = samples
    .toSorted((a, b) => a - b)
    .filter((s, i, sorted) => !i || s - sorted[i - 1]! > 0.0001);
  const spans = marks.map((s) => {
    let i = 1;
    while (i < run.length - 1 && distances[i]! < s) i++;
    return {
      from: run[i - 1]!,
      to: run[i]!,
      t: (s - distances[i - 1]!) / (distances[i]! - distances[i - 1]!),
    };
  });
  w.skin(
    'teak',
    (i, z) => {
      const s = marks[i]!;
      return footShade(s - pitch * Math.max(1, Math.min(count - 1, Math.round(s / pitch))), z);
    },
    marks.map((_, i) => i),
    [-5.27, -3.05, -2.24, -2.06, 2.06, 2.24, 3.05, 4.2],
    (i, z) => {
      const { from, to, t } = spans[i]!;
      const d = depth - 6.4 + z;
      const a = at(from, bottom + floorFinish, d),
        b = at(to, bottom + floorFinish, d);
      return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    },
    (i, z) => [marks[i]!, z + 5.27],
    !flip,
  );
  shell(
    w,
    at,
    run,
    [
      [bottom + floorFinish, depth - 2.2, ink],
      [bottom + 0.77, depth - 2.2, ink, 'alloy'],
      [bottom + 0.77, depth, pewter, 'alloy'],
      [bottom + 0.03, depth, slate, 'alloy'],
    ],
    !flip,
  );
  shell(
    w,
    at,
    run,
    [
      [top + 0.3, 0, ink],
      [top + 0.3, depth - 15, 0xba996e, 'teak'],
      [top - 0.75, depth - 14, ink, 'alloy'],
      [top - 0.75, depth - 12.8, iron, 'alloy'],
      [top - 0.75, depth - 12.2, 0xffce8c, 'light'],
      [top - 0.75, depth - 11.2, iron, 'alloy'],
      [top - 1.68, depth - 11.2, 0xffce8c, 'light'],
      [top - 1.68, depth - 9.7, 0x886a52, 'teak'],
      [top - 2.16, depth - 9.14, pewter, 'alloy'],
      [top - 2.16, depth - 3.66, iron, 'alloy'],
      [top - 1.68, depth - 3.1, pewter, 'alloy'],
      [top - 1.68, depth - 2.4, 0x886a52, 'teak'],
      [top - 2.21, depth - 2, trim, 'alloy'],
      [top - 2.21, depth, ink, 'alloy'],
      [top, depth, slate, 'alloy'],
    ],
    flip,
  );
}

function concourse(w: Works, path: Route, run: number[], flank: number, high: boolean) {
  const depth = high ? 130 : 68;
  const bottom = high ? -37 : lowerSill;
  const top = high ? 6 : 16;
  const at: Route = (u, h, d) => path(u, h, flank * d);
  const flip = flank < 0;
  const sill = high ? -88 : -42;
  shell(
    w,
    at,
    run,
    [
      [sill, 0, slate],
      [sill, depth * 0.31, pewter],
      [sill + 3, depth * 0.38, iron, 'alloy'],
      [sill + 3, depth * 0.84, porcelain],
      [bottom - (high ? 17 : 14), depth + 8, porcelain],
      [bottom - 9, depth + 9, ivory],
      [bottom - 6, depth + 8, champagne, 'alloy'],
      [bottom - 4, depth + 5, slate, 'alloy'],
      [bottom, depth, ink, 'alloy'],
    ],
    flip,
  );

  const arc = w.course(run, (u) => at(u, 0, depth));
  const length = arc(run.at(-1)!);
  const bays = Math.round(length / (bayWidth * 6)) * 6;
  w.skin(
    'pavilion',
    0xfff7eb,
    run,
    [0, 1],
    (u, v) => at(u, lerp(bottom, top, v), depth),
    (u, v) => [(arc(u) * bays * 1248) / (112 * length), (v * 912 * 4) / 84],
    flip,
  );
  passage(w, path, run, flank, bottom, top, depth, arc, bays / 6);
  let station = 1;
  for (let i = 3; i < bays; i += 3) {
    const distance = (i * length) / bays;
    while (station < run.length - 1 && arc(run[station]!) < distance) station++;
    const a = run[station - 1]!,
      b = run[station]!;
    const position = (distance - arc(a)) / (arc(b) - arc(a));
    const major = i % 12 === 0;
    const width = (major ? 2.8 : 1.14) / (arc(b) - arc(a));
    if (i % 6 === 0) {
      const bracket: Route = (shift, h, d) => {
        const s = distance + shift * flank;
        let j = station;
        while (j > 1 && arc(run[j - 1]!) > s) j--;
        while (j < run.length - 1 && arc(run[j]!) < s) j++;
        const start = run[j - 1]!,
          end = run[j]!;
        const t = (s - arc(start)) / (arc(end) - arc(start));
        const p = at(start, h, depth - 6.4 + d),
          q = at(end, h, depth - 6.4 + d);
        return [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)];
      };
      braces(w, bracket, bottom, top);
      w.beam(
        'alloy',
        pewter,
        bracket(0, top - 0.75, 6.4 - depth),
        bracket(0, top - 0.75, -0.7),
        2.1,
        2.4,
      );
    }
    const profile = major
      ? [
          [-1, -3.4, ink],
          [-1, 4, trim],
          [-0.61, 5.2, nacre],
          [0.61, 5.2, nacre],
          [1, 4, trim],
          [1, -3.4, ink],
          [1, -3.75, pewter],
          [-1, -3.75, pewter],
          [-1, -3.4, ink],
        ]
      : [
          [-1, -1.2, slate],
          [-1, 2.5, pewter],
          [1, 2.5, pewter],
          [1, -1.2, slate],
          [-1, -1.2, slate],
        ];
    w.skin(
      'alloy',
      (j) => profile[j]![2]!,
      profile.map((_, j) => j),
      [bottom - 4, top + 2.7],
      (j, h) => {
        const [d, r] = profile[j]!;
        const x = position + width * d!;
        const left = at(a, h, depth + r!),
          right = at(b, h, depth + r!);
        return [lerp(left[0], right[0], x), lerp(left[1], right[1], x), lerp(left[2], right[2], x)];
      },
      undefined,
      flip,
    );
  }
  shell(
    w,
    at,
    run,
    [
      [top, depth, ink],
      [top + 4, depth + 10, iron, 'alloy'],
      [top + 7, depth + 10, pewter, 'alloy'],
      [top + 13, depth + 7, ivory],
      [top + 19, depth - 9, ivory],
      [top + 19, depth * 0.62, nacre],
      [top + 21, depth * 0.59, champagne, 'alloy'],
      [top + 21, depth * 0.53, slate, 'alloy'],
    ],
    flip,
  );

  const vault = (u: number, t: number, offset = 0) =>
    at(u, top + 21 + depth * 0.12 * (1 - t * t) + offset, depth * 0.53 * t);
  const bows = span(0, 1, 6);
  const end = high ? 0.45 : 0.65;
  const panes = run.filter((u) => Math.abs(u) < end + 1e-6);
  w.skin(
    'glass',
    0x274452,
    panes,
    bows,
    (u, t) => vault(u, t),
    (u, t) => [arc(u), depth * 0.53 * t],
    !flip,
  );
  for (let i = 2; i < panes.length - 1; i += 2) {
    const u = panes[i]!;
    const width = (i % 8 === 0 ? 2.2 : 1.3) / length;
    w.skin(
      'alloy',
      pewter,
      [0, 1, 2, 3],
      bows,
      (j, t) => vault(u + (j < 2 ? -width : width), t, j === 0 || j === 3 ? -0.65 : 0.97),
      (j, t) => [j, t * depth * 0.53],
      !flip,
    );
  }

  const closure = [
    [-0.005, 1, -0.55, ink],
    [-0.005, 1, 1.45, ink],
    [-0.001, 1, 2.55, champagne],
    [0.006, 1, 2.55, ivory],
    [0.009, 1, 1.15, trim],
    [0.012, 1, 1.15, slate],
    [0.012, 1, 2, trim],
    [0.022, 0.94, 2, nacre],
    [0.042, 0.18, 0.3, nacre],
    [0.05, 0, 0, porcelain],
  ] as const;
  for (const side of [-1, 1]) {
    const reverse = flip === side > 0;
    for (let i = 1; i < closure.length; i++)
      w.skin(
        'alloy',
        closure[i]![3],
        [i - 1, i],
        [...bows, 1.036],
        (j, t) => {
          const [u, crest, lip] = closure[j]!;
          return at(
            side * (end + u),
            t > 1 ? top + 18 : top + 21 + depth * 0.12 * crest * (1 - t * t) + lip,
            depth * 0.53 * t,
          );
        },
        (j, t) => [j * 3, t * depth * 0.53],
        reverse,
      );
    const tongue = run.filter((u) => u >= end + 0.05 - 1e-6);
    w.skin(
      'plate',
      nacre,
      tongue,
      [0, 1],
      (u, t) => at(side * u, top + 21, t * depth * 0.53),
      (u, t) => [arc(u), t * depth * 0.53],
      reverse,
    );
  }
}

export function gallery(w: Works, path: Route, high: boolean) {
  const run = span(-1, 1, 40).filter((u) => high || Math.abs(u) < 0.851);
  for (const s of [-1, 1]) concourse(w, path, run, s, high);
  const crown = high ? 42.6 : 45.16;
  shell(
    w,
    path,
    run.filter((u) => Math.abs(u) < (high ? 0.451 : 0.651)),
    [
      [crown - 0.8, 1.5, slate],
      [crown + 1.1, 1.5, iron, 'alloy'],
      [crown + 1.1, -1.5, pewter, 'alloy'],
      [crown - 0.8, -1.5, iron, 'alloy'],
    ],
    false,
  );
}

function fanlight(w: Works, at: Route, center: number, flip: boolean) {
  const arch = [-1, ...span(0, Math.PI, 28), Math.PI + 1];
  const reveal = [
    [7.88, -0.28],
    [7.88, 0.29],
    [7.59, 0.6],
    [7.32, 0.6],
    [7.21, 0.46],
    [7.21, 0.14],
  ] as const;
  const line = (t: number, r: number, d: number) => {
    const theta = Math.max(0, Math.min(Math.PI, t));
    return at(center - r * Math.cos(theta), t === theta ? 17.46 + r * Math.sin(theta) : 4.43, d);
  };
  w.skin(
    'alloy',
    (_, i) => [ink, slate, 0xb4a186, 0xefca91, champagne, iron][i]!,
    arch,
    [0, 1, 2, 3, 4, 5],
    (t, i) => line(t, reveal[i]![0], reveal[i]![1]),
    (t, i) => [t * 7.6, i * 0.23],
    !flip,
  );
  const glass = [0, 0.034, 0.103, 0.24, 0.64, 1];
  const tint = [0xffc581, 0xc38846, 0x845332, 0x573724, 0x392a22, 0x271e1a];
  const point = (z: number, v: number, d: number) => {
    const head = 17.46 + Math.sqrt(7.36 ** 2 - z ** 2);
    return at(center + z, lerp(4.47, head, v), d);
  };
  w.skin(
    'light',
    (_, i) => tint[i]!,
    span(0, Math.PI, 20).map((t) => -7.35 * Math.cos(t)),
    [0, 1, 2, 3, 4, 5],
    (z, i) => point(z, glass[i]!, 0.175),
    (z, i) => [z, i],
    flip,
  );
  for (const s of span(-6.4, 6.4, 8)) {
    const flute = [
      [-0.14, 0.09],
      [-0.115, 0.54],
      [0.115, 0.54],
      [0.14, 0.09],
    ] as const;
    w.skin(
      'alloy',
      (j) => (j === 0 || j === 3 ? iron : champagne),
      [0, 1, 2, 3],
      [0, 1],
      (j, high) => {
        const [z, d] = flute[j]!;
        const u = s * (high ? 1 : 0.47) + z;
        if (!high) return at(center + u, 4.44, d);
        return at(center + u, 17.46 + Math.sqrt(7.49 ** 2 - u ** 2), d);
      },
      (j, k) => [j, k * 17],
      flip,
    );
  }
}

export function passageEnd(w: Works, side: number, flank: number, y: number, joint: number) {
  const entry: Route = (x, h, d) => [side * x, y + h, joint + flank * d];
  const level = (lowerSill + floorFinish) * endScale;
  const step = halfBridge * 0.85;
  shell(
    w,
    entry,
    [step, 490.2],
    [
      [level, 48, ink],
      [level, 48.4, champagne, 'alloy'],
      [level, 57.9, 0xaf8356, 'teak'],
      [-17.4, 57.9, iron, 'alloy'],
      [-17.4, 59.3, champagne, 'alloy'],
      [8.6, 59.3, 0xb48653, 'teak'],
      [8.6, 58, pewter, 'alloy'],
      [9.4, 58, 0xffcc89, 'light'],
      [9.4, 0, 0xbe9974, 'teak'],
    ],
    side * flank > 0,
  );
  w.skin(
    'pavingLobby',
    (x, d) => {
      const light = Math.abs((d % banks.pitch) - banks.pitch / 2);
      if (x >= 489.1) return light < 4 ? 0x977954 : 0x5c4735;
      if (x >= 486) return light < 3.6 ? 0xffda90 : 0x9f8667;
      if (x >= 482 && light < 4.5) return 0xe9c693;
      return x === step ? nacre : 0xc5b59f;
    },
    [step, 479, 482, 487, 488.48, 489.1, 490.2],
    span(0, 48, 20),
    (x, d) => entry(x, level, d),
    (x, d) => [x - 490 + 5.37 + hallStation, flank * (d - banks.pitch / 2)],
    side * flank > 0,
  );
  w.block('alloy', iron, ...entry(457, -2.7, 59), 5.4, 35.1, 3.71);
  w.block('alloy', champagne, ...entry(454.2, -2.7, 59), 0.5, 34.3, 3.34);
  w.block('alloy', slate, ...entry(457, 11.89, 30.5), 6.2, 5.92, 61);
  w.block('light', 0xffd396, ...entry(454.86, 8.89, 28), 0.39, 0.28, 56);

  const apron: Route = (d, h, offset) => entry(490 - offset, level + h, d);
  shell(
    w,
    apron,
    [0, 59.35],
    [
      [-0.1, 0, ink],
      [0.28, 0, slate, 'alloy'],
      [0.34, -0.12, champagne, 'alloy'],
      [4.2, -0.12, 0xcd9566, 'teak'],
      [4.2, 0.91, iron, 'alloy'],
      [4.5, 0.91, champagne, 'alloy'],
      [4.5, 0.6, iron, 'alloy'],
      [4.5, 0.37, 0xffd8a2, 'light'],
      [4.5, -0.12, iron, 'alloy'],
      [26.2, -0.12, 0xb8946b, 'teak'],
      [26.2, 0.5, slate, 'alloy'],
      [26.41, 0.5, champagne, 'alloy'],
      [26.55, 0.89, 0xffd8a2, 'light'],
      [27.68, 1.5, 0xa77955, 'teak'],
      [28.86, 2.99, 0xcd9e71, 'teak'],
      [29.6, 5.34, 0xdbb989, 'teak'],
    ],
    side * flank < 0,
  );
  for (const d of [banks.pitch * 0.5, banks.pitch * 1.5, banks.pitch * 2.5]) {
    fanlight(w, apron, d, side * flank < 0);
    liftBank(w, (distance, h, u) => apron(d + u, h - banks.stone, 5.37 - distance), side * flank);
    w.block('alloy', slate, ...apron(d + 9.6, 15.4, 0.11), 0.6, 21.96, 0.46);
  }
  if (flank > 0) w.block('alloy', slate, ...apron(0, 15.4, 0.11), 0.6, 21.96, 0.46);
}
