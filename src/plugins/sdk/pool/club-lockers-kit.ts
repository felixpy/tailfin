import * as T from 'three/webgpu';
import { type Parts, type Point } from './furniture-parts';

const steel = 0xcabab0;
const rubber = 0x172928;
const brass = 0xd5b27c;

function bend(
  b: Parts,
  finish: 'metal' | 'ceramic',
  color: number,
  r: number,
  points: Point[],
  steps = 15,
) {
  const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  b.add(finish, color, new T.TubeGeometry(path, steps, r, 8), [0, 0, 0]);
}

function goggles(b: Parts, z: number) {
  const x = 6.947,
    y = 1.971;
  const ivory = 0xd6d7bc;
  for (const s of [-1, 1]) {
    const rim = z + 0.037 * s;
    const cant = s * 0.12;
    const gasket = (r: number) =>
      new T.TorusGeometry(0.027, r, 7, 24).scale(1, 0.714, 1).rotateY(-Math.PI / 2);
    b.add('ceramic', rubber, gasket(0.0078), [x + 0.007, y, rim], cant);
    b.add('ceramic', ivory, gasket(0.0044), [x - 0.002, y, rim], cant);
    b.add(
      'metal',
      0x3992af,
      new T.SphereGeometry(1, 22, 12).scale(0.009, 0.018, 0.026),
      [x - 0.004, y, rim],
      cant,
    );
    b.box(
      'ceramic',
      rubber,
      [x + 0.006, y + 0.005, z + s * 0.072],
      [0.015, 0.018, 0.016],
      0.003,
      cant,
    );
    b.box(
      'metal',
      steel,
      [x - 0.003, y + 0.006, z + s * 0.072],
      [0.004, 0.013, 0.007],
      0.001,
      cant,
    );
    bend(b, 'ceramic', ivory, 0.004, [
      [x + 0.009, y + 0.007, z + s * 0.074],
      [x + 0.015, y + 0.049, z + s * 0.071],
      [x + 0.002, y + 0.142, z + s * 0.042],
      [x - 0.003, y + 0.219, z + s * 0.013],
      [x - 0.002, y + 0.227, z + s * 0.007],
      [x - 0.002, y + 0.227, z],
    ]);
    b.box(
      'ceramic',
      rubber,
      [x + 0.013, y + 0.069, z + s * 0.066],
      [0.012, 0.018, 0.013],
      0.003,
      -s * 0.31,
    );
  }
  bend(
    b,
    'ceramic',
    rubber,
    0.0039,
    [
      [x, y + 0.003, z - 0.011],
      [x - 0.004, y + 0.01, z],
      [x, y + 0.003, z + 0.011],
    ],
    6,
  );
}

function rail(b: Parts, z: number) {
  const x = 6.947;
  for (const side of [-1, 1]) {
    const pos = z + 0.063 + side * 0.15;
    b.box('metal', 0x94784e, [7.006, 2.223, pos], [0.016, 0.059, 0.034], 0.004);
    b.box('metal', brass, [6.972, 2.223, pos], [0.054, 0.023, 0.017], 0.004);
  }
  b.add('metal', brass, new T.CylinderGeometry(0.009, 0.009, 0.328, 16).rotateX(Math.PI / 2), [
    x,
    2.223,
    z + 0.063,
  ]);
  for (const dt of [-0.033, 0.129]) {
    const top = z + dt;
    bend(
      b,
      'metal',
      steel,
      0.004,
      [
        [6.936, 2.219, top],
        [6.942, 2.234, top],
        [6.957, 2.233, top],
        [6.962, 2.216, top],
        [6.954, 2.192, top],
        [6.942, 2.19, top],
        [6.93, 2.197, top],
        [6.927, 2.209, top],
      ],
      23,
    );
    b.add('metal', brass, new T.SphereGeometry(0.006, 10, 8), [6.927, 2.209, top]);
  }
  goggles(b, z + 0.129);
}

