import { Group, type Matrix4, type Mesh } from 'three/webgpu';
import { CellPlacement, proximity } from './proximity';
import { bayWidth, foldToPane, storey } from './sky-gate-cabins';
import type { Coatings } from './sky-gate-finish';
import { Works, ivory, lerp, porcelain, trim } from './sky-gate-works';
import type { Point, ShipContext } from './spec';

export const suitePitch = 5;
const rail = 1.58;
const brass = 0xb49973;
const rebate = 0x322c28;
const shadow = 0x22232a;

type Landing = (i: number, h: number, depth?: number, shift?: number) => Point;

function frontage(w: Works, points: Point[]) {
  const list = points.map((_, i) => i);
  const arc = w.course(list, (i) => points[i]!);
  const length = arc(points.length - 1);
  const count = Math.round(length / bayWidth);
  const run = Array.from({ length: count + 1 }, (_, i) => i);
  let k = 1;
  const jambs = run.map((i): Point => {
    const s = (i * length) / count;
    while (k < points.length - 1 && arc(k) < s) k++;
    const t = (s - arc(k - 1)) / (arc(k) - arc(k - 1));
    const a = points[k - 1]!,
      b = points[k]!;
    return [lerp(a[0], b[0], t), a[1], lerp(a[2], b[2], t)];
  });
  const normals = run.map((i) => {
    const a = jambs[Math.max(0, i - 1)]!,
      b = jambs[Math.min(count, i + 1)]!;
    const dx = b[0] - a[0],
      dz = b[2] - a[2];
    const span = Math.hypot(dx, dz);
    return [dz / span, -dx / span] as const;
  });
  const at: Landing = (i, h, d = 0, s = 0) => {
    const [x, y, z] = jambs[i]!;
    const [nx, nz] = normals[i]!;
    return [x + d * nx - s * nz, y + h, z + d * nz + s * nx];
  };
  return { run, count, at };
}

function balcony(w: Works, run: number[], at: Landing, level: number, roof: boolean) {
  const section = [
    [-0.48, -0.12, rebate],
    [-0.48, 1.59, 0x4a4440],
    [-0.414, 1.77, trim],
    [-0.368, 1.862, porcelain],
    [-0.124, 1.877, ivory],
    [-0.032, 1.85, ivory],
    [0, 1.759, brass],
    [0, -0.15, 0xb29374],
  ] as const;
  const rim = (i: number, k: number) => at(i, level + section[k]![0], section[k]![1]);
  const anchor = (i: number) => at(i, level, -0.153);
  w.skin(
    'ceramic',
    (_, k) => section[k]![2],
    run,
    section.slice(0, roof ? 8 : 7).map((_, k) => k),
    rim,
    (i, k) => [...foldToPane(rim(i, k), anchor(i)), -(i + 1) * bayWidth],
    true,
    'folded',
  );
  if (roof) return;
  w.skin(
    'teak',
    (_, d) => (d < 0 ? 0x8e8271 : d > 1.55 ? 0xcab8a2 : 0xfff6df),
    run,
    [1.759, 1.47, 0.266, -0.15],
    (i, d) => at(i, level, d),
    (i, d) => [1248 * (i * bayWidth + level), 912 * (d - 64)],
    true,
    'folded',
  );
  w.skin(
    'galleryGlass',
    0xffffff,
    run,
    [0, 1.098],
    (i, h) => at(i, level + h, rail),
    (i, h) => [i * 4 * 1248, h * 912],
    true,
    'folded',
  );
  const handrail = (i: number, h: number) => at(i, level + h, rail + 0.014);
  w.skin(
    'alloy',
    brass,
    run,
    [1.083, 1.144],
    handrail,
    (i, h) => foldToPane(handrail(i, h), anchor(i)),
    true,
    'folded',
  );
}

function pilaster(w: Works, at: Landing, i: number, height: number, end: boolean) {
  const width = end ? 0.665 : 0.401;
  const mould = [
    [-1, -0.19, rebate],
    [-1, 1.51, 0x7c776f],
    [-0.84, 1.71, porcelain],
    [-0.56, 1.735, ivory],
    [0.56, 1.735, ivory],
    [0.84, 1.71, porcelain],
    [1, 1.51, 0x7c776f],
    [1, -0.19, rebate],
  ] as const;
  const face = (k: number, h: number) => {
    const [t, d] = mould[k]!;
    const flare = Math.max(0, 1 - h / 0.36, 1 - (height - 0.45 - h) / 0.49) ** 2;
    return at(i, h, d, t * (width + 0.28 * flare));
  };
  w.skin(
    'ceramic',
    (k) => mould[k]![2],
    mould.map((_, k) => k),
    [0, 0.13, 0.36, height - 0.94, height - 0.64, height - 0.51, height - 0.454],
    face,
    (k, h) => [...foldToPane(face(k, h), at(i, h, -0.153)), suitePitch + h],
    true,
    'folded',
  );
}

