import { MathUtils, type BufferGeometry } from 'three/webgpu';
import { type Paint, Parts, rubber, dark, shadow } from './room-parts';
import { fixture, nickel, turn } from './capsule-model-skin';
import { airlock, vestibule } from './elevator-model-airlock';
import { handrail } from './elevator-model-grip';
import { windowHull, windowLining } from './elevator-model-windows';
import {
  bronze,
  silk,
  pearl,
  umber,
  shellLight,
  cove,
  champagne,
  backPanel,
  observationPort,
} from './elevator-model-trim';

const half = Math.PI / 2;
const mat: Paint = [0x384344, 0.7, 0.065];
const tread: Paint = [0x746e63, 0.45, 0.42];

export function pressureHull(arrival: boolean) {
  const p = new Parts();
  for (const side of [-1, 1]) windowHull(p, side, arrival);
  p.box(dark, [0, 1.416, -2.243], [4.54, 2.934, 0.104]);
  if (!arrival) p.box(dark, [0, 1.416, 2.399], [4.54, 2.934, 0.108]);
  const depth = arrival ? 4.64 : 4.69;
  p.box(shadow, [0, -0.057, depth / 2 - 2.3], [4.54, 0.106, depth]);
  p.box(umber, [0, 2.903, depth / 2 - 2.3], [4.54, 0.11, depth]);
  return p;
}

function deck(p: Parts) {
  p.box(mat, [0, -0.006, -0.2], [2.5, 0.012, 2.36], 0.002);
  for (const side of [-1, 1]) {
    p.box(champagne, [side * 1.261, -0.004, -0.2], [0.015, 0.008, 2.396], 0.001);
    p.box(champagne, [0, -0.004, -0.2 + side * 1.191], [2.504, 0.008, 0.015], 0.001);
    for (const z of [-1.764, -1.016, -0.268, 0.48, 1.228]) {
      p.box(tread, [side * 1.702, -0.008, z], [0.856, 0.016, 0.744], 0.002);
    }
  }
  for (let i = -1; i <= 1; i++) {
    p.box(tread, [0.849 * i, -0.008, -1.797], [0.844, 0.016, 0.788], 0.002);
    p.box(tread, [0.849 * i, -0.008, 1.358], [0.844, 0.016, 0.71], 0.002);
  }
  for (const side of [-1, 1]) {
    p.box(tread, [side * 1.702, -0.008, 1.673], [0.858, 0.016, 0.138], 0.002);
    p.box(umber, [side * 0.835, -0.001, 1.358], [0.052, 0.004, 0.697]);
    p.box(champagne, [side * 0.835, 0.001, 1.358], [0.017, 0.002, 0.697]);
  }
  p.box(nickel, [0, -0.009, 2.029], [1.694, 0.018, 0.626]);
  for (const z of [1.766, 1.796, 1.922, 1.971, 2.096, 2.127, 2.158])
    p.box(z === 1.922 ? shadow : umber, [0, 0, z], [1.546, 0.002, 0.013]);
}

const diffuser = { inner: 0.902, outer: 1.09, center: -0.2 };

export function frostCanopy(g: BufferGeometry) {
  const vertices = g.getAttribute('position'),
    power = g.getAttribute('color');
  for (let i = 0; i < vertices.count; i++) {
    if (vertices.getY(i) < 2.74) continue;
    const radial = Math.hypot(vertices.getX(i), vertices.getZ(i) - diffuser.center);
    const edge = Math.min(radial - diffuser.inner, diffuser.outer - radial);
    if (edge < -0.0001) continue;
    const k = 0.23 + 0.86 * MathUtils.smoothstep(edge, 0, 0.045);
    power.setXYZ(i, power.getX(i) * k, power.getY(i) * k, power.getZ(i) * k);
  }
}

function canopy(p: Parts) {
  const crown = fixture(p, [0, 0, diffuser.center]);
  crown.box(silk, [0, 2.837, 0], [4.31, 0.036, 4.09]);
  const ring = (paint: Paint, outer: number, inner: number, level: number) =>
    turn(
      crown,
      paint,
      [
        [2.823, inner],
        [level + 0.007, inner],
        [level, inner + 0.007],
        [level, outer - 0.007],
        [level + 0.007, outer],
        [2.823, outer],
      ],
      144,
    );
  ring(umber, 1.295, 0.804, 2.782);
  ring(champagne, 1.282, 1.251, 2.757);
  ring(pearl, 1.234, 1.139, 2.734);
  ring(nickel, 1.134, 1.111, 2.747);
  const { inner, outer } = diffuser;
  turn(
    crown,
    shellLight,
    [
      [2.782, inner],
      [2.768, inner],
      [2.763, inner + 0.006],
      [2.761, inner + 0.019],
      [2.759, inner + 0.044],
      [2.759, outer - 0.044],
      [2.761, outer - 0.019],
      [2.763, outer - 0.006],
      [2.768, outer],
      [2.782, outer],
    ],
    144,
  );
  ring(champagne, 0.883, 0.857, 2.752);
  ring(pearl, 0.841, 0.17, 2.766);
  ring(umber, 0.168, 0.14, 2.762);
  ring(champagne, 0.165, 0.145, 2.758);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4;
    const x = Math.cos(a) * 1.187,
      z = Math.sin(a) * 1.187;
    crown.rod(umber, [x, 2.735, z], [x, 2.733, z], 0.009, 16);
    crown.rod(nickel, [x, 2.7333, z], [x, 2.732, z], 0.0078, 16);
    crown.rod(rubber, [x, 2.7322, z], [x, 2.7316, z], 0.0032, 6);
  }
  crown.rod(dark, [0, 2.779, 0], [0, 2.821, 0], 0.151, 64);
  for (let i = -6; i <= 6; i++) {
    const z = i * 0.02;
    crown.box(bronze, [0, 2.773, z], [2 * Math.sqrt(0.142 ** 2 - z * z), 0.016, 0.008], 0.002);
  }
  for (const side of [-1, 1]) {
    const x = 1.674 * side;
    crown.box(umber, [x, 2.794, -0.028], [0.201, 0.062, 3.014], 0.017);
    crown.box(champagne, [x, 2.762, -0.028], [0.151, 0.018, 2.964], 0.007);
    crown.box(cove, [x, 2.752, -0.028], [0.113, 0.013, 2.929], 0.005);
    for (const sign of [-1, 1]) {
      crown.box(umber, [side * 1.907, 2.818, -0.028 + sign * 0.739], [0.12, 0.023, 1.41], 0.005);
      for (let i = -2; i <= 2; i++)
        crown.box(
          bronze,
          [side * 1.907 + i * 0.023, 2.806, -0.028 + sign * 0.739],
          [0.011, 0.014, 1.37],
        );
    }
  }
}

