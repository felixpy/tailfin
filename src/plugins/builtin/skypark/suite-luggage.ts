import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  BufferAttribute,
  type BufferGeometry,
  ExtrudeGeometry,
  MathUtils,
  PlaneGeometry,
  Shape,
} from 'three/webgpu';
import { brass, ebony, iron, Joinery, leather, type Stock, tint } from './suite-kit';
import type { ShipId } from './spec';

const x = 2.92,
  z = 2.209;
export function bagAngle(id: ShipId) {
  return id === 'sky-gate' ? -0.054 : id === 'corona' ? 0.073 : 0.039;
}
export function plate(id: ShipId) {
  const a = bagAngle(id);
  return [x - 0.286 * Math.cos(a), 1.082, z + 0.286 * Math.sin(a)] as const;
}

function stand(k: Joinery, id: ShipId) {
  const g = new PlaneGeometry(0.777, 1.517, 46, 62).rotateX(-Math.PI / 2);
  const p = g.getAttribute('position'),
    uv = g.getAttribute('uv');
  const thread = new Float32Array(p.count);
  const a = bagAngle(id);
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      v = p.getZ(i);
    const dx = Math.abs(u * Math.cos(a) - v * Math.sin(a)) - 0.234;
    const dz = Math.abs(v * Math.cos(a) + u * Math.sin(a)) - 0.385;
    const offset = Math.max(dx, dz);
    const seam = Math.min(0.3885 - Math.abs(u), 0.7585 - Math.abs(v));
    const shade =
      (0.37 + 0.63 * MathUtils.smoothstep(offset, -0.009, 0.046)) *
      (0.81 + 0.19 * MathUtils.smoothstep(offset, 0.02, 0.114));
    const planter =
      id === 'sky-gate'
        ? 0.42 + 0.58 * MathUtils.smoothstep(Math.hypot(u - 0.192, v + 0.571), 0.084, 0.149)
        : 1;
    thread[i] = shade * planter;
    p.setY(i, -0.006 * (1 - MathUtils.smoothstep(seam, 0, 0.012)));
    uv.setXY(i, u * 4.13, v * 4.13);
  }
  g.setAttribute('thread', new BufferAttribute(thread, 1));
  g.computeVertexNormals();
  k.add([id === 'nadir' ? 0x35444b : 0x76513a, 0.534, 0.011, 3, -5], g.translate(x, 0.866, z));
}

const strap: Stock = [0x4a271b, 0.463, 0.024, 3];
function band(k: Joinery, at: number) {
  const path: { x: number; y: number; dx: number; dy: number }[] = [];
  for (const sign of [-1, 1]) {
    const end = [];
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI) / 12;
      end.push({ x: 0.219 * sign, y: 1.159, dx: sign * Math.cos(a), dy: Math.sin(a) });
    }
    const leg = [0.898, 0.93, 1.042, 1.121].map((y) => ({ x: sign * 0.219, y, dx: sign, dy: 0 }));
    path.push(...(sign < 0 ? [...leg, ...end] : [...end.toReversed(), ...leg.toReversed()]));
  }
  const rows = [
    [-28, 40, 0.32],
    [-27, 46.5, 0.92],
    [-25, 48, 0.84],
    [-22, 48, 0.71],
    [-21, 48.5, 1.47],
    [-20, 48, 0.802],
    [0, 48, 1],
    [20, 48, 0.822],
    [21, 48.5, 1.47],
    [22, 48, 0.71],
    [25, 48, 0.96],
    [27, 46.5, 0.78],
    [28, 40, 0.32],
  ] as const;
  const g = new PlaneGeometry(1, 1, rows.length - 1, path.length - 1);
  const p = g.getAttribute('position'),
    uv = g.getAttribute('uv');
  const shade = new Float32Array(p.count);
  let v = 0;
  for (const [j, t] of path.entries()) {
    if (j) {
      const last = path[j - 1]!;
      v += Math.hypot(
        t.x - last.x + (t.dx - last.dx) * 0.048,
        t.y - last.y + (t.dy - last.dy) * 0.048,
      );
    }
    for (const [i, [w, r, value]] of rows.entries()) {
      const index = rows.length * j + i;
      p.setXYZ(index, x + t.x + t.dx * r * 0.001, t.y + t.dy * r * 0.001, at + w * 0.001);
      uv.setXY(index, w * 0.004, v * 4.2);
      shade[index] = value * (j === 0 || j === path.length - 1 ? 0.49 : 1);
    }
  }
  const indices = g.getIndex()!;
  for (let i = 0; i < indices.count; i += 3) {
    const a = indices.getX(i);
    indices.setX(i, indices.getX(i + 1));
    indices.setX(i + 1, a);
  }
  g.setAttribute('thread', new BufferAttribute(shade, 1));
  g.computeVertexNormals();
  k.add(strap, g);
}

