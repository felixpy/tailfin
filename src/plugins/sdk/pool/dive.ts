import { MathUtils, Vector3 } from 'three/webgpu';
import type { TrickButton } from '../rhythm';
import type { MotionControls } from '../index';
import {
  diveDifficulty,
  diveForms,
  diveTakeoff as takeoff,
  DiveSequence,
  type DiveForm,
  type DiveStage,
} from '@/gameplay/water-sports';
import type { DivePose } from './diver';
import { contactRadius, entryReach, surfacePoint, type EntryPart } from './dive-contact';

const { clamp, lerp, smoothstep, smootherstep } = MathUtils;
export const springboard = 10;
export const stance = 0.955;
const launchHeight = stance + springboard;
export const boardZ = 4.14;
const gravity = 9.81;
const lift = 2.45;
const forward = 2.85;
const nominal = (lift + Math.sqrt(lift ** 2 + 2 * gravity * (launchHeight - entryReach))) / gravity;
const maxRoll = 0.56;
export const recoverySeconds = 3.25;
export const surfaceDepth = 0.69;
const openingReserve = 0.04;
const tau = 2 * Math.PI;

const profiles = {
  layout: { target: Math.PI, open: (0.875 * Math.PI) / nominal, gain: 0, close: 0.3, extend: 0.3 },
  pike: { target: 3 * Math.PI, open: 2.15, gain: 7.15, close: 0.315, extend: 0.29 },
  tuck: { target: 5 * Math.PI, open: 3.1, gain: 11.05, close: 0.26, extend: 0.245 },
  doublePike: { target: 5 * Math.PI, open: 3.77, gain: 10.15, close: 0.294, extend: 0.27 },
  tripleTuck: { target: 7 * Math.PI, open: 4.1, gain: 16.9, close: 0.244, extend: 0.234 },
  triplePike: { target: 7 * Math.PI, open: 4.87, gain: 14, close: 0.28, extend: 0.254 },
} as const;

const area = (x: number) => x ** 3 * (1 - 0.5 * x);

const ramp = 0.16;
function twist(time: number, sequence: DiveSequence) {
  if (sequence.twistAt === undefined) return 0;
  const t = time - sequence.twistAt;
  const period = Math.max(0.62, sequence.brakeDeadline - sequence.twistAt);
  const length = sequence.overtwist ? 1.5 : 1;
  const brake = period * length;
  if (t >= brake + ramp) return -sequence.side * tau * length;
  const arc =
    t < ramp ? ramp * area(t / ramp) : t - 0.5 * ramp - ramp * area(Math.max(0, t - brake) / ramp);
  return (-sequence.side * tau * arc) / period;
}

type Controls = Pick<MotionControls, 'rollAxis' | 'pitchAxis'>;

const coast = (drag: number, t: number) => -Math.expm1(-drag * t) / drag;

