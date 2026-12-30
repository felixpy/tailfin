import { BufferAttribute, MathUtils, PlaneGeometry } from 'three/webgpu';
import {
  type Joinery,
  type Stock,
  type Pt,
  located,
  brass,
  iron,
  tint,
  fine,
  walnut,
  oak,
} from './suite-kit';
import { nursery } from './suite-plan';
import { bloom } from './suite-bower';
import { plant } from './suite-garden';

const green: Stock = [0x27574b, 0.269, 0.186];
const clay: Stock = [0xc46d42, 0.816, 0.005, 4];
const copper: Stock = [0xbf7443, 0.284, 0.694];
const top = 0.758;

function sprinkler(k: Joinery) {
  const paint = fine(green);
  k.profile(
    paint,
    [0, 0, 0],
    [
      [0, 0],
      [0.099, 0],
      [0.106, 0.006],
      [0.106, 0.019],
      [0.103, 0.024],
      [0.102, 0.172],
      [0.104, 0.18],
      [0.101, 0.193],
      [0.094, 0.203],
      [0.071, 0.208],
      [0.067, 0.214],
      [0.064, 0.214],
      [0.062, 0.205],
      [0.091, 0.192],
      [0.096, 0.183],
      [0.096, 0.015],
      [0, 0.015],
    ],
  );
  for (const h of [0.012, 0.181, 0.214])
    k.hoop(fine(copper), [0, h, 0], h > 0.2 ? 0.066 : 0.104, 0.0033, true);
  k.curve(
    fine(copper),
    [
      [0.09, 0.057, 0],
      [0.15, 0.062, 0],
      [0.186, 0.123, 0],
      [0.164, 0.187, 0],
      [0.095, 0.19, 0],
    ],
    0.011,
  );
  k.curve(
    paint,
    [
      [-0.085, 0.195, 0],
      [-0.085, 0.286, 0],
      [-0.063, 0.327, 0],
      [0, 0.335, 0],
      [0.072, 0.327, 0],
      [0.088, 0.288, 0],
      [0.088, 0.194, 0],
    ],
    0.012,
  );
  k.pin(walnut, [-0.058, 0.334, 0], [0.062, 0.334, 0], 0.017, 20);
  for (const side of [-1, 1]) {
    k.pin(copper, [side * 0.057, 0.333, 0], [side * 0.064, 0.333, 0], 0.017, 20);
  }
  k.pin(paint, [-0.066, 0.041, 0], [-0.341, 0.258, 0], 0.027, 24, 0.01);
  k.pin(copper, [-0.099, 0.168, 0], [-0.222, 0.167, 0], 0.005);
  k.pin(copper, [-0.324, 0.244, 0], [-0.356, 0.269, 0], 0.013);
  k.pin(copper, [-0.353, 0.267, 0], [-0.371, 0.282, 0], 0.013, 22, 0.036);
  k.pin(brass, [-0.371, 0.282, 0], [-0.374, 0.284, 0], 0.036, 22);
  for (let i = 0; i < 18; i++) {
    const a = (i * Math.PI) / 6,
      r = i < 12 ? 0.025 : 0.012;
    const x = -0.374 + Math.sin(a) * r * 0.56,
      y = 0.284 + Math.sin(a) * r * 0.832,
      z = Math.cos(a) * r;
    k.pin(iron, [x + 0.001, y - 0.001, z], [x - 0.001, y + 0.0008, z], 0.0016, 6);
  }
}

function pot(k: Joinery, at: Pt, finish: Stock) {
  k.profile(finish, at, [
    [0, 0],
    [0.078, 0],
    [0.083, 0.006],
    [0.113, 0.163],
    [0.121, 0.165],
    [0.124, 0.196],
    [0.122, 0.199],
    [0.112, 0.199],
    [0.11, 0.196],
    [0.073, 0.021],
    [0, 0.021],
  ]);
  k.hoop(tint(finish, 0.81), [at[0], at[1] + 0.162, at[2]], 0.114, 0.002, true);
}

