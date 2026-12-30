import { CircleGeometry, LatheGeometry, Vector2, BufferAttribute } from 'three/webgpu';
import {
  type Joinery,
  type Pt,
  type Stock,
  located,
  brass,
  fine,
  walnut,
  steel,
  iron,
  tint,
  leather,
} from './suite-kit';
import { fieldCase } from './suite-plan';

const cover: Stock = [0x33434a, 0.456, 0.026, 3];
const lining: Stock = [0x182f32, 0.826, 0.004, 2];
const copper: Stock = [0xcc9868, 0.302, 0.719];
const grip: Stock = [0x211f1d, 0.543, 0.053];
const opal: Stock = [0x467e85, 0.123, 0.324];
const pivot: Pt = [0, 0.147, -0.169];
const tilt = -1.719;

function box(room: Joinery) {
  const { x, y, z, yaw } = fieldCase;
  return located(room, [x, y, z], yaw);
}

export function sight(room: Joinery, w: number, h: number) {
  const k = located(box(room), pivot, 0, tilt);
  const circle = new CircleGeometry(0.1315, 72).rotateX(Math.PI / 2).translate(0, -0.006, 0.169);
  k.add([0xffefd3, 0.221, 0.014], circle, [7 / w, 1 - 1020 / h, 372 / w, 372 / h]);
}

function lid(k: Joinery) {
  k.block(cover, [0, 0.033, 0.169], [fieldCase.width, 0.028, fieldCase.depth], 0.012);
  k.block(copper, [0, 0.017, 0.169], [0.642, 0.008, 0.333], 0.003);
  k.block(walnut, [0, 0.012, 0.169], [0.628, 0.01, 0.318], 0.004);
  k.block(tint(walnut, 1.33), [0, 0.006, 0.169], [0.591, 0.009, 0.28], 0.004);
  for (const side of [-1, 1]) {
    k.block(cover, [side * 0.316, 0.01, 0.169], [0.016, 0.023, 0.322], 0.005);
    k.block(brass, [0, 0.003, 0.169 + side * 0.158], [0.618, 0.009, 0.01], 0.003);
    k.block(copper, [side * 0.224, 0.019, 0.335], [0.054, 0.036, 0.012], 0.004);
    k.pin(iron, [side * 0.224 - 0.017, 0.002, 0.343], [side * 0.224 + 0.017, 0.002, 0.343], 0.006);
    for (const edge of [-1, 1]) {
      const x = side * 0.284,
        z = 0.169 + edge * 0.123;
      k.disc(copper, [x, 0.001, z], 0.009, 0.006);
      k.block(iron, [x, -0.002, z], [0.01, 0.0018, 0.0015], 0, 0, edge * 0.605);
    }
    const x = side * 0.214;
    k.block(tint(cover, 0.805), [x, -0.0005, 0.169], [0.064, 0.006, 0.262], 0.002);
    for (const dz of [-0.113, 0.113]) {
      k.block(copper, [x, -0.006, 0.169 + dz], [0.073, 0.006, 0.009], 0.002);
    }
  }
  k.disc(grip, [0, 0.001, 0.169], 0.151, 0.008);
  k.hoop(copper, [0, -0.003, 0.169], 0.145, 0.005, true);
  k.disc(iron, [0, -0.004, 0.169], 0.14, 0.003);
  k.hoop(brass, [0, -0.006, 0.169], 0.134, 0.003, true);
}

function filter(k: Joinery, x: number, z: number, color: Stock) {
  k.disc(grip, [x, 0.093, z], 0.057, 0.038);
  k.disc(steel, [x, 0.107, z], 0.055, 0.005);
  k.disc(iron, [x, 0.113, z], 0.053, 0.01);
  const g = new LatheGeometry(
    [
      new Vector2(0.048, 0.117),
      new Vector2(0.046, 0.116),
      new Vector2(0.043, 0.116),
      new Vector2(0.036, 0.117),
      new Vector2(0.023, 0.119),
      new Vector2(0, 0.12),
    ],
    40,
  );
  const p = g.getAttribute('position');
  const shade = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getZ(i));
    shade[i] = 0.55 + (0.36 * p.getX(i)) / 0.048 + 0.413 * Math.exp(-(((r - 0.043) / 0.002) ** 2));
  }
  g.setAttribute('thread', new BufferAttribute(shade, 1));
  k.add(fine(color), g.translate(x, 0, z));
  k.hoop(iron, [x, 0.118, z], 0.049, 0.002, true);
}

