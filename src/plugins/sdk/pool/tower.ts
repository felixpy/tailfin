import * as T from 'three/webgpu';
import type { VehicleContext } from '../index';
import { dark, level, mat, metal, stone, Tower, warm, type Point, type Stock } from './tower-parts';
import { downlights } from './tower-light';

const titanium: Stock = ['alloy', 0x879097];
const ceramic: Stock = ['concrete', 0xdddcd2];
const carbon: Stock = ['alloy', 0x242d35];
const grip: Stock = ['teak', 0x744934];
const cap = level - 0.251;
const leg = [
  [0.103, 3.543, 8.472, 0.687, 1.188],
  [0.282, 3.538, 8.47, 0.671, 1.165],
  [0.86, 3.51, 8.46, 0.637, 1.093],
  [1.84, 3.426, 8.401, 0.581, 1.031],
  [3.17, 3.215, 8.26, 0.514, 0.947],
  [4.81, 2.795, 7.937, 0.439, 0.819],
  [5.98, 2.32, 7.585, 0.379, 0.713],
  [6.93, 1.753, 7.185, 0.344, 0.608],
  [7.51, 1.285, 6.896, 0.334, 0.539],
  [7.994, 0.814, 6.629, 0.343, 0.519],
  [8.422, 0.322, 6.376, 0.392, 0.528],
  [8.79, -0.092, 6.222, 0.509, 0.58],
  [9.14, -0.378, 6.174, 0.697, 0.673],
  [9.381, -0.409, 6.183, 0.867, 0.787],
  [9.58, -0.29, 6.216, 1.043, 0.917],
  [cap - 0.058, -0.185, 6.239, 1.152, 1.017],
] as const;
type Frame = readonly [number, number, number, number, number];

const sample = (t: number): Frame => {
  const n = leg.length - 1;
  const at = (i: number) => leg[Math.max(0, Math.min(i, n))]!;
  const i = Math.min(n - 1, Math.floor(t)),
    u = t - i;
  const a = at(i - 1),
    b = at(i),
    c = at(i + 1),
    d = at(i + 2);
  const value = (j: 0 | 1 | 2 | 3 | 4) =>
    b[j] +
    0.5 *
      u *
      (c[j] -
        a[j] +
        u * (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j] + u * (3 * (b[j] - c[j]) + d[j] - a[j])));
  return [value(0), value(1), value(2), value(3), value(4)];
};
function point([y, x, z, w, d]: Frame, a: number, outset = 0): Point {
  const bevel = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.715);
  return [x + (w + outset) * bevel(Math.cos(a)), y, z + (d + outset) * bevel(Math.sin(a))];
}