export function createDive(airRate: 0.5 | 1 = 1) {
  const position = new Vector3();
  let takeoffZ = boardZ;
  const contact = new Vector3();
  const offset = new Vector3();
  const pose: DivePose & { twist: number; clock: number; turn: number } = {
    phase: 'ready',
    time: 0,
    pitch: 0,
    roll: 0,
    twist: 0,
    entry: 0,
    compression: 0,
    clock: 0,
    turn: 0,
  };
  let strength = 0,
    lean = 0,
    peak = 0;
  const medals = new Map<DiveForm, number>();
  const sequence = new DiveSequence();
  const steering = () => (sequence.twisting ? 2.62 : 1.52);
  let form: DiveForm = 'layout';
  let score = 0,
    completion = 0,
    deviation = 0;
  let fold = 0,
    shape = 0,
    compactTime = 0,
    openAt = 0;
  let entryPart: EntryPart | undefined;
  let flightTime = 0,
    descent = 0,
    entryY = 0,
    entryPitch = 0,
    entryTwist = 0,
    entryRoll = 0;
  let spin = 0,
    bank = 0,
    upright = 0;

  function reset() {
    position.set(0, launchHeight, boardZ);
    contact.set(0, 0, 0);
    Object.assign(pose, {
      phase: 'ready',
      time: 0,
      pitch: 0,
      roll: 0,
      twist: 0,
      entry: 0,
      compression: 0,
      clock: 0,
      turn: 0,
    });
    score = strength = lean = peak = completion = deviation = flightTime = 0;
    sequence.reset(form);
    fold = shape = compactTime = openAt = 0;
    entryPart = undefined;
    descent = gravity * nominal - lift;
  }
  reset();

  function start(x = 0, z = boardZ, lead = 0) {
    if (pose.phase === 'finish') {
      reset();
      return true;
    }
    if (pose.phase !== 'ready') return false;
    position.set(x, launchHeight, z);
    takeoffZ = z;
    pose.form = form;
    pose.phase = 'flight';
    pose.time = -lead;
    sequence.prepare(lead);
    return true;
  }

  function deadline() {
    return nominal - openingReserve - profiles[form].extend;
  }
  function compress(pressed: boolean, button: TrickButton = 'right') {
    if (pose.phase !== 'flight' || form === 'layout' || sequence.timing) return false;
    sequence.input(pressed, button, pose.time, releaseIn(), releaseWindow());
    return true;
  }

  function projectedError() {
    const { open, gain, target, extend } = profiles[form];
    const h = Math.max(0, nominal - (pose.phase === 'ready' ? 0 : Math.max(0, pose.time)));
    return (
      target +
      pose.pitch -
      open * h -
      strength * steering() * coast(6, h) -
      gain * extend * area(fold)
    );
  }
  function releaseWindow() {
    const { gain } = profiles[form];
    return gain ? 0.4 / gain : 0;
  }
  function releaseIn() {
    const { close, extend, gain } = profiles[form];
    if (!gain || sequence.timing) return 0;
    const required = projectedError() / gain;
    if (required <= 0) return required;
    const delay = Math.max(0, takeoff - (pose.phase === 'ready' ? 0 : pose.time));
    const untilFull = (close + extend) * (0.5 - area(fold));
    if (required >= untilFull) return delay + (1 - fold) * close + required - untilFull;
    let lo = fold,
      hi = 1;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) * 0.5;
      if ((close + extend) * (area(mid) - area(fold)) < required) lo = mid;
      else hi = mid;
    }
    return delay + (hi - fold) * close;
  }
  function stage(): DiveStage {
    if (pose.phase !== 'flight') return pose.phase;
    if (form === 'layout' || sequence.timing) return 'trim';
    if (releaseIn() > releaseWindow()) return 'hold';
    return sequence.held ? 'release' : 'trim';
  }

  function flight(dt: number, { pitchAxis, rollAxis: input }: Controls) {
    const { time, pitch, roll } = pose;
    const rollAxis = sequence.balance(input);
    const { open, gain, close, extend, target } = profiles[form];
    const closing = sequence.held && time >= takeoff && time < deadline();
    const rate = closing ? 1 / close : -1 / extend;
    const reverse = lean * rollAxis < 0 ? Math.log1p(-lean / rollAxis) / 7 : Infinity;
    const rollAt = (h: number) => roll + 1.2 * (rollAxis * h + (lean - rollAxis) * coast(7, h));
    const apex = reverse < dt ? rollAt(reverse) : 0;
    const limited = clamp(apex, -maxRoll, maxRoll);
    let next = fold,
      compact = 0;
    function sample(h: number) {
      const t = time + h;
      const trim = pitchAxis * h + (strength - pitchAxis) * coast(6, h);
      next = clamp(fold + rate * h, 0, 1);
      compact = (area(next) - area(fold)) / rate + (next === 1 ? h - (next - fold) / rate : 0);
      pose.time = t;
      pose.pitch = pitch - open * h - steering() * trim - gain * compact;
      pose.roll = clamp(rollAt(h) + (h > reverse ? limited - apex : 0), -maxRoll, maxRoll);
      pose.twist = twist(t, sequence);
      position.y = launchHeight + lift * t - 0.5 * gravity * t * t;
      position.z = takeoffZ - forward * t;
      if (position.y > contactRadius) return;
      const sign = sequence.overtwist ? -1 : 1;
      const part = surfacePoint(pose.pitch * sign, pose.roll * sign, offset);
      offset.x *= sign;
      offset.z *= sign;
      return position.y + offset.y <= 0 ? part : undefined;
    }

    let h = dt;
    const hit = sample(h);
    if (hit) {
      let lo = 0;
      for (let i = 0; i < 24; i++) {
        const mid = (lo + h) * 0.5;
        if (sample(mid)) h = mid;
        else lo = mid;
      }
      entryPart = sample(h);
    }
    strength = lerp(pitchAxis, strength, Math.exp(-6 * h));
    lean = lerp(rollAxis, lean, Math.exp(-7 * h));
    peak = Math.max(peak, Math.abs(pose.roll), h > reverse ? Math.abs(limited) : 0);
    fold = next;
    compactTime += compact;
    if (closing) openAt = pose.time + fold * extend;
    sequence.advance(pose.time, deadline());
    pose.compression = gain
      ? smoothstep(fold, 0, 1)
      : 0.034 *
        Math.abs(strength) *
        smoothstep(pose.time, 0.147, 0.532) *
        (1 - smoothstep(pose.time, 1.08, 1.43));
    shape = Math.max(shape, pose.compression);
    if (!hit) return;

    flightTime = pose.time;
    contact.copy(position).add(offset);
    contact.y = 0;
    entryY = position.y;
    entryPitch = pose.pitch;
    entryTwist = pose.twist;
    entryRoll = pose.roll;
    descent = gravity * flightTime - lift;
    spin = -open - steering() * strength;
    bank = Math.abs(entryRoll) < maxRoll ? 1.2 * lean : 0;
    upright = Math.round((entryPitch + spin * 0.29) / tau) * tau;
    pose.turn = clamp((entryPitch - upright) / Math.PI, -1, 1);
    deviation = Math.acos(clamp(-Math.cos(entryPitch) * Math.cos(entryRoll), -1, 1));
    const finished =
      Math.abs(entryPitch + target) < Math.PI &&
      (!sequence.twisting || Math.abs(entryTwist + sequence.side * tau) < 0.001);
    const rotation = gain
      ? Math.min(shape, (gain * compactTime) / (0.9 * (target - open * nominal)))
      : 1;
    const line = smoothstep(flightTime - openAt, openingReserve, 0.18);
    completion = finished ? Math.round(100 * rotation * line) : 0;
    const execution =
      entryPart === 'hands'
        ? Math.max(0, Math.round(((100 - 73 * deviation - 14 * peak) * completion) / 100))
        : 0;
    score = sequence.settle(flightTime, execution);
    if (!score) completion = 0;
    medals.set(form, Math.max(medals.get(form) ?? 0, score));
    pose.phase = 'water';
    pose.time = 0;
    water((dt - h) / airRate);
  }

  function water(dt: number) {
    const t = Math.min(recoverySeconds, pose.time + dt);
    const scull = smootherstep(t, 0.84, 1.89);
    const drive = smootherstep(t, 1.36, 2.4);
    const coastUp = smootherstep(t, 2.12, 3.18);
    const rise = 0.14 * scull + 0.49 * drive + 0.37 * coastUp;
    const drag = 3.2 + 1.86 * Math.sin(deviation);
    position.y = lerp(entryY - descent * coast(drag, t), -surfaceDepth, rise);
    position.z =
      takeoffZ -
      forward * (flightTime + coast(2.32, t)) +
      0.29 * pose.turn * scull -
      0.14 * drive -
      0.25 * coastUp;
    const rotate = smootherstep(t, 0.32, 2.06);
    pose.pitch = lerp(entryPitch + spin * coast(11, t), upright, rotate);
    pose.twist = lerp(entryTwist, Math.round(entryTwist / tau) * tau, rotate);
    pose.roll = lerp(entryRoll + bank * coast(9, t), 0, smootherstep(t, 0.09, 0.94));
    pose.entry = smoothstep(t, 0, 0.23);
    pose.time = t;
    if (t >= recoverySeconds) {
      pose.phase = 'finish';
      pose.time = 0;
    }
  }

  return {
    position,
    pose,
    contact,
    start,
    reset,
    compress,
    get stage() {
      return stage();
    },
    get releaseIn() {
      return releaseIn();
    },
    get releaseWindow() {
      return releaseWindow();
    },
    get timing() {
      return sequence.timing;
    },
    get rhythm() {
      const clock =
        pose.phase === 'ready'
          ? 0
          : flightTime + (pose.phase === 'finish' ? recoverySeconds : pose.time);
      return sequence.view(clock, releaseIn(), releaseWindow());
    },
    status() {
      return {
        diveForm: form,
        diveStage: stage(),
        rhythm: this.rhythm,
        ...(pose.phase === 'flight' && {
          trimDeg: this.remainingDeg,
          releaseIn: releaseIn(),
          releaseWindow: releaseWindow(),
        }),
        ...(sequence.timing && { diveTiming: sequence.timing }),
        ...((pose.phase === 'finish' || pose.phase === 'water') && {
          diveScore: score,
          divePoints: this.points,
          diveCompletion: completion,
          entryErrorDeg: this.error,
        }),
      };
    },
    get difficulty() {
      return diveDifficulty[form];
    },
    get completion() {
      return completion;
    },
    get points() {
      return Math.round(score * diveDifficulty[form]);
    },
    step(dt: number, controls: Controls) {
      if (!(dt > 0) || !Number.isFinite(dt)) return false;
      if (pose.phase !== 'ready') pose.clock += dt;
      let entry = false;
      let remaining = dt;
      if (pose.phase === 'flight' && pose.time < 0) {
        const preparing = Math.min(remaining, -pose.time);
        pose.time += preparing;
        remaining -= preparing;
      }
      if (pose.phase === 'flight') remaining *= airRate;
      while (remaining > 0 && pose.phase === 'flight') {
        const t = pose.time;
        const boundary = t < takeoff ? takeoff : t < deadline() ? deadline() : Infinity;
        const h = Math.min(1 / 120, remaining, boundary - t);
        flight(h, controls);
        entry = entryPart !== undefined;
        remaining -= h;
      }
      if (pose.phase === 'water') water(entry ? remaining / airRate : remaining);
      else if (pose.phase !== 'flight') pose.time += remaining;
      return entry;
    },
    get form() {
      return form;
    },
    cycleForm() {
      if (pose.phase !== 'ready') return false;
      form = diveForms[(diveForms.indexOf(form) + 1) % diveForms.length]!;
      pose.form = form;
      sequence.reset(form);
      return true;
    },
    get remainingDeg() {
      if (pose.phase !== 'flight') return 0;
      return Math.round((180 * projectedError()) / Math.PI);
    },
    get score() {
      return score;
    },
    get best() {
      return medals.get(form) ?? 0;
    },
    get error() {
      return Math.round((deviation * 180) / Math.PI);
    },
    get tilt() {
      return Math.round(((pose.pitch + profiles[form].target) * 180) / Math.PI);
    },
    get speed() {
      return pose.phase === 'flight' && pose.time >= 0
        ? Math.hypot(forward, lift - gravity * pose.time)
        : 0;
    },
    get impactSpeed() {
      return Math.hypot(descent, forward);
    },
    get bias() {
      return (profiles[form].open * nominal) / profiles[form].target - 1;
    },
    get entryPart() {
      return entryPart;
    },
    get flightTime() {
      return flightTime;
    },
  };
}
