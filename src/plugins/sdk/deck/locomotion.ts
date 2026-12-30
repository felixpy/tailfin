import { Euler, MathUtils, Quaternion, Vector3 } from 'three/webgpu';
import type { Navigation } from './navigation';
import { runClearance, runPitch, runSpeed, runSupport } from './running';
import { regularStep, stepLength } from './step-length';

const { lerp, smoothstep, damp, clamp } = MathUtils;
const { sin, cos, PI, hypot } = Math;
type Frame = Pick<Navigation, 'x' | 'z' | 'yaw'>;
function wrap(angle: number) {
  return Math.atan2(sin(angle), cos(angle));
}
const rest = 0.735;
const landingTime = 0.67;

function rocker(pitch: number) {
  const s = -sin(pitch),
    c = cos(pitch);
  return pitch >= 0
    ? -0.17756 * s
    : Math.max(
        0.02704 * s,
        0.03292 * s - 0.00031 * c,
        0.04091 * s - 0.00136 * c,
        0.05728 * s - 0.00508 * c,
        0.08326 * s - 0.01204 * c,
        0.0928 * s - 0.0255 * c,
      );
}
function roll(pitch: number) {
  if (pitch >= 0) return -0.17756 * (1 - cos(pitch));
  return -(pitch / 6) * (rocker(pitch) + 4 * rocker(pitch * 0.5));
}
function shoe(sign: number) {
  const goal = new Vector3(),
    orientation = new Quaternion(),
    pole = new Vector3();
  const anchor = new Vector3(),
    target = new Vector3(),
    ref = new Vector3();
  const euler = new Euler();
  const release = new Vector3(),
    catchPoint = new Vector3();
  let swinging = false;
  let last = 0,
    start = 0,
    pitch = 0,
    clearance = 0,
    previousPitch = 0,
    previousLift = 0;
  function place(nav: Frame, width: number, reach: number, lead: number, vx: number, vz: number) {
    const c = cos(nav.yaw),
      s = sin(nav.yaw);
    target.set(
      nav.x + sign * width * c - reach * s + lead * vx,
      nav.z - sign * width * s - reach * c + lead * vz,
      nav.yaw - sign * 0.083,
    );
    target.z = ref.z + wrap(target.z - ref.z);
  }
  function reset(nav: Frame) {
    place(nav, 0.111, 0.112, 0, 0, 0);
    ref.copy(target);
    anchor.copy(target);
    pitch = clearance = previousPitch = previousLift = 0;
    swinging = false;
    last = sign > 0 ? rest : rest - 0.5;
  }
  function settle(nav: Frame, t: number) {
    if (t === 0) {
      anchor.copy(ref);
      previousPitch = pitch;
      previousLift = clearance;
    }
    const p = smoothstep(t, 0, 1);
    place(nav, 0.111, 0.112, 0, 0, 0);
    ref.lerpVectors(anchor, target, p);
    pitch = previousPitch * (1 - p);
    clearance =
      previousLift * (1 - p) +
      Math.min(0.034, 0.19 * hypot(anchor.x - target.x, anchor.y - target.y)) * sin(PI * p);
  }
  function resume(phase: number) {
    anchor.copy(ref);
    last = (phase + (sign < 0 ? 0.5 : 0)) % 1;
    swinging = false;
  }
  function redirect(
    nav: Frame,
    cycle: number,
    vx: number,
    vz: number,
    offset: number,
    speed: number,
  ) {
    resume(cycle);
    release.copy(ref);
    previousPitch = pitch;
    previousLift = clearance;
    const yaw = nav.yaw + clamp(offset, -0.658, 0.658);
    const c = cos(yaw),
      s = sin(yaw);
    const shift = Math.min(0.252, 0.083 * speed);
    catchPoint.set(
      nav.x + sign * 0.128 * c - 0.162 * s + vx * shift,
      nav.z - sign * 0.128 * s - 0.162 * c + vz * shift,
      ref.z + wrap(yaw - sign * 0.083 - ref.z),
    );
  }
  function advance(
    nav: Frame,
    cycle: number,
    length: number,
    duty: number,
    vx: number,
    vz: number,
    run: number,
    fast: number,
    weight: number,
    turn: number,
    transfer: number,
  ) {
    const phase = (cycle + (sign < 0 ? 0.5 : 0)) % 1;
    const lateral = vx * cos(nav.yaw) - vz * sin(nav.yaw),
      forward = -vx * sin(nav.yaw) - vz * cos(nav.yaw);
    const crossing = smoothstep(Math.abs(lateral), 0.18, 0.96);
    const running = run * Math.max(0, forward);
    const lead = Math.min(0.427, lerp(0.403 - 0.065 * running, 0.5, crossing) * duty * length);
    if (phase < last || phase > duty || swinging) {
      if (!swinging) {
        anchor.copy(ref);
        start = Math.max(last, duty);
      }
      swinging = phase >= last;
      const progress = !swinging ? 1 : clamp((phase - start) / (1 - start), 0, 1);
      const ahead = length * (phase < last ? -phase : 1 - phase) + lead;
      const bend = turn * ahead;
      const arc = 1 - (bend * bend) / 24;
      const c = cos(0.5 * bend),
        s = sin(0.5 * bend);
      const width = 0.09 + 0.134 * crossing + 0.102 * Math.abs(turn * lead);
      place(nav, width, 0.111, ahead * arc, vx * c + vz * s, vz * c - vx * s);
      target.z += clamp(bend, -0.51, 0.51);
      const pass =
        progress +
        lerp(0.076 * (1 - run) * smoothstep(progress, 0.115, 0.481), 0.034, running) *
          progress *
          (1 - progress);
      ref.lerpVectors(anchor, target, smoothstep(pass, 0, 1));
    }
    last = phase;
    if (swinging) duty = start;
    const toe = (phase - duty) / (1 - duty);
    const u = phase / duty;
    const late =
      (0.341 + 0.16 * run) * smoothstep(u, 0.53, 1.105) +
      (0.659 - 0.16 * run) * smoothstep(u, 0.819, 1.106);
    const push = late * (1 - smoothstep(toe, 0.12, 0.793));
    const heel = 1 - smoothstep(phase, 0, 0.18 * duty) + smoothstep(toe, 0.65, 0.914);
    const t = clamp(toe, 0, 1);
    const swing = sin(PI * t);
    pitch =
      (forward >= 0
        ? lerp(0.29 * heel - (1.129 + 0.074 * run) * push, runPitch(u, t, fast), running)
        : 0.59 * heel - 0.24 * push) *
      forward *
      weight;
    clearance =
      weight *
      lerp(
        swing * swing * (0.017 + 0.192 * run + 0.036 * crossing) + swing * 0.039,
        runClearance(t, fast),
        running,
      );
    if (transfer < 1) {
      const planting = phase < 0.5;
      const progress = planting
        ? smoothstep(transfer, 0, landingTime)
        : smoothstep(transfer, 0.05, 1);
      if (planting) ref.copy(catchPoint);
      ref.lerp(release, 1 - progress);
      pitch = lerp(previousPitch, pitch, progress);
      clearance =
        lerp(previousLift, clearance, progress) +
        (planting && previousLift > 0.005 ? 0 : 0.032 * sin(PI * progress));
    }
  }
  function solve(nav: Frame) {
    const c = cos(nav.yaw),
      s = sin(nav.yaw),
      dx = ref.x - nav.x,
      dz = ref.y - nav.z;
    const yaw = clamp(wrap(ref.z - nav.yaw), -0.69, 0.69);
    const reach = -dx * s - dz * c;
    const tilt = lerp(pitch, Math.min(pitch, -1.06), smoothstep(-reach, 0.394, 0.534));
    const travel = roll(tilt);
    const x = dx * c - dz * s - travel * sin(yaw),
      y = reach + travel * cos(yaw);
    const depth = 0.61;
    goal.set(
      sign * clamp(sign * x, 0.078, 0.406),
      clamp(y, 0.112 - depth, 0.112 + depth),
      0.002 + rocker(tilt) + clearance,
    );
    orientation.setFromEuler(euler.set(tilt, 0, yaw, 'ZXY'));
    const direction = clamp(-sign * sin(yaw), 0.083, 0.35);
    pole.set(sign * (0.018 + 0.44 * direction), 1, 0.07);
  }
  return {
    reset,
    redirect,
    resume,
    advance,
    settle,
    solve,
    goal,
    orientation,
    pole,
    sign,
    get recovery() {
      return clearance + 0.73 * Math.abs(goal.y - 0.112);
    },
  };
}
export class CrewSteps {
  readonly left = shoe(-1);
  readonly right = shoe(1);
  private readonly frame = { x: NaN, z: 0, yaw: 0 };
  private reverse = false;
  private transfer = 1;
  private sinceTurn = 0;
  private torsoOffset = 0;
  landing = 0;
  get torso() {
    return this.phase + this.torsoOffset * (1 - smoothstep(this.transfer, 0, 1));
  }
  private heading = 0;
  private curvature = 0;
  speed = 0;
  bearing = 0;
  delta = 0;
  private stopping = 1;
  private rightFirst = false;
  private turnFrom = 0;
  private turnTo = 0;

