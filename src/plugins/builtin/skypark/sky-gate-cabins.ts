import { Vector2 } from 'three/webgpu';
import { type Works, ivory, trim, slate, lerp } from './sky-gate-works';
import type { Route } from './sky-gate-walks';
import type { Point } from './spec';

export const bayWidth = 8.2;
export const storey = 3.9;
export const bayRepeat = 64;
export const foldMarker = 48;
export function foldToPane(point: Point, anchor: Point): readonly [number, number] {
  return [1248 * (foldMarker + (anchor[0] - point[0]) / 16), 912 * (anchor[2] - point[2])];
}
const bronze = 0xb59a75;
const rail = 1.78;
const edge = rail + 0.15;
const sill = [
  [0, -0.34, 0x887768],
  [edge - 0.24, -0.34, 0x837865],
  [edge, -0.25, 0xe1dcd2],
  [edge, -0.094, 0xdcd4c7],
  [edge - 0.061, -0.072, 0x635747],
  [edge - 0.061, 0, 0xc7ae89],
  [0, 0, 0xa69887],
] as const;

const course = [
  [0, -0.46, 0x675c4e],
  [1.16, -0.46, 0x645647],
  [1.99, -1.52, 0x574d42],
  [2.71, -1.45, 0x998e7c],
  [3.18, -0.25, 0xd9d1be],
  [3.14, -0.17, 0xe8dfce],
  [2.97, -0.15, 0x695e4a],
  [2.92, 0, 0xd3ccbd],
  [0, 0, 0xaa967a],
] as const;

const screenedCourse = [
  [0, -0.34, 0x675c4e],
  [rail, -0.34, 0x645647],
  [1.94, -0.82, 0x52463d],
  [2.12, -0.78, 0x9c907b],
  [2.28, -0.39, 0xd5d0c3],
  [2.27, -0.31, 0xe8e4d9],
  [2.21, -0.26, 0x9b8b72],
  [2.07, -0.23, 0x554839],
  [2.03, 0, 0xd3ccbd],
  [0, 0, 0xaa967a],
] as const;

interface Frontage {
  height: number;
  lobby: boolean;
  flip: boolean;
  offset: number;
  pressurised?: boolean;
  joinery?: (
    left: Point,
    right: Point,
    rise: number,
    floors: number,
    cell: (floor: number) => readonly [number, number],
  ) => void;
}

function balconyLine(run: number[], wall: Route, flip: boolean): Route {
  const points = run.map((u) => wall(u, 0, 0));
  const normals = points.slice(1).map(([x, , z], i) => {
    const p = points[i]!;
    return new Vector2(p[2] - z, x - p[0]).normalize();
  });
  const corners = new Map(
    run.map((u, i) => {
      const a = normals[Math.max(0, i - 1)]!;
      const b = normals[Math.min(i, normals.length - 1)]!;
      const offset = a
        .clone()
        .add(b)
        .multiplyScalar((flip ? -1 : 1) / (1 + a.dot(b)));
      return [u, { p: points[i]!, offset }] as const;
    }),
  );
  return (u, h, d) => {
    const { p, offset } = corners.get(u)!;
    return [p[0] + offset.x * d, p[1] + h, p[2] + offset.y * d];
  };
}

