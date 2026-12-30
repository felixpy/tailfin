import { Euler, MathUtils, Vector3 } from 'three/webgpu';
import { localized as text } from '../experiences';
import { deckLevel, hallEnd, hallWidth } from './gallery-plan';
import { diveChaise, frontChaise, nearestLounger, type Lounger } from './lounge-plan';
import type { platformHall } from './platform-hall';
import type { swimAvatar, Swimmer } from './swim-avatar';

const { sin, cos, atan2, hypot } = Math;
const { clamp, lerp, smootherstep } = MathUtils;
const lieDown = { label: text('Lie down', '躺下休息', '躺下休息') };
const standUp = { label: text('Get up', '起身', '起身') };
const arc = (r: number) => atan2(sin(r), cos(r));

export function loungeCamera(
  c: Lounger,
  lens: Vector3,
  look: Euler,
  third: boolean,
  yaw: number,
  pitch: number,
) {
  const station = c === diveChaise;
  const alcove = c.floor > 0;
  const base = c.floor + c.top;
  if (!third) {
    lens.set(c.x + c.eyeBack * c.sin, c.floor + c.eyeHeight, c.z + c.eyeBack * c.cos);
    const pool = atan2(c.x, c.z + 1.5);
    const heading = c.yaw + clamp(arc(pool - c.yaw) * 0.58, -1.24, 1.24);
    look.set(clamp(pitch, -1.38, 1.45), heading + yaw, 0);
    return 64;
  }
  const side = station || c === frontChaise || (alcove ? c.z < 4 : c.z < 0 && c.x < 0) ? -1 : 1;
  const heading = c.yaw + 2.12 * side + yaw;
  const elevation = clamp(0.5 - pitch, 0.29, 1.33);
  const reach = 2.28 * cos(elevation);
  const x = clamp(c.x + sin(heading) * reach, -6.78, station ? 6.66 : hallWidth - 0.53);
  const z = c.z + cos(heading) * reach;
  lens.x = x;
  lens.z = alcove
    ? clamp(z, 2.94, 5.49)
    : station
      ? clamp(z, -8.59, -4.45)
      : clamp(z, hallEnd + 0.46, 9.49);
  const distance = hypot(lens.x - c.x, lens.z - c.z);
  const target = base + 0.22;
  const lift = Math.max(2.28 * sin(elevation), Math.sqrt(Math.max(0, 1.91 ** 2 - distance ** 2)));
  lens.y = Math.min(alcove ? 2.44 : 3.12, target + lift);
  look.set(atan2(target - lens.y, distance), atan2(lens.x - c.x, lens.z - c.z), 0);
  const scale = Math.max(1, (alcove ? 2.44 : 2.28) / hypot(lens.y - target, distance));
  return 2 * MathUtils.radToDeg(Math.atan(scale * Math.tan(MathUtils.degToRad(27.5))));
}

export function poolLounge(
  eye: Vector3,
  swimmer: Swimmer,
  avatar: ReturnType<typeof swimAvatar>,
  lens: Vector3,
  look: Euler,
  hall?: ReturnType<typeof platformHall>,
) {
  const from = new Vector3(),
    facing = new Euler();
  let chair: Lounger | undefined;
  let yaw = 0,
    pitch = 0,
    bearing = 0,
    settle = 1;
  const nearby = () =>
    swimmer.place === 'deck' && !hall?.abovePool ? nearestLounger(eye.x, eye.z, !!hall) : undefined;
  return {
    get resting() {
      return !!chair;
    },
    get prompt() {
      return chair ? standUp : nearby() ? lieDown : undefined;
    },
    reset() {
      chair = undefined;
      settle = 1;
    },
    toggle(third: boolean) {
      const next = chair ? undefined : nearby();
      if (!chair && !next) return false;
      chair = next;
      eye.y = (hall?.floor(eye.x, eye.z) ?? deckLevel(eye.x, eye.z)) + 1.562;
      swimmer.reset();
      from.copy(lens);
      facing.copy(look);
      bearing = look.y;
      settle = third ? 1 : 0;
      yaw = pitch = 0;
      return true;
    },
    orbit(dx: number, dy: number) {
      yaw -= dx;
      pitch = clamp(pitch - dy, -1.38, 1.45);
    },
    view(dt: number, time: number, third: boolean, turn: number) {
      if (!chair) return;
      yaw -= turn * dt * 1.45;
      avatar.lounge(chair, time, dt, third);
      return loungeCamera(chair, lens, look, third && avatar.ready, yaw, pitch);
    },
    blend(dt: number, third: boolean) {
      if (third) settle = 1;
      if (settle >= 1) return;
      settle = Math.min(1, settle + dt / 0.82);
      const t = smootherstep(settle, 0, 1);
      lens.lerp(from, 1 - t);
      bearing += arc(look.y - bearing);
      look.set(lerp(facing.x, look.x, t), lerp(facing.y, bearing, t), 0);
    },
  };
}
