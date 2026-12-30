import * as T from 'three/webgpu';
import { bevel } from './club-lockers-stock';
import type { Parts, Point } from './furniture-parts';

const brass = 0xe2be83;
const enamel = 0x132927;
const hide = 0x21554d;

function numeral(d: number) {
  const p = new T.Path();
  switch (d) {
    case 0:
      p.moveTo(3, 10);
      p.bezierCurveTo(5.5, 10, 6, 7.9, 6, 5);
      p.bezierCurveTo(6, 2.1, 5.5, 0, 3, 0);
      p.bezierCurveTo(0.5, 0, 0, 2.1, 0, 5);
      p.bezierCurveTo(0, 7.9, 0.5, 10, 3, 10);
      break;
    case 1:
      p.moveTo(0.6, 7.8);
      p.lineTo(3.55, 10);
      p.lineTo(3.55, 0);
      break;
    case 2:
      p.moveTo(0, 7);
      p.bezierCurveTo(0.2, 11.4, 6, 10.6, 6, 7.46);
      p.bezierCurveTo(6, 5.5, 3.9, 4, 0, 0.2);
      p.lineTo(6.45, 0.2);
      break;
    case 3:
      p.moveTo(0, 9.9);
      p.lineTo(5.5, 9.9);
      p.lineTo(2.2, 5.83);
      p.bezierCurveTo(7.8, 6.76, 7, -0.2, 3, 0);
      p.quadraticCurveTo(0.83, 0, -0.1, 1.68);
      break;
    case 4:
      p.moveTo(4.6, 0);
      p.lineTo(4.6, 10);
      p.lineTo(-0.4, 3.24);
      p.lineTo(6.4, 3.24);
      break;
    case 5:
      p.moveTo(5.9, 9.9);
      p.lineTo(0.8, 9.9);
      p.lineTo(0.44, 5.43);
      p.bezierCurveTo(6.6, 8.5, 8.1, 0.13, 3.19, 0);
      p.quadraticCurveTo(0.9, -0.1, -0.24, 1.64);
      break;
    case 6:
    case 9:
      p.moveTo(5.64, 8.8);
      p.bezierCurveTo(2, 12, 0.18, 8.11, 0.1, 4.74);
      p.bezierCurveTo(-0.58, -1.74, 6, -1.06, 6, 3.2);
      p.bezierCurveTo(6, 7, 0.24, 6.86, 0.19, 3.44);
      break;
    case 7:
      p.moveTo(-0.2, 9.9);
      p.lineTo(6.12, 9.9);
      p.lineTo(1.51, 0);
      break;
    case 8:
      p.moveTo(3, 5.27);
      p.bezierCurveTo(8.6, 6.7, 5.88, 10, 3, 10);
      p.bezierCurveTo(0.12, 10, -2.6, 6.7, 3, 5.27);
      p.bezierCurveTo(9, 3.9, 5.71, 0, 3, 0);
      p.bezierCurveTo(0.29, 0, -3, 3.9, 3, 5.27);
      break;
  }
  const line = p.getPoints(6);
  const pos: number[] = [],
    index: number[] = [];
  for (let i = 0; i < line.length; i++) {
    const a = line[Math.max(i - 1, 0)]!,
      q = line[i]!,
      b = line[Math.min(i + 1, line.length - 1)]!;
    const u = q.clone().sub(a).normalize(),
      v = b.clone().sub(q).normalize();
    const n = u.clone().add(v).normalize();
    const scale = 0.52 / Math.max(0.45, n.dot(i === 0 ? v : u));
    for (const side of [scale, -scale]) {
      const k = d === 9 ? -0.0056 : 0.0056;
      pos.push(0, (q.y + n.x * side - 5) * k, (q.x - n.y * side - 3) * k);
    }
    const j = 2 * i;
    if (i) index.push(j - 2, j - 1, j, j, j - 1, j + 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(line.length * 4), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

type Add = (
  finish: Parameters<Parts['add']>[0],
  color: number,
  g: T.BufferGeometry,
  point: Point,
) => void;

function leather(distance: number, thickness: number, width: number) {
  const g = new T.BoxGeometry(thickness, 0.184, width, 1, 15, 1);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const a = T.MathUtils.smoothstep(Math.abs(y), 0.032, 0.079);
    p.setX(i, p.getX(i) - distance - 0.039 * (1 - a));
    p.setZ(i, p.getZ(i) * (1 - (0.085 * Math.abs(y)) / 0.092));
  }
  g.computeVertexNormals();
  return g;
}

export function fittings(add: Add, number: number) {
  const boss = (r: number, d: number) => new T.CylinderGeometry(r, r, d, 10).rotateZ(Math.PI / 2);
  const z = 0.14;
  add('shade', 0x959595, new T.PlaneGeometry(0.159, 0.389).rotateY(-Math.PI / 2), [
    -0.001,
    1.693,
    z,
  ]);
  add('shade', 0xa8a8a8, new T.PlaneGeometry(0.253, 0.199).rotateY(-Math.PI / 2), [
    -0.001,
    2.056,
    z,
  ]);
  add('teak', 0x503828, bevel(0.009, 0.129, 0.191, 0.004), [0.002, 2.063, z]);
  add('ceramic', enamel, bevel(0.009, 0.118, 0.18, 0.004), [-0.004, 2.063, z]);
  add('metal', brass, bevel(0.005, 0.094, 0.157, 0.0024), [-0.01, 2.063, z]);
  for (const s of [-1, 1]) {
    add('ceramic', 0x231c15, numeral(s === -1 ? Math.floor(number / 10) : number % 10), [
      -0.0133,
      2.063,
      z + s * 0.0248,
    ]);
    add('metal', 0x8b6c45, boss(0.0042, 0.0018), [-0.0133, 2.063, z + s * 0.066]);
  }
  add('teak', 0x563f2d, bevel(0.006, 0.228, 0.07, 0.003), [-0.002, 1.705, z]);
  add('metal', 0xb2905f, bevel(0.006, 0.218, 0.061, 0.003), [-0.008, 1.705, z]);
  add('ceramic', enamel, bevel(0.004, 0.209, 0.054, 0.002), [-0.013, 1.705, z]);
  add('teak', 0x9a6948, leather(0.018, 0.005, 0.039), [0, 1.705, z]);
  add('teak', hide, leather(0.021, 0.002, 0.035), [0, 1.705, z]);
  add('metal', brass, boss(0.0105, 0.005), [-0.023, 1.624, z]);
  add('metal', 0x7a5236, boss(0.0048, 0.0013), [-0.0258, 1.624, z]);
  add('metal', brass, boss(0.017, 0.009), [-0.025, 1.786, z]);
  add('ceramic', enamel, boss(0.011, 0.002), [-0.03, 1.786, z]);
  add('metal', 0xcfab76, boss(0.0097, 0.002), [-0.031, 1.786, z]);
  add('ceramic', 0x1f1914, new T.BoxGeometry(0.001, 0.011, 0.0025), [-0.0324, 1.786, z]);
}