function loft(
  p: Tower,
  finish: Stock,
  sections: readonly Frame[],
  start = 0,
  arc = 2 * Math.PI,
  offset = 0,
  facets = 56,
) {
  const coords: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  let run = 0;
  for (let j = 0; j < sections.length; j++) {
    const section = sections[j]!;
    if (j) {
      const prev = sections[j - 1]!;
      run += Math.hypot(section[0] - prev[0], section[1] - prev[1], section[2] - prev[2]);
    }
    for (let i = 0; i <= facets; i++) {
      const id = coords.length / 3;
      coords.push(...point(section, start + (arc * i) / facets, offset));
      uv.push(((arc * i) / facets) * 0.802, run);
      if (i && j) index.push(id - facets - 2, id - 1, id - facets - 1, id - facets - 1, id - 1, id);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  if (arc === 2 * Math.PI) {
    const normals = g.getAttribute('normal');
    const n = new T.Vector3();
    for (let i = 0; i < normals.count; i += facets + 1) {
      n.fromBufferAttribute(normals, i)
        .add(new T.Vector3().fromBufferAttribute(normals, i + facets))
        .normalize();
      normals.setXYZ(i, n.x, n.y, n.z);
      normals.setXYZ(i + facets, n.x, n.y, n.z);
    }
  }
  p.add(finish, g, true);
}
function pier(p: Tower) {
  const rings = Array.from({ length: (leg.length - 1) * 6 + 1 }, (_, i) => sample(i / 6));
  loft(p, ceramic, rings);
  loft(p, carbon, [
    [0, 3.543, 8.472, 0.764, 1.273],
    [0.019, 3.543, 8.472, 0.764, 1.273],
    [0.022, 3.543, 8.472, 0.731, 1.24],
  ]);
  loft(p, titanium, [
    [0.022, 3.543, 8.472, 0.739, 1.249],
    [0.062, 3.543, 8.472, 0.738, 1.247],
    [0.087, 3.543, 8.472, 0.721, 1.227],
    [0.096, 3.543, 8.472, 0.69, 1.194],
  ]);
  loft(p, dark, [[0.096, 3.543, 8.472, 0.69, 1.194], leg[0]]);
  loft(p, titanium, [
    leg[leg.length - 1]!,
    [cap - 0.038, -0.14, 6.243, 1.203, 1.055],
    [cap - 0.015, -0.09, 6.255, 1.282, 1.104],
  ]);
  loft(p, carbon, [
    [cap - 0.015, -0.09, 6.255, 1.282, 1.104],
    [cap + 0.002, -0.088, 6.255, 1.282, 1.104],
  ]);
  const front = Math.PI * 1.414;
  loft(p, titanium, rings, front, 0.272, 0.0027, 12);
  for (const a of [front, front + 0.253]) loft(p, carbon, rings, a, 0.019, 0.0038, 2);
  loft(p, warm, rings, front + 0.213, 0.019, 0.0043, 2);
  for (const f of [1, 4, 6, 8, 10, 13]) {
    loft(p, dark, [sample(f - 0.007), sample(f + 0.007)], 0, Math.PI * 2, 0.0017);
  }
  for (const side of [-1, 1]) {
    const x = side * 1.167;
    p.block(carbon, [x, level - 0.363, 7.315], [0.175, 0.214, 0.57], 0.014);
    p.block(titanium, [x, level - 0.466, 7.338], [0.251, 0.027, 0.527], 0.008);
    p.block(titanium, [x, level - 0.533, 7.581], [0.255, 0.565, 0.038], 0.008);
    for (const y of [level - 0.595, level - 0.723]) {
      p.rod(dark, [x, y, 7.551], [x, y, 7.567], 0.025, 20);
      p.rod(metal, [x, y, 7.54], [x, y, 7.554], 0.018, 6);
    }
  }
}
function heightPlate(p: Tower) {
  p.block(warm, [0, level - 0.136, 3.902], [0.466, 0.199, 0.022], 0.01);
  p.block(dark, [0, level - 0.136, 3.887], [0.45, 0.186, 0.009], 0.004);
  const one = new T.Shape();
  one.moveTo(-0.17, 0.032);
  one.lineTo(-0.131, 0.066);
  one.lineTo(-0.117, 0.066);
  one.lineTo(-0.117, -0.066);
  one.lineTo(-0.136, -0.066);
  one.lineTo(-0.136, 0.041);
  one.lineTo(-0.16, 0.021);
  one.closePath();
  const zero = new T.Shape();
  zero.absellipse(-0.039, 0, 0.047, 0.068, 0, 2 * Math.PI, false);
  const counter = new T.Path();
  counter.absellipse(-0.039, 0, 0.029, 0.051, 0, 2 * Math.PI, true);
  zero.holes.push(counter);
  const m = new T.Shape();
  m.moveTo(0.049, -0.066);
  m.lineTo(0.049, 0.011);
  m.lineTo(0.064, 0.011);
  m.lineTo(0.064, 0.002);
  m.bezierCurveTo(0.071, 0.018, 0.101, 0.019, 0.11, 0.001);
  m.bezierCurveTo(0.13, 0.026, 0.164, 0.013, 0.164, -0.014);
  m.lineTo(0.164, -0.066);
  m.lineTo(0.149, -0.066);
  m.lineTo(0.149, -0.017);
  m.bezierCurveTo(0.149, 0.005, 0.114, 0.005, 0.114, -0.019);
  m.lineTo(0.114, -0.066);
  m.lineTo(0.099, -0.066);
  m.lineTo(0.099, -0.017);
  m.bezierCurveTo(0.099, 0.005, 0.064, 0.005, 0.064, -0.019);
  m.lineTo(0.064, -0.066);
  m.closePath();
  const raised = new T.ExtrudeGeometry([one, zero, m], {
    depth: 0.005,
    bevelEnabled: false,
    curveSegments: 12,
  });
  p.add(metal, raised.rotateY(Math.PI).translate(0, level - 0.136, 3.878));
}

function rail(p: Tower, side: number) {
  const edge = 1.526 * side;
  const at = (z: number, y: number, x = 1.526): Point => [side * x, level + y, z];
  const top = 1.079;
  const rails = [0.383, 0.727, top];
  for (const y of rails) {
    const high = y === top;
    const radius = high ? 0.023 : 0.011;
    const entry = high
      ? [
          at(4.963, y - 0.186),
          at(4.963, y - 0.097),
          at(4.978, y - 0.052),
          at(5.018, y - 0.014),
          at(5.061, y),
        ]
      : [at(4.975, y)];
    p.pipe(
      high ? grip : metal,
      [
        ...entry,
        at(5.193, y),
        at(6.232, y),
        at(7.181, y),
        at(7.396, y),
        at(7.481, y),
        at(7.544, y, 1.513),
        at(7.598, y, 1.478),
        at(7.633, y, 1.424),
        at(7.646, y, 1.361),
        at(7.646, y, 1.307),
      ],
      radius,
      high ? 138 : 112,
    );
    const seat = (x: number) => at(7.646, y, x);
    p.rod(carbon, seat(1.288), seat(1.306), radius + 0.015, 24);
    p.rod(titanium, seat(1.304), seat(1.329), radius + 0.01, 24);
    p.rod(warm, seat(1.328), seat(1.338), radius + 0.006, 24);
  }
  for (const z of [4.963, 6.187, 7.329]) {
    const nose = z === 4.963;
    const support = nose ? 0.897 : 1.043;
    p.rod(titanium, at(z, -0.162), at(z, support), 0.022, 24);
    p.rod(carbon, at(z, support - 0.009), at(z, support + 0.014), 0.024, 24);
    p.rod(warm, at(z, support + 0.006), at(z, support + 0.031), 0.026, 24);
    if (!nose) p.rod(warm, at(z - 0.026, top), at(z + 0.026, top), 0.025, 24);
    for (const h of [0.383, 0.727]) {
      p.rod(titanium, at(z, h - 0.021), at(z, h + 0.021), 0.0235, 20);
      p.rod(warm, at(z + (nose ? 0.008 : -0.032), h), at(z + 0.032, h), 0.015, 16);
      p.rod(dark, at(z, h, 1.501), at(z, h, 1.506), 0.005, 6);
    }
    p.rod(warm, at(z, -0.079), at(z, -0.022), 0.029, 20);
    p.block(metal, [edge, level - 0.13, z], [0.078, 0.159, 0.161], 0.016);
    for (const y of [-0.09, -0.17]) {
      p.rod(dark, at(z, y, 1.558), at(z, y, 1.568), 0.015, 16);
      p.rod(metal, at(z, y, 1.567), at(z, y, 1.574), 0.011, 6);
    }
  }
}
function board(p: Tower) {
  p.block(stone, [0, level - 0.13, 5.754], [3, 0.24, 3.692], 0.012);
  p.block(dark, [0, level - 0.009, 5.754], [2.999, 0.002, 3.692]);
  p.block(mat, [0, level - 0.004, 5.75], [3, 0.008, 3.7], 0.0016);
  p.block(mat, [0, level - 0.129, 3.904], [3, 0.242, 0.008], 0.0012);
  p.block(titanium, [0, level - 0.253, 3.972], [2.943, 0.011, 0.088], 0.005);
  for (const side of [-1, 1]) {
    rail(p, side);
    p.block(metal, [side * 1.486, level - 0.238, 5.752], [0.033, 0.032, 3.64], 0.006);
    p.block(dark, [side * 1.464, level - 0.251, 5.752], [0.012, 0.004, 3.635]);
    p.block(metal, [side * 1.5, level - 0.021, 5.752], [0.004, 0.023, 3.646], 0.001);
    p.block(carbon, [side * 1.5, level - 0.133, 5.917], [0.01, 0.038, 3.334], 0.004);
  }
}
export function createTower(ctx: VehicleContext, diver?: T.Object3D) {
  const p = new Tower();
  pier(p);
  board(p);
  heightPlate(p);
  downlights(p);
  return p.assemble(ctx, diver);
}