export function loggias(
  w: Works,
  points: Point[],
  floors: number,
  address: number,
  kit?: Matrix4[],
) {
  w.cantilever(0, () => {
    const { run, count, at } = frontage(w, points);
    const height = suitePitch * floors;
    const first = 2 + (Math.abs(address) % (22 - floors));
    const origin = address - 64 * Math.round((address + count / 2) / 64);
    w.skin(
      'rooms',
      0xfffcf5,
      run,
      [0, height],
      (i, h) => at(i, h),
      (i, h) => [(i + origin) * bayWidth, (first + h / suitePitch) * storey],
      true,
    );
    for (let j = 0; j <= floors; j++) balcony(w, run, at, j * suitePitch, j === floors);
    for (const i of run) {
      if (i % 2 === 0 || i === count) pilaster(w, at, i, height, i === 0 || i === count);
      if (!kit || i === count) continue;
      const [x0, y, z0] = at(i, 0),
        [x1, , z1] = at(i + 1, 0);
      const c = (x0 - x1) / bayWidth,
        s = (z0 - z1) / bayWidth;
      const width = Math.hypot(c, s);
      for (let floor = 0; floor < floors; floor++)
        kit.push(
          new CellPlacement(i + origin, first + floor).set(
            c,
            0,
            -s / width,
            (x0 + x1) * 0.5,
            0,
            1,
            0,
            y + floor * suitePitch,
            s,
            0,
            c / width,
            (z0 + z1) * 0.5,
            0,
            0,
            0,
            1,
          ),
        );
    }
  });
}

function railing(w: Works) {
  const cap = [
    [0.043, 1.073, 0x504136],
    [0.047, 1.123, 0x93714f],
    [0.037, 1.144, 0xc3a47c],
    [0.018, 1.151, 0xd4bb8d],
    [-0.026, 1.151, 0xc3a47c],
    [-0.044, 1.136, 0x9d7855],
    [-0.046, 1.085, 0x564234],
    [0.043, 1.073, 0x504136],
  ] as const;
  w.skin(
    'trim',
    (k) => cap[k]![2],
    cap.map((_, i) => i),
    [-bayWidth / 2, bayWidth / 2],
    (k, x) => [x, cap[k]![1], rail + cap[k]![0]],
    undefined,
    true,
  );
  w.block('trim', 0x514538, 0, 0.05, rail, bayWidth, 0.099, 0.086);
  w.block('trim', 0x4b4338, 0, 0.004, 1.465, bayWidth - 0.004, 0.021, 0.055);
  for (const x of [-3.748, -2.05, 2.05, 3.748]) {
    w.block('trim', 0x584e44, x, 0.56, rail - 0.029, 0.042, 1.12, 0.065);
    w.block('trim', 0x997758, x, 0.115, rail - 0.028, 0.083, 0.092, 0.086);
    w.block('trim', 0x745637, x, 1.067, rail - 0.027, 0.09, 0.063, 0.077);
  }
}

function sunshade(w: Works) {
  const divisions = [-3.775, -2.05, 0, 2.05, 3.775];
  w.block('trim', shadow, 0, 3.397, 0.055, 7.561, 0.132, 0.118);
  for (const x of [-3.747, -2.05, 0, 2.05, 3.747]) {
    const left = x - 0.026,
      right = x + 0.026;
    w.block('trim', 0x504337, x, 3.323, 0.068, 0.078, 0.156, 0.061);
    w.prism(
      'trim',
      0x403b35,
      [left, 3.258, 0.082],
      [right, 3.258, 0.082],
      [right, 3.406, 0.082],
      [left, 3.406, 0.082],
      [left, 3.066, 0.57],
      [right, 3.066, 0.57],
      [right, 3.101, 0.57],
      [left, 3.101, 0.57],
    );
  }
  const low = (x: number, z: number): Point => [x, 3.407 - (z - 0.07) * (0.354 / 0.57), z];
  const top = (x: number, z: number): Point => [x, 3.477 - (z - 0.07) * (0.374 / 0.57), z];
  const start = divisions[0]!,
    end = divisions.at(-1)!;
  for (const x of [start, end])
    w.quad('trim', 0x4b443a, low(x, 0.07), low(x, 0.64), top(x, 0.64), top(x, 0.07));
  w.quad('trim', 0x383235, low(start, 0.07), low(end, 0.07), low(end, 0.64), low(start, 0.64));
  const skin = (a: number, b: number, joint: boolean) => {
    w.quad(
      'trim',
      joint ? shadow : 0x433f3d,
      top(a, 0.07),
      top(a, 0.64),
      top(b, 0.64),
      top(b, 0.07),
    );
    w.quad(
      'trim',
      joint ? rebate : 0x8e775b,
      low(a, 0.64),
      low(b, 0.64),
      top(b, 0.64),
      top(a, 0.64),
    );
  };
  for (let k = 1; k < divisions.length; k++) {
    const x0 = divisions[k - 1]!,
      x1 = divisions[k]!;
    const a = k === 1 ? x0 : x0 + 0.007,
      b = k === divisions.length - 1 ? x1 : x1 - 0.007;
    skin(a, b, false);
    if (k > 1) skin(x0 - 0.007, a, true);
  }
}

