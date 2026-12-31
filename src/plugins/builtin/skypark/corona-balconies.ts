import type { Surfaces } from './corona-finishes';
import { radial, sweep, type Section, type Skin } from './corona-geometry';
import { seating, shoulders } from './corona-loggias';

export interface Frontage {
  angle: number;
  span: number;
  steps: number;
  direction: number;
  glass: number;
}

function profile(
  skin: Skin,
  tint: number,
  { angle, span, steps, direction, glass }: Frontage,
  y: number,
  path: Section[],
  panels?: number,
) {
  const section = path.map(([d, h, shade = 1]): Section => [glass + direction * d, y + h, shade]);
  sweep(skin, tint, direction > 0 ? section : section.toReversed(), angle - span / 2, span, steps, {
    u: panels ?? (glass * span) / 68,
    v: 0.016,
  });
}

export function guard(s: Surfaces, front: Frontage, y: number, panels: number) {
  profile(s.paint, 0xd7d5cc, front, y, [
    [-0.09, -0.015, 0.78],
    [-0.09, 0.145],
    [0.09, 0.145],
    [0.09, -0.015],
  ]);
  profile(s.alloy, 0x8a7c67, front, y, [
    [-0.034, 0.138],
    [-0.049, 0.176],
    [0.049, 0.176],
    [0.034, 0.138],
  ]);
  profile(
    s.windscreen,
    0xffffff,
    front,
    y,
    [
      [0, 1.065, 0.63],
      [0, 0.176, 0.13],
    ],
    panels,
  );
  profile(s.alloy, 0xbf986d, front, y, [
    [-0.068, 1.065, 0.69],
    [-0.068, 1.139],
    [-0.051, 1.16],
    [0.051, 1.16],
    [0.068, 1.139],
    [0.068, 1.065],
    [-0.068, 1.065, 0.68],
  ]);
}

export { seating };

function screen(
  s: Surfaces,
  phi: number,
  dir: number,
  rear: number,
  lip: number,
  left: number,
  bottom: number,
  top: number,
  heads: readonly number[],
) {
  const right = -left;
  const post = rear + dir * 0.348;
  const a = radial(phi, post, top, left),
    b = radial(phi, post, top, right);
  const c = radial(phi, post, bottom, right),
    d = radial(phi, post, bottom, left);
  s.alloy.face(0x77664f, [a, b, c, d]);
  s.alloy.face(0x424241, [b, radial(phi, rear, top, right), radial(phi, rear, bottom, right), c]);
  s.alloy.face(0x434446, [d, radial(phi, rear, bottom, left), radial(phi, rear, top, left), a]);
  for (let i = 0; i < heads.length; i++) {
    const floor = i === 0 ? bottom : heads[i - 1]! + 0.357;
    const h = floor + 1.596;
    const nose = lip - dir * 0.064;
    const p = (side: number) => [
      radial(phi, nose, h, side),
      radial(phi, post, h, side),
      radial(phi, post, floor, side),
      radial(phi, lip, floor, side),
    ];
    const r = p(right * 0.91);
    const l = p(left * 0.91);
    s.paint.face(0xcdc2ab, r, [1, 0.67, 0.34, 0.68]);
    s.paint.face(0xcdc2ab, l.toReversed(), [0.68, 0.34, 0.67, 1]);
    s.alloy.face(0x9e866b, [l[0]!, r[0]!, r[3]!, l[3]!]);
    s.alloy.face(0xc0a57b, [l[1]!, r[1]!, r[0]!, l[0]!]);
  }
}