function flask(b: Parts, z: number, base: number, tint: number) {
  const x = 6.964;
  const p: Point = [x, base, z];
  b.contact([x, base, z], 0.132, 0.142, 0.67);
  b.turned('ceramic', tint, p, [
    [0.031, 0],
    [0.036, 0.001],
    [0.039, 0.006],
    [0.039, 0.175],
    [0.038, 0.184],
    [0.036, 0.189],
    [0.025, 0.2],
    [0.024, 0.206],
    [0.024, 0.217],
  ]);
  b.turned('metal', steel, p, [
    [0.039, 0.008],
    [0.0394, 0.009],
    [0.0394, 0.02],
    [0.039, 0.021],
  ]);
  b.turned('metal', steel, p, [
    [0.024, 0.206],
    [0.026, 0.208],
    [0.026, 0.215],
    [0.024, 0.216],
  ]);
  b.turned('ceramic', rubber, p, [
    [0.026, 0.215],
    [0.028, 0.217],
    [0.028, 0.237],
    [0.026, 0.24],
    [0, 0.24],
  ]);
  for (let i = 0; i < 24; i++) {
    const a = (Math.PI * i) / 12;
    b.add('ceramic', 0x284643, new T.CylinderGeometry(0.00135, 0.00135, 0.017, 6), [
      x + Math.sin(a) * 0.0278,
      base + 0.227,
      z + Math.cos(a) * 0.0278,
    ]);
  }
  bend(b, 'metal', steel, 0.0035, [
    [x, base + 0.231, z - 0.021],
    [x, base + 0.25, z - 0.021],
    [x, base + 0.266, z - 0.014],
    [x, base + 0.266, z + 0.014],
    [x, base + 0.25, z + 0.021],
    [x, base + 0.231, z + 0.021],
  ]);
}

export function kit(b: Parts, center: number, tint: number) {
  rail(b, center);
  const base = 1.495;
  b.box('ceramic', rubber, [6.846, base - 0.003, center], [0.332, 0.006, 0.54], 0.002);
  flask(b, center + 0.166, base, tint);
  const tube: Point = [6.956, base, center + 0.048];
  b.contact(tube, 0.094, 0.121, 0.51);
  b.turned('ceramic', rubber, tube, [
    [0.021, 0],
    [0.023, 0.002],
    [0.023, 0.02],
    [0.021, 0.023],
  ]);
  const body = new T.CylinderGeometry(0.033, 0.022, 0.122, 20, 7);
  const p = body.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) + 0.061) / 0.122;
    p.setX(i, p.getX(i) * (1 - 0.94 * t ** 3));
    p.setZ(i, p.getZ(i) * (1 + 0.17 * t));
  }
  body.computeVertexNormals();
  b.add('ceramic', 0xf3e5bf, body, [tube[0], base + 0.083, tube[2]]);
  b.box('ceramic', 0xc8aa7c, [tube[0], base + 0.145, tube[2]], [0.005, 0.005, 0.078], 0.002);
  b.turned('ceramic', 0xd19654, tube, [
    [0.022, 0.023],
    [0.023, 0.027],
    [0.024, 0.034],
    [0.023, 0.035],
  ]);
  b.box('teak', 0x6c4230, [6.968, 1.822, center + 0.055], [0.092, 0.018, 0.414], 0.004);
  b.box('metal', 0xbd9761, [6.924, 1.832, center + 0.055], [0.006, 0.022, 0.414], 0.002);
  for (const z of [center - 0.101, center + 0.211]) {
    b.box('metal', 0xa78257, [7.011, 1.79, z], [0.006, 0.046, 0.018]);
    b.box('metal', 0xb59366, [6.974, 1.81, z], [0.074, 0.006, 0.018]);
  }
  for (const [y, z, w, h] of [
    [1.804, center + 0.055, 0.45, 0.12],
    [1.615, center + 0.177, 0.167, 0.317],
    [1.978, center + 0.135, 0.247, 0.112],
  ] as const) {
    b.add('shade', 0x888888, new T.PlaneGeometry(w, h).rotateY(-Math.PI / 2), [7.013, y, z]);
  }
}