function roller(k: Joinery, x: number, z: number) {
  k.disc(iron, [x, 0.044, z], 0.042, 0.032, false);
  k.hoop([0x292829, 0.628, 0.02], [x, 0.044, z], 0.036, 0.008);
  for (const side of [-1, 1]) {
    k.disc(brass, [x, 0.044, z + side * 0.017], 0.032, 0.005, false);
    k.block(brass, [x, 0.073, z + side * 0.021], [0.024, 0.084, 0.006], 0.002);
    k.disc(iron, [x, 0.044, z + side * 0.025], 0.006, 0.004, false);
  }
  k.disc(brass, [x, 0.113, z], 0.031, 0.014);
  k.disc(iron, [x, 0.127, z], 0.018, 0.018);
  k.disc(brass, [x, 0.138, z], 0.031, 0.008);
}

function shelf(k: Joinery, h: number, items: Pt[]) {
  k.block(oak, [0, h - 0.019, 0], [0.914, 0.037, 0.493], 0.015);
  const g = new PlaneGeometry(0.824, 0.433, 64, 31).rotateX(-Math.PI / 2);
  const pos = g.getAttribute('position');
  const shade = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    let gap = 1;
    for (const [a, r, b] of items) gap = Math.min(gap, Math.hypot(x - a, z - b) - r);
    shade[i] = 0.386 + 0.614 * MathUtils.smoothstep(gap, -0.005, 0.033);
  }
  g.setAttribute('thread', new BufferAttribute(shade, 1));
  k.add(
    fine(h === top ? [0xb3aaa0, 0.308, 0.446] : [0x34504b, 0.451, 0.209]),
    g.translate(0, h, 0),
  );
  for (const side of [-1, 1]) {
    k.block(brass, [0, h + 0.004, side * 0.218], [0.818, 0.011, 0.005], 0.002);
    k.block(oak, [side * 0.424, h + 0.01, 0], [0.028, 0.037, 0.442], 0.007);
  }
}

export function trolley(room: Joinery) {
  const { feetX, feetZ } = nursery;
  const k = located(room, [nursery.x, 0, nursery.z], nursery.yaw);
  for (const side of [-1, 1]) {
    for (const sign of [-1, 1]) {
      const x = feetX * side,
        z = feetZ * sign;
      roller(k, x, z);
      k.disc(walnut, [x, 0.445, z], 0.022, 0.56);
      for (const h of [0.187, 0.704]) k.disc(brass, [x, h, z], 0.023, 0.038);
    }
    const u = side * feetZ;
    k.pin(brass, [0.476, 0.907, side * 0.161], [0.476, 0.907, side * 0.177], 0.019, 22);
    k.curve(
      brass,
      [
        [feetX, 0.698, u],
        [0.469, 0.74, u],
        [0.495, 0.856, u],
        [0.491, 0.901, u],
        [0.476, 0.907, u * 0.812],
      ],
      0.012,
    );
  }
  k.pin(walnut, [0.476, 0.907, -0.173], [0.476, 0.907, 0.173], 0.018, 24);
  shelf(k, 0.176, [
    [-0.229, 0.078, 0.058],
    [0.169, 0.078, -0.038],
  ]);
  pot(k, [-0.229, 0.176, 0.058], clay);
  pot(k, [-0.229, 0.2385, 0.058], tint(clay, 1.15));
  pot(k, [0.169, 0.176, -0.038], tint(green, 1.28));
  shelf(k, top, [
    [-0.125, 0.104, 0.038],
    [0.221, 0.092, -0.038],
  ]);
  sprinkler(located(k, [-0.125, top, 0.038], 0.125));
  plant(k, [0.221, top, -0.038], 0.597, clay);
  bloom(k, [0.221, top + 0.17, -0.038], 2.38);
}
