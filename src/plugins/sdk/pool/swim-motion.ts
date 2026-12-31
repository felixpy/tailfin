import { Vector3, MathUtils } from 'three/webgpu';
import { boardApproach } from './board-route';
import { upperPiers } from './club-lanterns';
import { cleanTowels } from './poolside-basket';
import { distanceSq, poolChaises, sideTables } from './lounge-plan';
import { stairwell } from './pool-entry';
import * as lane from './lane-axis';
import { Footfalls } from '../footfalls';
import { stepLength } from '../deck/step-length';
import type { MotionControls } from '../index';
import {
  arcade,
  chartTable,
  clubFloor,
  deckLevel,
  deckPlanters,
  galleryEdge,
  hallEnd,
  hallWidth,
  landing,
  planterRadius,
  run,
  stairCentre,
  stairLevel,
} from './gallery-plan';

import { exitPath } from './swim-exit';
import { SwimCycle } from './swim-cycle';
type Steering = Pick<MotionControls, 'pitchAxis' | 'rollAxis' | 'throttleAxis' | 'sprint'>;
type Place = 'deck' | 'stairs' | 'gallery' | 'wade' | 'entry' | 'swim' | 'climb';
const { clamp, damp, smoothstep, lerp } = MathUtils;
const eyeHeight = 1.562;
const deckBack = 9.448;
const halfWidth = 3.8,
  front = -9,
  back = 6,
  margin = 0.21;
const edge = (x: number, z: number) => Math.min(halfWidth - Math.abs(x), z - front, back - z);
const ladder = (x: number, z: number) => x > 3.16 && x < 4.35 && Math.abs(z + 0.746) < 0.576;
const piers = (x: number, z: number) =>
  x > arcade - 0.26 && upperPiers.some((at) => Math.abs(z - at) < 0.424);
function stairRail(x: number, z: number) {
  return (
    x > 2.048 && x < 4.194 && Math.abs(Math.abs(z - stairwell.z) - stairwell.half + 0.104) < 0.129
  );
}
const firstStep = halfWidth - stairwell.steps * stairwell.going;
const insideRails = (z: number) => Math.abs(z - stairwell.z) < stairwell.half - 0.234;
function bathLevel(x: number) {
  return -clamp((halfWidth - x) / stairwell.going + 0.48, 0, stairwell.steps) * stairwell.rise;
}
function entryDepth(x: number, z: number) {
  const { half, z: centre, steps, going, rise } = stairwell;
  if (Math.abs(z - centre) > half + 0.087 || x < halfWidth - steps * going - 0.09) return -1.21;
  return 0.159 - rise * clamp(Math.ceil((halfWidth - x - 0.092) / going), 1, steps);
}

function onDeck(x: number, z: number) {
  if (
    x < -6.66 ||
    x > hallWidth - 0.8 ||
    z > deckBack ||
    z < hallEnd + 0.576 ||
    stairRail(x, z) ||
    ladder(x, z) ||
    piers(x, z)
  )
    return false;
  if (
    Math.abs(x - chartTable.x) < chartTable.width / 2 + margin &&
    Math.abs(z - chartTable.z) < chartTable.depth / 2 + margin
  )
    return false;
  if (
    z < -9.7 &&
    (Math.hypot(x - 3.11, z + 11.698) < 0.488 || Math.hypot(x + 5.775, z + 10.78) < 0.488)
  )
    return false;
  for (const [px, pz] of deckPlanters) {
    if ((x - px) ** 2 + (z - pz) ** 2 < (planterRadius + margin) ** 2) return false;
  }
  if (x > 6.53 && [2.414, 6.15, -8.34].some((v) => Math.hypot(x - 6.956, z - v) < 0.486))
    return false;
  if (x > 7.66 && (z < -2.3 || z > 5.58)) return false;
  if (x > 8.765 && z > -2.1 && z < 2.38) return false;
  if (z > 5.8 || z < -9.3 || x > 7.4) {
    for (const chair of poolChaises) if (distanceSq(chair, x, z) < margin ** 2) return false;
    for (const [a, b] of sideTables) if ((x - a) ** 2 + (z - b) ** 2 < 0.45 ** 2) return false;
  }
  if (
    Math.hypot(x - 1.828, z - 6.769) < 0.453 ||
    Math.hypot(x - cleanTowels.x, z - cleanTowels.z) < 0.446
  )
    return false;
  if (z > landing - 0.064 && z < run.z + 0.162 && Math.abs(x - stairCentre(z)) < run.half + 0.185)
    return false;
  return true;
}

