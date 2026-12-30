import { MathUtils, Vector3 } from 'three/webgpu';
import { trampolineScore, type MotionControls } from '@/plugins/sdk';
import {
  backHeight,
  bed,
  channel,
  clearance,
  deckHalf,
  liftDoor,
  far,
  forecastRebound,
  legWork,
  reaction as bedReaction,
  gravity,
  half,
  launchZ,
  minClearance,
  padding,
  portal,
  stance,
  surface,
  target,
  timeToFall,
  wall,
} from './bungee-bed';

import { aerobatics, aerialState } from './bungee-tricks';
import { footReach, padFace, wallSteps as createWallSteps } from './bungee-wall';

const { clamp, lerp, smoothstep } = MathUtils;
const tau = Math.PI * 2;
const practiceDepth = 6.65;
const airControl = 0.86;
type Phase = 'deck' | 'fall' | 'compression' | 'rebound' | 'settling' | 'net' | 'complete';

function attempt() {
  return {
    phase: 'deck' as Phase,
    position: new Vector3(0, stance, launchZ),
    velocity: new Vector3(),
    cloth: bed(),
    ...aerialState(),
    time: 0,
    clock: 0,
    lean: 0,
    pitch: 0,
    running: false,
    stopping: false,
    airborne: 0,
    backDrop: 0,
    load: 0,
    walk: 0,
    stride: 0,
    direction: 0,

    netYaw: 0,
    wallRun: 0,
    wallFoot: 0,
    wallTrail: 0,
    wallY: 0,
    wallPhase: 0,
    wallSteps: 0,
    wallStepHit: 0,
    returned: false,
    landing: 0,
    wallKick: 0,
    wallKicks: 0,
    bounces: 0,
    maxHeight: 0,
    peak: 0,
    drop: 0,
  };
}
function initial() {
  return {
    ...attempt(),
    get bedOffset(): number {
      return lerp(stance, backHeight, this.backDrop);
    },
    get height(): number {
      return Math.max(
        0,
        this.position.y - this.bedOffset - surface(this.position.x, this.position.z),
      );
    },
    get atExit(): boolean {
      return (
        this.phase === 'net' &&
        Math.abs(this.position.x - portal) < 1.32 &&
        this.position.z > wall - 1.56
      );
    },
    get standing(): boolean {
      return this.phase === 'deck' || this.phase === 'complete' || this.phase === 'net';
    },
  };
}
export type Fall = ReturnType<typeof initial>;

export function result(state: Fall) {
  const { bounces, wallKicks, steps, atExit } = state;
  const flips = state.flip.count,
    twists = state.twist.count;
  const landed = state.phase === 'complete' && !state.returned;
  const round = {
    bounces,
    flips,
    twists,
    steps,
    wallKicks,
    wallSteps: state.wallSteps,
    poses: state.poses,
    ...(state.figure ? { figure: state.figure } : {}),
    landed,
    atExit,
    heightM: state.height,
    maxHeightM: state.maxHeight,
  };
  return { ...round, score: trampolineScore(round) };
}

