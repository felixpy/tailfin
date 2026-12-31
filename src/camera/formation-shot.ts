import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { clamp, damp } from '@engine/core/math';
import type { CameraMode } from '@/contracts';

interface Subject {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}
type Include = (position: Subject, spanM: number) => void;

export function createFormationShot() {
  const right = new Vector3(),
    up = new Vector3(),
    aft = new Vector3();
  const anchor = new Vector3(),
    relative = new Vector3();
  let range = 0,
    azimuth = -0.29,
    tilt = 0.295,
    fill = 0.83;
  let panX = 0,
    panY = 0;
  function update(
    camera: PerspectiveCamera,
    yaw: number,
    focus: Subject,
    each: (include: Include) => void,
    dt: number,
  ) {
    const az = yaw + azimuth;
    const sin = Math.sin(az),
      cos = Math.cos(az);
    right.set(cos, 0, -sin);
    aft.set(sin * Math.cos(tilt), Math.sin(tilt), cos * Math.cos(tilt));
    up.crossVectors(aft, right);
    const vertical = Math.tan((17 * Math.PI) / 180) * fill;
    const horizontal = vertical * camera.aspect;
    anchor.set(focus.x, focus.y, focus.z);
    let left = Infinity,
      bottom = Infinity,
      top = -Infinity,
      east = -Infinity;
    each((point, span) => {
      relative.set(point.x, point.y, point.z).sub(anchor);
      const x = relative.dot(right),
        y = relative.dot(up),
        z = relative.dot(aft);
      const radius = span * 0.62;
      left = Math.min(left, x - radius - z * horizontal);
      east = Math.max(east, x + radius + z * horizontal);
      bottom = Math.min(bottom, y - radius - z * vertical);
      top = Math.max(top, y + radius + z * vertical);
    });
    anchor.addScaledVector(right, (left + east) / 2).addScaledVector(up, (bottom + top) / 2);
    const required = Math.max(
      25,
      (east - left) / (2 * horizontal),
      (top - bottom) / (2 * vertical),
    );
    range = range === 0 || dt === 0 ? required : Math.max(required, damp(range, required, 4, dt));
    const room = (Math.max(0, 0.96 - fill) * range) / fill;
    anchor
      .addScaledVector(right, panX * horizontal * room)
      .addScaledVector(up, panY * vertical * room);
    camera.position.copy(anchor).addScaledVector(aft, range);
    camera.up.set(0, 1, 0);
    camera.lookAt(anchor);
    camera.near = 1;
    camera.far = 360000;
    camera.fov = 34;
    camera.focus = range;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  return {
    update,
    applyPointerDrag(_mode: CameraMode, dx: number, dy: number) {
      azimuth -= dx * 0.0055;
      tilt = clamp(tilt + dy * 0.0048, -1.48, 1.48);
    },
    applyWheelZoom(_mode: CameraMode, deltaY: number) {
      fill = clamp(fill * Math.exp(-deltaY * 0.001), 0.35, 0.94);
    },
    panChase(dx: number, dy: number) {
      panX = clamp(panX - dx * 4, -1, 1);
      panY = clamp(panY + dy * 4, -1, 1);
    },
  };
}
