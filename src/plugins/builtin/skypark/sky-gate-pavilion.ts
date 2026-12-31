import type { Group } from 'three/webgpu';
import { roofAt, roofPanes } from '@/plugins/sdk/pool/vault-plan';
import {
  apertures,
  shellDimensions,
  sill,
  windowTop,
  wingPost,
  wingRake,
} from '@/plugins/sdk/pool/shell-dimensions';
import type { ShipContext, Point } from './spec';
import { Works, ivory, porcelain, slate, trim, span, turn, lerp } from './sky-gate-works';
import type { Coatings } from './sky-gate-finish';
import { poolBerths, depthBerths } from './pool-berths';
import { draftX } from './sky-gate-span';

const berths = [poolBerths['sky-gate'], depthBerths['sky-gate']] as const;

function pressureTrunk(w: Works, at: (x: number, h: number, z: number) => Point) {
  const outline = roofPanes
    .filter(({ start }) => start < -4.78 && roofAt(start) < 5.62)
    .map(({ start }) => [start + 0.078, roofAt(start) - 0.044] as const);
  const section = (x: number, h: number) => ({
    front: at(x, h, 10.14),
    back: at(x, h, 18.28),
    foot: at(x, -1.86, 10.14),
    heel: at(x, -1.86, 18.28),
  });
  const profile = [...outline, [-4.875, 5.62], [6.71, 5.62], [7.2, 5.5]] as const;
  let last = profile[0][0];
  let a = section(last, profile[0][1]);
  w.quad('alloy', slate, a.foot, a.heel, a.back, a.front);
  for (const [x, h] of profile.slice(1)) {
    const b = section(x, h);
    if (last < -1.2 && x > 1.2) {
      const left = section(-1.2, h),
        right = section(1.2, h);
      const port = (u: number, y: number) => at(u, y, 10.14);
      w.quad('alloy', slate, a.foot, a.front, left.front, left.foot);
      w.quad('alloy', slate, right.foot, right.front, b.front, b.foot);
      w.quad('alloy', slate, left.foot, port(-1.2, -0.03), port(1.2, -0.03), right.foot);
      w.quad('alloy', slate, port(-1.2, 2.765), left.front, right.front, port(1.2, 2.765));
    } else w.quad('alloy', slate, a.foot, a.front, b.front, b.foot);
    w.quad('alloy', slate, a.heel, b.heel, b.back, a.back);
    w.quad('alloy', slate, a.front, a.back, b.back, b.front);
    w.quad('alloy', slate, a.foot, b.foot, b.heel, a.heel);
    a = b;
    last = x;
  }
  w.quad('alloy', slate, a.foot, a.front, a.back, a.heel);
}

export function poolSocket(w: Works) {
  for (const {
    origin: [x, y, z],
  } of berths) {
    const sign = -Math.sign(x);
    const at = (u: number, h: number, d: number): Point => [
      draftX(x + sign * u),
      y + h,
      z + sign * d,
    ];
    if (sign < 0) pressureTrunk(w, at);
    else w.block('alloy', slate, ...at(0, 1.88, 14.21), 14.4, 7.48, 8.14);
    w.block('plate', porcelain, ...at(3.852, 7.35, 4.69), 12.846, 0.86, 27.53);
    const sections = [
      [7.315, 5.3, 12.88, 6.29, trim],
      [7.68, 5.63, 12.98, 6.41, porcelain],
      [8.21, 5.88, 12.2, 6.86, ivory],
      [10.4, 9.2, 8.75, 6.05, ivory],
      [15, 12.66, 5.32, 5.52, ivory],
      [22, 13.69, 4.33, 5.82, trim],
      [22.55, 13.69, 4.37, 5.89, porcelain],
      [34, 13.9, 4.65, 7.04, ivory],
      [41, 13.99, 6.16, 8.36, ivory],
      [48, 14.3, 10.14, 11.94, porcelain],
      [59, 14.65, 13.34, 16.28, porcelain],
    ] as const;
    w.skin(
      'plate',
      (_, i) => sections[i]![4],
      span(0, turn, 28),
      sections.map((_, i) => i),
      (a, i) => {
        const [h, mid, r, l] = sections[i]!;
        return at(l * Math.cos(a), h, mid - r * Math.sin(a));
      },
      (a, i) => [a * 6, sections[i]![0]],
    );
    for (const side of [-1, 1]) {
      const edge = side < 0 ? -2.086 : 7.806;
      w.beam('alloy', trim, at(edge, 7.32, -8.3), at(side * 3.5, 26, 14.32), 0.94, 0.65);
      w.beam('plate', porcelain, at(edge, 7.32, -9.08), at(edge, 7.32, 16.34), 0.94, 0.68);
    }
  }
}

const paneX = -7.16;
function portlight(w: Works, a: number, b: number, top: number) {
  const section = [
    [-7.282, -0.038, porcelain],
    [-7.326, -0.012, trim],
    [-7.326, 0.008, slate],
    [paneX, 0.025, slate],
    [-7.078, 0.009, trim],
    [-7.078, -0.018, porcelain],
  ] as const;
  w.skin(
    'alloy',
    (_, j) => section[j]![2],
    [0, 1, 2, 3, 0],
    section.map((_, j) => j),
    (i, j) => {
      const [x, inset] = section[j]!;
      return [x, i < 2 ? sill + inset : top - inset, i === 0 || i === 3 ? a + inset : b - inset];
    },
  );
  w.quad('crystal', 0xffffff, [paneX, sill, a], [paneX, sill, b], [paneX, top, b], [paneX, top, a]);
}

