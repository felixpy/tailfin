import * as T from 'three/webgpu';
import type { Point, Shell, Stock } from './shell-parts';
import { ash, brass, coal, deck, fumed, honey, jade, pearl, walnut } from './orbit-terrace-profile';
import { cup, taskLight } from './orbit-terrace-service';
import { brewLamp, galleyStrip } from './orbit-terrace-light';

const top = deck + 0.933;
const centre = galleyStrip[2];
const width = 4.37;
const steel: Stock = ['metal', 0xced2cb, 0.29, 0.63];
const enamel: Stock = ['metal', 0x385755, 0.274, 0.098];
const backsplash: Stock = ['stone', 0xb7b5a3, 0.415, 0.024];

function gauge(b: Shell, y: number, z: number, reading: number) {
  const point = (x: number, angle = 0, radius = 0): Point => [
    x,
    y + Math.cos(angle) * radius,
    z + Math.sin(angle) * radius,
  ];
  b.rod(brass, point(-12.238), point(-12.22), 0.047, 36);
  b.rod(steel, point(-12.22), point(-12.218), 0.043, 36);
  b.rod(coal, point(-12.218), point(-12.217), 0.039, 36);
  b.rod(pearl, point(-12.217), point(-12.216), 0.036, 36);
  for (let i = -8; i <= 8; i++) {
    const angle = i * 0.279;
    const before = point(-12.2157, angle, i % 4 === 0 ? 0.023 : 0.027);
    b.rod(
      i < -6 ? ['metal', 0xa32916, 0.53, 0] : coal,
      before,
      point(-12.2157, angle, 0.032),
      0.00086,
      5,
    );
  }
  b.rod(coal, point(-12.2147, reading, -0.009), point(-12.2147, reading, 0.027), 0.00132, 8);
  b.rod(brass, point(-12.216), point(-12.212), 0.0047, 16);
}

function wand(b: Shell, y: number, z: number) {
  b.rod(brass, [-12.321, y, z], [-12.321, y - 0.023, z], 0.022, 20);
  const bend = new T.CubicBezierCurve3(
    new T.Vector3(-12.321, y - 0.01, z),
    new T.Vector3(-12.325, y - 0.099, z),
    new T.Vector3(-12.26, y - 0.085, z),
    new T.Vector3(-12.26, y - 0.169, z),
  );
  b.append(steel, new T.TubeGeometry(bend, 18, 0.0054, 10), bend.getLength(), 0.034);
  b.rod(coal, [-12.26, y - 0.162, z], [-12.26, y - 0.189, z], 0.0091, 16);
  b.rod(steel, [-12.26, y - 0.188, z], [-12.26, y - 0.205, z], 0.0074, 16);
}

function brewer(b: Shell, z: number) {
  const foot = top + 0.015;
  for (const x of [-12.704, -12.298])
    for (const s of [-1, 1])
      b.rod(coal, [x, top, z + s * 0.376], [x, foot, z + s * 0.376], 0.032, 12);
  b.block(steel, [-12.52, foot + 0.023, z], [0.582, 0.046, 0.921], 0.014);
  b.block(coal, [-12.407, foot + 0.049, z], [0.318, 0.006, 0.864], 0.002);
  for (let i = -7; i <= 7; i++)
    b.block(steel, [-12.407 + i * 0.02, foot + 0.054, z], [0.009, 0.006, 0.84]);
  b.block(enamel, [-12.701, foot + 0.265, z], [0.223, 0.502, 0.916], 0.035);
  b.block(steel, [-12.585, foot + 0.197, z], [0.014, 0.289, 0.846], 0.004);
  b.block(jade, [-12.53, foot + 0.433, z], [0.561, 0.181, 0.952], 0.032);
  b.block(brass, [-12.516, foot + 0.351, z], [0.532, 0.014, 0.922], 0.004);
  b.block(coal, [-12.246, foot + 0.438, z], [0.022, 0.117, 0.786], 0.008);
  wand(b, foot + 0.345, z - 0.373);
  for (const s of [-1, 1]) {
    const a = z + s * brewLamp[3];
    const axis = (h: number): Point => [-12.411, foot + h, a];
    b.rod(steel, axis(0.347), axis(0.304), 0.081, 20);
    b.rod(coal, axis(0.306), axis(0.29), 0.075, 20);
    b.rod(brass, axis(0.292), axis(0.255), 0.037, 18);
    b.rod(steel, axis(0.255), axis(0.237), 0.012, 12);
    gauge(b, foot + 0.438, a, s < 0 ? -0.389 : 0.695);
    const led = (h: number): Point => [brewLamp[0], brewLamp[1] + h, a];
    b.rod(coal, led(0.009), led(0.001), 0.026, 18);
    b.rod(['light', 0xffead4, 0, 0, 2.4], led(0.002), led(0), 0.02, 18);
    const key = (x: number): Point => [x, foot + 0.438, z + s * 0.046];
    b.rod(brass, key(-12.237), key(-12.232), 0.019, 20);
    b.rod(jade, key(-12.232), key(-12.229), 0.015, 20);
    cup(b, -12.411, foot + 0.057, a, false, s < 0);
  }
  for (let i = -3; i <= 3; i++)
    b.block(steel, [-12.514 + i * 0.051, foot + 0.526, z], [0.019, 0.006, 0.798]);
}

