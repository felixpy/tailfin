import { pt, type Paint } from './ship-fabrication';
import { orbit, type District, type Shell } from './ship-district-kit';

export const observationZ = -1650;
export const at = (x: number, y: number, z: number) => pt(orbit - y, x, observationZ + z);

const gun = 0x344351,
  shade = 0x202c38,
  steel = 0x89a1ae,
  cream = 0xe3dace,
  amber = 0xffdda6;
export class Room {
  readonly faces: Shell;
  constructor(
    y: District,
    readonly x = 0,
    readonly h = 0,
    readonly z = 0,
  ) {
    this.faces = y.windows.alloy;
  }
  point(x: number, h: number, z: number) {
    return at(this.x + x, this.h + h, this.z + z);
  }
  panel(c: Paint, x: number, h: number, z: number, w: number, height: number) {
    const a = x - w / 2,
      b = x + w / 2,
      u = h - height / 2,
      v = h + height / 2;
    this.faces.face(
      c,
      this.point(a, u, z),
      this.point(a, v, z),
      this.point(b, v, z),
      this.point(b, u, z),
    );
  }
  side(c: Paint, x: number, h: number, z: number, d: number, height: number) {
    const a = z - d / 2,
      b = z + d / 2,
      u = h - height / 2,
      v = h + height / 2;
    this.faces.face(
      c,
      this.point(x, u, a),
      this.point(x, v, a),
      this.point(x, v, b),
      this.point(x, u, b),
    );
  }
  level(c: Paint, x: number, h: number, z: number, w: number, d: number) {
    const a = x - w / 2,
      b = x + w / 2,
      u = z - d / 2,
      v = z + d / 2;
    this.faces.face(
      c,
      this.point(a, h, u),
      this.point(a, h, v),
      this.point(b, h, v),
      this.point(b, h, u),
    );
  }
  box(c: Paint, x: number, h: number, z: number, w: number, height: number, d: number) {
    this.faces.block(c, this.point(x, h, z), height, w, d);
  }
}

const plans = [
  'study',
  'night',
  'radio',
  'bunk',
  'reading',
  'study',
  'reading',
  'bunk',
  'night',
  'study',
  'radio',
  'night',
  'study',
  'reading',
] as const;

