import { MathUtils, Vector3, type Euler } from 'three/webgpu';
import { lookPitch } from '../look-pitch';
import type { createDive } from './dive';
import type { platformHall } from './platform-hall';
import { waterLevel } from './surface';
import { level } from './tower-parts';

const { clamp, smoothstep } = MathUtils;

export function platformCamera(look: Euler, lens: Vector3) {
  const target = new Vector3();
  function aim(yaw = 0, pitch = 0) {
    const d = target.sub(lens);
    look.set(
      clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)) + pitch, -1.53, 1.53),
      Math.atan2(-d.x, -d.z) + yaw,
      0,
    );
  }
  function followDive(
    dive: ReturnType<typeof createDive>,
    view: number,
    yaw: number,
    pitch: number,
  ) {
    const { pose, position } = dive;
    const h = position.y + waterLevel;
    if (view === 8) {
      lens.set(3.86, 11.42, 5.15);
      const descent = 1 - smoothstep(position.y, 0, 10.3);
      target.set(-0.54 + position.x * 0.64, 9.28 - 8.65 * descent, 1.27 - 1.62 * descent);
      aim(yaw, pitch);
      return 78;
    }
    if (view === 2) {
      lens.set(
        Math.max(-3.52, position.x - 2.98),
        Math.max(-4.36, h + 0.53),
        Math.max(-8.1, position.z - 3.73),
      );
      target.set(position.x, h, position.z);
      aim(yaw, pitch);
      return 54;
    }
    const going = pose.phase === 'flight' ? smoothstep(pose.time, 0, 0.95) : 1;
    const emerge =
      pose.phase === 'finish' ? 1 : pose.phase === 'water' ? smoothstep(pose.time, 0.18, 2.7) : 0;
    lens.copy(position);
    lens.y += waterLevel + 0.607 - 1.127 * going + 1.394 * emerge;
    lens.z -= 0.41 * going;
    const basePitch = -0.445 - 0.945 * going + 1.295 * emerge;
    look.set(clamp(basePitch + pitch, -1.53, 1.35), yaw, pose.roll * 0.48);
    return 72;
  }

  function followDeck(
    eye: Vector3,
    hall: ReturnType<typeof platformHall>,
    yaw: number,
    pitch: number,
  ) {
    const upper = hall.storey === 'platform';
    const balcony = hall.storey === 'balcony';
    const tilt = clamp(pitch - 0.14, -1.05, 0.36);
    const boom = 2.62 * Math.cos(tilt);
    const a = Math.sin(yaw),
      b = Math.cos(yaw);
    const left = balcony ? 5.4 : upper ? -4.88 : -11.87;
    const right = balcony ? 6.87 : upper ? 4.83 : 6.72;
    const x = clamp(eye.x + a * boom + 0.34 * b, left, right);
    const z = clamp(eye.z + b * boom - 0.34 * a, -9.72, 9.6);
    const floor = hall.floor(eye.x, eye.z);
    const high = upper ? level + 4.05 : balcony ? 6.46 : 3.04 + floor;
    lens.set(x, clamp(eye.y + 0.085 - Math.sin(tilt) * 2.62, floor + 0.35, high), z);
    if (!balcony && lens.z > 7.18 && Math.abs(lens.x) < 1.62) {
      if (eye.z <= 7.35) lens.z = 7.18;
      else lens.x = Math.sign(eye.x) * 1.62;
    }
    if (!upper && !balcony && Math.abs(eye.x) < 4.94) lens.x = Math.min(4.97, lens.x);
    const blocked = 1 - smoothstep(Math.hypot(lens.x - eye.x, lens.z - eye.z), 0.18, 1.97);
    if (blocked && !balcony) {
      if (Math.abs(a) > Math.abs(b)) lens.z += (eye.z > 0 ? -1 : 1) * blocked * 1.54;
      else lens.x += (eye.x > 0 ? -1 : 1) * blocked * 1.54;
    }
    if (!upper && !balcony) lens.y = Math.max(lens.y, hall.floor(lens.x, lens.z) + 0.44);
    target.set(eye.x - a * 0.55, eye.y - 0.365 + Math.sin(pitch) * 0.44, eye.z - b * 0.55);
    aim();
    look.x = lookPitch(look.x, pitch);
    return 65;
  }
  return { followDive, followDeck };
}