function shelf(b: Shell, z: number) {
  const level = top + 0.451;
  b.block(honey, [-12.643, level - 0.018, z], [0.327, 0.036, 1.596], 0.008);
  for (const s of [-1, 1]) {
    const a = z + s * 0.642;
    b.block(brass, [-12.797, level - 0.131, a], [0.019, 0.194, 0.029], 0.003);
    b.block(brass, [-12.648, level - 0.046, a], [0.306, 0.022, 0.029], 0.003);
    b.rod(steel, [-12.789, level - 0.217, a], [-12.518, level - 0.05, a], 0.009, 10);
  }
  for (const d of [-0.548, -0.314, -0.08, 0.154]) {
    const at = (h: number): Point => [-12.661, level + h, z + d];
    b.rod(enamel, at(0), at(0.201), 0.078, 20);
    b.rod(brass, at(0.198), at(0.206), 0.079, 20);
    b.rod(walnut, at(0.206), at(0.219), 0.077, 20);
    b.rod(brass, at(0.218), at(0.233), 0.016, 12);
  }
  for (const s of [-1, 1]) {
    const a = z + s * 0.753;
    b.rod(brass, [-12.504, level, a], [-12.504, level + 0.081, a], 0.009, 10);
  }
  b.rod(brass, [-12.504, level + 0.081, z - 0.76], [-12.504, level + 0.081, z + 0.76], 0.007, 12);
  const cx = -12.458;
  b.block(jade, [cx, top + 0.007, z], [0.31, 0.014, 1.086], 0.006);
  b.block(steel, [cx, top + 0.014, z], [0.283, 0.003, 1.053]);
  for (const d of [-0.393, -0.197, -0.001, 0.195, 0.391]) {
    b.rod(steel, [cx, top + 0.015, z + d], [cx, top + 0.0165, z + d], 0.063, 28);
    b.rod(coal, [cx, top + 0.016, z + d], [cx, top + 0.017, z + d], 0.054, 28);
    for (let i = -2; i <= 2; i++)
      b.block(
        steel,
        [cx, top + 0.0175, z + d + 0.017 * i],
        [2 * Math.sqrt(0.054 ** 2 - (0.017 * i) ** 2), 0.002, 0.005],
      );
  }
  for (const s of [-1, 1]) {
    const a = z + s * 0.507;
    b.block(coal, [cx, top + 0.022, a], [0.274, 0.014, 0.028], 0.004);
    const x = cx + s * 0.026;
    b.rod(steel, [x, top + 0.031, z - 0.521], [x, top + 0.031, z + 0.521], 0.005, 10);
  }
  for (const d of [-0.393, -0.197, -0.001, 0.195]) cup(b, cx, top + 0.036, z + d, true);
}

export function pantry(b: Shell) {
  const z = centre;
  b.block(coal, [-12.637, deck + 0.445, z], [0.734, 0.89, width - 0.112], 0.021);
  b.block(walnut, [-12.935, deck + 1.635, z], [0.176, 1.6, width], 0.035);
  b.block(jade, [-12.564, top - 0.053, z], [0.866, 0.085, width], 0.024);
  b.block(brass, [-12.563, top - 0.009, z], [0.871, 0.018, width], 0.008);
  b.block(pearl, [-12.663, deck + 2.911, z], [0.699, 1.236, width], 0.064);
  b.block(coal, [-12.647, deck + 2.294, z], [0.615, 0.049, width - 0.125], 0.007);
  for (let i = 0; i < 4; i++) {
    const c = z + width * ((i + 0.5) / 4 - 0.5);
    b.block(fumed, [-12.254, deck + 0.491, c], [0.058, 0.765, width / 4 - 0.011], 0.014);
    b.block(brass, [-12.21, deck + 0.752, c], [0.039, 0.036, 0.367], 0.006);
    b.block(ash, [-12.307, deck + 2.91, c], [0.029, 1.106, width / 4 - 0.016], 0.012);
    b.block(coal, [-12.288, deck + 2.539, c], [0.021, 0.053, 0.396], 0.007);
    b.block(backsplash, [-12.827, top + 0.666, c], [0.041, 1.332, width / 4 - 0.003], 0.001);
  }
  taskLight(b, galleyStrip[0], galleyStrip[1] + 0.021, z, galleyStrip[3]);
  brewer(b, brewLamp[2]);
  shelf(b, z + 0.95);
}