function objective(k: Joinery, x: number, r: number, ring: Stock) {
  const y = 0.048 + r;
  k.disc(steel, [x, y, -0.072], 0.023, 0.083, false);
  k.disc(iron, [x, y, -0.069], 0.024, 0.016, false);
  k.disc(brass, [x, y, -0.033], 0.031, 0.013, false);
  k.disc(iron, [x, y, 0.017], r, 0.093, false);
  k.disc(ring, [x, y, -0.015], r + 0.001, 0.008, false);
  for (let i = 0; i < 6; i++) k.disc(grip, [x, y, 0.004 + i * 0.008], r + 0.001, 0.005, false);
  k.disc(steel, [x, y, 0.067], r, 0.014, false, r - 0.005);
  k.disc(grip, [x, y, 0.081], r - 0.005, 0.021, false);
  const rim = r - 0.009;
  const lens = new LatheGeometry(
    [
      new Vector2(rim, 0.092),
      new Vector2(rim - 0.003, 0.093),
      new Vector2(rim * 0.74, 0.094),
      new Vector2(rim * 0.51, 0.096),
      new Vector2(0, 0.097),
    ],
    36,
  );
  k.add(fine(opal), lens.rotateX(Math.PI / 2).translate(x, y, 0));
  k.hoop(fine(brass), [x, y, 0.093], rim - 0.002, 0.001);
  k.hoop(grip, [x, y, 0.099], r - 0.007, 0.005);
  k.block(lining, [x, 0.035 + r * 0.5, -0.071], [r * 1.9, r - 0.024, 0.043], 0.004);
}

export function instrumentCase(room: Joinery) {
  const k = box(room);
  k.block(cover, [0, 0.02, 0], [fieldCase.width, 0.04, fieldCase.depth], 0.012);
  k.block(lining, [0, 0.043, 0], [0.618, 0.008, 0.319], 0.003);
  k.block(lining, [0.206, 0.059, 0], [0.197, 0.03, 0.284], 0.006);
  for (const side of [-1, 1]) {
    k.block(cover, [0, 0.086, side * 0.16], [0.646, 0.112, 0.018], 0.007);
    k.block(walnut, [0, 0.087, side * 0.147], [0.613, 0.109, 0.009], 0.004);
    k.block(copper, [0, 0.142, side * 0.157], [0.641, 0.005, 0.025], 0.002);
    k.block(cover, [side * 0.314, 0.085, 0], [0.02, 0.114, 0.304], 0.006);
    k.block(copper, [side * 0.313, 0.142, 0], [0.021, 0.005, 0.296], 0.002);
    k.block(copper, [side * 0.224, 0.105, 0.17], [0.054, 0.073, 0.006], 0.003);
    k.block(grip, [side * 0.224, 0.106, 0.173], [0.026, 0.043, 0.007], 0.003);
    k.block(copper, [side * 0.224, 0.108, 0.178], [0.022, 0.026, 0.006], 0.002);
    k.pin(copper, [side * 0.25, 0.148, -0.168], [side * 0.164, 0.148, -0.168], 0.008);
    k.block(copper, [side * 0.091, 0.081, 0.173], [0.04, 0.03, 0.012], 0.004);
    for (const sign of [-1, 1]) {
      k.block(copper, [side * 0.31, 0.035, sign * 0.153], [0.033, 0.046, 0.036], 0.01);
    }
    const x = 0.296 * side;
    k.pin(copper, [x - side * 0.005, 0.13, -0.018], [x + side * 0.013, 0.13, -0.018], 0.008);
    k.pin(brass, [x, 0.13, -0.018], [x, 0.236, -0.056], 0.004);
    k.pin(brass, [x, 0.236, -0.056], [x, 0.312, -0.198], 0.004);
    k.pin(iron, [x - 0.006, 0.236, -0.056], [x + 0.006, 0.236, -0.056], 0.007);
  }
  k.curve(
    leather,
    [
      [-0.091, 0.08, 0.174],
      [-0.084, 0.06, 0.193],
      [0, 0.043, 0.204],
      [0.084, 0.06, 0.193],
      [0.091, 0.08, 0.174],
    ],
    0.012,
  );
  for (const x of [-0.16, -0.028, 0.108])
    k.block(lining, [x, 0.074, 0], [0.018, 0.062, 0.281], 0.006);
  objective(k, -0.23, 0.043, brass);
  objective(k, -0.098, 0.041, [0xd8653b, 0.282, 0.31]);
  objective(k, 0.041, 0.038, steel);
  filter(k, 0.205, 0.067, opal);
  filter(k, 0.205, -0.067, [0xb87042, 0.153, 0.28]);
  lid(located(k, pivot, 0, tilt));
}