function enclosure(w: Works, height: number) {
  const top = windowTop(height);
  const rake = wingRake('sky-gate');
  const inner = wingPost.anchor + wingPost.depth;
  w.block('ceramic', porcelain, -0.075, height + 0.18, 0, 15.47, 0.36, 20.77);
  w.block('teak', ivory, 0, height - 0.03, 0, 14.4, 0.06, 20);
  w.block('ceramic', ivory, 7.4, 1.72, 0, 0.4, 7.16, 20);
  w.block('ceramic', porcelain, -7.475, -0.93, 0, 0.55, 1.86, 20);
  w.block('ceramic', porcelain, -7.19, sill / 2, 0, 0.213, sill, 20);
  w.block(
    'ceramic',
    ivory,
    (inner + rake - 7.295) / 2,
    (height + top) / 2,
    0,
    7.295 + inner + rake,
    height - top,
    20,
  );
  for (const s of [-1, 1]) {
    w.block('ceramic', ivory, -0.075, 1.72, s * 10.18, 15.35, 7.16, 0.36);
    for (const [a, b, run] of [
      [apertures[1][1], apertures[2][0], rake],
      [apertures[2][1], 10, rake * 0.7],
    ] as const) {
      w.skin(
        'ceramic',
        porcelain,
        [0, 1, 2, 3, 0],
        [0, 1],
        (i, t) => [
          i < 2 ? -7.296 : inner + t * run,
          t * wingPost.height,
          s * (i === 0 || i === 3 ? a : b),
        ],
        undefined,
        s < 0,
      );
    }
    w.block('alloy', slate, s * 0.555, 1.375, 9.975, 1.102, 2.75, 0.09);
  }
  for (const [a, b] of apertures) portlight(w, a, b, top);
}

function divingWell(w: Works, halfWidth: number) {
  const corner = Math.atan2(7.5, halfWidth);
  const circle = [
    ...span(0, turn, 48),
    corner,
    Math.PI - corner,
    Math.PI + corner,
    turn - corner,
  ].toSorted((a, b) => a - b);
  const edge = (a: number, r: number, h: number): Point => [
    Math.cos(a) * r,
    h,
    -1.5 + Math.sin(a) * r,
  ];
  const outside = (a: number) =>
    Math.min(halfWidth / Math.abs(Math.cos(a)), 7.5 / Math.abs(Math.sin(a)));
  w.skin('aqua', 0x7ccadb, circle, [0, 1], (a, t) => edge(a, lerp(3.84, outside(a), t), -1.53));
  w.skin('alloy', trim, circle, [0, 1, 2, 3], (a, i) =>
    edge(a, [3.51, 3.51, 3.84, 3.84][i]!, [-1.55, -1.53, -1.53, -1.86][i]!),
  );
  w.skin('ceramic', porcelain, circle, [0, 1], (a, t) => edge(a, lerp(3.84, outside(a), t), -1.86));
}

export function poolSuite(ctx: ShipContext, paint: Coatings, deep = false): Group {
  const w = new Works();
  const berth = berths[deep ? 1 : 0];
  enclosure(w, shellDimensions(ctx).height);
  if (!deep) w.block('alloy', slate, 0, 1.37, 10.107, 2.444, 2.84, 0.042);
  const half = deep ? 3.88 : 3.8;
  const bottom = deep ? -1.53 : -1.45;
  for (const s of [-1, 1]) {
    w.block('teak', ivory, s * 5.5, -0.1, 0, 3.4, 0.2, 20);
    w.block('ceramic', porcelain, (s * (7.2 + half)) / 2, -1.68, 0, 7.2 - half, 0.36, 20);
    w.block('teak', ivory, 0, -0.12, s > 0 ? 8 : -9.5, 7.6, 0.24, s > 0 ? 4 : 1);
    w.block('ceramic', porcelain, 0, -1.68, s > 0 ? 8 : -9.5, 2 * half, 0.36, s > 0 ? 4 : 1);
    w.block('ceramic', ivory, s * 3.85, -1.46, -1.5, 0.12, 0.16, 15);
    w.block('ceramic', ivory, 0, -1.49, -1.5 + s * 7.55, 7.6, 0.23, 0.12);
    w.skin('aqua', 0x98d7e3, [-9, 6], [bottom, 0], (d, h) => [s * 3.8, h, d]);
    w.skin('aqua', 0x98d7e3, [-3.8, 3.8], [bottom, 0], (u, h) => [u, h, s < 0 ? -9 : 6]);
  }
  if (deep) divingWell(w, half);
  else w.skin('aqua', 0x7ccadb, [-3.8, 3.8], [-9, 6], (u, d) => [u, bottom, d]);
  w.skin('lagoon', 0xbaebf5, [-3.8, 3.8], [-9, 6], (u, d) => [u, -0.072, d]);
  const group = w.finish(ctx, paint);
  group.name = deep ? 'Dive shaft shell' : 'Panorama pool shell';
  group.position.fromArray(berth.origin);
  group.rotation.y = berth.yaw;
  return group;
}
