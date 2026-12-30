import { MathUtils, type PerspectiveCamera, type Vector3 } from 'three/webgpu';

export function lookPitch(current: number, requested: number) {
  const lift = MathUtils.smoothstep(requested, 0, 0.36);
  return current + Math.max(0, requested - current) * lift;
}

export function liftSight(
  camera: PerspectiveCamera,
  target: Vector3,
  requested: number,
  weight = 1,
) {
  if (requested <= 0 || weight <= 0) return;
  const eye = camera.position;
  const current = Math.atan2(target.y - eye.y, Math.hypot(target.x - eye.x, target.z - eye.z));
  camera.rotateX((lookPitch(current, requested) - current) * weight);
}
