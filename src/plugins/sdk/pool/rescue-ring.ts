import * as T from 'three/webgpu';
import { type Parts, type Stock, steel, rubber } from './shaft-parts';
import type { Point } from './shell-parts';

export const centre = -5.2365;
export const level = 1.395;
const depth = -9.412;
export const enamel: Stock = ['alloy', 0x246062, 0.338, 0.18];
export const walnut: Stock = ['alloy', 0xb37044, 0.483, 0];
export const shell: Stock = ['alloy', 0xff4618, 0.353, 0.016];
export const tape: Stock = ['alloy', 0xfff9e7, 0.267, 0.16];
export const cord: Stock = ['tile', 0xffe9b3, 0.738, 0];
const fold: Stock = ['alloy', 0xc43517, 0.492, 0];

export function braid(b: Parts, path: Point[], radius: number, segments: number, closed = false) {
  const curve = new T.CatmullRomCurve3(
    path.map((p) => new T.Vector3(...p)),
    closed,
  );
  const geometry = new T.TubeGeometry(curve, segments, radius, 8, closed);
  const uv = geometry.getAttribute('uv');
  const repeats = Math.round(curve.getLength() / (6 * radius));
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * repeats);
  b.add(cord, geometry);
}

function around(angle: number, r: number, z: number): Point {
  return [centre + Math.sin(angle) * r, level - Math.cos(angle) * r, depth + z];
}

export function fitting(b: Parts, stock: Stock, at: Point, size: Point, radius: number, roll = 0) {
  const shape = new T.BoxGeometry(1, 1, 1, 3, 3, 3);
  const p = shape.getAttribute('position'),
    n = shape.getAttribute('normal');
  const v = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).multiplyScalar(2).round().normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    p.setXYZ(
      i,
      Math.sign(p.getX(i)) * (size[0] / 2 - radius) + v.x * radius,
      Math.sign(p.getY(i)) * (size[1] / 2 - radius) + v.y * radius,
      Math.sign(p.getZ(i)) * (size[2] / 2 - radius) + v.z * radius,
    );
  }
  b.add(stock, shape.rotateZ(roll).translate(...at));
}

function shoe(
  b: Parts,
  angle: number,
  stock: Stock,
  r: number,
  z: number,
  size: Point,
  radius: number,
) {
  fitting(b, stock, around(angle, r, z), size, radius, angle);
}

function mould(b: Parts) {
  const section = [
    [0.221, -0.004],
    [0.222, -0.021],
    [0.229, -0.036],
    [0.244, -0.046],
    [0.267, -0.051],
    [0.321, -0.051],
    [0.344, -0.045],
    [0.357, -0.035],
    [0.363, -0.021],
    [0.364, -0.003],
    [0.3655, -0.002],
    [0.3655, 0.002],
    [0.364, 0.003],
    [0.363, 0.021],
    [0.357, 0.035],
    [0.344, 0.045],
    [0.321, 0.051],
    [0.267, 0.051],
    [0.244, 0.046],
    [0.229, 0.036],
    [0.222, 0.021],
    [0.221, 0.004],
    [0.221, -0.004],
  ] as const;
  const skin = (stock: Stock, offset: number, segments: number, start = 0, width = Math.PI * 2) => {
    const profile = section.map(
      ([r, h]) => new T.Vector2(r + (offset * (r - 0.293)) / 0.072, h + (offset * h) / 0.051),
    );
    const geometry = new T.LatheGeometry(profile, segments, start, width);
    b.add(stock, geometry.rotateX(Math.PI / 2).translate(centre, level, depth));
  };
  skin(shell, 0, 96);
  for (let i = 0; i < 4; i++) {
    const a = ((0.5 + i) * Math.PI) / 2;
    skin(fold, 0.00115, 5, a - 0.165, 0.33);
    skin(tape, 0.0023, 6, a - 0.149, 0.298);
    shoe(b, a, shell, 0.37, 0, [0.058, 0.017, 0.038], 0.006);
    shoe(b, a, fold, 0.383, 0, [0.041, 0.016, 0.027], 0.005);
    shoe(b, a, shell, 0.386, 0, [0.034, 0.014, 0.025], 0.005);
  }
}

function grabline(b: Parts) {
  const path: Point[] = [];
  for (let j = 0; j < 4; j++) {
    for (let k = 0; k < 12; k++) {
      const u = k / 12;
      const a = ((j + 0.5 + u) * Math.PI) / 2;
      const sag = Math.sin(Math.PI * u) ** 2;
      const [x, y, z] = around(a, 0.38 + (0.055 + 0.01 * Math.cos(a)) * sag, 0.01 * sag);
      path.push([x, y - 0.011 * sag, z]);
    }
  }
  braid(b, path, 0.0055, 128, true);
}

function clips(b: Parts) {
  for (const a of [-0.478, 0.478, Math.PI]) {
    const upper = a === Math.PI;
    shoe(b, a, enamel, 0.321, -0.063, [0.056, 0.109, 0.025], 0.004);
    shoe(b, a, rubber, 0.367, 0, [0.049, 0.007, 0.069], 0.003);
    shoe(b, a, steel, 0.374, -0.009, [0.046, 0.009, 0.121], 0.003);
    shoe(b, a, steel, 0.353, 0.048, [0.046, 0.048, 0.009], 0.003);
    shoe(b, a, rubber, 0.335, 0.049, [0.043, 0.023, 0.011], 0.003);
    if (upper) {
      shoe(b, a, enamel, 0.366, 0.061, [0.071, 0.033, 0.021], 0.006);
      for (let k = -1; k <= 1; k++)
        shoe(b, a, steel, 0.366 + 0.006 * k, 0.072, [0.045, 0.002, 0.002], 0.0005);
    }
    b.pin(steel, around(a, 0.367, 0.052), around(a, 0.367, upper ? 0.075 : 0.055), 0.004, 8);
  }
}

export function lifebuoy(b: Parts) {
  mould(b);
  grabline(b);
  clips(b);
}