export function quarters(y: District, x: number, h: number, z: number, id: number) {
  const r = new Room(y, x, h, z);
  const plan = plans[id]!;
  const night = plan === 'night';
  const cove = night ? 0x8494a0 : plan === 'radio' ? 0xd2e9fe : amber;
  const lining = night ? 0x45586e : plan === 'reading' ? 0xc19064 : id % 3 ? 0x8b817a : 0x75909b;
  const rear = 6.77;
  const hand = id % 2 === 0 ? 1 : -1;
  const door =
    (plan === 'bunk' ? -1.75 : plan === 'study' ? -1.52 : plan === 'reading' ? 1.84 : 0.12) * hand;
  r.panel(lining, 0, 0, rear, 6.78, 3.08);
  r.level(night ? 0x27313c : 0x595554, 0, -1.55, rear / 2, 6.78, rear);
  r.level(night ? 0x50637a : 0xacb6b8, 0, 1.53, rear / 2, 6.78, -rear);
  for (const s of [-1, 1]) {
    r.side(s === 1 ? lining : 0x6e797d, s * 3.39, 0, 0.5 * rear, -s * rear, 3.08);
    if (!night) r.level(cove, s * (plan === 'reading' ? 1.13 : 2.31), 1.49, rear / 2, 0.12, -6.4);
  }
  r.panel(gun, door, -0.29, 6.73, 1.32, 2.52);
  r.panel(night ? 0x324050 : 0x647586, door, -0.34, 6.7, 1.13, 2.42);
  r.panel(cove, door, 0.91, 6.69, 1.25, 0.082);
  if (plan === 'reading') {
    r.box(0x77533e, -1.32 * hand, -1.2, 4.72, 3.9, 0.7, 1.45);
    r.box(0xe6ca97, -1.32 * hand, -0.66, 5.26, 3.9, 0.89, 0.36);
    r.panel(shade, -1.26 * hand, 0.41, 6.71, 3.8, 1.05);
    for (const k of [-1, 0, 1])
      r.panel(k === 0 ? 0x977447 : 0x657b80, (-1.26 + k * 1.22) * hand, 0.4, 6.68, 1.12, 0.9);
    r.box(0x845839, -2.82 * hand, 0.07, 2.45, 0.33, 2.92, 1.05);
    r.panel(cove, -2.82 * hand, 0.43, 1.9, 0.079, 1.9);
  } else if (plan === 'study') {
    r.box(0x644731, 1.76 * hand, -0.015, 6.31, 2.95, 3.07, 0.89);
    for (let k = 0; k < 3; k++)
      r.panel(k === 1 ? 0xb0835e : 0x9e714e, (0.81 + k * 0.96) * hand, -0.16, 5.84, 0.89, 2.5);
    r.box(cream, 1.76 * hand, -0.73, 4.96, 2.95, 0.09, 1.85);
    r.panel(cove, 1.76 * hand, 0.42, 5.82, 2.82, 0.11);
    r.box(gun, 1.71 * hand, -0.77, 3.8, 0.78, 1.56, 0.57);
    r.panel(steel, -1.78 * hand, 0.69, 0.16, 2.9, 1.45);
  } else {
    const bed = plan === 'radio' ? -hand : hand;
    r.box(night ? 0x4d6475 : 0x906846, bed * 2.72, -1.29, 2.75, 1.22, 0.52, 2.49);
    r.box(night ? 0x597188 : 0xb6b3a6, bed * 2.72, -0.92, 2.76, 1.14, 0.22, 2.34);
    r.box(0x664637, bed * 2.72, -0.3, 3.94, 1.23, 1.96, 0.14);
    r.box(cream, bed * 2.72, 0.46, 2.75, 1.29, 0.13, 2.51);
    r.panel(cove, bed * 2.72, 0.4, 1.47, 1.1, 0.052);
    if (plan === 'radio') {
      r.box(0xb7a087, 2.69 * hand, -0.78, 3.05, 1.37, 0.09, 2.91);
      r.box(gun, 2.55 * hand, -0.3, 3.01, 1.19, 0.91, 0.17);
      r.panel(0x588494, 2.55 * hand, -0.3, 2.91, 1.07, 0.78);
      r.panel(steel, -2.17 * hand, 0.25, 6.71, 1.94, 2.4);
    } else if (night) {
      r.panel(0x637684, 0.03, id % 2 ? 0.46 : 0.73, 0.16, 6.33, id % 2 ? 2.04 : 1.5);
      r.panel(gun, 0.03, id % 2 ? -0.55 : -0.02, 0.14, 6.33, 0.07);
    } else {
      r.box(0xbab5a3, 1.6 * bed, -0.01, 6.04, 3.1, 3.07, 1.24);
      r.panel(0x936648, 1.53 * bed, 0.08, 5.39, 2.9, 1.56);
      r.panel(cove, 1.53 * bed, 0.8, 5.37, 2.8, 0.07);
    }
  }
}