export function createFall(random = Math.random) {
  const state = initial();
  const p = state.position,
    v = state.velocity;
  const previous = new Vector3();
  let backLanding: boolean | undefined;
  let inBed = false,
    approaching = false,
    elapsed = 0,
    impact = 0,
    stiffness = 0,
    deepest = 0,
    push = 0;
  const drive = new Vector3();
  const moves = aerobatics(state, random);
  const wallContact = createWallSteps(state);
  let gateHeading = 0,
    arrival = 0;
  const deck = () => state.phase === 'deck' || state.phase === 'complete';

  function takeoff() {
    state.phase = 'fall';
    backLanding = undefined;
    state.running = false;
    state.walk = 0;
    state.stride = 0;
    state.maxHeight = state.height;
    v.set(state.lean * 2.4, 4.35, -2.81);
  }
  function jump(altitude: number) {
    if (!deck() || state.running || altitude < minClearance) return false;
    if (state.phase === 'complete') {
      const { clock, lean, pitch, direction, stride } = state;
      Object.assign(state, attempt(), {
        position: p,
        velocity: v,
        clock,
        lean,
        pitch,
        direction,
        stride,
        walk: state.walk,
      });
    }
    elapsed = 0;
    wallContact.reset();
    moves.reset();
    if (p.z <= launchZ + 0.03) takeoff();
    else state.running = true;
    return true;
  }
  function stop() {
    if (state.standing || state.stopping) return false;
    state.stopping = true;
    state.phase = 'settling';
    moves.stop();
    push = 0;
    return true;
  }

  function walk(dt: number, sprint: boolean) {
    const net = state.phase === 'net';
    const running = sprint || state.running;
    const speed = running ? 4.48 : 1.68;
    const k = -Math.expm1(-dt * 12);
    const recovery = state.phase === 'complete' ? 1 - smoothstep(state.landing, 0.18, 0.62) : 1;
    const line =
      state.running && p.z > 0.64
        ? Math.atan2(clamp(p.x, -1.32, 1.32) - p.x, Math.max(0.57, p.z - 1.18))
        : 0;
    const x = state.running ? Math.sin(line) : state.lean * recovery;
    const z = state.running ? -Math.cos(line) : -state.pitch * recovery;
    const previousYaw = state.netYaw;
    if (net) state.netYaw = gateHeading * smoothstep(state.clock - arrival, 0, 1.32);
    const turning = Math.hypot(x, z) > 0.06;
    const angle = Math.atan2(-x, -z) - state.direction;
    const pivot = turning
      ? clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -6.2 * dt, 6.2 * dt)
      : state.netYaw - previousYaw;
    state.direction += pivot;
    const pace = turning ? speed * smoothstep(Math.cos(angle), -0.36, 0.86) : 0;
    v.x = lerp(v.x, x * pace, k);
    v.z = lerp(v.z, z * pace, k);
    previous.copy(p);
    p.x += dt * v.x;
    p.z += dt * v.z;
    if (net) {
      const inside = previous.z > wall - 0.52;
      p.x = inside
        ? clamp(p.x, portal - 0.652, portal + 0.652)
        : clamp(p.x, -half + padding, half - padding);
      p.z = clamp(p.z, far + padding, wall + (Math.abs(p.x - portal) <= 0.652 ? 0.889 : -0.52));
      state.cloth.press(p.x, p.z, 0.097 * smoothstep(clearance(p.x, p.z), 0, 1.32));
      p.y = stance + state.cloth.height(p.x, p.z);
    } else {
      p.z = clamp(p.z, wall + 0.34 * (1 - state.landing), liftDoor - 1.04);
      const taper = Math.max(smoothstep(p.z, -1.59, -0.039) - smoothstep(p.z, 0.64, 1.72), 0);
      const width = lerp(deckHalf - 0.49, 1.67, taper);
      p.x = clamp(p.x, -width, width);
      p.y = stance;
    }
    v.subVectors(p, previous).divideScalar(dt);
    const speedXZ = Math.hypot(v.x, v.z);
    const strideSpeed = Math.max(speedXZ, (0.227 * Math.abs(pivot)) / dt);
    state.walk = lerp(state.walk, Math.min(1, strideSpeed / 1.48), k);
    state.stride += (dt * strideSpeed * tau) / (running ? 1.99 : 1.48);
    if (state.running && p.z <= launchZ) takeoff();
  }

  function aim(wind: Vector3) {
    const gap = padFace - p.z - footReach;
    const side = Math.abs(state.lean);
    const lane = wall - p.z < practiceDepth && Math.abs(p.x) < channel;
    approaching = lane && side < 0.34 && state.pitch < 0.28;
    const center = clamp(-p.x * (approaching ? 1.12 : 0.29), -1.8, 1.8);
    drive.x = lerp(center - wind.x * 0.32, state.lean * 2.65, smoothstep(side, 0.07, 0.57));
    if (approaching) drive.z = gap / 0.65 - wind.z * 0.1;
    else {
      const free = clamp((target - p.z) / 3.24, -1.8, 2.2);
      const input = Math.max(side, Math.abs(state.pitch));
      const drift = Math.max(0, wind.z - airControl * state.pitch);
      const clearanceTime = 2.38;
      const limit = (gap - 0.5 * drift * clearanceTime ** 2) / (clearanceTime + 0.29);
      drive.z = Math.min(limit, lerp(free, -state.pitch * 2.85, smoothstep(input, 0.07, 0.34)));
    }
  }

  const loading = (x: number, z: number) =>
    13.6 + 13.5 * (1 - smoothstep(clearance(x, z), 0.4, 4.9));
  const onCourse = () =>
    backLanding &&
    !state.stopping &&
    state.pitch > -0.52 &&
    state.pitch < 0.28 &&
    Math.abs(state.lean) < 0.34;

  function posture(h: number) {
    if (inBed) {
      if (state.stopping && impact < 5.3) state.backDrop = Math.max(0, state.backDrop - h * 1.25);
      return;
    }
    const height = p.y - surface(p.x, p.z);
    if (v.y > 0) {
      backLanding = undefined;
      const weight = state.stopping ? 0 : 1 - smoothstep(height, backHeight, 5.03);
      state.backDrop = clamp(weight, state.backDrop - 4.5 * h, state.backDrop);
      return;
    }
    if (height > 9.65 || state.figure) return;
    if (backLanding === undefined) {
      const lead = timeToFall(v.y, height - backHeight);
      backLanding =
        !state.stopping &&
        Math.abs(p.x + v.x * lead) < channel &&
        wall - p.z - v.z * lead < practiceDepth;
      if (onCourse()) {
        const x = p.x + v.x * lead;
        const z = p.z + v.z * lead;
        const estimate = forecastRebound(gravity * lead - v.y, loading(x, z), 0);
        if (estimate) moves.plan(lead + estimate.after, estimate.speed, surface(x, z) + backHeight);
      }
    }
    if (backLanding)
      state.backDrop = Math.min(1 - smoothstep(height, 1.95, 9.65), state.backDrop + 3.3 * h);
  }

  function steer(h: number, wind: Vector3) {
    const leaving = elapsed < 0.34 && !state.bounces;
    if (inBed) {
      const pressing = deepest > 0 && !state.stopping;
      const response = -Math.expm1(-h * (pressing ? 13 : 10));
      v.x = lerp(v.x, pressing ? drive.x : 0, response);
      v.z = lerp(v.z, pressing ? drive.z : 0, response);
    } else if (!wallContact.engaged) {
      const accel = state.stopping ? 0 : airControl;
      v.x += h * (accel * state.lean + wind.x - 0.078 * v.x);
      if (!leaving) v.z += h * (-accel * state.pitch + wind.z - 0.078 * v.z);
    }
    const limit = Math.max(1, Math.hypot(v.x, v.z) / 7.54);
    v.x /= limit;
    v.z /= limit;
    const low = 1 - smoothstep(state.height, 0, 4.7);
    const reaction = (d: number, speed: number) => {
      const x = Math.max(0, 1.04 + low * 1.95 - d);
      return x * (16 + 5 * Math.max(speed, 0));
    };
    v.x -= h * Math.sign(p.x) * reaction(half - Math.abs(p.x), Math.sign(p.x) * v.x);
    v.z += h * reaction(p.z - far, -v.z);
    if (
      !leaving &&
      !wallContact.engaged &&
      (state.stopping || Math.abs(p.x) > channel || (low > 0 && v.y < 0))
    )
      v.z -= h * reaction(wall - p.z, v.z);
    const boundary = p.z > padFace - footReach || state.wallFoot ? channel : half - padding;
    const x = p.x + h * v.x;
    p.x = clamp(x, -boundary, boundary);
    if (p.x !== x) v.x *= -0.42;
    const z = p.z + h * v.z;
    p.z = clamp(z, far + padding, Math.abs(p.x) > channel ? padFace - footReach : wall + 2.44);
    if (p.z !== z) v.z *= -0.42;
  }
  function touch(level: number) {
    wallContact.reset();
    inBed = true;
    impact = Math.max(0, -v.y);
    stiffness = loading(p.x, p.z);
    push = deepest = 0;
    state.phase = state.stopping ? 'settling' : 'compression';
    const estimate = onCourse() && forecastRebound(impact, stiffness, Math.max(0, level - p.y));
    if (estimate) moves.plan(estimate.after, estimate.speed, level);
    else moves.clear();
  }
  function support(dt: number, level: number, wind: Vector3) {
    const depth = Math.max(0, level - p.y);
    const rest = 0.097 * smoothstep(clearance(p.x, p.z), 0, 1.32);
    const sinking = state.stopping && impact < 5.3;
    const force = sinking
      ? Math.max(0, gravity + 83 * (depth - rest) - 16 * v.y)
      : bedReaction(depth, v.y, stiffness, deepest, push, state.stopping);
    state.load = force / gravity;
    const before = v.y;
    v.y += (force - gravity) * dt;
    p.y += v.y * dt;
    if (before < 0 && v.y >= 0) {
      deepest = depth;
      if (!state.stopping) {
        state.bounces++;
        aim(wind);
        push = legWork(impact);
        if (!approaching) moves.stop();
      }
    }
    const sink = level - p.y;
    if (sinking && !state.backDrop && Math.abs(sink - rest) < 0.018 && Math.abs(v.y) < 0.096) {
      inBed = false;
      state.phase = 'net';
      gateHeading = Math.atan2(p.x - portal, p.z - wall);
      arrival = state.clock;
      state.load = state.airborne = 0;
      state.landing = 0.72;
      v.setScalar(0);
      state.cloth.press(p.x, p.z, rest);
      p.y = level - rest;
    } else if (sink <= 0 && v.y > 0) {
      inBed = false;
      state.load = 0;
      state.phase = state.stopping ? 'settling' : 'rebound';
      state.cloth.release(v.y);
      if (approaching && !state.stopping && state.pitch > -0.52) moves.launch();
      else moves.stop();
    } else state.cloth.press(p.x, p.z, Math.max(0, sink));
  }

  function integrate(h: number, controls: MotionControls, wind: Vector3, scale: number) {
    const k = -Math.expm1(-22 * h);
    state.lean = lerp(state.lean, controls.rollAxis * scale, k);
    state.pitch = lerp(state.pitch, controls.pitchAxis * scale, k);
    state.clock += h;
    state.landing = Math.max(0, state.landing - h * 2.44);
    state.wallKick = Math.max(0, state.wallKick - h * 2.72);
    state.cloth.advance(h);
    if (state.standing) {
      walk(h, !!controls.sprint);
      return;
    }
    elapsed += h;
    state.time += h;
    moves.rhythm.advance(state.time);
    steer(h, wind);
    posture(h);
    const level = surface(p.x, p.z) + state.bedOffset;
    if (inBed) {
      wallContact.step(h, false);
      support(h, level, wind);
    } else {
      const y = p.y;
      const acceleration = -gravity - 0.00076 * v.y * Math.abs(v.y);
      p.y += h * v.y + 0.5 * h * h * acceleration;
      v.y += h * acceleration;
      if (state.bounces || elapsed > 0.63) wallContact.step(h, true);
      if (y >= stance && p.y < stance && state.bounces > 0 && p.z > wall) {
        state.phase = 'complete';
        moves.clear();
        wallContact.reset();
        state.airborne = state.airwalk = state.wallKick = state.backDrop = 0;
        state.landing = 1;
        state.direction = Math.PI;
        p.y = stance;
        v.setScalar(0);
        return;
      }
      if (p.y < level && v.y < 0) {
        touch(level);
        state.cloth.press(p.x, p.z, level - p.y);
      } else if (!state.stopping) state.phase = v.y > 0 && state.bounces > 0 ? 'rebound' : 'fall';
    }
    const room = state.bounces
      ? state.height
      : Math.min(state.height, Math.max(0, p.y - stance, wall - p.z - 1));
    state.airborne = lerp(
      state.airborne,
      inBed ? 0 : smoothstep(room, 0, 1.18),
      -Math.expm1(-16 * h),
    );
    if (!inBed) {
      const landing =
        state.bounces && p.z > wall - 6.8 && p.y > stance && v.z > 0 ? p.y - stance : state.height;
      moves.advance(h, timeToFall(v.y, landing));
    }

    state.drop = Math.max(state.drop, stance - p.y);
    state.maxHeight = Math.max(state.maxHeight, state.height);
    state.peak = Math.max(state.peak, -v.y);
  }
  function step(dt: number, controls: MotionControls, wind: Vector3) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    const scale = controls.level
      ? 0
      : 1 / Math.max(1, Math.hypot(controls.rollAxis, controls.pitchAxis));
    const n = Math.ceil(dt * 180);
    for (let j = 0; j < n; j++) integrate(dt / n, controls, wind, scale);
  }
  function home() {
    const round = !state.running && state.phase !== 'net';
    const { time, drop, peak, bounces, wallSteps, wallKicks, poses, steps, maxHeight } = state;
    const flips = state.flip.count,
      twists = state.twist.count;
    Object.assign(state, attempt(), { position: p, velocity: v });
    p.set(0, stance, launchZ);
    v.setScalar(0);
    inBed = false;
    elapsed = 0;
    moves.reset();
    wallContact.reset();
    if (round) {
      Object.assign(state, {
        phase: 'complete',
        returned: true,
        time,
        drop,
        peak,
        bounces,
        wallSteps,
        wallKicks,
        poses,
        steps,
        maxHeight,
      });
      state.flip.count = flips;
      state.twist.count = twists;
    }
  }
  return {
    state,
    jump,
    stop,
    step,
    trick: moves.ask,
    technique: moves.technique,
    rhythm: moves.rhythm,
    home,
  };
}
