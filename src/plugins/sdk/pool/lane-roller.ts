import * as T from 'three/webgpu';
import { count, pitch } from './lane-axis';

export function rollerGeometry() {
  const positions: number[] = [],
    normals: number[] = [],
    finish: number[] = [],
    index: number[] = [];
  const steps = 12;
  const step = (2 * Math.PI) / steps;
  const section = [
    [0.002, -0.0195, -0.98, 0.33],
    [0.033, -0.0118, -0.73, 0.66],
    [0.035, -0.0027, -0.38, 0.68],
    [0.05, -0.0021, -0.76, 1],
    [0.05, 0.0021, 0.76, 1],
    [0.035, 0.0027, 0.38, 0.68],
    [0.033, 0.0118, 0.73, 0.66],
    [0.002, 0.0195, 0.98, 0.33],
  ] as const;
  for (const [r, z, nz, light] of section) {
    for (let i = 0; i < steps; i++) {
      const a = step * i,
        u = Math.cos(a),
        v = Math.sin(a);
      const radial = Math.sqrt(1 - nz * nz);
      positions.push(r * u, r * v, z);
      normals.push(radial * u, radial * v, nz);
      finish.push(light, 0.389);
      const n = positions.length / 3 - 1,
        m = i === steps - 1 ? n - steps + 1 : n + 1;
      if (n >= steps) index.push(n - steps, m - steps, n, m - steps, m, n);
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = 2 * step * i;
    const u = Math.cos(a),
      v = Math.sin(a);
    const at = (r: number, d: number, z: number) => new T.Vector3(r * u - d * v, r * v + d * u, z);
    const a0 = at(0.032, -0.0022, -0.011);
    const a1 = at(0.032, -0.0022, 0.011);
    const b0 = at(0.032, 0.0022, -0.011);
    const b1 = at(0.032, 0.0022, 0.011);
    const c0 = at(0.0468, 0.00032, -0.014);
    const c1 = at(0.0468, 0.00032, 0.014);
    const panel = (points: T.Vector3[]) => {
      const normal = new T.Vector3()
        .subVectors(points[1]!, points[0]!)
        .cross(new T.Vector3().subVectors(points[2]!, points[0]!))
        .normalize();
      const base = positions.length / 3;
      for (const p of points) {
        positions.push(p.x, p.y, p.z);
        normals.push(normal.x, normal.y, normal.z);
        finish.push(p === c0 || p === c1 ? 1 : 0.69, 0.358);
      }
      index.push(base, base + 1, base + 2);
      if (points.length === 4) index.push(base, base + 2, base + 3);
    };
    panel([a0, c0, c1, a1]);
    panel([c0, b0, b1, c1]);
    panel([a0, b0, c0]);
    panel([a1, c1, b1]);
  }
  for (let i = 0; i < 6; i++) {
    const u = Math.cos(2 * i * step),
      v = Math.sin(2 * i * step);
    const prev = positions.length / 3;
    for (const s of [-1, 1]) {
      positions.push(u * 0.002, v * 0.002, s * pitch * 0.5);
      normals.push(u, v, 0);
      finish.push(0.35, -0.31);
    }
    const next = i === 5 ? prev - 10 : prev + 2;
    index.push(prev, next, prev + 1, next, next + 1, prev + 1);
  }
  const colours = new Float32Array(3 * count);
  const resin = new T.Color();
  for (let i = 0; i < count; i++) {
    const edge = Math.min(i, count - 1 - i);
    const band = Math.floor((edge - 9) / 25);
    const tint = edge < 9 ? 0xd75a40 : band % 2 ? 0x304973 : 0xf3ecd7;
    resin
      .setHex(tint)
      .multiplyScalar(0.965 + 0.032 * Math.sin(i * 351.24))
      .toArray(colours, i * 3);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('finish', new T.Float32BufferAttribute(finish, 2));
  geometry.setAttribute('resin', new T.InstancedBufferAttribute(colours, 3));
  geometry.setIndex(index);
  return geometry;
}
