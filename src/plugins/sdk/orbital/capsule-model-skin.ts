import * as T from 'three/webgpu';
import {
  Parts,
  type Paint,
  type V,
  bone,
  slate,
  zinc,
  gun,
  dark,
  rubber,
  shadow,
  orange,
} from './room-parts';

export const tau = 2 * Math.PI;
export const ceramic: Paint = [0xe5e3da, 0.57, 0.078];
export const char: Paint = [0x302c2a, 0.81, 0.09];
export const nickel: Paint = [0xb9aa92, 0.33, 0.65];

export function fixture(target: Parts, center: V, pitch = 0, yaw = 0, roll = 0) {
  const matrix = new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch, yaw, roll, 'YXZ'));
  matrix.setPosition(...center);
  return new (class extends Parts {
    override add(paint: Paint, g: T.BufferGeometry, wear?: Float32Array) {
      target.add(paint, g.applyMatrix4(matrix), wear);
    }
  })();
}

export function disk(
  p: Parts,
  coat: Paint,
  z: number,
  r: number,
  d: number,
  steps = 36,
  x = 0,
  y = 0,
) {
  p.rod(coat, [x, y, z], [x, y, z + d], r, steps);
}

export function collar(
  p: Parts,
  coat: Paint,
  z: number,
  r: number,
  size: number,
  x = 0,
  y = 0,
  steps = 56,
) {
  p.add(coat, new T.TorusGeometry(r, size, 8, steps).translate(x, y, z));
}

export function radial(a: number, y: number, r: number): V {
  return [r * Math.sin(a), y, -r * Math.cos(a)];
}
export function at(a: number, y: number, depth = 0): V {
  return radial(a, y, 1.74 - 0.4 * y + depth);
}

type Profile = ReadonlyArray<readonly [y: number, r: number]>;

export function turn(
  p: Parts,
  paint: Paint,
  profile: Profile,
  steps = 128,
  angle = 0,
  span = tau,
  offset?: V,
) {
  const geometry = new T.LatheGeometry(
    profile.map(([y, r]) => new T.Vector2(r, y)),
    steps,
    Math.PI - angle - span,
    span,
  );
  const uv = geometry.getAttribute('uv');
  const pos = geometry.getAttribute('position');
  if (profile.some(([, radius]) => radius === 0)) {
    for (let i = 0; i < pos.count; i++) uv.setXY(i, 1.3 * pos.getX(i), 1.3 * pos.getZ(i));
    const indices: number[] = [];
    for (let step = 0; step < steps; step++)
      for (let i = 1; i < profile.length; i++) {
        const a = step * profile.length + i - 1,
          b = a + profile.length;
        if (profile[i - 1]![1]) indices.push(a, b, a + 1);
        if (profile[i]![1]) indices.push(b + 1, a + 1, b);
      }
    geometry.setIndex(indices);
  } else {
    const arc = (1.3 * span * Math.max(...profile.map(([, r]) => r))) / steps;
    let length = 0;
    for (let i = 0; i < profile.length; i++) {
      const [y, r] = profile[i]!;
      if (i) length += 1.3 * Math.hypot(y - profile[i - 1]![0], r - profile[i - 1]![1]);
      for (let j = 0; j <= steps; j++) uv.setXY(j * profile.length + i, j * arc, length);
    }
  }
  if (offset) geometry.translate(...offset);
  p.add(paint, geometry);
}

