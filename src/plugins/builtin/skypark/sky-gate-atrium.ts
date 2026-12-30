import { Matrix4 } from 'three/webgpu';
import type { Point } from './spec';
import { bayWidth, foldToPane, storey } from './sky-gate-cabins';
import { spanX } from './sky-gate-span';
import { Works, ink, ivory, lerp, porcelain, slate, trim } from './sky-gate-works';

const champagne = 0xba946c;
const bronze = 0x77634e;
const oak = 0x98785b;
const height = 79;
const rise = 2 * storey;
const rises = [0, 26, 52, height] as const;
export type CourtFittings = { gardens: Matrix4[]; doors: Matrix4[] };

type Wall = (i: number, h: number, d?: number, along?: number) => Point;
type Chord = (u: number, t: number) => Point;

function wallAt(run: number[], glazing: Chord, level: number): Wall {
  const points = run.map((u): Point => {
    const a = glazing(u, 0),
      b = glazing(u, 1);
    return [spanX(lerp(a[0], b[0], level / height)), a[1], lerp(a[2], b[2], level / height)];
  });
  const normals = points.map((_, i) => {
    const a = points[Math.max(i - 1, 0)]!,
      b = points[Math.min(i + 1, points.length - 1)]!;
    const x = b[0] - a[0],
      z = b[2] - a[2];
    const length = Math.hypot(x, z);
    return [z / length, -x / length] as const;
  });
  return (i, h, d = 0, s = 0) => {
    const [x, y, z] = points[i]!;
    const [nx, nz] = normals[i]!;
    return [x + nx * d - nz * s, y + h, z + nz * d + nx * s];
  };
}

function balustrade(w: Works, indices: number[], edge: Wall, y: number) {
  const arc = w.course(indices, (i) => edge(i, y));
  w.skin(
    'galleryGlass',
    0xffffff,
    indices,
    [0, 1.12],
    (i, h) => edge(i, y + h, 2.31),
    (i, h) => [arc(i) * 624, h * 912],
    true,
  );
  w.skin(
    'alloy',
    champagne,
    indices,
    [1.07, 1.126, 1.157],
    (i, h) => edge(i, y + h, h > 1.14 ? 2.31 : 2.354),
    undefined,
    true,
    'folded',
  );
}

function pier(w: Works, wall: Wall, i: number, y: number, h: number) {
  const mould = [
    [-1, -0.24, bronze],
    [-1, 1.69, porcelain],
    [-0.79, 1.91, ivory],
    [0.79, 1.91, ivory],
    [1, 1.69, porcelain],
    [1, -0.24, bronze],
  ] as const;
  const face = (u: number, v: number) => {
    const [s, d] = mould[u]!;
    const flare = Math.max(0, 1 - v / 0.68, 1 - (h - v) / 1.09) ** 2;
    return wall(i, y + v, d, s * (0.765 + 0.93 * flare));
  };
  w.skin(
    'ceramic',
    (u) => mould[u]![2],
    [0, 1, 2, 3, 4, 5],
    [0, 0.21, 0.68, h - 1.09, h - 0.5, h - 0.16, h],
    face,
    (u, v) => foldToPane(face(u, v), wall(i, y + v, -0.153)),
    true,
    'folded',
  );
}

function cornice(w: Works, run: number[], wall: Wall, h: number, y: number) {
  const rim = [
    [h, -0.09, ink],
    [h, 0.29, bronze],
    [h + 0.19, 0.67, oak],
    [h + 0.23, 2.27, oak],
    [h + 0.36, 2.52, bronze],
    [h + 0.51, 2.64, porcelain],
    [y - 0.272, 2.68, ivory],
    [y - 0.218, 2.61, ivory],
    [y - 0.18, 2.46, trim],
    [y - 0.15, 2.46, slate],
    [y - 0.08, 2.48, champagne],
    [y, 2.42, champagne],
  ] as const;
  const edge = (i: number, j: number) => wall(i, rim[j]![0], rim[j]![1]);
  w.skin(
    'ceramic',
    (_, j) => rim[j]![2],
    run,
    rim.map((_, j) => j),
    edge,
    (i, j) => foldToPane(edge(i, j), wall(i, h, 0.03)),
    true,
    { rows: [0, 5, 6, 11] },
  );
  w.skin(
    'light',
    0xffc684,
    run,
    [0.267, 0.311],
    (i, v) => wall(i, h + v, 2.5),
    undefined,
    true,
    'folded',
  );
}

