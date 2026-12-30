import { Color } from 'three/webgpu';
import { type Yard, type V, pt, tau } from './ship-fabrication';

const gasket = 0x23292d;
const saddle = 0x687078;

function sweep(sheet: Yard['alloy'], color: number, path: [V, number, number][], outward: V) {
  const count = 10;
  for (let i = 0; i < path.length; i++) {
    const [origin, r, light] = path[i]!;
    const [before, r0] = path[Math.max(0, i - 1)]!;
    const [after, r1] = path[Math.min(path.length - 1, i + 1)]!;
    const tangent = after.clone().sub(before);
    const slope = (r0 - r1) / tangent.length();
    tangent.normalize();
    const x = pt(1, 0, 0).cross(tangent).normalize();
    const y = tangent.clone().cross(x);
    const tint = new Color(color).multiplyScalar(light);
    const paint = new Color();
    for (let j = 0; j <= count; j++) {
      const a = (tau * j) / count;
      const radial = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a));
      const p = origin.clone().addScaledVector(radial, r);
      const facing = radial.dot(outward);
      const exposure = 0.26 + 0.74 * Math.max(0, Math.min(1, 0.64 + facing * 0.81));
      paint.copy(tint).multiplyScalar(exposure);
      const normal = radial.addScaledVector(tangent, slope).normalize();
      const k = sheet.vertex(p, normal, paint, j / count, i / (path.length - 1));
      if (i && j) sheet.quad(k - count - 2, k - count - 1, k, k - 1);
    }
  }
}

export function conduits(y: Yard, side: number) {
  const normal = pt(-side, 0, 0);
  const at = (z: number, dy: number, x = 854) => pt(x * side, dy, z);
  for (let i = 0; i < 3; i++) {
    const h = -137 + 46 * i;
    const run: [V, number, number][] = [];
    for (const [z, x] of [
      [-13655, 895],
      [-13612, 863],
      [-13564, 854],
      [-12130, 854],
      [-11790, 854],
      [-9990, 854],
      [-9880, 861],
      [-9830, 902],
    ] as const) {
      run.push([at(z, h, x), 13, x === 854 ? 1 : 0.5]);
    }
    sweep(y.alloy, i === 0 ? 0x98704a : 0x8d9fa8, run, normal);
  }
  for (let j = 0; j < 8; j++) {
    const z = -13490 + j * 496;
    y.oxide.block(gasket, at(z, -91, 874), 34, 156, 49);
    y.alloy.block(saddle, at(z, -91, 836), 16, 146, 29);
    for (const d of [-1, 1]) y.alloy.block(0x968f80, at(z, -91 + d * 69, 855), 53, 12, 29);
  }
}
