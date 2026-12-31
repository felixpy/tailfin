import type { Matrix4 } from 'three/webgpu';
import { loggias, suitePitch } from './sky-gate-loggias';
import { bayWidth, storey } from './sky-gate-cabins';
import { bow } from './sky-gate-hull';
import { draftX, spanX } from './sky-gate-span';
import { type Works, ink, ivory, lerp, porcelain, slate, span, trim } from './sky-gate-works';
import type { Point } from './spec';

const bronze = 0xb08a62;
const sill = 0x827565;
const gasket = 0x172027;

export function waterline(angle: number, y: number) {
  let station = y;
  for (let n = 0; n < 12; n++) {
    const point = bow(angle, station);
    const offset = y - point[1];
    if (Math.abs(offset) < 1e-8) return point;
    station += offset;
  }
  return bow(angle, station);
}

export const lowerLounge = { level: 165, angle: 1.509, floors: 16 };
export const upperLounge = { level: 264, angle: 1.382, floors: 24 };

function galleryStation(theta: number, y: number, height: number) {
  const [x, , z] = waterline(theta, y);
  const lo = waterline(theta - 0.001, y);
  const hi = waterline(theta + 0.001, y);
  const dx = spanX(hi[0]) - spanX(lo[0]);
  const dz = hi[2] - lo[2];
  const l = Math.hypot(dx, dz);
  const rake = 0.1 + (height > 80 ? 0.68 : 0.44) * Math.cos(theta) ** 2;
  return { x: spanX(x), z, nx: dz / l, nz: -dx / l, rake };
}

function loft(w: Works, y: number, angle: number, height: number, step: number) {
  const samples = span(-angle, angle, 480);
  const course = w.course(samples, (a) => waterline(a, y));
  const length = course(angle);
  const count = Math.round(length / (bayWidth * step)) * step;
  const run = Array.from({ length: count + 1 }, (_, i) => i);
  let at = 1;
  const stations = run.map((i) => {
    const target = (i * length) / count;
    while (at < samples.length - 1 && course(samples[at]!) < target) at++;
    const a = samples[at - 1]!;
    const b = samples[at]!;
    const theta = lerp(a, b, (target - course(a)) / (course(b) - course(a)));
    return { ...galleryStation(theta, y, height), crown: waterline(theta, y + height + 15) };
  });
  const locate = (u: number, h: number, d: number = 0, across: number = 0): Point => {
    const { x, z, nx, nz, rake } = stations[u]!;
    const lift = 28 - h * rake + d;
    return [draftX(x + nx * lift - nz * across), y + h, z + nz * lift + nx * across];
  };
  const root = (u: number, top: boolean): Point => {
    const { x, z, nx, nz, crown } = stations[u]!;
    const sx = top ? spanX(crown[0]) : x;
    const sz = top ? crown[2] : z;
    return [draftX(sx - nx * 9), y + (top ? height + 15 : -7), sz - nz * 9];
  };
  return { run, count, locate, root, stations, level: y };
}

type Section = ReturnType<typeof loft>;
type Edge = readonly [h: number, d: number, tint: number, split?: boolean];

export const lowerLip = [
  [-5.5, -3.9, porcelain],
  [-4.1, 2.6, porcelain],
  [-3.7, 3.8, ivory],
  [-2.95, 4.45, ivory],
  [-2.24, 4.54, porcelain],
  [-1.89, 4.19, trim, true],
  [-1.76, 3, slate],
  [-1.04, 3, gasket, true],
  [-0.82, 3.41, bronze],
  [-0.41, 3.39, bronze],
  [-0.16, 3.11, porcelain],
  [-0.116, 2.3, ivory, true],
  [-0.116, -1.12, ivory],
] as const;

export function eavePoint(theta: number) {
  const { level, floors } = upperLounge;
  const { x, z, nx, nz, rake } = galleryStation(theta, level, floors * storey);
  const [h, d] = lowerLip[2];
  const reach = 28 - h * rake + d;
  return { x: x + nx * reach, z: z + nz * reach, nx, nz, rake };
}