function board(r: Room) {
  const sections = [
    [0, 3.54, 8.47, 0.68, 1.19],
    [1.8, 3.43, 8.4, 0.58, 1.03],
    [4.8, 2.8, 7.94, 0.44, 0.82],
    [6.9, 1.75, 7.19, 0.34, 0.61],
    [8.42, 0.32, 6.38, 0.4, 0.53],
    [9.14, -0.38, 6.17, 0.7, 0.67],
    [9.68, -0.18, 6.24, 1.17, 1.05],
  ] as const;
  const ring = (i: number, j: number) => {
    const [h, x, z, w, d] = sections[i]!;
    const a = (Math.PI * j) / 4;
    return r.point(x + w * Math.cos(a), h, z + d * Math.sin(a));
  };
  for (let i = 1; i < sections.length; i++)
    for (let j = 0; j < 8; j++) {
      r.faces.face(
        j === 5 ? 0x978170 : j < 4 ? 0x898b86 : cream,
        ring(i - 1, j),
        ring(i, j),
        ring(i, j + 1),
        ring(i - 1, j + 1),
      );
    }
  r.box(cream, 0, 9.78, 5.8, 2.78, 0.28, 3.8);
  r.box(gun, 0, 9.73, 3.88, 2.55, 0.09, 0.11);
  for (const s of [-1, 1]) {
    r.box(steel, s * 1.25, 10.43, 6.54, 0.059, 1.06, 0.059);
    r.box(steel, s * 1.25, 10.96, 6.49, 0.09, 0.088, 2.24);
    r.box(gun, s * 1.23, 6.42, 9.48, 0.26, 12.84, 0.26);
    r.panel(amber, s * 1.36, 6.4, 9.34, 0.052, 12.8);
  }
  r.box(0x5d7989, 0, 11.12, 8.66, 2.27, 2.48, 1.75);
  r.panel(0x364956, 0, 11.12, 7.77, 0.08, 2.42);
  r.panel(amber, 0, 12.31, 7.76, 2.14, 0.1);
}

export function swimmingHall(y: District) {
  const r = new Room(y);
  r.panel(gun, -3, 7.24, 9.97, 20.41, 14.5);
  for (const [x, w, c] of [
    [-10.2, 5.97, 0x4e6272],
    [-6.08, 2.28, 0x9b714e],
    [-3.2, 3.3, steel],
    [3.2, 3.3, steel],
    [6, 2.16, 0x4e6272],
  ] as const) {
    r.panel(c, x, 7.24, 9.91, w, 14.5);
    for (const h of [3.4, 6.99, 10.42]) r.panel(gun, x, h, 9.86, w, 0.078);
  }
  for (const x of [-12.9, 6.93]) {
    const left = x < 0;
    r.side(0x77929d, x, 7.22, 0, left ? 20 : -20, 14.45);
    for (const z of [-8, -4, 0, 4, 8]) r.box(gun, x + (left ? 0.23 : -0.23), 7, z, 0.5, 14, 0.3);
  }
  for (const x of [-4.82, 4.82]) {
    r.box(gun, x, 7.21, 9.54, 0.33, 14.42, 0.8);
    r.panel(amber, x, 7.21, 9.13, 0.069, 13.93);
  }
  r.level(0xa5b4b6, -3, 14.35, 0, 20.41, -20);
  for (const x of [-10.53, -5.14, 3.66]) {
    r.box(gun, x, 14.12, 0, 0.73, 0.51, 20);
    r.level(amber, x, 13.84, 0, 0.18, -19.8);
  }
  for (const [x, w] of [
    [-8.5, 9.4],
    [5.5, 3.4],
  ] as const)
    r.level(0xb7b4aa, x, 0, 0, w, 20);
  r.level(0x91a2a8, 0, 0, 8, 7.6, 4);
  r.side(0x27849a, -3.8, -2.74, -1.5, 15, 5.47);
  r.side(0x27849a, 3.8, -2.74, -1.5, -15, 5.47);
  r.panel(0x226478, 0, -2.74, 6, 7.59, 5.47);
  r.panel(0x266775, 0, -2.74, -9, -7.59, 5.47);
  for (const x of [-10.2, -7.35]) {
    r.box(0xbda48a, x, 0.45, 1, 2.07, 0.9, 5.88);
    r.box(cream, x, 0.93, 1, 1.94, 0.15, 5.4);
    r.box(0xa57956, x, 1.41, 3.63, 2.05, 1.1, 0.31);
  }
  board(r);
}
