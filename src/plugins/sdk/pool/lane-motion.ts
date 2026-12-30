import * as T from 'three/webgpu';
import {
  group,
  knots,
  passingDepth,
  pitch,
  rimRadius,
  spanLength as length,
  start,
  x,
} from './lane-axis';
import { swimmerContacts } from './floating-gear';
import { waterLevel } from './surface';
import { swell } from './ripples';

const tension = (2.9 / length) ** 2;

const waves = swell.map(([angle, lambda, amplitude]) => {
  const k = (2 * Math.PI) / lambda;
  return {
    u: Math.cos(angle) * k,
    v: Math.sin(angle) * k,
    rate: Math.sqrt(9.81 * k),
    phase: angle * 5,
    amplitude: amplitude / (1 + (0.335 * k * Math.sin(angle)) ** 2),
  };
});

function displacement(t: number, z: number) {
  const u = x + 0.127 * Math.sin(0.79 * x + 1.44 * z + 0.23 * t);
  const v = z + 0.127 * Math.sin(1.05 * x - 0.34 * z - 0.32 * t);
  let dy = 0;
  for (const wave of waves)
    dy += wave.amplitude * Math.sin(u * wave.u + v * wave.v - wave.rate * t + wave.phase);
  return dy;
}

export function laneMotion(mesh: T.InstancedMesh, spans: T.Vector4[]) {
  const motion = new Float32Array(knots + 1);
  const velocity = new Float32Array(knots + 1);
  const lift = new Float32Array(knots + 1);
  const roll = new Float32Array(knots + 1);
  const pressure = new Float32Array(knots + 1);
  const contacts = swimmerContacts();
  const last = new T.Vector3(0, 8, 0);
  const rotation = new T.Matrix4();
  const axis = new T.Vector3();
  const tangent = new T.Vector3();
  const right = new T.Vector3();
  const up = new T.Vector3();
  let elapsed = 0;
  let side = 1;
  function push(point: T.Vector3, radius: number) {
    const clearance = radius + rimRadius + 0.011;
    const height = Math.max(0, Math.abs(point.y - waterLevel + 0.008) - 0.018);
    if (height >= clearance + 0.072) return;
    const wet = 1 - T.MathUtils.smoothstep(height, clearance, clearance + 0.072);
    const reach = Math.sqrt(Math.max(0, clearance * clearance - height * height));
    const overlap = wet * (reach - side * (point.x - x));
    if (overlap <= 0) return;
    const centre = (point.z - start) / length;
    const shift = Math.min(overlap, 0.625);
    for (let i = Math.max(1, Math.floor(centre) - 14); i < Math.min(knots, centre + 15); i++) {
      const dz = (i - centre) * length;
      const load = Math.min(shift * Math.exp(-0.72 * dz * dz), Math.min(i, knots - i) * 0.121);
      pressure[i] = Math.max(pressure[i]!, load);
    }
  }
  function deflect(dt: number, eye: T.Vector3, laneSide: number, avatar?: T.Group) {
    const h = eye.y - waterLevel;
    const dx = eye.x - x;
    const speed = last.distanceTo(eye) / dt;
    const cut = speed > 6;
    last.copy(eye);
    if (laneSide) side = laneSide;
    else if (Math.abs(dx) > 0.22 || cut) side = dx >= 0 ? 1 : -1;
    pressure.fill(0);
    if (laneSide && h > -passingDepth && Math.abs(dx) < 1.15) {
      const body = contacts(avatar);
      if (body) {
        for (const p of body) push(p.to, p.radius);
      } else push(eye, 0.178);
    }
    const depth =
      T.MathUtils.smoothstep(h, -0.92, -0.17) * (1 - T.MathUtils.smoothstep(h, 0.24, 0.51));
    const proximity = depth * Math.exp(-7.6 * dx * dx);
    const drive = -side * proximity * (0.069 + 0.024 * Math.min(1, cut ? 0 : speed));
    const n = Math.ceil(Math.min(dt, 0.1) * 120);
    const step = Math.min(dt, 0.1) / n;
    for (let frame = 0; frame < n; frame++) {
      for (let i = 1; i < knots; i++) {
        const delta = start + i * length - eye.z;
        const wake = drive * Math.exp(-1.67 * delta * delta);
        const target = -side * Math.max(Math.abs(wake), pressure[i]!);
        const curve = motion[i - 1]! + motion[i + 1]! - 2 * motion[i]!;
        const accel = tension * curve + 86 * (target - motion[i]!) - 8.8 * velocity[i]!;
        velocity[i] = velocity[i]! + step * accel;
      }
      for (let i = 1; i < knots; i++) {
        const prior = motion[i]!;
        const next = prior + step * velocity[i]!;
        const overlap = side * next + pressure[i]!;
        if (pressure[i]! > 0 && overlap > 0) {
          motion[i] = next - side * Math.min(overlap, step * 4.5);
          if (side * velocity[i]! > 0) velocity[i] = 0;
        } else motion[i] = next;
        roll[i] = roll[i]! + 6 * (motion[i]! - prior) - step * roll[i]! * 1.58;
      }
    }
  }
  function place() {
    for (let i = 1; i < knots; i++) {
      const z = start + i * length;
      const blend = T.MathUtils.smoothstep(Math.min(i, knots - i), 0, 2);
      const bob = displacement(elapsed, z);
      lift[i] =
        blend *
        T.MathUtils.clamp(bob - 0.009 * velocity[i]! - 0.028 * Math.abs(motion[i]!), -0.024, 0.024);
    }
    for (let i = 0; i < knots; i++) {
      spans[i]!.set(motion[i]!, lift[i]!, motion[i + 1]!, lift[i + 1]!);
      const dx = (motion[i + 1]! - motion[i]!) / group;
      const dy = (lift[i + 1]! - lift[i]!) / group;
      tangent.set(dx / pitch, dy / pitch, 1);
      axis.copy(tangent).normalize();
      for (let j = 0; j < group; j++) {
        const disc = i * group + j;
        const t = (j + 0.5) / group;
        const y = lift[i]! + (j + 0.5) * dy;
        const phi = disc * 2.39996 + y * 8 + roll[i]! * (1 - t) + roll[i + 1]! * t;
        right.set(Math.cos(phi), Math.sin(phi), 0);
        up.crossVectors(axis, right).normalize();
        right.crossVectors(up, axis);
        rotation.makeBasis(right, up, tangent);
        rotation.setPosition(
          x + motion[i]! + (j + 0.5) * dx,
          waterLevel + y,
          start + (disc + 0.5) * pitch,
        );
        mesh.setMatrixAt(disc, rotation);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  place();
  return (dt: number, localEye: T.Vector3, laneSide = 0, avatar?: T.Group) => {
    if (dt <= 0) return;
    elapsed += dt;
    deflect(dt, localEye, laneSide, avatar);
    place();
  };
}