function cornice(w: Works, section: Section, height: number, top: boolean) {
  const { run, locate, root } = section;
  const h = top ? height : 0;
  const path: readonly Edge[] = top
    ? [
        [-0.58, -8, ink],
        [-0.58, 2.2, ink, true],
        [-0.04, 2.9, sill],
        [0.3, 3.6, bronze, true],
        [0.93, 3.6, bronze],
        [1.0, 3.1, gasket, true],
        [2.0, 3.1, slate, true],
        [2.1, 5.4, trim],
        [2.6, 6.02, porcelain],
        [3.42, 6.24, ivory],
        [4.35, 5.89, ivory],
        [5.04, 4.93, ivory],
        [6.55, -1.3, ivory],
      ]
    : lowerLip;
  const edge = (u: number, k: number) => locate(u, h + path[k]![0], path[k]![1]);
  const end = top ? path.length - 1 : 0;
  const middle = Math.floor(run.length / 2);
  const lip = w.course(run, (u) => edge(u, end));
  const axis = [0, 0.16, 0.57, 1];
  const surface = (u: number, t: number): Point => {
    const a = edge(u, end),
      b = root(u, top);
    return [
      lerp(a[0], b[0], t),
      lerp(a[1], b[1], t) + (top ? 1.86 : -0.83) * Math.sin(Math.PI * t),
      lerp(a[2], b[2], t),
    ];
  };
  const width = w.course(axis, (t) => surface(middle, t));
  const tucked = top && section.level === lowerLounge.level;
  const tint = tucked
    ? (_: number, t: number) => (t === 1 ? 0xb9bdc0 : ivory)
    : top
      ? ivory
      : porcelain;
  w.skin('plate', tint, run, axis, surface, (u, t) => [lip(u), width(t)], top);
  const indices = path.map((_, i) => i);
  let k = 0;
  for (const i of indices.slice(1)) {
    if (!path[i]![3] && i !== path.length - 1) continue;
    const steps = indices.slice(k, i + 1);
    const walk = w.course(steps, (v) => edge(middle, v));
    w.skin(
      (top ? k >= 6 : k < 5) ? 'plate' : 'alloy',
      (_, j) => path[j]![2],
      run,
      steps,
      edge,
      (u, v) => [lip(u), walk(v)],
      true,
    );
    k = i;
  }
  return (u: number) => [
    ...path.map((_, i) => edge(u, i)),
    ...axis.slice(1).map((t) => surface(u, t)),
  ];
}

