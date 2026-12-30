import { MathUtils, Vector3, type PerspectiveCamera } from 'three/webgpu';
import { cabinShots } from './elevator-shots';
import { observationPort } from './elevator-model-trim';

export const exteriorId = 5;
export const approachStart = 35.4;
export const windowArrival = 39;
export const riderClearAt = windowArrival - 0.47;
const { clamp, lerp, smootherstep } = MathUtils;

export function elevatorChase() {
  const target = new Vector3();
  let yaw = 0,
    elevation = 0,
    radius = 0;
  return {
    reset() {
      yaw = -0.47;
      elevation = 0.34;
      radius = 13.8;
    },
    orbit(dx: number, dy: number) {
      yaw = Math.atan2(Math.sin(yaw - dx * 0.004), Math.cos(yaw - dx * 0.004));
      elevation = clamp(elevation + dy * 0.003, -1.07, 1.07);
    },
    zoom(delta: number) {
      radius = clamp(radius * Math.exp(delta * 0.0011), 8.2, 32);
    },
    frame(camera: PerspectiveCamera, time: number, rider?: Vector3) {
      const window = cabinShots[0];
      const align = smootherstep(time, approachStart, approachStart + 1.72);
      const push = smootherstep(time, approachStart + 0.72, windowArrival);
      const angle = yaw * (1 - align);
      const tilt = elevation * (1 - align);
      const d = lerp(radius, 11, align);
      const flat = Math.cos(tilt) * d;
      const height = lerp(1.42, window.y, align);
      const z = lerp(0, observationPort.z, align);
      camera.position.set(
        lerp(-Math.cos(angle) * flat, window.x, push),
        height + Math.sin(tilt) * d,
        z + Math.sin(angle) * flat,
      );
      target.set(lerp(0, window.x + 5, push), height + 5 * Math.tan(window.pitch) * push, z);
      if (rider && time > approachStart) {
        const clearance = window.z - rider.z;
        const gap = (clearance >= 0 ? 1 : -1) * Math.max(0, 0.785 - Math.abs(clearance));
        const arc =
          smootherstep(time, approachStart + 0.75, windowArrival - 1.25) *
          (1 - smootherstep(time, windowArrival - 0.63, windowArrival));
        const overtake =
          smootherstep(time, windowArrival - 1.55, windowArrival - 0.55) *
          (1 - smootherstep(time, windowArrival - 0.57, windowArrival));
        camera.position.z += gap * arc;
        target.z += gap * arc * 0.35;
        camera.position.x += Math.max(0, rider.x - 0.55) * overtake;
      }
      camera.lookAt(target);
      camera.focus = lerp(d, 2.7, push);
      return lerp(45, window.fov, push);
    },
  };
}