function joinery(guards: boolean) {
  const w = new Works();
  const half = bayWidth / 2;
  for (const side of [-1, 1]) {
    const edge = [
      [-0.08, 0.32, rebate],
      [0.038, 0.31, 0x5d534b],
      [0.42, 0.302, 0xc9bca7],
      [0.64, 0.269, ivory],
      [0.673, 0.218, porcelain],
      [0.684, 0.18, ivory],
      [0.684, 0.014, ivory],
      [0.667, 0, trim],
    ] as const;
    w.skin(
      'trim',
      (k, h) => (h <= 0.018 ? shadow : h <= 0.083 ? 0x9f805c : h < 0.094 ? rebate : edge[k]![2]),
      edge.map((_, i) => i),
      [0, 0.018, 0.028, 0.078, 0.083, 0.092, 0.096, 0.18, 3.94, 4.16, 4.34, 4.453, 4.543],
      (k, h) => {
        const [z, d] = edge[k]!;
        const crown = Math.max(0, 1 - (4.55 - h) / 0.65);
        const toe = 0.105 * Math.max(0, 1 - h / 0.18) ** 2;
        const shoe = h >= 0.028 && h <= 0.078 ? 0.021 : 0;
        const width = d <= 0.014 ? d : d + crown ** 2 * 0.481 + toe + shoe;
        return [side * (half - width), h, z + (z > 0.5 ? shoe : 0)];
      },
      undefined,
      side < 0,
    );
    for (const x of [0.025, 2.05, 3.747]) {
      const bottom = 4.546;
      w.block(
        'trim',
        0x4c4133,
        side * x,
        bottom / 2,
        0.027,
        x === 0.025 ? 0.047 : 0.073,
        bottom,
        0.065,
      );
    }
    if (!guards) w.block('trim', brass, side * 2.05, 0.56, 1.765, 0.038, 1.12, 0.058);
    w.block('trim', brass, side * 0.134, 1.022, 0.086, 0.024, 0.416, 0.03);
    for (const y of [0.846, 1.199])
      w.block('trim', rebate, side * 0.134, y, 0.047, 0.029, 0.034, 0.079);
    w.block('trim', 0x675540, side * 2.05, 4.488, 0.094, 4.1, 0.104, 0.18);
    w.block('trim', 0x322f30, side * 1.025, 3.92, 0.027, 0.037, 1.067, 0.071);
  }
  w.block('trim', 0x756552, 0, 2.48, 0.038, 4.14, 0.069, 0.078);
  sunshade(w);
  if (guards) {
    railing(w);
    for (let j = 0; j < 9; j++)
      w.block('trim', 0x403b36, 0, 4.508, 0.271 + 0.136 * j, 7.821, 0.035, 0.097);
  }
  w.block('trim', brass, 0, 0.05, 0.091, 7.79, 0.079, 0.194);
  return w;
}

export function terraceDetails(
  ctx: ShipContext,
  paint: Coatings,
  placements: Matrix4[],
  guards = true,
) {
  const kit = (joinery(guards).finish(ctx, paint).children[0] as Mesh).geometry;
  const group = new Group();
  for (const side of [-1, 1]) {
    const bank = proximity(
      ctx,
      guards ? 'Sky Gate · terrace doors' : 'Sky Gate · gallery doors',
      kit,
      paint.terraceTrim,
      placements,
      guards ? 124 : 90,
      guards ? 39 : 112,
    );
    bank.renderOrder = 1;
    bank.scale.x = side;
    group.add(bank);
  }
  return group;
}
