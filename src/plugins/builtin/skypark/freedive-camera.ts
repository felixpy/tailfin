import { Euler, Group, MathUtils, Quaternion, Vector3, type PerspectiveCamera } from 'three/webgpu';
import {
  axis as centreZ,
  bearing as windowAngle,
  pitch as spacing,
  shoulder,
  wetFace,
} from '@/plugins/sdk/pool/shaft-parts';
import { initialPitch, initialYaw, type Freediver } from './freedive-motion';
import { diveBodyOffset } from './freedive-attitude';

const { clamp, lerp, smoothstep } = MathUtils;
const windowYaw = windowAngle + Math.PI;

export function diveCamera(water: number) {
  const local = new Vector3(),
    target = new Vector3(),
    look = new Euler(0, 0, 0, 'YXZ');
  const attitude = new Quaternion();
  const memories = Array.from({ length: 4 }, () => ({ pitch: 0, yaw: 0, zoom: 1 }));
  const mask = memories[0]!;
  let view = 1,
    aim = mask;
  function select(id: number) {
    const selected = memories[id - 1];
    if (!selected) return false;
    aim = selected;
    view = id;
    return true;
  }
  function reset() {
    for (const lens of memories) {
      lens.pitch = lens.yaw = 0;
      lens.zoom = 1;
    }
    mask.pitch = initialPitch;
    mask.yaw = initialYaw;
    select(1);
  }
  function rotate(dx: number, dy: number) {
    aim.yaw -= dx * aim.zoom;
    if (view === 2) aim.yaw = clamp(aim.yaw, -1.077, 2 * Math.PI - 1.077);
    aim.pitch = clamp(aim.pitch - dy * aim.zoom, -1.525, 1.525);
  }
  function frame(camera: PerspectiveCamera, world: Group, s: Freediver, _dt: number) {
    const { yaw, pitch, zoom } = aim;
    const depth = smoothstep(s.depth, 0.09, 1.82);
    let fov = 76,
      focus = 4;
    switch (view) {
      case 1: {
        local.copy(s.eye);
        look.set(pitch, yaw, 0);
        focus = s.inspect > 0 ? s.radius : 4;
        break;
      }
      case 2: {
        const centre = diveBodyOffset(s);
        const y = s.eye.y + centre + 0.35 + 0.73 * Math.sin(pitch) + 0.911 * (1 - depth);
        const radius = 3.07 + 5.5 * clamp((-2 - y) / 6, 0, 1);
        const distance = 2.79 - 0.74 * smoothstep(s.depth, 3, 10);
        const cosine =
          (radius * radius - s.radius * s.radius - distance * distance) / (2 * s.radius * distance);
        const minimum = Math.acos(clamp(cosine, -1, 1));
        const desired = 1.139 - 0.062 * depth + yaw;
        const bearingOffset =
          minimum === 0 ? desired : clamp(desired, minimum, 2 * Math.PI - minimum);
        const theta = s.angle + bearingOffset;
        local.set(s.eye.x + distance * Math.sin(theta), y, s.eye.z + distance * Math.cos(theta));
        const r = Math.hypot(local.x, local.z - centreZ);
        if (r > radius || r < 0.61) {
          const angle = r ? Math.atan2(local.x, local.z - centreZ) : theta;
          local.x = clamp(r, 0.61, radius) * Math.sin(angle);
          local.z = centreZ + clamp(r, 0.61, radius) * Math.cos(angle);
        }
        target.copy(s.eye);
        target.y += centre;
        const direction = target.sub(local);
        look.set(
          Math.atan2(direction.y, Math.hypot(direction.x, direction.z)) + pitch * 0.58,
          Math.atan2(-direction.x, -direction.z),
          0,
        );
        focus = direction.length();
        fov = clamp(Math.atan2(1.71, focus) * (360 / Math.PI), 41, 89);
        break;
      }
      case 3: {
        const offset = 0.697;
        const clearance = 1.22;
        local.set(clearance - wetFace, shoulder - 1.5 * spacing, centreZ + offset);
        look.set(-0.093 + pitch, windowYaw - Math.atan2(offset, clearance) + yaw, 0);
        focus = Math.hypot(offset, clearance);
        fov = 69;
        break;
      }
      default: {
        const height = s.eye.y + diveBodyOffset(s);
        const cross = smoothstep(s.depth, 2.8, 8.23);

        const phi = s.angle + 1.04;
        const above = Math.min(water + 3.13, height + lerp(3.92, 4.26, cross));
        const radius = Math.min(
          lerp(2.72, 3.18, cross),
          3.07 + 5.5 * clamp((-2 - above) / 6, 0, 1),
        );
        local.set(radius * Math.sin(phi), above, centreZ + radius * Math.cos(phi));
        target.set(0.85 * s.eye.x, height, centreZ + 0.85 * (s.eye.z - centreZ));
        const axis = target.sub(local);
        look.set(
          Math.atan2(axis.y, Math.hypot(axis.x, axis.z)) + pitch,
          Math.atan2(-axis.x, -axis.z) + yaw,
          0,
        );
        focus = axis.length();
        fov = 56;
      }
    }
    look.x = clamp(look.x, -1.525, 1.525);
    camera.position.copy(local).applyQuaternion(world.quaternion).add(world.position);
    camera.quaternion.copy(world.quaternion).multiply(attitude.setFromEuler(look));
    const aspect = Math.max(0.52, camera.aspect);
    const half = Math.tan((fov * Math.PI) / 360) * zoom * Math.max(1, 1.13 / aspect);
    const vertical = clamp((Math.atan(half) * 360) / Math.PI, 32, 106);
    if (camera.near !== 0.037 || camera.far !== 360000 || camera.fov !== vertical) {
      camera.near = 0.037;
      camera.far = 360000;
      camera.fov = vertical;
      camera.updateProjectionMatrix();
    }
    camera.focus = focus;
    camera.updateMatrixWorld();
  }
  reset();
  return {
    select,
    reset,
    local,
    frame,
    get view() {
      return view;
    },
    get tilt() {
      return mask.pitch;
    },
    get bearing() {
      return mask.yaw;
    },
    turn(dt: number, axis: number) {
      if (dt > 0 && Number.isFinite(dt)) rotate(clamp(axis, -1, 1) * dt * 1.65, 0);
    },
    orbit(dx: number, dy: number) {
      rotate(dx * 0.00415, dy * 0.00415);
    },
    zoom(delta: number) {
      aim.zoom = clamp(aim.zoom * Math.exp(delta * 0.00116), 0.47, 1.32);
    },
  };
}
