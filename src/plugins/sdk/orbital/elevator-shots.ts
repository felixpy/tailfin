import { observationPort } from './elevator-model-trim';

export const cabinEye = { height: 1.56, boarding: -1.31, near: 0.034, far: 16, focus: 2.7 };
export const cabinWindowEye = { x: 1.12, y: cabinEye.height, z: observationPort.z };
export const cabinWindowPitch = -0.025;
export const transitFar = 460000;
export const cabinDoorShot = {
  x: 0,
  z: cabinEye.boarding,
  yaw: Math.PI,
  pitch: -0.063,
  fov: 64,
};

export const cabinShots = [
  { ...cabinWindowEye, yaw: -Math.PI / 2, pitch: cabinWindowPitch, fov: 72 },
  { x: 0, z: -0.25, yaw: 0, pitch: -0.027, fov: 48 },
  { x: -cabinWindowEye.x, z: cabinWindowEye.z, yaw: Math.PI / 2, pitch: -0.307, fov: 78 },
  cabinDoorShot,
] as const;

export function cabinFov(aspect: number, degrees: number = cabinDoorShot.fov) {
  const fit = Math.max(1, 1.25 / Math.max(0.58, aspect));
  return (360 * Math.atan(Math.tan((degrees * Math.PI) / 360) * fit)) / Math.PI;
}