function planting(
  placements: Matrix4[],
  run: number[],
  wall: Wall,
  edge: Wall,
  y: number,
  floor: boolean,
  tier: number,
) {
  for (const i of run.slice(1)) {
    const a = wall(i - 1, y),
      b = wall(i, y);
    const c = edge(i - 1, y, floor ? 0 : 2.35),
      d = edge(i, y, floor ? 0 : 2.35);
    const dx = b[0] - a[0],
      dz = b[2] - a[2];
    const length = Math.hypot(dx, dz);
    const units = Math.max(1, Math.round(length / 28));
    const pitch = length / units;
    const width = (t: number) =>
      (lerp(c[0] - a[0], d[0] - b[0], t) * dz - lerp(c[2] - a[2], d[2] - b[2], t) * dx) / length;
    for (let j = 0; j < units; j++) {
      const key = Math.imul(i * 13 + j * 9 + tier * 157, 0x9e3779b1) >>> 0;
      const hand = key & 16 ? 1 : -1;
      const available = Math.min(width(j / units), width((j + 1) / units));
      if (available < 12.5) continue;
      const limit = floor
        ? Math.max(6.5, available * 0.62 - 2.25)
        : Math.min(available - 4.4, available * 0.77);
      const center = (j + 0.5) * pitch;
      const place = (s: number, setback: number, angle: number) => {
        const pose = new Matrix4().makeRotationY(-Math.atan2(dz, dx) + angle);
        const t = (center + s) / length;
        placements.push(
          pose.setPosition(
            lerp(a[0], b[0], t) + (dz * setback) / length,
            a[1],
            lerp(a[2], b[2], t) - (dx * setback) / length,
          ),
        );
      };
      const gap = Math.min(5.5, pitch / 2 - 4.5);
      const inner = Math.min(limit, 6.5 + (key % 15) * 0.17);
      const twist = hand * (0.12 + ((key >>> 11) % 11) * 0.028);
      const pair = gap >= 4.15 && (key >>> 7) % 5 !== 0;
      place(pair ? -hand * gap : 0, inner, Math.PI - twist);
      if (pair) place(hand * gap, Math.min(limit, inner + 2.65), twist);
      if (limit - inner >= 10 && (key >>> 17) % 5 !== 1) {
        place(-hand * gap * 0.4, limit - 0.7, -twist);
        if (limit - inner >= 19 && (key >>> 21) % 3 !== 0)
          place(hand * gap, (inner + limit + 2) / 2, Math.PI * 0.5 * hand + twist);
      }
    }
  }
}

function colonnade(
  w: Works,
  run: number[],
  wall: Wall,
  arc: (i: number) => number,
  y: number,
  h: number,
  address: number,
  doors?: Matrix4[],
) {
  const length = arc(run.length - 1);
  const blocks = Math.round(length / (3 * bayWidth));
  const pitch = length / blocks;
  let j = 1;
  for (let i = 0; i <= blocks; i += 0.5) {
    const target = i * pitch;
    while (j < run.length - 1 && arc(j) < target) j++;
    const u = (target - arc(j - 1)) / (arc(j) - arc(j - 1));
    const station: Wall = (_, v, d, s) => {
      const a = wall(j - 1, v, d, s),
        b = wall(j, v, d, s);
      return [lerp(a[0], b[0], u), a[1], lerp(a[2], b[2], u)];
    };
    if (Number.isInteger(i)) pier(w, station, i, y, h + 0.208);
    else if (doors) {
      const [x, level, z] = station(i, y);
      const [dx, , dz] = station(i, y, 0, 1);
      doors.push(new Matrix4().makeRotationY(-Math.atan2(dz - z, dx - x)).setPosition(x, level, z));
    }
  }
  const start = 3 * (address - Math.floor(blocks / 2));
  w.skin(
    'rooms',
    0xfffbf4,
    run,
    [0, h],
    (i, v) => wall(i, y + v),
    (i, v) => [(start + (3 * arc(i)) / pitch) * bayWidth, (2 * v * storey) / h],
    true,
  );
}