function bend(p: Parts, side: number, end: number) {
  const at = fixture(p, [side * 1.714, 0, end > 0 ? 1.292 : -1.765]);
  const start = side * (end > 0 ? 1.5 : 0.5) * half - half / 2;
  const curve = (coat: Paint, radius: number, bottom: number, top: number) =>
    turn(
      at,
      coat,
      [
        [top, radius],
        [bottom, radius],
      ],
      40,
      start,
      half,
    );
  curve(umber, 0.421, -0.01, 2.825);
  curve(bronze, 0.405, 0, 0.148);
  curve(cove, 0.411, 0.151, 0.166);
  curve(umber, 0.392, 0.167, 0.202);
  curve(champagne, 0.39, 0.202, 0.214);
  curve(champagne, 0.39, 2.632, 2.65);
  curve(umber, 0.392, 2.65, 2.681);
  curve(cove, 0.411, 2.686, 2.701);
  curve(bronze, 0.405, 2.704, 2.824);
  for (let i = 0; i < 22; i++) {
    const angle = start + (half * (i + 0.5)) / 22;
    const rib = fixture(at, [0.405 * Math.sin(angle), 0, -0.405 * Math.cos(angle)], 0, -angle);
    rib.box(i % 4 === 0 ? champagne : bronze, [0, 1.423, 0], [0.019, 2.418, 0.032], 0.004);
  }
}

function sidewall(p: Parts, side: number) {
  const wall = fixture(p, [side * 2.126, 0, observationPort.z], 0, -side * half);
  windowLining(wall);
  wall.box(champagne, [0, 2.64, 0], [3.061, 0.014, 0.031], 0.004);
  wall.box(umber, [0, 2.741, -0.001], [3.06, 0.188, 0.031], 0.006);
  wall.box(cove, [0, 2.696, 0.016], [3.057, 0.014, 0.007]);
  for (const sign of [-1, 1]) {
    const x = sign * 1.427;
    wall.box(umber, [x, 1.382, 0.009], [0.059, 2.452, 0.028], 0.008);
    wall.box(shellLight, [x, 1.385, 0.024], [0.027, 2.376, 0.012], 0.005);
    for (const y of [0.18, 2.587]) wall.box(champagne, [x, y, 0.023], [0.05, 0.014, 0.012], 0.003);
    handrail(wall, sign);
  }
}

function displayWall(p: Parts) {
  const wall = fixture(p, [0, 0, -2.177]);
  wall.box(shadow, [0, 1.407, -0.019], [3.461, 2.837, 0.024]);
  wall.box(umber, [0, 1.719, 0], [3.428, 1.82, 0.032], 0.005);
  for (const side of [-1, 1]) {
    wall.box(silk, [side * 1.386, 1.719, 0.028], [0.653, 1.812, 0.048], 0.009);
    wall.box(bronze, [side * 0.857, 0.5, 0.004], [1.704, 0.589, 0.028], 0.004);
    wall.box(champagne, [side * 1.035, 1.718, 0.022], [0.016, 1.8, 0.034], 0.003);
    wall.box(umber, [side * 1.483, 1.707, 0.055], [0.081, 1.48, 0.024], 0.006);
    wall.box(shellLight, [side * 1.483, 1.707, 0.068], [0.047, 1.436, 0.014], 0.005);
  }
  for (const y of [0.2, 0.803, 2.641]) wall.box(champagne, [0, y, 0], [3.427, 0.018, 0.034], 0.005);
  wall.box(bronze, [0, 0.072, 0], [3.426, 0.144, 0.042]);
  wall.box(umber, [0, 2.739, 0], [3.426, 0.178, 0.032]);
  for (const y of [0.159, 2.696]) wall.box(cove, [0, y, 0.018], [3.428, 0.012, 0.01]);
  const { width, height, y, z } = backPanel;
  p.box(rubber, [0, y, z - 0.063], [width + 0.118, height + 0.118, 0.104], 0.035);
  p.box(champagne, [0, y, z - 0.028], [width + 0.089, height + 0.089, 0.044], 0.017);
  p.box(shadow, [0, y, z - 0.011], [width + 0.056, height + 0.056, 0.02], 0.009);
}

export function shell(p: Parts, arrival: boolean) {
  deck(p);
  canopy(p);
  displayWall(p);
  for (const side of [-1, 1]) {
    sidewall(p, side);
    for (const end of [-1, 1]) bend(p, side, end);
  }
  vestibule(p, arrival);
  return [airlock(p, -1), airlock(p, 1)];
}
