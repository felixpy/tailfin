import { patch } from './furniture-parts';
import { bronze, heart, reveal, satin, type Point, type Shell, type Stock } from './shell-parts';
import { roofAt } from './vault-plan';
import { arcade, archTop, clubFloor, plinth } from './gallery-plan';
import { pendants, upperPiers } from './club-lanterns';

const lining: Stock = ['wood', 0x9a5835, 0.378, 0];
const framing: Stock = ['wood', 0x62331f, 0.334, 0];
const lip: Stock = ['metal', 0xe4b068, 0.224, 0.77];
const bell: Stock = ['light', 0xffd59b, 0, 0, 10];
const frosted: Stock = ['light', 0xffdd9e, 0, 0, 4.5];

const corniceDrop = 0.155;
const returnRadius = 0.474;
const rise = returnRadius + corniceDrop;
const jambWidth = 0.206;
const insert = 0.054;

function arch(b: Shell, x: number, z0: number, z1: number, h: number) {
  const depth = 0.245;
  const spring = h - rise;
  const n = 14;
  const count = n * 2 + 1;
  const at = (i: number, offset: number, d: number): Point => {
    const left = i <= n;
    const a = (Math.PI * (left ? i : count - i)) / (2 * n);
    const r = returnRadius + offset;
    const centre = left ? z0 + returnRadius : z1 - returnRadius;
    return [x + d, spring + r * Math.sin(a), centre + (left ? -1 : 1) * r * Math.cos(a)];
  };
  const lengths = [0];
  for (let i = 0; i < count; i++) {
    const p = at(i, 0, 0),
      q = at(i + 1, 0, 0);
    lengths.push(lengths[i]! + Math.hypot(q[1] - p[1], q[2] - p[2]));
    const l: Point = [x, h, p[2]],
      r: Point = [x, h, q[2]];
    b.face(framing, [r, l, p, q], 1, -q[2], -h);
    b.face(
      lining,
      [[x + depth, h, p[2]], [x + depth, h, q[2]], at(i + 1, 0, depth), at(i, 0, depth)],
      0.94,
      p[2],
      -h,
    );
  }
  const run = (stock: Stock, from: number, to: number, rear: number, front = rear) => {
    const g = patch(count, 1, (u, v) => at(Math.round(count * u), v ? to : from, v ? front : rear));
    const uv = g.getAttribute('uv');
    for (let j = 0; j < uv.count; j++) {
      const distance = lengths[Math.round(uv.getX(j) * count)]!;
      uv.setX(j, distance);
    }
    b.append(stock, g, 1, Math.hypot(to - from, front - rear));
  };
  run(lining, 0, 0, depth, 0);
  run(lip, 0, 0.006, 0, -0.008);
  run(satin, 0.006, 0.018, -0.008);
  run(framing, 0.018, 0.028, -0.008, -0.025);
  run(heart, 0.028, insert - 0.0055, -0.025);
  run(bronze, insert - 0.0055, insert - 0.004, -0.025, -0.031);
  run(bronze, insert - 0.004, insert + 0.004, -0.031);
  run(bronze, insert + 0.004, insert + 0.0055, -0.031, -0.025);
  run(heart, insert + 0.0055, 0.082, -0.025);
  run(framing, 0.082, 0.091, -0.025, 0);
  for (const side of [-1, 1]) {
    const start = side === 1 ? z0 : z1;
    b.rod(
      satin,
      [x + 0.003, h > 3 ? clubFloor : plinth, start],
      [x + 0.003, spring, start],
      0.011,
      10,
    );
  }
}

function lantern(b: Shell, x: number, y: number, z: number) {
  const cylinder = (stock: Stock, lo: number, hi: number, r: number, n = 24) =>
    b.rod(stock, [x, y + lo, z], [x, y + hi, z], r, n);
  cylinder(reveal, 0.184, roofAt(x) - y, 0.009, 10);
  cylinder(bronze, roofAt(x) - y - 0.04, roofAt(x) - y + 0.023, 0.081);
  cylinder(satin, 0.192, 0.246, 0.038);
  cylinder(frosted, -0.17, 0.17, 0.108, 16);
  cylinder(bell, -0.142, 0.142, 0.109, 16);
  cylinder(reveal, -0.211, -0.19, 0.123);
  cylinder(bell, -0.222, -0.211, 0.086);
  for (const s of [-1, 1]) {
    const h = s * 0.171;
    cylinder(bronze, h - 0.02, h + 0.02, 0.123);
    cylinder(lip, h - 0.004, h + 0.004, 0.127);
    cylinder(satin, h * 0.79 - 0.004, h * 0.79 + 0.004, 0.114);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      u = x + 0.112 * Math.sin(a),
      v = z + 0.112 * Math.cos(a);
    b.rod(reveal, [u, y - 0.17, v], [u, y + 0.17, v], 0.005, 8);
  }
}

function pier(b: Shell, z: number, low: number, high: number) {
  const h = high - low,
    y = low + h / 2;
  b.block(framing, [arcade + 0.122, y, z], [0.248, h, 0.416], 0.009);
  b.block(heart, [arcade - 0.004, y, z], [0.039, h - 0.165, 0.361], 0.006, 0.774);
  for (const sign of [-1, 1]) {
    const c = y + sign * (h / 2 - 0.084);
    b.block(framing, [arcade + 0.113, c, z], [0.312, 0.168, 0.443], 0.007);
    b.block(bronze, [arcade + 0.113, c - sign * 0.073, z], [0.322, 0.018, 0.445], 0.003);
    const exposed = z === (sign === 1 ? upperPiers.at(-1) : upperPiers[0]);
    const end = high - (exposed ? 0.0975 : rise);
    const begin = low + 0.0975;
    b.block(
      bronze,
      [arcade - 0.0265, (begin + end) / 2, z + sign * (jambWidth - insert)],
      [0.009, end - begin, 0.011],
      0.002,
    );
  }
}

export function colonnade(b: Shell) {
  for (let i = 0; i < upperPiers.length; i++) {
    const z = upperPiers[i]!;
    for (const [bottom, top] of [
      [plinth, clubFloor - 0.165],
      [clubFloor, archTop],
    ] as const) {
      pier(b, z, bottom, top);
      if (i > 0) arch(b, arcade, upperPiers[i - 1]! + jambWidth, z - jambWidth, top);
    }
  }
  for (const { x, y, z } of pendants) lantern(b, x, y, z);
}
