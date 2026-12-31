import { MathUtils, Quaternion, Vector3 } from 'three/webgpu';
import type { Freediver } from './freedive-motion';

const { smoothstep, lerp } = MathUtils;
interface Trim {
  clock: number;
  rotation: Quaternion;
  up: Vector3;
  lean: number;
  face: number;
}
const trims = new WeakMap<Freediver, Trim>();
const lateral = new Vector3(-1, 0, 0);
const forward = new Vector3(0, 0, 1);
const desired = new Quaternion();
const bank = new Quaternion();

export function diveAttitude(s: Freediver) {
  let trim = trims.get(s);
  if (trim && trim.clock === s.clock) return trim;
  if (!trim) {
    trim = { clock: Infinity, rotation: new Quaternion(), up: new Vector3(), lean: 0, face: 0 };
    trims.set(s, trim);
  }
  const dt = s.clock - trim.clock;
  const dive = smoothstep(s.depth, 2.33, 5.51);
  const sink = smoothstep(s.descent, 0.05, 0.92);
  const crossing = smoothstep(s.radius, 2.42, 4.14) * (1 - smoothstep(s.radius, 4.7, 6.4));
  const glide = crossing * smoothstep(s.forwardSpeed, 0.09, 1.25) * smoothstep(s.depth, 3, 7);
  const lineRoom = smoothstep(s.radius, 0.87, 1.48);
  const level = lerp(0.05, lerp(0.19, 0.64, sink * smoothstep(s.depth, 0.66, 2.14)), lineRoom);
  const vertical = lerp(level, 2.815, dive * sink * Math.max(lineRoom, s.facingLine));
  const alongLine = lerp(vertical, 0.19 - 0.14 * s.nearGlass, smoothstep(s.radius, 1.72, 3.26));
  desired.setFromAxisAngle(lateral, lerp(alongLine, 1.39, glide));
  const plate = s.inspect;
  bank.setFromAxisAngle(forward, s.phase === 'return' ? 0 : -Math.PI);
  desired.slerp(bank, plate);
  if (dt > 0 && dt < 1.25) {
    const step = trim.rotation.angleTo(desired) * -Math.expm1(-7.5 * dt);
    trim.rotation.rotateTowards(desired, Math.min(step, 2.55 * dt));
  } else trim.rotation.copy(desired);
  trim.up.set(0, 1, 0).applyQuaternion(trim.rotation);
  trim.lean = Math.acos(MathUtils.clamp(trim.up.y, -1, 1)) * (1 - plate);
  trim.clock = s.clock;
  trim.face = plate;
  return trim;
}

export function diveBodyOffset(s: Freediver) {
  const trim = diveAttitude(s);
  return -1.055 * trim.up.y + 0.076 * Math.sin(trim.lean);
}