export function jambs(
  s: Surfaces,
  { angle, span, steps, direction, glass }: Frontage,
  wall: number,
  bottom: number,
  top: number,
  cabins: number,
  rake = 0,
  heads: readonly number[] = [top],
) {
  const step = span / steps;
  for (let k = 0; k <= cabins; k++) {
    const part = k / cabins;
    const phi = angle + (part - 0.5) * span;
    const chord = Math.cos(step / 2) / Math.cos((((part * steps) % 1) - 0.5) * step);
    const end = k === 0 || k === cabins;
    const balcony = (glass - wall) * direction > 1.2;
    const pilaster = end || k % 3 === 0;
    const width = end ? 0.21 : pilaster ? 0.199 : balcony ? 0.059 : 0.053;
    const recess = balcony ? (rake > 0 ? 2.614 : 0.731) : 0.422;
    const lip = glass * chord + direction * (end ? 0.23 : pilaster ? 0.025 : -recess);
    const lean = pilaster ? rake : 0;
    const rear = wall * chord - direction * 0.05;
    const left = -direction * width;
    const right = -left;
    if (balcony && !pilaster) {
      screen(s, phi, direction, rear, lip, left, bottom, top, heads);
      continue;
    }
    const a = radial(phi, lip - direction * lean, top, left);
    const b = radial(phi, lip - direction * lean, top, right);
    const c = radial(phi, lip, bottom, right);
    const d = radial(phi, lip, bottom, left);
    if (pilaster) {
      const nose = lip + direction * 0.052;
      const edge = left + direction * 0.044;
      const A = radial(phi, nose - direction * rake, top, edge);
      const B = radial(phi, nose - direction * rake, top, -edge);
      const C = radial(phi, nose, bottom, -edge);
      const D = radial(phi, nose, bottom, edge);
      s.alloy.face(0xbba281, [a, A, D, d]);
      s.alloy.face(0x907957, [B, b, c, C]);
      s.paint.face(0xe4dece, [A, B, C, D], [0.76, 0.76, 0.98, 0.98]);
      if (balcony && !end)
        for (const head of heads)
          shoulders(s, phi, nose - direction * lean, direction, head, lean / (top - bottom));
    } else s.alloy.face(0x897862, [a, b, c, d]);
    const shade = [0.72, 0.264, 0.49, 0.96];
    const trim = !pilaster;
    s.paint.face(
      trim ? 0x384750 : 0xd3d1c7,
      [b, radial(phi, rear, top, right), radial(phi, rear, bottom, right), c],
      shade,
    );
    s.paint.face(
      trim ? 0x49565b : 0xd3d1c7,
      [d, radial(phi, rear, bottom, left), radial(phi, rear, top, left), a],
      shade,
    );
  }
}

export function balconies(
  s: Surfaces,
  front: Frontage,
  wall: number,
  y: number,
  h: number,
  rows: number,
  bays: number,
  flushBase: boolean,
) {
  const rear = (wall - front.glass) * front.direction - 0.08;
  profile(s.paint, 0xbebbb2, front, y + h, [
    [0.18, 0],
    [rear, 0, 0.52],
  ]);
  const heads: number[] = [];
  for (let j = 0; j < rows; j++) {
    const floor = y + (h * j) / rows + 0.06;
    profile(s.paint, 0xbfa887, front, floor, [
      [rear, 0, 0.54],
      [-0.08, 0],
    ]);
    const edge: Section[] = [
      [-0.08, 0],
      [0.135, 0],
    ];
    if (flushBase && j === 0) edge.push([0.18, -0.06]);
    else {
      edge.push(
        [0.196, -0.038],
        [0.212, -0.091],
        [0.164, -0.123, 0.64],
        [0.164, -0.274],
        [0.085, -0.36, 0.85],
        [rear, -0.36, 0.46],
      );
      profile(s.alloy, 0xae9779, front, floor, [
        [0.182, -0.11],
        [0.205, -0.129],
        [0.193, -0.155],
        [0.155, -0.158, 0.67],
      ]);
    }
    profile(s.paint, 0xe8e6df, front, floor, edge);
    const head = j === rows - 1 ? y + h : floor + h / rows - 0.36;
    heads.push(head);
    const rail = y + ((j + 0.713) * h) / rows;
    profile(s.paint, 0x6c7b82, front, rail, [
      [rear, 0.234, 0.54],
      [rear + 0.339, 0.029],
    ]);
    profile(s.alloy, 0xc9ac85, front, rail, [
      [rear + 0.339, 0.029],
      [rear + 0.355, 0.011],
      [rear + 0.347, -0.032],
    ]);
    profile(s.paint, 0x54493b, front, rail, [
      [rear + 0.347, -0.032],
      [rear, -0.032, 0.5],
    ]);
    profile(s.alloy, 0x736249, front, head, [
      [rear + 0.777, 0.014],
      [rear + 0.777, -0.077],
      [rear + 0.734, -0.125],
      [rear + 0.411, -0.194],
      [rear, -0.194, 0.48],
    ]);
    profile(s.lit, 0xad875e, front, head, [
      [rear + 0.293, -0.207],
      [rear + 0.214, -0.207],
    ]);
    guard(s, front, floor, bays * 2);
    seating(s, front, floor, bays);
  }
  jambs(s, front, wall, flushBase ? y : y - 0.3, y + h, bays, 0, heads);
}
