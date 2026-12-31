import { MathUtils, Vector2, Vector3 } from 'three/webgpu';
import type { MotionControls } from '@/plugins/sdk';
import { catchUp, plantFeet, startWalk } from './jump-step';
import { wrap } from './jump-views';
import { DeckFootfalls } from './deck-footfalls';
import { deckPace, sideStep } from './sidestep';
import { runningExit, walkingExit } from './jump-exit';

const { clamp, damp, smoothstep } = MathUtils;
const edge = -11.52;
const rear = -2.64;
const lane = 1.29;
const halfWidth = 2.09;
const speed = 4.48;

export function deckWalk() {
  const footfalls = new DeckFootfalls();
  const position = new Vector2();
  const velocity = new Vector2();
  const target = new Vector2();
  const previous = new Vector3();
  const boots = [-1, 1].map((sign) => ({
    sign,
    anchor: new Vector3(),
    correction: new Vector3(),
    pitch: 0,
  }));
  const gait = {
    phase: 0,
    phaseRate: 0,
    armLag: 0,
    stride: 0.68,
    forward: 0,
    lateral: 0,
    facing: 0,
    weight: 0,
    run: 0,
    push: runningExit,
    gather: 0,
    fast: 0,
    walk: 0,
    brisk: 0,
    settle: 1,
    travel: 0,
    upright: 1,
    first: 1,
    entry: { side: 1, pitch: 0, start: 0, offset: new Vector3() },
    boots,
  };
  let yaw = 0;
  let approach = false;
  let runX = 0;
  let approachSpeed = speed;
  function reset() {
    approach = false;
    approachSpeed = speed;
    gait.travel = gait.gather = 0;
    gait.push = runningExit;
    yaw = 0;
    footfalls.reset();
    position.set(0, -6.94);
    velocity.set(0, 0);
    gait.phase = gait.phaseRate = gait.armLag = gait.weight = gait.run = gait.fast = 0;
    gait.stride = 0.68;
    gait.facing = gait.lateral = gait.forward = gait.walk = gait.brisk = 0;
    gait.upright = gait.settle = 1;
    gait.first = gait.entry.side = 1;
    gait.entry.pitch = gait.entry.start = 0;
    gait.entry.offset.setScalar(0);
    for (const boot of boots) {
      boot.anchor.setScalar(0);
      boot.correction.setScalar(0);
      boot.pitch = 0;
    }
  }
  function atLip() {
    return position.y <= edge + 0.24 && Math.abs(position.x) <= lane + 0.06;
  }
  function prepare(sprinting = false) {
    const immediate = atLip() && Math.abs(yaw) < 0.12;
    const walking =
      !sprinting &&
      position.y - edge < 2.1 &&
      Math.abs(yaw) < 0.55 &&
      velocity.lengthSq() < 4 &&
      (!immediate || velocity.y < -0.6);
    gait.push = walking ? walkingExit : runningExit;
    if (immediate) return true;
    if (walking) approachSpeed = velocity.y < -0.6 ? clamp(-velocity.y, 1.16, 1.68) : 1.32;
    else approachSpeed = speed;
    approach = true;
    runX = clamp(position.x, -0.98, 0.98);
    return false;
  }
  function integrate(h: number, input: MotionControls) {
    if (approach) {
      yaw -= clamp(yaw, -5 * h, 5 * h);
      target.set(runX - position.x, edge - position.y);
      if (target.lengthSq() < 0.001) target.set(0, -1);
      target.normalize().multiplyScalar(approachSpeed);
    } else {
      yaw = wrap(yaw - input.rudderAxis * h * 1.8);
      const c = Math.cos(yaw),
        s = Math.sin(yaw);
      target
        .set(input.rollAxis * c - input.pitchAxis * s, -input.rollAxis * s - input.pitchAxis * c)
        .clampLength(0, 1)
        .multiplyScalar(
          deckPace(input.pitchAxis, input.rollAxis, !!input.sprint, input.sprint ? speed : 1.68),
        );
    }
    velocity.lerp(target, -Math.expm1(-13 * h));
    if (velocity.lengthSq() < 1e-6) velocity.set(0, 0);
    const x = position.x,
      z = position.y;
    const forwardRun = input.sprint && input.pitchAxis > 0.2 && velocity.y < -2.36;
    position.addScaledVector(velocity, h);
    position.y = clamp(position.y, edge, rear);
    const launchSpeed = position.y === edge && (approach || forwardRun) ? velocity.length() : 0;
    const width = Math.min(halfWidth, lane + (position.y - edge) * 0.81);
    position.x = clamp(position.x, -width, width);
    if (position.y === edge || position.y === rear) velocity.y = 0;
    if (Math.abs(position.x) === width) velocity.x = 0;
    const dx = position.x - x,
      dz = position.y - z;
    const distance = Math.hypot(dx, dz);
    const pace = distance / h;
    gait.travel = gait.settle === 1 ? distance : gait.travel + distance;
    const run = smoothstep(pace, 1.8, speed);
    const advance = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
    const sideways = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    const { forward, lateral, fast, walk: previousWalk } = gait;
    if (distance > 1e-6) {
      const reverse =
        gait.settle < 0.5 && advance * gait.forward + sideways * gait.lateral < -0.9 * distance;
      if (reverse) {
        gait.phase = 5 * Math.PI - MathUtils.euclideanModulo(gait.phase, 2 * Math.PI);
        gait.armLag *= -1;
      } else if (
        gait.settle === 0 &&
        Math.abs(sideways) > Math.max(0.2, Math.abs(lateral) + 0.01) * distance
      ) {
        const leading = gait.phase + (sideways < 0 ? Math.PI : 0);
        const progress = MathUtils.euclideanModulo(leading, Math.PI * 2);
        const transfer = clamp(Math.PI - progress, 0, 32 * h);
        gait.phase += transfer;
        gait.armLag += transfer;
      }
      const change = reverse || gait.settle === 1 ? 2 : h * 9;
      gait.forward += clamp(advance / distance - gait.forward, -change, change);
      gait.lateral += clamp(sideways / distance - gait.lateral, -change, change);
    }
    if (pace > 0.16 || (distance > 1e-6 && target.lengthSq() > 0)) {
      const start = gait.settle >= 0.5;
      if (target.lengthSq() > 0) {
        const change = start ? 1 : h * 7;
        const sprint = (approach ? approachSpeed === speed : input.sprint) ? 1 : 0;
        const walk = sprint ? 0 : smoothstep(gait.forward, 0.88, 0.99);
        gait.fast += clamp(sprint - gait.fast, -change, change);
        gait.walk += clamp(walk - gait.walk, -change, change);
        const stride = MathUtils.lerp(
          0.54 + 0.36 * gait.fast,
          sideStep(gait.fast),
          Math.abs(gait.lateral),
        );
        gait.stride = MathUtils.lerp(stride, 0.68, gait.walk);
      }
      if (start) {
        gait.phase = startWalk(gait, previous);
        gait.armLag = 0;
        gait.settle = 0;
      } else {
        gait.settle = Math.max(0, gait.settle - h / 0.26);
      }
    } else {
      if (!gait.settle) gait.first = Math.sin(gait.phase) > 0 ? -1 : 1;
      gait.settle = Math.min(1, gait.settle + h / 0.4);
    }
    gait.upright = Math.max(
      gait.upright - h * 5,
      smoothstep(gait.settle, 0.55, 1),
      1 - smoothstep(gait.travel, 0, 0.148),
    );
    gait.brisk = damp(gait.brisk, smoothstep(pace, 1.1, 1.68), 13, h);
    catchUp(gait, h);
    gait.armLag -= clamp(gait.armLag, -9 * h, 9 * h);
    gait.phaseRate = damp(gait.phaseRate, (Math.PI * (launchSpeed || pace)) / gait.stride, 16, h);
    gait.phase += (Math.PI * distance) / gait.stride;
    const cross = Math.abs(gait.lateral);
    gait.weight = damp(gait.weight, smoothstep(pace, 0, 1.14 - 0.5 * cross), 17, h);
    gait.facing = damp(gait.facing, gait.lateral * gait.weight, 9, h);
    gait.run = damp(gait.run, run, 14, h);
    if (approach && gait.push === walkingExit) {
      const loading = 1 - smoothstep((position.y - edge) / approachSpeed, 0, 0.36);
      gait.gather = Math.min(loading, gait.gather + 5 * h);
    }
    const turn =
      (forward !== 0 || lateral !== 0) &&
      gait.settle === 0 &&
      (Math.abs(forward - gait.forward) + Math.abs(lateral - gait.lateral) > 1e-4 ||
        fast !== gait.fast ||
        previousWalk !== gait.walk);
    plantFeet(gait, previous, advance, sideways, h, turn);
    footfalls.track(distance, h, boots[0]!.anchor.z, boots[1]!.anchor.z);
    if (position.y !== edge) return false;
    if (approach) return Math.abs(yaw) < 0.04;
    return forwardRun && Math.abs(yaw) < 0.76 && prepare(true);
  }
  function step(dt: number, input: MotionControls) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    const duration = Math.min(dt, 8);
    const steps = Math.ceil(duration * 120),
      h = duration / steps;
    for (let i = 0; i < steps; i++) {
      if (integrate(h, input)) return Math.max(0, dt - (i + 1) * h);
    }
    return;
  }
  reset();
  return {
    footfalls,
    position,
    velocity,
    gait,
    reset,
    step,
    prepare,
    turn(delta: number) {
      if (!approach) yaw = wrap(yaw - delta);
    },
    get yaw() {
      return yaw;
    },
    get approaching() {
      return approach;
    },
    get ready() {
      return position.y <= edge + 1.15;
    },
  };
}
export type DeckGait = ReturnType<typeof deckWalk>['gait'];
