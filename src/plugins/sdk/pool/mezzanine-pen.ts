import * as T from 'three/webgpu';
import { circle, patch, type Parts } from './furniture-parts';

const enamel = 0x155361;
const gold = 0xe7bd80;

function turn(k: Parts, tint: number, height: number, ...section: [number, number][]) {
  const steps = section.length - 1;
  const body = patch(16, steps, (u, v) => {
    const [r, z] = section[Math.round(v * steps)]!;
    return [Math.sin(circle * u) * r, -Math.cos(circle * u) * r, z];
  }).scale(0.001, 0.001, 0.001);
  k.add(tint === gold ? 'metal' : 'ceramic', tint, body, [0, height, 0]);
}

function cap(k: Parts) {
  const h = 0.0071;
  turn(
    k,
    enamel,
    h,
    [0, 24],
    [4.9, 24],
    [5.8, 22],
    [5.8, -28],
    [7, -28],
    [6.95, -26],
    [6.95, 20],
    [6.56, 24],
    [5.8, 26],
    [4, 27],
    [0, 27],
  );
  turn(k, gold, h, [6.7, -26.5], [7.1, -26.5], [7.1, -24.5], [6.7, -24.5]);
  turn(k, gold, h, [6.7, 20], [7.1, 20], [7.1, 21.76], [6.7, 21.76]);
  const clip = patch(4, 6, (u, v) => {
    const [z, w, r] = [
      [-18, 1.26, 7],
      [-17, 1.7, 8.2],
      [-15, 1.9, 9.1],
      [-11, 1.63, 9.08],
      [16, 1.76, 9.52],
      [20, 1.9, 9],
      [21, 1.9, 6.8],
    ][Math.round(6 * v)]! as [number, number, number];
    const a = (u - 0.5) * Math.PI;
    return [-w * Math.sin(a), r + 0.64 * Math.cos(a), z];
  });
  k.add('metal', gold, clip.scale(0.001, 0.001, 0.001).rotateZ(0.545), [0, h, 0]);
  k.contact([0, 0, 0], 0.026, 0.086, 0.78);
}

function fountainPen(k: Parts) {
  const h = 0.00645;
  turn(
    k,
    enamel,
    h,
    [0, -41],
    [5.1, -41],
    [5.2, -39],
    [4.4, -36],
    [4.75, -28],
    [5.6, -23],
    [5.6, -21],
    [6.45, -18],
    [6.45, 12],
    [6.26, 43],
    [6.24, 51],
    [5.96, 55],
    [4.8, 57],
    [2.5, 58.5],
    [0, 58.7],
  );
  turn(k, gold, h, [5.5, -22], [5.92, -21.7], [5.92, -20], [5.64, -19.6]);
  turn(k, gold, h, [6.15, 48.4], [6.45, 48.6], [6.45, 49.9], [6.28, 50]);
  const nib = patch(6, 5, (u, v) => {
    const [z, w, r] = [
      [-60, 0.43, 0.05],
      [-59, 0.44, 0.32],
      [-53, 2.48, 1.44],
      [-49, 3.62, 1.78],
      [-45, 3.23, 1.87],
      [-40.9, 2.45, 2],
    ][Math.round(v * 5)]! as [number, number, number];
    const across = 1 - 2 * u;
    return [w * across, r - 0.48 * w * across * across, z];
  });
  k.add('metal', gold, nib.scale(0.001, 0.001, 0.001), [0, h, 0]);
  k.add('ceramic', 0x181e23, new T.SphereGeometry(0.0026, 10, 6).scale(1, 0.64, 3.16), [
    0,
    h - 0.00058,
    -0.045,
  ]);
  k.add('ceramic', 0x181e23, new T.CircleGeometry(0.00052, 12).rotateX(-Math.PI / 2), [
    0,
    h + 0.00189,
    -0.049,
  ]);
  const split = patch(1, 2, (u, v) => [
    (0.5 - u) * 0.00018,
    [0.00022, 0.0015, 0.00184][Math.round(v * 2)]!,
    [-0.0599, -0.053, -0.049][Math.round(v * 2)]!,
  ]);
  k.add('ceramic', 0x092831, split, [0, h, 0]);
  k.contact([0, 0, 0.024], 0.024, 0.118, 0.81);
  k.contact([0, 0, -0.022], 0.022, 0.078, 0.64);
}

export function uncappedPen(k: Parts) {
  k.place(0.089, 0.014, 0.105, cap);
  k.place(-0.056, 0.002, -0.317, fountainPen);
}
