import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three/webgpu';
import { color, dot, float, fract, fwidth, mix, normalView, smoothstep, uv, vec3 } from 'three/tsl';
import type { DisposableBag } from '@engine/core/disposable';
import { surface } from '@/plugins/sdk/surface';
import type { Deployment } from './caps-motion';

export const panels = 40;
const steps = 8,
  rings = 24;
const width = panels * steps;
const stride = width + 1;
const tau = 2 * Math.PI;

function normals(points: Float32Array, target: Float32Array) {
  for (let row = 0; row <= rings; row++) {
    const above = row < rings ? stride * 3 : 0,
      below = row > 0 ? stride * 3 : 0;
    for (let col = 0; col <= width; col++) {
      const k = (row * stride + col) * 3;
      const right = col === width ? k - 3 * (width - 1) : k + 3;
      const left = col === 0 ? k + 3 * (width - 1) : k - 3;
      const ax = points[right]! - points[left]!;
      const ay = points[right + 1]! - points[left + 1]!;
      const az = points[right + 2]! - points[left + 2]!;
      const bx = points[k + above]! - points[k - below]!;
      const by = points[k + above + 1]! - points[k - below + 1]!;
      const bz = points[k + above + 2]! - points[k - below + 2]!;
      const x = ay * bz - az * by,
        y = az * bx - ax * bz,
        z = ax * by - ay * bx;
      const inv = 1 / Math.max(1e-9, Math.sqrt(x * x + y * y + z * z));
      target[k] = x * inv;
      target[k + 1] = y * inv;
      target[k + 2] = z * inv;
    }
  }
}

function ripstop(bag: DisposableBag) {
  const base = new MeshStandardMaterial({ name: 'CAPS nylon', side: DoubleSide, roughness: 0.88 });
  const around = uv().x;
  const radial = uv().y;
  const alternating = fract(around.div(8)).step(0.5);
  const dye = mix(color(0xf3ece0), color(0xf34515), alternating);
  const seam = fract(around.add(0.5)).sub(0.5).abs();
  const band = fract(radial.mul(6).add(0.5)).sub(0.5).abs();
  const aa = fwidth(around).max(0.0002);
  const side = smoothstep(aa.negate(), aa, seam.sub(0.019)).oneMinus();
  const across = smoothstep(0.009, 0.032, band).oneMinus();
  const hem = smoothstep(0.012, 0.019, radial.min(radial.oneMinus())).oneMinus();
  const tape = side.max(across.mul(0.49)).max(hem);
  const thread = smoothstep(0.001, 0.005, seam.sub(0.013).abs())
    .oneMinus()
    .mul(
      smoothstep(0.26, 0.37, fract(radial.mul(418))).mul(smoothstep(0.002, 0.024, aa).oneMinus()),
    );
  const cloth = dye.mul(float(1).sub(tape.mul(0.265))).add(thread.mul(0.14));
  const fabric = bag.track(
    surface(base, {
      skyFill: vec3(2.42, 2.11, 1.92),
      scatter(light) {
        return cloth
          .mul(dot(normalView, light).negate().clamp())
          .mul(float(0.176).sub(tape.mul(0.118)));
      },
    }),
  );
  base.dispose();
  fabric.colorNode = cloth;
  return fabric;
}

export function parachute(bag: DisposableBag) {
  const geometry = bag.track(new BufferGeometry());
  const count = stride * (rings + 1);
  const points = new Float32Array(count * 3),
    directions = new Float32Array(count * 3);
  const position = new BufferAttribute(points, 3).setUsage(DynamicDrawUsage);
  const normal = new BufferAttribute(directions, 3).setUsage(DynamicDrawUsage);
  const texcoords = new BufferAttribute(new Float32Array(count * 2), 2);
  const faces: number[] = [];
  const profile = Array.from({ length: stride }, (_, i) => {
    const a = (tau * (i % width)) / width;
    const billow = Math.sin((Math.PI * (i % steps)) / steps) ** 0.78;
    return { x: Math.sin(a), z: Math.cos(a), billow, phase: a * 5 };
  });
  for (let j = 0; j <= rings; j++) {
    for (let i = 0; i <= width; i++) {
      const a = j * stride + i,
        b = a + stride;
      texcoords.setXY(a, i / steps, j / rings);
      if (j < rings && i < width) faces.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  geometry.setIndex(faces);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('uv', texcoords);
  const mesh = new Mesh(geometry, ripstop(bag));
  mesh.name = 'CAPS canopy';
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const edge = Array.from({ length: panels }, () => new Vector3());
  const { sin, cos } = Math;
  const { lerp } = MathUtils;
  function shape(state: Deployment) {
    const { time: t, radius, depth, fullness, skirt, axis } = state;
    mesh.visible = depth > 0.01;
    mesh.quaternion.copy(axis);
    mesh.position.copy(skirt);
    const compressed = 1 - fullness;
    for (let j = 0; j <= rings; j++) {
      if (!mesh.visible && j > 0) break;
      const v = j / rings;
      const latitude = 1.506 * v;
      const h = sin(latitude) / sin(1.506);
      const belly = sin(Math.PI * v);
      const r =
        radius * (cos(latitude) + 0.045 * sin(Math.PI * 2 * v)) +
        compressed * belly * Math.min(1.06, depth * 0.21);
      const y = depth * lerp(v, h, fullness);
      for (let i = 0; i <= width; i++) {
        const { x, z, billow, phase } = profile[i]!;
        const flutter =
          0.009 * sin(phase + 2.75 * t - 5 * v) +
          compressed * 0.048 * sin(phase * 3 - 9 * t + 11 * v);
        const dr = r * (1 + flutter + billow * (0.023 + 0.048 * compressed));
        const dy =
          y +
          billow * r * (0.019 * h + 0.035 * (1 - v) ** 8) +
          r * 0.006 * (1 - v) * cos(phase * 2 - 3.52 * t);
        position.setXYZ(j * stride + i, x * dr, dy, z * dr);
        if (j === 0 && i < width && i % steps === 0)
          edge[i / steps]!.set(x * dr, dy, z * dr)
            .applyQuaternion(axis)
            .add(skirt);
      }
    }
    if (!mesh.visible) return;
    normals(points, directions);
    position.needsUpdate = normal.needsUpdate = true;
  }
  return { mesh, edge, shape };
}