export function cabins(w: Works, run: number[], facade: Route, spec: Frontage) {
  const { height, lobby, flip, offset } = spec;
  const at = lobby ? balconyLine(run, facade, flip) : facade;
  const structure = lobby || spec.pressurised;
  const arc = w.course(run, (u) => at(u, 0, 0));
  const length = arc(run.at(-1)!);
  const bays = Math.max(1, Math.round(length / bayWidth));
  const pitch = length / bays;
  const landing = lobby ? 2 * storey : 0;
  const top = lobby && height >= 38 ? height - 7.2 : height;
  const floors = Math.max(1, Math.round((top - landing) / (lobby ? 5 : storey)));
  const rise = (top - landing) / floors;
  const soffit = rise * 0.092;
  const origin = offset - bayRepeat * Math.round((offset + bays / 2) / bayRepeat);
  const address = (u: number) => (origin + arc(u) / pitch) * bayWidth;
  const cells: [column: number, row: number][] = [];
  const glass = (y: number, ceiling: number, start: number, count: number, shift: number) => {
    if (spec.joinery && start >= 2) {
      for (let i = 0; i < count; i++) cells.push([origin + shift, start + i]);
    }
    w.skin(
      'rooms',
      0xfffcf3,
      run,
      [0, 1],
      (u, i) => at(u, i ? ceiling : y, 0),
      (u, i) => [address(u) + shift * bayWidth, (start + i * count) * storey],
      flip,
    );
  };
  if (lobby) glass(0, landing, 0, 2, 0);
  for (let base = 0; base < floors; base += 9) {
    const count = Math.min(9, floors - base);
    const start = 2 + (Math.abs(offset + 7 * base) % (23 - count));
    glass(landing + base * rise, landing + (base + count) * rise, start, count, 2 + base);
  }
  if (top < height) glass(top, height, 0, 2, 19);

  const railAnchor = (u: number, h: number) => at(u, h, -0.153);
  const groups = Math.max(1, Math.round(floors / 3));
  const beams = new Set(
    Array.from({ length: groups + 1 }, (_, i) => Math.round((i * floors) / groups)),
  );
  for (let i = 0; i < floors + (top < height ? 1 : 0); i++) {
    const h = landing + rise * i;
    if (h > 0) {
      const beam = structure && beams.has(i);
      const coping = !beam ? sill : spec.pressurised ? screenedCourse : course;
      const rim = (u: number, k: number) => {
        const [reach, level] = coping[k]!;
        const drop = lobby && k < 2 ? -soffit : level;
        return at(u, h + drop, reach);
      };
      const inset = (u: number, k: number) => {
        const nose = beam && (k === 3 || k === 4);
        return foldToPane(rim(u, k), nose ? at(u, h, 0.045) : railAnchor(u, h));
      };
      const indices = coping.map((_, k) => k);
      const foot = beam ? 3 : 2;
      for (const strip of [
        indices.slice(0, foot + 1),
        indices.slice(foot, foot + 2),
        indices.slice(foot + 1),
      ])
        w.skin(
          'ceramic',
          (_, k) => coping[k]![2],
          run,
          strip,
          rim,
          inset,
          flip,
          !beam
            ? 'folded'
            : strip.length <= 4
              ? undefined
              : {
                  rows: [0, 1, strip.length - 2, strip.length - 1],
                },
        );
    }
    const guard = (u: number, v: number) => at(u, h + v, rail);
    const crown = (u: number, k: number) =>
      at(u, h + (k ? 1.18 : 1.09), rail + (k === 2 ? -0.055 : 0.055));
    w.skin(
      'crystal',
      0xb5d9d9,
      run,
      [0, 1.11],
      guard,
      (u, v) => foldToPane(guard(u, v), railAnchor(u, h)),
      flip,
      'folded',
    );
    w.skin(
      'alloy',
      beams.has(i) ? bronze : 0xb7ab95,
      run,
      [0, 1, 2],
      crown,
      (u, k) => foldToPane(crown(u, k), railAnchor(u, h)),
      flip,
      'folded',
    );
  }

  let index = 1;
  const station = (distance: number) => {
    while (index > 1 && arc(run[index - 1]!) > distance) index--;
    while (index < run.length - 1 && arc(run[index]!) < distance) index++;
    const u = run[index - 1]!,
      v = run[index]!;
    const t = (distance - arc(u)) / (arc(v) - arc(u));
    return (y: number, d: number): Point => {
      const a = at(u, y, d),
        b = at(v, y, d);
      return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    };
  };
  const posts = [0, 1, 2, 3];
  const core = (k: number) => {
    const bay = (((k + offset) % 36) + 36) % 36;
    return structure && k > 1 && k < bays - 2 && (bay === 0 || bay === 12 || bay === 27);
  };
  for (let k = 0; k <= bays; k++) {
    if (spec.joinery && k < bays && !core(k)) {
      const a = station(k * pitch)(landing, 0);
      const b = station((k + 0.5) * pitch)(landing, 0);
      const c = station((k + 1) * pitch)(landing, 0);
      if (Math.hypot(a[0] + c[0] - 2 * b[0], a[2] + c[2] - 2 * b[2]) < 0.045)
        spec.joinery(a, c, rise, floors, (i) => [cells[i]![0] + k, cells[i]![1]]);
    }
    if (core(k - 1)) continue;
    if (core(k)) {
      const width = pitch / 2;
      const profile = [
        [width + 0.16, -0.076, 0x65594d],
        [width + 0.16, 1.71, 0xb4a58e],
        [width + 0.037, 2.07, 0xcec2ad],
        [width - 0.29, 2.26, 0xe1d4bf],
        [1.56, 2.34, 0xc3b59e],
        [1.36, 2.21, 0x9f8f73],
        [1.25, 2.04, 0x675d52],
        [0.19, 2.12, 0x887557],
        [0.13, 2, 0x615a52],
      ] as const;
      const sides = [
        ...profile.map(([x, d, tint]) => [-x, d, tint] as const),
        ...profile.toReversed(),
      ];
      const face = sides.map(([x]) => station((k + 0.5) * pitch + x));
      const surround = face.map((_, i) => {
        const end = sides.length - 1;
        const side = Math.min(i, end - i);
        const ridge = side <= 3 ? 3 : side <= 6 ? 4 : 7;
        return face[side === i ? ridge : end - ridge]!;
      });
      w.skin(
        'ceramic',
        (i) => sides[i]![2],
        sides.map((_, i) => i),
        [0, height],
        (i, y) => face[i]!(y, sides[i]![1]),
        (i, y) => foldToPane(face[i]!(y, sides[i]![1]), surround[i]!(y, 0.27)),
        flip,
        { columns: [0, 2, 3, 4, 6, 7, 10, 11, 13, 14, 15, 17] },
      );
      continue;
    }
    const last = !k || k === bays;
    const wall = lobby && (last || (k + offset) % 3 === 0);
    const main = (k + offset) % 6 === 0 || last;
    const half = wall ? (last ? 0.36 : 0.43) : main ? 0.216 : 0.065;
    const centre = k === 0 ? half : k === bays ? length - half : k * pitch;
    if (wall) {
      const front = 2.015;
      const corner = 0.17;
      const jamb = [
        [-0.14, -0.06, 0x665b4d],
        [-0.14, 0.44, 0x786954],
        [-half, front - corner, 0x968774],
        [corner * 0.29 - half, front - corner * 0.29, 0xc3b59e],
        [corner - half, front, 0xe6decc],
        [half - corner, front, 0xe6decc],
        [half - corner * 0.29, front - corner * 0.29, 0xc3b59e],
        [half, front - corner, 0x968774],
        [0.14, 0.44, 0x786954],
        [0.14, -0.06, 0x665b4d],
      ] as const;
      const sections = jamb.map(([x]) => station(centre + x));
      w.skin(
        'ceramic',
        (i) => jamb[i]![2],
        jamb.map((_, i) => i),
        [0, height],
        (i, h) => sections[i]!(h, jamb[i]![1]),
        (i, h) => foldToPane(sections[i]!(h, jamb[i]![1]), sections[i]!(h, -0.153)),
        flip,
        'folded',
      );
    } else {
      const left = station(centre - half),
        right = station(centre + half);
      const nose = main ? rail + 0.18 : rail + 0.034;
      const divider = (depth: number) => (v: number, y: number) =>
        (v < 2 ? left : right)(y, v === 0 || v === 3 ? -0.06 : depth);
      const mullion = divider(nose);
      const inset = (v: number, y: number) =>
        foldToPane(mullion(v, y), (v < 2 ? left : right)(y, -0.153));
      w.skin(
        'ceramic',
        (v) => (v === 0 || v === 3 ? 0x8c7d70 : main ? 0xe3ddd0 : 0xa4b2b4),
        posts,
        [landing, height],
        mullion,
        inset,
        flip,
        'folded',
      );
      if (!lobby) continue;
      if (k % 2 === 0) {
        const pier = divider(0.22);
        w.skin(
          'alloy',
          trim,
          posts,
          [0, landing - soffit],
          pier,
          (v, y) => foldToPane(pier(v, y), (v < 2 ? left : right)(y, -0.153)),
          flip,
          'folded',
        );
      }
    }
    if (k > 0 && k + 1 < bays && (k + offset + 2) % 10 === 0) {
      const mid = [station((k + 0.49) * pitch), station((k + 0.51) * pitch)];
      w.skin(
        'alloy',
        slate,
        posts,
        [0, landing - soffit],
        (v, h) => mid[v < 2 ? 0 : 1]!(h, v === 0 || v === 3 ? -0.02 : 0.085),
        undefined,
        flip,
      );
      const handle = [station((k + 0.518) * pitch), station((k + 0.526) * pitch)];
      const end = station((k + 0.75) * pitch);
      w.skin(
        'alloy',
        bronze,
        [0, 1],
        [0, 1, 2, 3],
        (u, v) => (u ? end : mid[0]!)(v < 2 ? 2.35 : 2.59, v === 0 || v === 3 ? -0.03 : 0.22),
        undefined,
        flip,
      );
      w.skin(
        'alloy',
        bronze,
        [0, 1],
        [0, 1, 2, 3],
        (u, v) => handle[u]!(v < 2 ? 0.82 : 1.36, v === 0 || v === 3 ? -0.01 : 0.137),
        undefined,
        flip,
      );
      w.skin(
        'light',
        0xffdda7,
        [0, 1],
        [2.42, 2.48],
        (u, v) => (u ? end : mid[1]!)(v, 0.224),
        undefined,
        flip,
      );
    }
  }
}

export function promenadeDeck(w: Works, run: number[], at: Route, depth: number, flip: boolean) {
  const deck = [
    [0, 0, 'alloy', trim],
    [0.23, 0, 'paving', 0xb9ac93],
    [1.9, 0, 'alloy', bronze],
    [2.01, 0, 'teak', ivory],
    [5.24, 0, 'alloy', bronze],
    [5.35, 0, 'paving', 0xc3b7a1],
    [depth - 2.4, 0, 'alloy', trim],
    [depth - 2.35, -0.024, 'alloy', slate],
    [depth - 2.19, -0.024, 'alloy', trim],
    [depth - 2.14, 0, 'paving', 0xb8ad97],
    [depth, 0],
  ] as const;
  for (const [i, [d, h, material, color]] of deck.entries()) {
    if (!material) break;
    const [e, y] = deck[i + 1]!;
    w.skin(material, color, run, [0, 1], (u, v) => at(u, v ? y : h, v ? e : d), undefined, !flip);
  }
}