function endBay(
  w: Works,
  i: number,
  wall: Wall,
  sill: Point,
  foot: Point,
  head: Point,
  y: number,
  ceiling: number,
  hall: number,
) {
  const depth = ceiling - y;
  const length = (p: Point, q: Point) => Math.hypot(q[0] - p[0], q[2] - p[2]);
  const a = wall(i, y);
  const span = length(sill, a);
  const width = y === 0 ? Math.min(span * 0.65, bayWidth) : span;
  const corner: Point = [
    lerp(a[0], sill[0], width / span),
    a[1],
    lerp(a[2], sill[2], width / span),
  ];
  const above = wall(i, ceiling, 2.42);
  const at = (u: number, h: number): Point => {
    if (u === 2) return wall(i, y + h);
    const start = u === 0 ? foot : corner;
    const stop = u === 0 ? head : above;
    const t = u === 0 ? (y + h) / height : h > rise ? 1 : 0;
    return [lerp(start[0], stop[0], t), a[1] + h, lerp(start[2], stop[2], t)];
  };
  const origin = (hall + (i ? 4 : 7)) * 3 * bayWidth;
  const lower = at(0, 0),
    upper = at(0, rise);

  const pane = (u: number, h: number): Point =>
    u === 0 ? [upper[0], a[1] + h, upper[2]] : at(u, h);
  const skew =
    Math.abs(
      (upper[0] - corner[0]) * (lower[2] - corner[2]) -
        (upper[2] - corner[2]) * (lower[0] - corner[0]),
    ) / length(corner, lower);
  const fold = skew > 0.45;
  const flip = i !== 0;
  const line = [0, 1, 2];
  if (fold) {
    const toe = pane(0, 0);
    const run = length(toe, lower);
    w.quad('ceramic', oak, corner, lower, toe, toe);
    w.skin(
      'rooms',
      0xfffbf4,
      [0, 1],
      [0, rise],
      (u, h) => (u === 0 ? at(0, h) : pane(0, h)),
      (u, h) => [origin + 3 * bayWidth + (u === 0 && h === 0 ? run : 0), h],
      flip,
    );
  }

  const glass = fold ? pane : at;
  for (const start of [0, 1]) {
    w.skin(
      'rooms',
      0xfffbf4,
      [start, start + 1],
      [0, rise],
      glass,
      (u, h) => [origin + (u === 2 ? -width : length(corner, glass(u, h))), h],
      flip,
    );
  }
  w.skin('ceramic', oak, line, [rise, rise + 0.267], at, undefined, flip);
  w.skin('light', 0xffc684, line, [rise + 0.267, rise + 0.311], at, undefined, flip);
  w.skin(
    'ceramic',
    (_, h) => (h > depth - 0.2 ? champagne : ivory),
    line,
    [rise + 0.311, depth - 0.15, depth],
    at,
    undefined,
    flip,
  );
}

export function winterGarden(
  w: Works,
  stations: number[],
  glazing: Chord,
  fittings?: CourtFittings,
) {
  const run = stations.map((_, i) => i);
  const end = run.length - 1;
  const screen = wallAt(stations, glazing, 0);
  const head = wallAt(stations, glazing, height);
  let lip = screen;
  for (let tier = 0; tier < 3; tier++) {
    const base = rises[tier]!,
      top = rises[tier + 1]!;
    const plumb = wallAt(stations, glazing, top);
    const arc = w.course(run, (i) => plumb(i, base, -5.71));
    const heights = [base, lerp(base, top, 1 / 3), lerp(base, top, 2 / 3), top];
    for (let level = 0; level < 3; level++) {
      const y = heights[level]!,
        ceiling = heights[level + 1]!;
      const lobby = level === 0;
      const bottom = level === 0 && tier === 0;
      const hall = tier * 13 + level * 5;
      const wall: Wall = (i, h, d = 0, s = 0) => plumb(i, h, d - 4.28 - level * 1.43, s);
      colonnade(w, run, wall, arc, y, rise, hall, fittings?.doors);
      const front = lip;
      const paving = run.map((i) => {
        const a = wall(i, y),
          b = front(i, y, bottom ? 0 : 2.42),
          edge = wall(i, y, 1);
        const width = (edge[0] - a[0]) * (b[0] - a[0]) + (edge[2] - a[2]) * (b[2] - a[2]);
        return { a, b, width };
      });
      const joints = [1, 0.88, 0.65, 0.33, 0.12, 0.042, 0];
      w.skin(
        'paving',
        (_, t) => (t === 0 ? 0x9d8b76 : t === 1 ? 0xa99a83 : 0xe6d8c3),
        run,
        joints,
        (i, t) => {
          const { a, b } = paving[i]!;
          return [lerp(a[0], b[0], t), a[1], lerp(a[2], b[2], t)];
        },
        (i, t) => [arc(i) * 1040, 912 * (64 + t * paving[i]!.width)],
        true,
        { rows: [0, 1, 3, 5, 6] },
      );
      if (!bottom) balustrade(w, run, front, y);
      cornice(w, run, wall, y + rise, ceiling);
      if (lobby && fittings) planting(fittings.gardens, run, wall, front, y, bottom, tier);
      for (const i of [0, end]) {
        endBay(w, i, wall, paving[i]!.b, screen(i, 0), head(i, height), y, ceiling, hall);
      }
      lip = wall;
    }
  }
  w.skin('ceramic', 0xb99771, run, [0, 1], (i, j) => (j ? lip(i, height, 2.42) : head(i, height)));
}
