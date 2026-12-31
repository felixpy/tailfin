import type { Point } from './spec';
import type { Route } from './sky-gate-walks';
import { type Works, ink, lerp, slate, span, turn } from './sky-gate-works';

type Course = readonly [rise: number, width: number, inset: number, tint: number];

const halfX = 3.42;
const halfZ = 2.06;
const base: readonly Course[] = [
  [-0.12, halfX, halfZ, ink],
  [0.265, halfX, halfZ, 0x182126],
  [0.438, 3.42, 2.06, 0x657079],
  [0.526, 3.29, 1.95, 0x152129],
  [0.678, 3.24, 1.9, 0xeacc95],
  [0.723, 3.21, 1.88, 0x483b36],
  [1.55, 2.72, 1.38, 0x899294],
  [1.609, 2.64, 1.33, 0xd6d6ca],
  [1.705, 2.7, 1.39, 0x111e23],
  [1.878, 2.7, 1.39, 0x52636c],
  [1.91, 2.663, 1.353, 0xcbb38b],
];
const cap: readonly Course[] = [
  [-4.08, 1.4, 1.24, 0x54616a],
  [-4.04, 1.443, 1.283, 0xd6bc85],
  [-3.88, 1.443, 1.283, 0x627379],
  [-3.78, 1.35, 1.22, slate],
  [-3.732, 1.461, 1.27, 0xe3ded0],
  [-2.96, 2.21, 1.62, 0xadafa9],
  [-2.779, 2.27, 1.714, 0xf9de99],
  [-2.547, 2.46, 1.85, 0x606d74],
  [-1.6, 2.46, 1.85, ink],
];

export function footShade(x: number, z: number) {
  const edge = Math.max(0, Math.abs(x) - halfX);
  const far = Math.max(0, Math.abs(z) - halfZ);
  const falloff = Math.hypot(edge, far);
  if (falloff < 0.025) return 0x352517;
  if (falloff < 0.265) return 0x8d653d;
  if (z > 4.18) return 0x523721;
  return 0xcfad80;
}

function shoe(w: Works, at: Route, offset: number, level: number, courses: readonly Course[]) {
  const rings = courses.map(
    ([h, x, z]) =>
      [
        at(offset - x, level + h, -z),
        at(offset - x, level + h, z),
        at(offset + x, level + h, z),
        at(offset + x, level + h, -z),
      ] as const,
  );
  const [a, b, c, d] = rings[0]!;
  w.quad('alloy', courses[0]![3], d, c, b, a);
  for (let i = 1; i < rings.length; i++) {
    const p = rings[i - 1]!,
      q = rings[i]!;
    for (let j = 0; j < 4; j++) {
      const next = (j + 1) % 4;
      w.quad('alloy', courses[i]![3], p[j]!, p[next]!, q[next]!, q[j]!);
    }
  }
  w.quad('alloy', 0x687675, ...rings.at(-1)!);
}

const section = [
  [-0.89, -0.57],
  [-0.89, 0.57],
  [-0.7, 0.76],
  [0.7, 0.76],
  [0.89, 0.57],
  [0.89, -0.57],
  [0.7, -0.76],
  [-0.7, -0.76],
] as const;

function ferrule(w: Works, leg: Route, root: number, rise: number) {
  const profile = [
    [-0.032, 0.148, 0x16242d],
    [0.32, 0.116, 0x63717b],
    [0.672, 0.086, 0xbcaf92],
    [0.718, -0.009, 0x23282a],
  ] as const;
  w.skin(
    'alloy',
    (_, i) => profile[i]![2],
    section.map((_, i) => i).concat(0),
    profile.map((_, i) => i),
    (j, i) => {
      const [x, z] = section[j]!;
      const [v, e] = profile[i]!;
      return leg(x + Math.sign(x) * e, root + rise * v, z + Math.sign(z) * e);
    },
    (j, i) => [j, profile[i]![0]],
    rise < 0,
  );
}

function plug(w: Works, at: Route, x: number, h: number, z: number, slope: number) {
  const profile = [
    [0.181, -0.011],
    [0.149, 0.086],
    [0.067, 0.086],
    [0.059, -0.011],
  ] as const;
  const cos = 1 / Math.hypot(1, slope);
  const hex = span(0, turn, 6);
  const face = (theta: number, i: number) => {
    const [r, d] = profile[i]!;
    const dy = Math.sin(theta) * r * cos;
    return at(x + Math.cos(theta) * r, h + dy + slope * d * cos, z + dy * slope - d * cos);
  };
  for (const [i, tint] of [
    [0, 0x748591],
    [1, 0xebdabc],
    [2, 0x273138],
  ] as const)
    w.skin('alloy', tint, hex, [i, i + 1], face, (theta, row) => [theta * 0.16, row * 0.09], true);
}

export function braces(w: Works, at: Route, bottom: number, top: number) {
  shoe(w, at, 0, bottom, base);
  for (const side of [-1, 1]) {
    shoe(w, at, side * 16, top, cap);
    plug(w, at, side * 1.46, bottom + 1.14, -1.628, 0.5 / 0.827);
    plug(w, at, side * 16, top - 3.362, -1.438, -0.35 / 0.772);
    const root = bottom + 1.4,
      end = top - 3.5;
    const leg: Route = (x, h, z) => at(side * lerp(1.23, 16, (h - root) / (end - root)) + x, h, z);
    ferrule(w, leg, bottom + 1.91, 1);
    ferrule(w, leg, top - 4.08, -1);
    const row = (h: number): Point[] => section.map(([x, z]) => leg(x, h, z));
    const foot = row(root);
    const head = row(end);
    for (let j = 0; j < section.length; j++) {
      const next = (j + 1) % section.length;
      w.quad('alloy', j % 2 ? 0xf4f1e7 : 0xe2ded1, foot[j]!, foot[next]!, head[next]!, head[j]!);
    }
  }
}