function gallery(
  w: Works,
  level: number,
  angle: number,
  floors: number,
  step: number,
  bands: number,
  kit?: Matrix4[],
) {
  const height = floors * storey;
  const section = loft(w, level, angle, height, step);
  const { run, count, locate, root, stations } = section;
  const foot = cornice(w, section, height, false);
  const head = cornice(w, section, height, true);
  const stack = 3 * suitePitch;
  const at = (j: number) => 0.5 + (j * (height - stack - 1.08)) / (bands - 1);
  const point = (u: number, j: number, h: number, d: number): Point => {
    const rake = stations[u]!.rake;
    const inset = Math.max(1.8, stack * rake - 0.28);
    return locate(u, at(j) + h, d - inset + h * rake);
  };
  const breaks: readonly Edge[] = [
    [0, -0.19, slate],
    [0, 1.84, porcelain],
    [0.033, 2.02, ivory],
    [0.085, 2.18, ivory],
    [0.142, 2.17, porcelain],
    [0.193, 1.94, slate, true],
    [0.233, 1.82, gasket],
    [0.277, 1.82, sill],
    [0.301, 1.99, bronze, true],
    [0.31, 2.18, trim],
    [0.367, 2.42, porcelain],
    [0.506, 2.8, ivory],
    [0.723, 2.79, ivory],
    [0.886, 2.38, porcelain],
    [0.96, 1.98, ivory],
    [1, 1.8, ivory],
    [1, -0.26, slate],
  ];
  const ledge = (u: number, j: number, k: number): Point => {
    const [v, d] = breaks[k]!;
    const a = point(u, j, stack, d);
    const b = point(u, j + 1, -0.42, d);
    const t = v * v * (3 - 2 * v);
    return [draftX(lerp(spanX(a[0]), spanX(b[0]), t)), lerp(a[1], b[1], v), lerp(a[2], b[2], t)];
  };
  const middle = Math.floor(count / 2);
  const arc = w.course(run, (u) => point(u, 0, 0, 0));
  const index = breaks.map((_, i) => i);
  for (let j = 0; j < bands; j++) {
    const points = run.map((u): Point => {
      const [x, y, z] = point(u, j, 0, 0);
      return [spanX(x), y, z];
    });
    loggias(w, points, 3, level + j * 17, kit);
    if (j === bands - 1) break;
    const course = w.course(index, (k) => ledge(middle, j, k));
    let from = 0;
    for (const i of index.slice(1)) {
      if (!breaks[i]![3] && i !== index.length - 1) continue;
      w.skin(
        from === 5 ? 'alloy' : 'plate',
        (_, k) => breaks[k]![2],
        run,
        index.slice(from, i + 1),
        (u, k) => ledge(u, j, k),
        (u, k) => [arc(u), course(k)],
        true,
      );
      from = i;
    }
  }
  const jamb = (u: number) => {
    const path: Point[] = [];
    for (let j = 0; j < bands; j++) {
      path.push(point(u, j, -0.44, 1.66), point(u, j, stack, 1.66));
      if (j < bands - 1) for (const k of index.slice(1, -1)) path.push(ledge(u, j, k));
    }
    return path;
  };
  for (const top of [false, true]) {
    w.skin(
      'ceramic',
      top ? slate : porcelain,
      run,
      [0, 1],
      (u, v) =>
        v
          ? point(u, top ? bands - 1 : 0, top ? stack : -0.46, 1.85)
          : locate(u, top ? height - 0.58 : -0.116, top ? 2.24 : 2.306),
      undefined,
      !top,
    );
  }
  for (const u of [0, count]) {
    const lower = foot(u);
    const upper = head(u);
    const cut = [
      ...lower.slice(-3).toReversed(),
      ...lower.slice(0, -4),
      ...jamb(u),
      ...upper.slice(1),
    ];
    const sign = u === 0 ? -1 : 1;
    const { nx, nz } = stations[u]!;
    const nose = cut.map((_, i) => i);
    const back = root(u, false),
      top = root(u, true);
    const returnAt = (i: number, t: number): Point => {
      const [x, y, z] = cut[i]!;
      const blend = Math.max(0, Math.min(1, (y - back[1]) / (top[1] - back[1])));
      const sweep = sign * (28 + blend * 29) * t;
      const k = t * t * (2 - t);
      return [
        draftX(
          lerp(spanX(x), lerp(spanX(back[0]), spanX(top[0]), blend) - nx * 18, k) - nz * sweep,
        ),
        y,
        lerp(z, lerp(back[2], top[2], blend) - nz * 18, k) + nx * sweep,
      ];
    };
    const along = [0, 0.083, 0.18, 0.31, 0.5, 0.76, 1];
    w.skin('plate', ivory, nose, along, returnAt, (i, t) => [t * 51, cut[i]![1]], sign > 0);
  }
}

export function skyLounges(w: Works, kit?: Matrix4[]) {
  gallery(w, lowerLounge.level, lowerLounge.angle, lowerLounge.floors, 14, 3, kit);
  gallery(w, upperLounge.level, upperLounge.angle, upperLounge.floors, 12, 4, kit);
}
