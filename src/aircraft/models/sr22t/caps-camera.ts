import { MathUtils, Quaternion, Vector3, type Group, type PerspectiveCamera } from 'three/webgpu';
import type { Deployment } from './caps-motion';

const { lerp, clamp, smoothstep } = MathUtils;
const envelope = [
  [-5.85, 0.15, 0],
  [5.85, 0.15, 0],
  [0, -1.2, -2],
  [0, 0, -3.21],
  [0, 1.75, 4.75],
  [-1.8, -1.2, 0],
  [1.8, -1.2, 0],
].map(([x, y, z]) => new Vector3(x, y, z));

export function capsCamera() {
  const offset = new Vector3(),
    target = new Vector3(),
    local = new Vector3();
  const inverse = new Quaternion();
  let yaw = 0,
    pitch = 0,
    zoom = 0,
    dx = 0,
    dy = 0,
    dz = 0;
  function frame(camera: PerspectiveCamera, world: Group, state: Deployment, dt: number) {
    const k = dt > 0 ? -Math.expm1(-19 * dt) : 1;
    yaw = lerp(yaw, dx, k);
    pitch = lerp(pitch, dy, k);
    zoom = lerp(zoom, dz, k);
    const t = state.time;
    const settle = smoothstep(t, 3.2, 9.3);
    const elevation = clamp(0.37 + pitch - 0.18 * settle, -1.44, 1.44);
    const angle = -1.998 - 0.286 * settle + yaw;
    target.set(0, 0.22, 0.57).lerp(state.crown, 0.46);
    offset.setFromSphericalCoords(1, Math.PI / 2 - elevation, angle);
    camera.up.set(0, 1, 0);
    camera.position.copy(offset).add(target);
    camera.lookAt(target);
    inverse.copy(camera.quaternion).invert();
    const fov = 40;
    const tan = Math.tan((Math.PI * fov) / 360);
    let distance = 14.2 + 13 * smoothstep(t, -0.52, 1.28) + 9.8 * smoothstep(t, 0.72, 2.5);
    function fit(point: Vector3) {
      const v = point.sub(target).applyQuaternion(inverse);
      distance = Math.max(
        distance,
        v.z + Math.abs(v.y) / (tan * 0.79),
        v.z + Math.abs(v.x) / (camera.aspect * tan * 0.84),
      );
    }
    for (const p of envelope) fit(local.copy(p).applyQuaternion(state.attitude));
    fit(local.copy(state.crown));
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      local
        .set(Math.cos(a), 0, Math.sin(a))
        .multiplyScalar(state.radius * 1.06)
        .applyQuaternion(state.axis)
        .add(state.skirt);
      fit(local);
      local
        .set(
          Math.cos(a) * state.radius * 0.82,
          state.depth * 0.71,
          Math.sin(a) * state.radius * 0.82,
        )
        .applyQuaternion(state.axis)
        .add(state.skirt);
      fit(local);
    }
    const reach = distance * Math.exp(zoom);
    camera.position
      .copy(target)
      .addScaledVector(offset, reach)
      .applyQuaternion(world.quaternion)
      .add(world.position);
    camera.quaternion.premultiply(world.quaternion);
    camera.focus = reach;
    camera.fov = fov;
    camera.near = 0.13;
    camera.far = 360000;
    camera.updateProjectionMatrix();
  }
  return {
    frame,
    reset() {
      yaw = pitch = zoom = dx = dy = dz = 0;
    },
    orbit(x: number, y: number) {
      dx -= x * 0.0055;
      dy = clamp(dy + y * 0.0048, -1.63, 1.24);
    },
    zoom(delta: number) {
      dz = clamp(dz + delta * 0.0011, -0.89, 0.81);
    },
  };
}
