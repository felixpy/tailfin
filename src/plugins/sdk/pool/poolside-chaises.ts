import * as T from 'three/webgpu';
import { bevel } from './club-lockers-stock';
import type { Parts, Point } from './furniture-parts';
import type { TowelPlacement } from './towels-data';
import { frontChaise, slats } from './lounge-plan';

const pitch = 0.086;
const { top, back: plank, rail, hinge } = slats;
const bronze = 0xb78b53;
const teak = 0x956443;
const walnut = 0x664328;
const inlay = 0x384548;

export const sunTowel: TowelPlacement = {
  kind: 'drape',
  seat: 'flat',
  x: frontChaise.x - 0.41 * frontChaise.cos - 0.238 * frontChaise.sin,
  y: top,
  z: frontChaise.z + 0.41 * frontChaise.sin - 0.238 * frontChaise.cos,
  yaw: frontChaise.yaw,
};

function pin(b: Parts, color: number, [x, y, z]: Point, length: number, r: number, sides = 16) {
  b.add('metal', color, new T.CylinderGeometry(r, r, length, sides).rotateZ(Math.PI / 2), [
    x,
    y,
    z,
  ]);
}

function joint(b: Parts, sign: number, y: number, z: number, outer: number) {
  pin(b, walnut, [sign * outer, y, z], 0.004, 0.023);
  pin(b, bronze, [sign * (outer + 0.004), y, z], 0.007, 0.019);
  pin(b, 0x654d31, [sign * (outer + 0.009), y, z], 0.004, 0.009, 6);
  pin(b, 0xe5d0a4, [sign * (outer + 0.011), y, z], 0.0015, 0.0045, 10);
}

function slat(
  b: Parts,
  at: Point,
  slope: number,
  i: number,
  width: number,
  depth: number,
  dye: number,
) {
  const stock = bevel(width, plank, depth, 0.004);
  const p = stock.getAttribute('position'),
    n = stock.getAttribute('normal');
  const shades: number[] = [];
  for (let j = 0; j < p.count; j++) {
    const axis = Math.abs(n.getY(j)) > 0.9;
    const end = Math.abs(n.getX(j)) > 0.9;
    const ao = axis && n.getY(j) < 0 ? 0.46 : end ? 0.77 : 1;
    shades.push(ao, ao, ao);
  }
  stock.setAttribute('color', new T.Float32BufferAttribute(shades, 3));
  const tint = new T.Color(dye).multiplyScalar(0.969 + 0.109 * Math.sin(15.193 * i + 0.741));
  b.add('teak', tint, stock, at, -slope);
}

function frame(b: Parts) {
  b.contact([0, 0, 0], 1.46, 2.72, 0.29);
  b.contact([0, 0, -0.14], 1.064, 2.09, 0.43);
  for (const s of [-1, 1]) {
    const x = 0.371 * s;
    b.add('teak', teak, bevel(0.057, 0.087, 2.033, 0.008), [x, rail - 0.0435, 0]);
    b.add('teak', walnut, bevel(0.013, 0.023, 1.916, 0.0025), [x - s * 0.031, rail - 0.069, 0]);
    b.add('teak', teak, bevel(0.686, 0.076, 0.049, 0.005), [0, rail - 0.045, s * 0.986]);
    b.add('metal', bronze, bevel(0.006, 0.062, 0.031, 0.002), [
      x + s * 0.029,
      rail - 0.0435,
      s * 0.968,
    ]);
    joint(b, s, rail - 0.04, -0.792, 0.4);
    joint(b, s, rail - 0.031, hinge, 0.4);
    const leg = Math.atan2(0.093, 0.314);
    b.add('teak', walnut, bevel(0.054, 0.332, 0.074, 0.006), [x, 0.171, -0.837], leg);
    b.add('metal', bronze, bevel(0.055, 0.015, 0.076, 0.003), [x, 0.016, -0.883]);
    b.add('ceramic', inlay, bevel(0.056, 0.009, 0.077, 0.002), [x, 0.0045, -0.883]);
    b.contact([x, 0, -0.883], 0.19, 0.21, 0.76);
    const wheel = 0.111;
    b.add('teak', walnut, bevel(0.047, 0.231, 0.069, 0.006), [s * 0.316, 0.209, 0.813]);
    pin(b, bronze, [s * 0.34, wheel, 0.813], 0.105, 0.022);
    pin(b, 0x2b312d, [s * 0.377, wheel, 0.813], 0.049, wheel, 32);
    pin(b, teak, [s * 0.377, wheel, 0.813], 0.053, wheel - 0.012, 32);
    pin(b, bronze, [s * 0.377, wheel, 0.813], 0.055, wheel - 0.021, 32);
    pin(b, walnut, [s * 0.377, wheel, 0.813], 0.057, wheel - 0.026, 32);
    joint(b, s, wheel, 0.813, 0.406);
    b.contact([s * 0.377, 0, 0.813], 0.163, 0.26, 0.78);
  }
  pin(b, bronze, [0, rail - 0.031, hinge], 0.76, 0.016);
  b.add('teak', walnut, bevel(0.626, 0.053, 0.048, 0.005), [0, 0.209, 0.813]);
}

export function chaise(b: Parts, slope: number, dye: number) {
  frame(b);
  for (let j = 0; j < 14; j++)
    slat(b, [0, top - plank / 2, hinge - (j + 0.5) * pitch], 0, j, 0.82, pitch - 0.005, dye);
  const back = (distance: number, lift: number, x = 0): Point => [
    x,
    rail + distance * Math.sin(slope) + lift * Math.cos(slope),
    hinge + distance * Math.cos(slope) - lift * Math.sin(slope),
  ];
  for (let i = 0; i < 10; i++)
    slat(b, back((i + 0.5) * 0.082 + 0.019, plank / 2), slope, i + 14, 0.795, 0.075, dye);
  for (const sign of [-1, 1]) {
    const x = 0.314 * sign;
    b.add('teak', teak, bevel(0.047, 0.061, 0.852, 0.005), back(0.414, -0.0305, x), -slope);
    const [, y, z] = back(0.592, -0.031, x);
    const depth = 0.875 - z;
    const height = y - 0.326;
    b.add(
      'metal',
      bronze,
      bevel(0.021, 0.025, Math.hypot(depth, height), 0.004),
      [x - sign * 0.044, 0.326 + height * 0.5, z + depth * 0.5],
      Math.atan2(height, depth),
    );
    pin(b, bronze, [x - sign * 0.013, y, z], 0.085, 0.016);
    joint(b, sign, y, z, 0.338);
    b.add('metal', bronze, bevel(0.038, 0.023, 0.294, 0.003), [x - sign * 0.044, 0.301, 0.792]);
    for (let j = 0; j < 4; j++)
      b.add(
        'metal',
        0x825e3a,
        bevel(0.038, 0.022, 0.013, 0.002),
        [x - sign * 0.044, 0.319, 0.667 + j * 0.074],
        -0.29,
      );
  }
  b.add('teak', walnut, bevel(0.593, 0.027, 0.315, 0.004), [0, 0.276, 0.792]);
  pin(b, bronze, [0, 0.326, 0.875], 0.56, 0.012);
  return back;
}
