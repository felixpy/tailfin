import {
  BufferGeometry,
  CatmullRomCurve3,
  ExtrudeGeometry,
  Float32BufferAttribute,
  MathUtils,
  Shape,
  Vector3,
} from 'three/webgpu';
import { fixture, nickel } from './capsule-model-skin';
import { webbing } from './capsule-model-touch';
import { dark, gun, orange, rubber, type Parts, type V } from './room-parts';

const axle = (side: number): V => [side * 0.202, -0.453, 0.334];
const radius = 0.01,
  thickness = 0.004;

function beltPath(side: number) {
  const [x, y, z] = axle(side);
  const r = radius + thickness / 2;
  const curve = new CatmullRomCurve3([
    new Vector3(side * 0.159, 0.012, 0.096),
    new Vector3(side * 0.193, -0.026, 0.172),
    new Vector3(side * 0.217, -0.146, 0.251),
    new Vector3(side * 0.218, -0.224, 0.273),
    new Vector3(side * 0.207, -0.368, 0.332),
    new Vector3(x, -0.415, z + r),
    new Vector3(x, y, z + r),
  ]);
  const path = curve.getSpacedPoints(23);
  const bend = path.length - 1;
  for (let i = 1; i <= 14; i++) {
    const a = (i * Math.PI) / 14;
    path.push(new Vector3(x, y - r * Math.sin(a), z + r * Math.cos(a)));
  }
  for (let i = 1; i <= 10; i++) {
    const point = path[bend - i]!.clone();
    point.z -= 2 * r - (2 * r - thickness - 0.0005) * MathUtils.smoothstep(point.y - y, 0, 0.084);
    path.push(point);
  }
  return path;
}

function shoulderStrap(side: number) {
  const path = beltPath(side);
  const rim = [
    [-20, 2],
    [20, 2],
    [22, 1],
    [22, -1],
    [20, -2],
    [-20, -2],
    [-22, -1],
    [-22, 1],
  ] as const;
  const positions: number[] = [],
    st: number[] = [],
    index: number[] = [];
  let travel = 0;
  for (const [i, at] of path.entries()) {
    const prev = path[i - 1] ?? at;
    const t = (path[i + 1] ?? at).clone().sub(prev).normalize();
    const width = new Vector3(1, 0, 0).addScaledVector(t, -t.x).normalize();
    const out = t.clone().cross(width);
    travel += prev.distanceTo(at);
    for (const [j, [x, h]] of rim.entries()) {
      const point = at
        .clone()
        .addScaledVector(width, x * 0.001)
        .addScaledVector(out, h * 0.001);
      positions.push(point.x, point.y, point.z);
      st.push(x * 0.001, travel);
      if (!i) continue;
      const a = (i - 1) * rim.length + j,
        b = (i - 1) * rim.length + ((j + 1) % rim.length);
      index.push(a, a + rim.length, b, b, a + rim.length, b + rim.length);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new Float32BufferAttribute(st, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function clevisLug(side: number) {
  const profile = new Shape();
  profile.absarc(0, 0, 0.012, 0, Math.PI, false);
  profile.lineTo(-0.016, -0.026);
  profile.lineTo(0.016, -0.026);
  profile.closePath();
  const lug = new ExtrudeGeometry(profile, {
    depth: 0.0054,
    curveSegments: 6,
    bevelSegments: 1,
    bevelThickness: 0.0018,
    bevelSize: 0.00135,
  });
  return lug.rotateY(Math.PI / 2).translate(side * 0.029 - 0.0027, 0, 0);
}

export function restraint(p: Parts, side: number) {
  p.add(webbing, shoulderStrap(side));
  const clasp = fixture(p, [side * 0.218, -0.224, 0.273], -0.25);
  clasp.box(gun, [0, 0, -0.003], [0.052, 0.084, 0.009], 0.004);
  clasp.box(nickel, [0, 0, 0.011], [0.056, 0.078, 0.022], 0.009);
  clasp.box(rubber, [0, 0, 0.022], [0.045, 0.046, 0.004], 0.0019);
  clasp.box(orange, [0, 0, 0.025], [0.038, 0.038, 0.007], 0.003);
  const shoe = fixture(p, axle(side));
  shoe.box([0x29343c, 0.69, 0.06], [0, -0.039, 0], [0.079, 0.017, 0.051], 0.008);
  shoe.box(dark, [0, -0.029, 0], [0.071, 0.008, 0.041], 0.0038);
  for (const sign of [-1, 1]) shoe.add(gun, clevisLug(sign));
  shoe.rod(nickel, [-0.035, 0, 0], [0.035, 0, 0], radius, 20);
  for (const sign of [-1, 1]) {
    shoe.rod(dark, [sign * 0.0348, 0, 0], [sign * 0.0356, 0, 0], 0.0066, 16);
    shoe.rod(gun, [sign * 0.0355, 0, 0], [sign * 0.0365, 0, 0], 0.0042, 6);
  }
}