function grip(k: Joinery) {
  const s = new Shape();
  s.moveTo(-0.107, 0.017);
  s.bezierCurveTo(-0.087, 0.032, -0.094, 0.084, 0, 0.084);
  s.bezierCurveTo(0.09, 0.084, 0.091, 0.031, 0.107, 0.017);
  s.lineTo(0.091, 0.012);
  s.bezierCurveTo(0.072, 0.023, 0.08, 0.058, 0, 0.058);
  s.bezierCurveTo(-0.076, 0.058, -0.074, 0.021, -0.091, 0.012);
  s.closePath();
  const piece = new ExtrudeGeometry(s, {
    depth: 0.019,
    bevelSize: 0.004,
    bevelThickness: 0.006,
    bevelSegments: 3,
    curveSegments: 10,
  });
  k.add(
    strap,
    piece
      .translate(0, 0, -0.0095)
      .rotateY(Math.PI / 2)
      .translate(x, 1.199, z),
  );
  for (const side of [-1, 1]) {
    const u = z + side * 0.105;
    k.block(brass, [x, 1.201, u], [0.051, 0.012, 0.041], 0.005);
    k.block(strap, [x, 1.212, u], [0.036, 0.021, 0.032], 0.007);
    k.pin(brass, [x - 0.022, 1.216, u], [x + 0.022, 1.216, u], 0.008, 16);
    k.pin(ebony, [x - 0.023, 1.216, u], [x - 0.021, 1.216, u], 0.0034, 10);
  }
}

export function luggage(room: Joinery, id: ShipId) {
  stand(room, id);
  const k = new (class extends Joinery {
    override add(m: Stock, g: BufferGeometry) {
      room.add(m, g.translate(-x, 0, -z).rotateY(bagAngle(id)).translate(x, 0, z));
    }
  })();
  const hide = tint(leather, id === 'corona' ? 0.823 : 0.603);
  k.add(hide, new RoundedBoxGeometry(0.518, 0.33, 0.821, 4, 0.04).translate(x, 1.034, z));
  k.add(
    strap,
    new RoundedBoxGeometry(0.523, 0.09, 0.826, 4, 0.042).scale(1, 0.172, 1).translate(x, 1.083, z),
  );
  k.block(brass, [2.647, 1.082, z], [0.024, 0.071, 0.151], 0.007);
  for (const side of [-1, 1])
    k.pin(iron, [2.637, 1.082, z + side * 0.068], [2.633, 1.082, z + side * 0.068], 0.0031, 8);
  for (const end of [-1, 1]) {
    for (const side of [-1, 1]) {
      const a = z + end * 0.355;
      const edge = x + side * 0.204;
      for (const y of [0.922, 1.146]) {
        k.add(brass, new RoundedBoxGeometry(0.116, 0.112, 0.117, 3, 0.043).translate(edge, y, a));
        k.pin(tint(brass, 0.59), [x + side * 0.261, y, a], [x + side * 0.263, y, a], 0.0035, 10);
      }
    }
  }
  grip(k);
  for (const side of [-1, 1]) {
    const a = z + side * 0.311;
    band(k, a);
    for (const sign of [-1, 1]) {
      for (const level of [0.934, 1.148])
        k.pin(
          brass,
          [2.656, level, a + sign * 0.018],
          [2.651, level, a + sign * 0.018],
          0.0031,
          10,
        );
    }
    k.block(brass, [2.627, 1.085, a], [0.011, 0.061, 0.058], 0.004);
    k.pin(ebony, [2.629, 1.085, a], [2.618, 1.085, a], 0.013, 20);
    k.pin(brass, [2.62, 1.085, a], [2.616, 1.085, a], 0.009, 20);
    k.block(iron, [2.614, 1.085, a], [0.004, 0.012, 0.002], 0.0007);
    k.block(iron, [2.643, 1.085, a], [0.038, 0.083, 0.071], 0.013);
  }
}