export function web(a: V[], b: V[], reverse = false) {
  const geo = new T.BufferGeometry();
  const positions: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  const prev = new T.Vector3(...a[0]!);
  let s = 0;
  for (let i = 0; i <= a.length; i++) {
    const k0 = i % a.length;
    const v = new T.Vector3(...a[k0]!);
    s += prev.distanceTo(v);
    prev.copy(v);
    positions.push(...a[k0]!, ...b[k0]!);
    uv.push(1.3 * s, 0, 1.3 * s, 1.3 * v.distanceTo(new T.Vector3(...b[k0]!)));
    if (i === a.length) break;
    const j = i * 2,
      k = j + 2;
    if (reverse) index.push(j, k + 1, k, j, j + 1, k + 1);
    else index.push(j, k, k + 1, j, k + 1, j + 1);
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const normals = geo.getAttribute('normal');
  for (const i of [0, 1]) {
    const last = 2 * a.length + i;
    const n = new T.Vector3()
      .fromBufferAttribute(normals, i)
      .add(new T.Vector3().fromBufferAttribute(normals, last))
      .normalize();
    normals.setXYZ(i, n.x, n.y, n.z);
    normals.setXYZ(last, n.x, n.y, n.z);
  }
  return geo;
}

export function rounded(
  w: number,
  h: number,
  r: number,
  project: (x: number, y: number) => V,
  divisions = 32,
) {
  const path: V[] = [];
  for (let side = 0; side < 4; side++) {
    const start = (side * Math.PI) / 2;
    const sx = side === 0 || side === 3 ? 1 : -1,
      sy = side < 2 ? 1 : -1;
    const x = sx * (w - r),
      y = sy * (h - r);
    for (let j = 0; j <= 8; j++) {
      const a = start + (j * Math.PI) / 16;
      path.push(project(x + r * Math.cos(a), y + r * Math.sin(a)));
    }
    if (side % 2 === 0)
      for (let j = 1; j < divisions; j++) path.push(project((1 - (2 * j) / divisions) * x, sy * h));
    else for (let j = 1; j < 5; j++) path.push(project(sx * w, (1 - (2 * j) / 5) * y));
  }
  return path;
}

interface Port {
  axis: number;
  half: number;
  width: number;
  height: number;
}

const mid = 0.16,
  half = 0.64;
const frameAngle = 0.6;
const lateral = 0.98;
const ports: Port[] = [
  { axis: 0, half: frameAngle, width: 0.808, height: 0.412 },
  ...[-1, 1].map((s) => ({
    axis: s * lateral,
    half: lateral - frameAngle,
    width: 0.388,
    height: 0.327,
  })),
];

function port(
  p: Parts,
  lining: Parts,
  glazing: Parts,
  { axis, half: sector, width, height }: Port,
) {
  const arc = (w: number, h: number, r: number, d: number) =>
    rounded(w, h, r, (x, y) => at(axis + x / 1.68, mid + y, d));
  let previous = arc(sector * 1.68, half, 0.00001, 0);
  const step = (target: Parts, coat: Paint, w: number, h: number, r: number, d: number) => {
    const next = arc(w, h, r, d);
    target.add(coat, web(previous, next, true));
    previous = next;
  };
  const lip = (coat: Paint, offset: number, d: number, target = p) =>
    step(target, coat, width + offset, height + offset, 0.154 + offset, d);
  lip(ceramic, 0.147, 0);
  lip(rubber, 0.134, -0.008);
  lip(gun, 0.125, 0.014);
  lip(nickel, 0.113, 0.024);
  lip(slate, 0.099, 0.029);
  lip(dark, 0.082, 0.031);
  lip(gun, 0.034, 0.03);
  lip(zinc, 0.025, 0.023);
  lip(rubber, 0.016, 0.008);
  lip(shadow, 0, -0.017);
  lip(rubber, 0, -0.052);
  const border = previous;
  const line = arc(width, 0.00001, 0.000005, -0.052);
  glazing.add([0x102435, 0.138, 0.32], web(border, line, true));
  lip(zinc, 0.004, -0.056);
  lip(shadow, 0.006, -0.071);
  lip(gun, 0.016, -0.105);
  lip(zinc, 0.026, -0.111);
  lip(rubber, 0.029, -0.117);
  lip(dark, 0.031, -0.136);
  lip(gun, 0.048, -0.145);
  lip(zinc, 0.054, -0.149);
  lip(slate, 0.079, -0.15);
  lip(shadow, 0.086, -0.142);
  lip(rubber, 0.094, -0.152);
  lip(bone, 0.115, -0.167);
  lip(ceramic, 0.131, -0.168);
  lip(bone, 0.142, -0.155);
  step(lining, slate, sector * 1.68, half, 0.00001, -0.155);

  const rivet = (x: number, y: number) => {
    const pos = (depth: number) => at(axis + x / 1.68, mid + y, depth);
    p.rod(shadow, pos(0.026), pos(0.032), 0.01, 12);
    p.rod(nickel, pos(0.032), pos(0.036), 0.006, 6);
    lining.rod(shadow, pos(-0.147), pos(-0.152), 0.009, 12);
    lining.rod(zinc, pos(-0.152), pos(-0.155), 0.005, 6);
  };
  for (const side of [-1, 1]) {
    const count = axis === 0 ? 12 : 5;
    for (let i = 0; i < count; i++)
      rivet(((i / (count - 1)) * 2 - 1) * (width - 0.129), side * (height + 0.066));
    for (let i = 0; i < 5; i++) rivet(side * (width + 0.066), (i / 2 - 1) * (height - 0.136));
  }
}

export function shell(outer: Parts, lining: Parts, glass: Parts) {
  for (const spec of ports) port(outer, lining, glass, spec);
  const edge = lateral * 2 - frameAngle;
  turn(
    outer,
    ceramic,
    [
      [-0.48, 1.932],
      [0.8, 1.42],
    ],
    100,
    edge,
    tau - 2 * edge,
  );
  turn(
    lining,
    bone,
    [
      [0.8, 1.265],
      [-0.48, 1.777],
    ],
    100,
    edge,
    tau - 2 * edge,
  );
  turn(outer, ceramic, [
    [-1.14, 2.196],
    [-0.48, 1.932],
  ]);
  turn(outer, ceramic, [
    [0.8, 1.42],
    [1.24, 1.244],
    [1.34, 1.184],
    [1.46, 1.056],
    [1.483, 1.001],
  ]);
  turn(lining, bone, [
    [1.25, 0.955],
    [1.115, 1.139],
    [0.8, 1.265],
  ]);
  turn(lining, slate, [
    [-0.48, 1.777],
    [-1.025, 1.995],
    [-1.134, 1.885],
    [-1.163, 0],
  ]);
  turn(lining, dark, [
    [1.25, 0],
    [1.25, 0.955],
  ]);
  turn(outer, orange, [
    [-1.102, 2.184],
    [-1.046, 2.162],
  ]);
  turn(outer, gun, [
    [-1.045, 2.161],
    [-1.03, 2.155],
  ]);
  for (const y of [-0.482, 0.8, 1.225]) {
    const r = 1.74 - 0.4 * y;
    turn(outer, slate, [
      [y - 0.006, r + 0.004],
      [y + 0.006, r],
    ]);
    turn(lining, gun, [
      [y + 0.021, r - 0.162],
      [y + 0.012, r - 0.181],
      [y - 0.012, r - 0.171],
      [y - 0.021, r - 0.146],
    ]);
  }
}
