import { MathUtils, type Group } from 'three/webgpu';
import type { MotionControls } from '@/plugins/sdk';
import { DeckFootfalls } from './deck-footfalls';
import { strideLength } from './swing-gait';
import { deckPace } from './sidestep';
import { liftDoor, lip, width } from './swing-panel';
import { boardingSeconds, seatYaw, type SwingMotion } from './swing-motion';

const { clamp, damp, lerp, smoothstep } = MathUtils;
const { sin, cos, hypot } = Math;
const start = () => ({
  x: 0.68,
  z: 1.76,
  yaw: 0.314,
  pitch: -0.196,
  forward: 0,
  right: 0,
  turn: 0,
  sprint: false,
  dx: 0,
  dz: 0,
  travel: 0,
  pace: 0,
  board: 0,
  entryAim: 0,
  entry: 0,
  elapsed: 0,
  intensity: 0,
  localX: 0.68,
  localZ: 1.76,
  lateral: 0,
  advance: 0,
  aim: 0,
  tilt: -0.196,
});

export function swingWalk(ride: SwingMotion) {
  const nav = start();
  const steps = new DeckFootfalls();
  function control(input: MotionControls) {
    nav.forward = input.pitchAxis;
    nav.right = input.rollAxis;
    nav.turn = input.rudderAxis;
    nav.sprint = !!input.sprint;
  }
  function reset(fromLift = false) {
    Object.assign(nav, start());
    if (fromLift) {
      nav.x = nav.localX = 0.24;
      nav.z = nav.localZ = liftDoor - 2.92;
      nav.yaw = nav.aim = 0.096;
      nav.pitch = nav.tilt = -0.192;
    }
    steps.reset();
  }
  function orbit(dx: number, dy: number) {
    nav.yaw -= dx * 0.00366;
    nav.pitch = clamp(nav.pitch - dy * 0.00366, -1.38, 1.24);
  }
  function path() {
    const side = nav.x < 0 ? -1 : 1;
    const u = side * 0.68;
    return { u, reach: hypot(nav.x - u, nav.z - 1.76) };
  }
  function trigger() {
    if (!ride.parked()) {
      reset();
      return ride.trigger();
    }
    nav.yaw = Math.atan2(sin(nav.yaw), cos(nav.yaw));
    nav.dx = nav.dz = 0;
    return ride.trigger(boardingSeconds + path().reach / 3.86);
  }
  function stride(dt: number) {
    nav.yaw -= nav.turn * dt * 1.75;
    const { yaw, forward, right } = nav;
    const v =
      deckPace(forward, right, nav.sprint, nav.sprint ? 3.8 : 1.86) /
      Math.max(1, hypot(forward, right));
    nav.dx = damp(nav.dx, v * (cos(yaw) * right - sin(yaw) * forward), 17, dt);
    nav.dz = damp(nav.dz, -v * (sin(yaw) * right + cos(yaw) * forward), 17, dt);
    nav.x = clamp(nav.x + nav.dx * dt, -width + 0.55, width - 0.55);
    const setback = lerp(1.04, 0.55, smoothstep(Math.abs(nav.x), 3.04, 3.79));
    nav.z = clamp(nav.z + nav.dz * dt, lip + 0.58, liftDoor - setback);
  }
  function place(actor: Group, sling: Group, dt: number) {
    const { walk, sit } = ride.state;
    const oldX = nav.localX,
      oldZ = nav.localZ;
    if (ride.parked()) stride(dt);
    const { u, reach } = path();
    const bend = 0.34,
      straight = 2.16;
    const arc = (bend * Math.PI) / 2;
    const length = straight + arc + bend;
    const part = reach / (reach + length);
    const t = part > 0 ? Math.min(walk / part, 1) : 1;
    const board = clamp((walk - part) / (1 - part), 0, 1) * length;
    nav.board = board;
    nav.entryAim = nav.yaw * (1 - smoothstep(part, 0, 0.72));
    nav.entry =
      reach === 0 ? 1 : smoothstep(walk * (reach + length) - reach, -Math.min(reach, 0.36), 0.47);
    const corner = clamp((board - straight) / bend, 0, Math.PI / 2);
    const shift = bend * (1 - cos(corner)) + Math.max(0, board - straight - arc);
    nav.localX = lerp(nav.x, u, t) - Math.sign(u) * shift;
    nav.localZ =
      lerp(nav.z, 1.76, t) -
      Math.min(straight, board) -
      bend * sin(corner) +
      0.74 * smoothstep(board, 0.27, 2.82);
    nav.aim = nav.yaw * (1 - smoothstep(walk, 0, 0.72));
    nav.tilt = lerp(nav.pitch, -0.32, walk);
    if (sit === 1) {
      actor.position.copy(sling.position);
      actor.quaternion.copy(sling.quaternion);
      const free = ride.bar.secondsLoose;
      if (free > 0) {
        actor.translateZ(-1.65 * free);
        actor.translateY(-0.5 * 9.80665 * Math.max(0, ride.load) * free * free);
      }
    } else {
      actor.position.set(ride.x - nav.localZ, -ride.drop, nav.localX);
      actor.rotation.set(0, seatYaw + nav.aim, 0);
    }
    if (!(dt > 0)) return 0;
    const a = nav.localX - oldX,
      b = nav.localZ - oldZ;
    const distance = walk < 1 ? hypot(a, b) : 0;
    nav.elapsed += dt;
    if (nav.intensity < 0.002) {
      nav.travel = Math.abs(nav.right) > Math.abs(nav.forward) ? (nav.right > 0 ? 0.22 : 0.72) : 0;
    }
    nav.pace = damp(nav.pace, distance / dt, 20, dt);
    nav.intensity = damp(
      nav.intensity,
      smoothstep(distance / dt, 0, 0.97 - 0.31 * Math.abs(nav.lateral)),
      15,
      dt,
    );
    if (distance > 0.00001) {
      const turn = 8 * dt;
      nav.lateral += clamp(
        (a * cos(nav.aim) - b * sin(nav.aim)) / distance - nav.lateral,
        -turn,
        turn,
      );
      nav.advance += clamp(
        (-a * sin(nav.aim) - b * cos(nav.aim)) / distance - nav.advance,
        -turn,
        turn,
      );
      nav.travel += distance / strideLength(distance / dt, nav.lateral);
    }
    return distance;
  }
  return { trigger, control, orbit, place, reset, steps, nav };
}
export type SwingWalker = ReturnType<typeof swingWalk>['nav'];
