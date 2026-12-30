import { BufferAttribute, MathUtils, type Object3D } from 'three/webgpu';
import type { DisposableBag } from '@engine/core/disposable';
import type { FlightTelemetry } from '@/contracts';
import { isMesh } from '../../mesh';

const span = 32.375;
const fixed = 11.75;
const length = span - fixed;
const { clamp, smoothstep } = MathUtils;

export function wingFlex(body: Object3D, bag: DisposableBag) {
  const weights: number[][] = [];
  for (const piece of body.children) {
    if (!/^(WingBox|JetRoll|JetFlap)/.test(piece.name)) continue;
    const offset = piece.position.x;
    piece.traverse((mesh) => {
      if (!isMesh(mesh)) return;
      const { geometry } = mesh;
      const position = geometry.getAttribute('position'),
        normal = geometry.getAttribute('normal');
      if (!position || !normal) return;
      const bends = [-1, 1].map((side) => {
        const points = new BufferAttribute(new Float32Array(position.count * 3), 3);
        const normals = new BufferAttribute(new Float32Array(position.count * 3), 3);
        let moving = false;
        for (let i = 0; i < position.count; i++) {
          const x = position.getX(i) + offset;
          const u = clamp((x * side - fixed) / length, 0, 1);
          if (u === 0) continue;
          moving = true;
          const lift = u * u * (1.55 - 0.55 * u);
          const tangent = (u * (3.1 - 1.65 * u)) / length;
          points.setXYZ(i, -side * 0.237 * lift, lift, 0);
          const dx = 0.237 * normal.getX(i) - side * normal.getY(i);
          normals.setX(i, dx * tangent);
        }
        return { points, normals, moving };
      });
      if (!bends.some((b) => b.moving)) return;
      const shape = bag.track(geometry.clone());
      shape.morphTargetsRelative = true;
      shape.morphAttributes.position = bends.map((b) => b.points);
      shape.morphAttributes.normal = bends.map((b) => b.normals);
      shape.computeBoundingSphere();
      mesh.geometry = shape;
      mesh.updateMorphTargets();
      if (mesh.morphTargetInfluences) weights.push(mesh.morphTargetInfluences);
    });
  }
  const wings = [
    { side: -1, h: 0, v: 0 },
    { side: 1, h: 0, v: 0 },
  ];
  let first = true;
  return (f: FlightTelemetry, dt: number, elapsed: number) => {
    if (!first && !(dt > 0)) return;
    const pressure = smoothstep(f.iasKt, 42, 139);
    const gust =
      0.047 +
      0.105 * clamp(f.inCloud, 0, 1) +
      (f.weather === 'thunderstorm' || f.weather === 'imc-storm' ? 0.083 : 0);
    const lift = f.onGround ? 0 : clamp(f.gLoad, -0.35, 2.3) * pressure;
    const steady = clamp((lift - 1) * 1.21, -1.43, 1.28);
    const time = clamp(dt, 0, 0.1667);
    const steps = Math.max(1, Math.ceil(time * 120)),
      step = time / steps;
    for (const w of wings) {
      const t = elapsed + w.side * 0.118;
      const buffet =
        0.55 * Math.sin(4.23 * t) + 0.31 * Math.sin(7.234 * t + 0.81) + 0.29 * Math.sin(2.29 * t);
      const target = steady + pressure * gust * buffet;
      if (first) w.h = target;
      for (let i = 0; i < steps; i++) {
        w.v += ((target - w.h) * 66 - 4.93 * w.v) * step;
        w.h += w.v * step;
      }
    }
    first = false;
    for (const values of weights) {
      values[0] = clamp(wings[0]!.h, -1.62, 1.42);
      values[1] = clamp(wings[1]!.h, -1.62, 1.42);
    }
  };
}
