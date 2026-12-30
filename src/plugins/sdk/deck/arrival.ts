import { MathUtils, type Group } from 'three/webgpu';
import { DisposableBag, type VehicleContext } from '../index';
import { createArrivalCar } from '../orbital/elevator-model';
import { cabinEye, cabinFov, cabinDoorShot } from '../orbital/elevator-shots';
import type { Navigation } from './navigation';
import { station } from './plan';
import type { ResidenceView } from './residence';

const { clamp, lerp, smootherstep } = MathUtils;

const dock = station.hall + 2.25;
const sill = 0.012;
const start = dock + 0.83;
const passenger = cabinDoorShot;
const walkStart = 0.26;
const stop = 6.78;
const accelerate = 0.99;
const brake = 1.35;
const openAt = 0.48;
const clear = stop - 0.66;
export const arrivalSeconds = stop + 0.12;

function ramp(seconds: number, period: number) {
  const t = clamp(seconds / period, 0, 1);
  return period * t ** 3 * (1 - 0.5 * t);
}
function progress(time: number) {
  const length = stop - walkStart - (accelerate + brake) / 2;
  if (time < walkStart + accelerate) return ramp(time - walkStart, accelerate) / length;
  if (time > stop - brake) return 1 - ramp(stop - time, brake) / length;
  return (time - walkStart - accelerate / 2) / length;
}

export function arriveByLift(
  ctx: VehicleContext,
  parent: Group,
  nav: Navigation,
  entrance: ResidenceView,
  roomEye: number,
) {
  const { id } = ctx;
  if (id !== 'selene' && id !== 'nadir' && id !== 'corona' && id !== 'sky-gate') return;
  const car = ctx.bag.track(new DisposableBag());
  const { cabin, open } = createArrivalCar({ ...ctx, bag: car }, id);
  cabin.position.set(0, sill, dock);
  cabin.rotation.y = Math.PI;
  parent.add(cabin);
  car.add(() => cabin.removeFromParent());
  open(0);

  nav.third = false;
  nav.placeAt(-passenger.x, start, passenger.yaw - Math.PI, passenger.pitch, passenger.fov);
  let time = 0;
  let blend = 0;
  let opening = 0;
  let eye = cabinEye.height + sill;
  return {
    get blackout() {
      return 1 - smootherstep(time, 0.035, openAt);
    },
    get done() {
      return time >= arrivalSeconds;
    },
    get eye() {
      return eye;
    },
    lens(aspect: number, fov: number, near: number, far: number, focus: number) {
      return {
        fov: lerp(cabinFov(aspect), fov, blend),
        near: lerp(cabinEye.near, near, blend),
        far: lerp(cabinEye.far, far, opening),
        focus: lerp(cabinEye.focus, focus, blend),
      };
    },
    advance(dt: number) {
      if (dt <= 0) return 0;
      const old = time;
      time += dt;
      if (arrivalSeconds - time < 1e-8) time = arrivalSeconds;
      const u = progress(time);
      const z = lerp(start, entrance.z, u);
      const frame = smootherstep(time, stop - 2.84, stop);
      const x = lerp(-passenger.x, entrance.x, frame);
      const dx = x - nav.x,
        dz = z - nav.z;
      nav.board.foot.set(x, z);
      if (time >= stop) nav.board.velocity.setScalar(0);
      else nav.board.velocity.set(dx / dt, dz / dt);
      nav.yaw = lerp(passenger.yaw - Math.PI, entrance.bearing, frame);
      const level = lerp(passenger.pitch, -0.031, smootherstep(time, 0.83, 3.24));
      nav.pitch = lerp(level, entrance.pitch, frame);
      nav.lens = entrance.fov;
      blend = smootherstep(time, 0.48, stop);
      eye = lerp(cabinEye.height + sill, roomEye, smootherstep(dock - z, 2.19, 2.66));

      opening = smootherstep(time, openAt, 1.53);
      if (!car.isDisposed) {
        if (z < station.hall - 0.35) car.dispose();
        else open(opening);
      }
      const signal = 1 - smootherstep(z - nav.home, 1.23, 2.71);
      if (
        (old < openAt && time >= openAt) ||
        (!nav.doors.card && signal > 0) ||
        (old < clear && time >= clear)
      )
        nav.cue('latch');
      nav.doors.card = signal * (1 - smootherstep(time, clear, arrivalSeconds));
      return Math.hypot(dx, dz);
    },
  };
}