function upper(x: number, z: number) {
  if (z < hallEnd + 0.476 || z > 9.46 || x < galleryEdge(z) + margin || x > hallWidth - 1.248)
    return false;
  if (Math.hypot(x - 4.564, z + 10.296) < 0.488 || Math.hypot(x - 7.012, z - 8.445) < 0.468)
    return false;
  return !(x < arcade + 0.474 && piers(x, z));
}

export interface PoolLayout {
  readonly abovePool: boolean;
  readonly onBoard?: boolean;
  readonly onSteps?: number;
  tread?(x: number, z: number, reach: number): number;
  readonly riding: boolean;
  readonly bottom: number;
  clear(x: number, z: number): boolean;
  floor(x: number, z: number): number;
}

export function poolMotion(
  eye: Vector3,
  water: number,
  connected = false,
  layout?: PoolLayout,
  returnClear?: (x: number, z: number) => boolean,
  training = false,
) {
  const feet = new Footfalls();
  const focus = eye.clone();
  const exit = exitPath();
  const cycle = new SwimCycle();
  const velocity = new Vector3(),
    goal = new Vector3(),
    from = new Vector3(),
    to = new Vector3();
  let place: Place = 'deck',
    plunged = false,
    surfacing = false,
    elapsed = 0,
    lift = 0,
    active = 0,
    bob = 0,
    crossing = 0,
    brace = 0,
    cycles = 0,
    speed = 0,
    wet = 0;
  const floatHeight = water + 0.184;
  let laneSide = 0;
  let bearing: number | undefined;
  function reset() {
    bearing = undefined;
    laneSide = eye.x > lane.x ? 1 : -1;
    feet.reset();
    focus.copy(eye);
    velocity.setScalar(0);
    elapsed = lift = active = bob = crossing = brace = cycles = speed = wet = 0;
    cycle.reset();
    plunged = false;
    place = layout
      ? layout.abovePool || edge(eye.x, eye.z) <= 0
        ? 'deck'
        : 'swim'
      : eye.y > clubFloor
        ? 'gallery'
        : edge(eye.x, eye.z) > 0
          ? eye.y > floatHeight + 0.1
            ? 'entry'
            : 'swim'
          : 'deck';
    lift = eye.y;
    surfacing = place === 'swim' && lift > floatHeight;
  }

  function enterWater(impulse: number) {
    place = 'swim';
    surfacing = true;
    velocity.y = impulse;
  }

  function steps() {
    return place === 'deck' ? (layout?.onSteps ?? 0) : 0;
  }
  function stride(pace: number) {
    const length = stepLength(pace);
    return 2 * lerp(length, Math.min(length, 0.422), steps());
  }

  function accessible(x: number, z: number) {
    if (layout) return layout.clear(x, z);
    if (returnClear && !connected && z > deckBack) return returnClear(x, z);
    if (
      connected &&
      ((z > 9.37 && Math.abs(x) < 0.874) || (z < hallEnd + 0.61 && Math.abs(x - 5.6) < 0.922))
    )
      return true;
    return onDeck(x, z);
  }
  function clearReel(x: number, z: number, h: number) {
    const room = training ? lane.reelClearance(x, lift - water) : 0;
    return room ? Math.min(z, Math.max(eye.z - 1.83 * h, lane.end - room)) : z;
  }
  function walk(x: number, z: number, h: number) {
    const foot = run.z + 0.163,
      top = landing - margin;
    if (place === 'wade') {
      eye.z = clamp(
        clearReel(x, z, h),
        stairwell.z - stairwell.half + 0.313,
        stairwell.z + stairwell.half - 0.313,
      );
      eye.x = x;
      if (x >= halfWidth) place = 'deck';
      if (x < firstStep - 0.129) {
        laneSide = 1;
        enterWater(-0.4);
        feet.reset();
      }
      return;
    }
    if (place === 'stairs') {
      const previous = stairCentre(eye.z);
      eye.z = clamp(z, top, foot);
      const mid = stairCentre(eye.z);
      eye.x = clamp(mid + (x - previous), mid - run.half + margin, mid + run.half - margin);
      if (z >= foot) place = 'deck';
      if (z <= top) place = 'gallery';
    } else {
      const up = place === 'gallery';
      const nearStair = up ? z > top && eye.z <= top : z < foot && eye.z >= foot;
      if (!layout && nearStair && Math.abs(x - stairCentre(z)) < run.half - margin) {
        place = 'stairs';
        eye.x = x;
        eye.z = z;
      } else {
        const clear = up ? upper : accessible;
        if (clear(x, eye.z)) eye.x = x;
        if (clear(eye.x, z)) eye.z = z;
        else if (!up && !layout && !connected && returnClear && z > deckBack && z < eye.z) {
          const inward = (eye.z - z) * Math.SQRT1_2;
          const side = eye.x - Math.sign(eye.x) * inward;
          if (returnClear(side, eye.z - inward)) {
            eye.x = side;
            eye.z -= inward;
          }
        }
      }
    }
    if (place === 'deck' && !layout?.abovePool && edge(eye.x, eye.z) > 0.032) {
      if (!layout && insideRails(eye.z) && eye.x > firstStep) {
        place = 'wade';
        return;
      }
      place = 'entry';
      plunged = false;
      velocity.y = -0.23;
      feet.reset();
    }
  }

  function prepareExit() {
    const { x, z } = eye;
    if (edge(x, z) > margin + 0.1) return false;
    to.set(x, eyeHeight, z);
    const room = 0.485;
    if (Math.abs(x) >= halfWidth - margin - 0.1) {
      to.x = Math.sign(x) * (halfWidth + 0.37);
      to.z = clamp(z, front + room, back - room);
    } else {
      to.z = z < 0 ? front - 0.32 : back + 0.36;
      to.x = clamp(x, -halfWidth + room, halfWidth - room);
    }
    if (!accessible(to.x, to.z)) return false;
    exit.begin(to);
    return true;
  }
  function alongLane(h: number, z: number) {
    const dx = eye.x - lane.x;
    if (lift < water - lane.passingDepth || place === 'entry') {
      if (Math.abs(dx) > 0.01) laneSide = Math.sign(dx);
      if (lift < water - lane.passingDepth) return;
    }
    const loose = smoothstep(Math.min(z - lane.start, lane.end - z), 0, 1.1);
    const width = laneSide > 0 && insideRails(z) ? 0.108 : lerp(0.525, 0.128, loose);
    const room = width * smoothstep(lift - water, -lane.passingDepth, -0.245);
    const gap = dx * laneSide - room;
    const limit = -9.3 * Math.max(0, gap);
    if (gap < 0) eye.x += laneSide * Math.min(1.16 * h, -gap);
    if (laneSide * velocity.x < limit) velocity.x = laneSide * limit;
  }
  function inPool(h: number, up: number) {
    const inset =
      place === 'entry' ? lerp(margin, 0.032, smoothstep(lift, water + 0.26, eyeHeight)) : margin;
    const z = clamp(eye.z + velocity.z * h, front + inset, back - inset);
    if (training) alongLane(h, z);
    const x = clamp(eye.x + velocity.x * h, -halfWidth + inset, halfWidth - inset);
    const clear = (a: number, b: number) =>
      layout
        ? !(a > 3.19 && Math.abs(b - 4) < 0.575 && lift > -1.45)
        : !ladder(a, b) && !stairRail(a, b) && lift >= entryDepth(a, b);
    if (clear(x, eye.z)) eye.x = x;
    if (clear(eye.x, z)) eye.z = clearReel(eye.x, z, h);
    const floor = layout ? layout.bottom + 0.24 : entryDepth(eye.x, eye.z);
    if (!layout && place === 'swim' && eye.x > firstStep - 0.095 && insideRails(eye.z)) {
      if (lift >= water) {
        place = 'wade';
        crossing = brace = 0;
        velocity.y = 0;
        return;
      }
      eye.x = firstStep - 0.096;
    }
    if (place === 'entry') {
      velocity.y -= h * 9.81;
      lift += h * velocity.y;
      if (!plunged && lift < eyeHeight + water - 0.161) {
        plunged = true;
        wet = Math.min(
          Math.hypot(velocity.y, Math.sqrt(Math.max(0, 2 * 9.81 * (lift - water)))),
          6.7,
        );
      }
      if (lift < Math.max(floor, water)) enterWater(-1.47);
    } else {
      if (up !== 0) surfacing = false;
      if (surfacing) {
        velocity.y = damp(velocity.y, 0, 6.9, h);
        lift = damp(lift + velocity.y * h, floatHeight, 4.3, h);
        if (Math.abs(lift - floatHeight) < 0.0001) {
          lift = floatHeight;
          velocity.y = 0;
          surfacing = false;
        }
      } else {
        if (up * velocity.y <= 0) velocity.y = 0;
        if (up !== 0) velocity.y = damp(velocity.y, goal.y, 6.9, h);
        lift = clamp(lift + h * velocity.y, floor, floatHeight);
        if (lift >= floatHeight || lift <= floor) velocity.y = 0;
      }
      const grab = up > 0.3 && lift > water + 0.085 && edge(eye.x, eye.z) < margin + 0.1;
      crossing = grab ? crossing + h : 0;
      brace = grab && prepareExit() ? crossing / 0.16 : 0;
      if (brace > 1) {
        from.copy(eye);
        velocity.setScalar(0);
        place = 'climb';
        crossing = brace = 0;
        return;
      }
    }
    bob =
      place === 'swim'
        ? 0.015 * smoothstep(lift, water, floatHeight) * Math.sin(2.41 * elapsed)
        : 0;
    eye.y = lift + bob;
  }
  function turn(h: number, yaw: number) {
    bearing ??= yaw;
    const moving = goal.lengthSq() > 0.001;
    if (!moving && !(layout?.onBoard && boardApproach(eye.z, 0) > 0.8)) return;
    const target = moving ? Math.atan2(-goal.x, -goal.z) : 0;
    const angle = Math.atan2(Math.sin(target - bearing), Math.cos(target - bearing));
    bearing += clamp(angle, -8 * h, 8 * h);
    goal.multiplyScalar(0.24 + 0.76 * Math.max(0, Math.cos(angle)));
  }
  function integrate(h: number, input: Steering, yaw: number) {
    elapsed += h;
    const { x, z } = eye;
    if (place === 'climb') {
      crossing += h;
      const arrived = exit.step(eye, from, to, crossing);
      lift = eye.y;
      if (arrived) {
        place = 'deck';
        crossing = 0;
      }
      return;
    }
    const swimming = place === 'swim' || place === 'entry';
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const forward = input.pitchAxis,
      strafe = input.rollAxis,
      vertical = input.throttleAxis;
    const up = Math.abs(vertical) > 0.05 ? vertical : 0;
    const max = swimming
      ? 1.53
      : place === 'wade'
        ? 0.972
        : place === 'stairs'
          ? 1.42
          : input.sprint
            ? connected
              ? 5.81
              : 3.45
            : connected
              ? 3.82
              : 1.83;
    goal
      .set(strafe * c - forward * s, swimming ? up : 0, -strafe * s - forward * c)
      .clampLength(0, 1)
      .multiplyScalar(lerp(max, input.sprint ? 1.24 : 0.91, steps()));
    if (place === 'deck' || place === 'gallery') turn(h, yaw);
    else bearing = undefined;
    if (swimming) {
      const pace = cycle.advance(h, Math.hypot(goal.x, goal.z) / max, !!input.sprint);
      goal.x *= pace / max;
      goal.z *= pace / max;
      if (input.sprint) goal.y *= 1.48;
    }
    const factor = -Math.expm1(-h * (swimming ? 6.9 : 15.6));
    velocity.x += factor * (goal.x - velocity.x);
    velocity.z += factor * (goal.z - velocity.z);
    if (velocity.lengthSq() < 1e-8) velocity.setScalar(0);
    if (swimming) {
      const old = eye.y;
      inPool(h, up);
      const dist = Math.hypot(eye.x - x, eye.z - z, (eye.y - old) * 0.64);
      active += dist;
    } else {
      walk(x + velocity.x * h, z + velocity.z * h, h);
      if (place !== 'entry' && place !== 'swim') {
        const upperDeck = place === 'gallery';
        const floor = layout
          ? layout.floor(eye.x, eye.z)
          : upperDeck
            ? clubFloor
            : place === 'stairs'
              ? stairLevel(eye.z)
              : place === 'wade'
                ? bathLevel(eye.x)
                : deckLevel(eye.x, eye.z);
        lift = layout?.riding ? floor + eyeHeight : damp(lift, floor + eyeHeight, 19, h);
        if (eye.x === x) velocity.x = 0;
        if (eye.z === z) velocity.z = 0;
        const distance = Math.hypot(eye.x - x, eye.z - z);
        const delta = distance / stride(distance / h);
        cycles = (cycles + delta) % 1;
        feet.advance(
          distance,
          h,
          upperDeck ? 'carpet' : place === 'stairs' ? 'tile' : eye.x < -3.81 ? 'glass' : 'stone',
          { phase: cycles, delta, landing: 0 },
        );
        eye.y = lift + feet.lift;
      }
    }
  }
  function step(dt: number, input: Steering, yaw: number, _pitch?: number) {
    wet = 0;
    delete cycle.catch;
    if (!(dt > 0) || !Number.isFinite(dt)) return false;
    const duration = Math.min(dt, 2),
      count = Math.ceil(duration * 120);
    active = 0;
    for (let i = 0; i < count; i++) integrate(duration / count, input, yaw);
    focus.copy(eye);
    speed = place === 'swim' ? Math.min(3, active / duration) : 0;
    return !!wet || (cycle.catch !== undefined && speed > 0.19 && lift > water - 0.33);
  }
  return {
    cycle,
    focus,
    get laneSide() {
      if (!training) return 0;
      if (place === 'wade') return 1;
      return place === 'swim' ? laneSide : 0;
    },
    exit: exit.motion,
    get brace() {
      return brace;
    },
    get tread() {
      return steps() > 0 ? layout?.tread : undefined;
    },
    get stride() {
      return stride(Math.hypot(velocity.x, velocity.z));
    },
    get cycles() {
      return cycles;
    },
    get bearing() {
      return bearing;
    },
    get height() {
      return lift;
    },
    get pace() {
      return Math.hypot(velocity.x, velocity.z);
    },
    step,
    reset,
    feet,
    get place() {
      return place;
    },
    get impactSpeed() {
      return wet;
    },
    get speed() {
      return speed;
    },
    get depth() {
      return Math.max(0, water - eye.y);
    },
  };
}