  phase = rest;
  walk = 0;
  run = 0;
  lateral = 0;
  forward = 0;
  reset() {
    this.frame.x = NaN;
  }
  private stop(dt: number, nav: Frame) {
    const body = this.frame;
    const difference = wrap(nav.yaw - body.yaw);
    this.curvature = 0;
    this.transfer = 1;
    this.sinceTurn = 0;
    if (!this.stopping || (this.stopping === 1 && Math.abs(difference) > 0.42)) {
      const pivot = this.stopping === 1;
      this.turnFrom = body.yaw;
      this.turnTo = body.yaw + (pivot ? clamp(difference, -0.83, 0.83) : 0);
      this.rightFirst = pivot ? difference < 0 : this.right.recovery > this.left.recovery;
      this.right.settle(body, 0);
      this.left.settle(body, 0);
      this.stopping = 0;
    }
    if (this.stopping < 1) {
      const pivot = this.turnTo !== this.turnFrom;
      this.stopping = Math.min(1, this.stopping + dt / (pivot ? 0.298 : 0.394));
      const soon = Math.min(1, this.stopping * 2),
        late = Math.max(0, this.stopping * 2 - 1);
      body.yaw = this.turnTo;
      this.right.settle(body, this.rightFirst ? soon : late);
      this.left.settle(body, this.rightFirst ? late : soon);
      if (pivot) body.yaw = lerp(this.turnFrom, this.turnTo, smoothstep(this.stopping, 0, 1));
      if (this.stopping === 1) this.phase = rest;
    }
    this.bearing = wrap(body.yaw - nav.yaw);
  }
  update(dt: number, distance: number, nav: Frame) {
    const body = this.frame,
      dx = nav.x - body.x,
      dz = nav.z - body.z;
    const length = hypot(dx, dz);
    const turn = wrap(nav.yaw - this.heading);
    const cut = !Number.isFinite(body.x) || length > 0.84 || Math.abs(turn) > 1.41 || dt > 0.32;
    body.x = nav.x;
    body.z = nav.z;
    this.heading = nav.yaw;
    this.delta = this.landing = 0;
    if (cut) {
      this.reverse = false;
      this.bearing = this.curvature = 0;
      this.transfer = 1;
      this.sinceTurn = 0;
      body.yaw = nav.yaw;
      this.phase = rest;
      this.walk = this.run = this.speed = this.forward = this.lateral = 0;
      this.stopping = 1;
      this.left.reset(body);
      this.right.reset(body);
    } else if (dt > 0) {
      const speed = distance / dt;
      const moving = speed > 0.046 && length > 1e-7;
      this.speed = damp(this.speed, moving ? speed : 0, 14, dt);
      this.walk = damp(this.walk, moving ? smoothstep(speed, 0.03, 0.72) : 0, moving ? 16 : 12, dt);
      this.run = damp(this.run, smoothstep(speed, 1.83, 3), 18, dt);
      if (moving) {
        const vx = dx / length,
          vz = dz / length;
        const across = vx * cos(nav.yaw) - vz * sin(nav.yaw),
          down = -vx * sin(nav.yaw) - vz * cos(nav.yaw);
        const along = -vx * sin(body.yaw) - vz * cos(body.yaw);
        if (Math.abs(down) > 0.34 || this.stopping === 1) this.reverse = down < -0.16;
        else if (Math.abs(along) > 0.79) this.reverse = along < 0;
        const goal = Math.atan2(this.reverse ? across : -across, Math.abs(down));
        if (this.stopping === 1) {
          const change = wrap(goal - this.bearing);
          const angle = smoothstep(Math.abs(change), 0.33, 1.57);
          this.phase = rest + angle * 0.098 - (change > 0.33 ? 0.5 : 0);
        }
        this.sinceTurn += dt;
        if (this.sinceTurn > 0.279 && Math.abs(goal - this.bearing) > 0.57 && this.transfer === 1) {
          const catchPhase = goal < this.bearing ? 0.583 : 0.083;
          this.torsoOffset = this.phase - catchPhase;
          this.torsoOffset -= Math.round(this.torsoOffset);
          this.phase = catchPhase;
          this.right.redirect(body, this.phase, vx, vz, goal - this.bearing, speed);
          this.left.redirect(body, this.phase, vx, vz, goal - this.bearing, speed);
          this.transfer = 0;
          this.sinceTurn = 0;
        }
        const previous = this.transfer;
        this.transfer = Math.min(1, this.transfer + dt / 0.127);
        if (previous < landingTime && this.transfer >= landingTime)
          this.landing = this.phase < 0.5 ? 1 : -1;
        const limit = (this.walk < 0.7 ? 12 : 6.8) * dt;
        this.bearing += clamp(damp(this.bearing, goal, 10.7, dt) - this.bearing, -limit, limit);
        this.curvature = damp(
          this.curvature,
          clamp(turn / Math.max(dt, distance), -1.8, 1.8),
          14,
          dt,
        );
        body.yaw = nav.yaw + this.bearing;
        const c = cos(body.yaw),
          s = sin(body.yaw);
        this.lateral = damp(this.lateral, vx * c - vz * s, 17, dt);
        this.forward = damp(this.forward, -vx * s - vz * c, 17, dt);
        const cross = smoothstep(Math.abs(this.lateral), 0.24, 0.92);
        const regular = regularStep(speed);
        const step =
          (stepLength(speed) * lerp(1, 0.66, cross) * (1 - 0.19 * Math.max(0, -this.forward))) /
          (1 + 0.313 * Math.abs(this.curvature) * regular);
        const fast = runSpeed(speed);
        const support = lerp(
          0.627 - 0.055 * smoothstep(speed, 1.22, 2.11),
          runSupport(fast),
          this.run,
        );
        const duty = lerp(support, 0.387 - 0.199 * this.run, cross);
        if (this.stopping > 0) {
          this.left.resume(this.phase);
          this.right.resume(this.phase);
        }
        this.delta = distance / (2 * step);
        this.phase = (this.phase + this.delta) % 1;
        this.right.advance(
          body,
          this.phase,
          step * 2,
          duty,
          vx,
          vz,
          this.run,
          fast,
          this.walk,
          this.curvature,
          this.transfer,
        );
        this.left.advance(
          body,
          this.phase,
          step * 2,
          duty,
          vx,
          vz,
          this.run,
          fast,
          this.walk,
          this.curvature,
          this.transfer,
        );
        this.stopping = 0;
      } else this.stop(dt, nav);
    }
    this.right.solve(body);
    this.left.solve(body);
  }
}
