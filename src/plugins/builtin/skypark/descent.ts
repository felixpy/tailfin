import type { ActionResult, MotionControls } from '@/plugins/sdk';
import type { JumpPose } from './spec';
import { runningExit } from './jump-exit';
import { createAirRoutines } from './air-routines';

interface Horizontal {
  x: number;
  z: number;
}

interface Launch extends Horizontal {
  exit?: 0 | 1;
  y: number;
  yaw: number;
  vx: number;
  vy: number;
  vz: number;
  wingsuit: boolean;
}

const OPEN_SECONDS = 2.5;
const PELVIS_M = 0.96;
const AUTO_OPEN_M = 1000;
const FINISH_M = 200;
const PROFILE_LIMIT = 120;
const GRAVITY = 9.80665;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const blend = (a: number, b: number, t: number) => a + (b - a) * t;
function ease(a: number, b: number, x: number) {
  const u = clamp((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
}

export function createDescent(
  start: Launch,
  sampleElevation: (x: number, z: number) => number,
  push = runningExit,
) {
  const wing = start.wingsuit;
  const downwash = 12 * ease(150, 265, Math.hypot(start.vx, start.vz));
  const air = { x: start.vx, z: start.vz };
  const trim = wing ? -0.3 : -0.2;
  let driftX = start.vx,
    driftZ = start.vz;
  let forward = push.forward,
    stick = 0;
  const state: JumpPose & Launch & { bank: number } = {
    ...start,
    vx: driftX - Math.sin(start.yaw) * forward,
    vy: start.vy + push.up,
    vz: driftZ - Math.cos(start.yaw) * forward,
    phase: 'flight',
    pitch: trim,
    bank: 0,
    rollRad: 0,
    turn: 0,
    brake: 0,
    deployment: 0,
    time: 0,
    dt: 0,
  };

  let distanceM = 0;
  let maxSpeedMps = Math.hypot(state.vx, state.vy, state.vz);
  let deploymentM: number | null = null;
  let deploymentS: number | undefined;
  let profile: (readonly [number, number])[] = [];
  let intervalS = 0.25;
  let nextSampleS = 0;
  let automatic = false;
  let result: ActionResult | undefined;
  let aglM = 0;
  const routines = createAirRoutines(state);

  function height(x: number, y: number, z: number) {
    const elevation = sampleElevation(x, z);
    return y - PELVIS_M - (Number.isFinite(elevation) ? Math.max(0, elevation) : 0);
  }

  function sample(seconds: number, meters: number) {
    const altitude = Math.max(0, meters);
    const last = profile.at(-1);
    if (last?.[0] === seconds && last[1] === altitude) return;
    if (profile.length >= PROFILE_LIMIT) {
      profile = profile.filter(([t], i) => i % 2 === 0 || t === deploymentS);
      intervalS *= 2;
    }
    profile.push(Object.freeze([seconds, altitude] as const));
    nextSampleS = seconds + intervalS;
  }

  function open(meters: number, assisted: boolean, seconds = state.time) {
    deploymentM = meters;
    deploymentS = seconds;
    sample(seconds, meters);
    automatic = assisted;
    state.phase = 'opening';
    routines.check(meters);
  }

  function finish() {
    state.phase = 'complete';
    state.dt = 0;
    sample(state.time, aglM);
    result = Object.freeze({
      exit: start.exit ?? 0,
      durationS: state.time,
      distanceM,
      dropM: Math.max(0, start.y - state.y),
      maxSpeedMps,
      deploymentM,
      ...(deploymentS !== undefined && { deploymentS }),
      profile: Object.freeze(profile),
      automatic,
      wingsuit: wing,
    });
  }

  function checkAltitude() {
    aglM = height(state.x, state.y, state.z);
    if (aglM <= FINISH_M) finish();
    else if (aglM <= AUTO_OPEN_M && state.phase === 'flight') open(aglM, true);
    else if (!profile.length) sample(0, aglM);
    routines.check(aglM);
  }

  function deploy() {
    if (state.phase !== 'flight') return;
    checkAltitude();
    if (state.phase === 'flight') open(aglM, false);
  }

  function opening(h: number) {
    if (state.phase === 'opening') {
      state.deployment += h / OPEN_SECONDS;
      if (state.deployment >= 1 - 1e-10) {
        state.deployment = 1;
        state.phase = 'canopy';
      }
    }
    return ease(0.16, 0.84, state.deployment);
  }

  function advance(h: number, controls: MotionControls, wind: Horizontal) {
    const loaded = opening(h);
    const { bank, pitch: pull, rotation: rotating } = routines.advance(h);
    const lateral = clamp(controls.rollAxis + 0.72 * controls.rudderAxis, -1, 1);
    const turn = controls.level ? 0 : lateral + (1 - Math.abs(lateral)) * bank;
    const axis = clamp(controls.pitchAxis, -1, 1);
    const pitch = controls.level ? 0 : axis + (1 - Math.abs(axis)) * pull;
    stick = blend(stick, pitch, -Math.expm1(-h * (controls.rapidPitch ? 9 : 4.8)));
    const dive = Math.max(0, -stick),
      flare = Math.max(0, stick);
    state.brake = flare;
    state.turn = blend(state.turn, turn, -Math.expm1(-h * 4.2));
    state.bank = state.turn * blend(wing ? 0.95 : 0.76, 0.5, loaded);
    state.yaw -= state.turn * blend(wing ? 0.38 : 0.65, 0.56, loaded) * (1 - 0.72 * rotating) * h;
    state.pitch = blend(blend(trim, -0.9, dive), 0.06, flare) * (1 - loaded);

    const speed = wing ? 40 + 14 * dive - 13 * flare : 9 + 10 * dive - 5 * flare;
    const down = wing ? 16 + 30 * dive - 4 * flare : 54 + 22 * dive - 10 * flare;
    const cruise = blend(speed * (1 - 0.32 * rotating), 12 + 4 * dive - 7 * flare, loaded);
    const wash = downwash * (1 - ease(4.4, 7.4, state.time));
    const sink = blend(down, 4.2 + 2.8 * dive - 1.4 * flare + wash, loaded * (2 - loaded));
    const terminal = sink * (1 + 0.23 * state.turn ** 2 + (wing ? 0.85 : 0.14) * rotating);
    const { vx, vy, vz } = state;

    const drag = (-GRAVITY * vy * Math.abs(vy)) / (terminal * terminal);
    state.vy += clamp(drag - GRAVITY, -25, 23 + 43 * loaded) * h;

    const windLimit = Math.min(0.9 * cruise, blend(wing ? 17 : 7, 8, loaded));
    const drift = 1 / Math.hypot(1, wind.x / windLimit, wind.z / windLimit);
    const response = 0.03 + 0.54 * ease(0.14, 1.28, state.time) + 1.9 * loaded;
    const gain = -Math.expm1(-response * h);
    const wx = wind.x * drift,
      wz = wind.z * drift;
    driftX = blend(driftX, wx, gain);
    driftZ = blend(driftZ, wz, gain);
    const sin = Math.sin(state.yaw),
      cos = Math.cos(state.yaw);
    const dy = (vy + state.vy) * h * 0.5;
    const budget = (vx - wx) ** 2 + (vz - wz) ** 2 + vy * vy - 2 * GRAVITY * dy;
    const cross = cos * (driftX - wx) - sin * (driftZ - wz);
    const along = -sin * (driftX - wx) - cos * (driftZ - wz);
    const available = Math.sqrt(Math.max(0, budget - state.vy ** 2 - cross * cross)) - along;
    forward += Math.min(7.8 * h, (cruise - forward) * gain, Math.max(0, available - forward));
    state.vx = driftX - sin * forward;
    state.vz = driftZ - cos * forward;
    const dx = (vx + state.vx) * h * 0.5;
    const dz = (vz + state.vz) * h * 0.5;
    const next = height(state.x + dx, state.y + dy, state.z + dz);
    let fraction = 1;
    if (next <= FINISH_M) {
      let safe = 0;
      for (let i = 0; i < 28; i++) {
        const t = (safe + fraction) * 0.5;
        const gap = height(state.x + dx * t, state.y + dy * t, state.z + dz * t);
        if (gap > FINISH_M) safe = t;
        else fraction = t;
      }
      fraction = safe;
      state.time -= h * (1 - fraction);
      state.vx = blend(vx, state.vx, fraction);
      state.vy = blend(vy, state.vy, fraction);
      state.vz = blend(vz, state.vz, fraction);
    }
    if (state.phase === 'flight' && next <= AUTO_OPEN_M) {
      const end = Math.max(next, FINISH_M);
      const afterPull = h * fraction * ((AUTO_OPEN_M - end) / (aglM - end));
      open(AUTO_OPEN_M, true, state.time - afterPull);
      opening(h * ((AUTO_OPEN_M - next) / (aglM - next)));
    }
    state.x += dx * fraction;
    state.z += dz * fraction;
    state.y += dy * fraction;
    distanceM += Math.hypot(dx, dz) * fraction;
    maxSpeedMps = Math.max(maxSpeedMps, Math.hypot(state.vx, state.vy, state.vz));
    aglM = next <= FINISH_M ? height(state.x, state.y, state.z) : next;
    if (next <= FINISH_M) finish();
    else if (state.time >= nextSampleS) sample(state.time, aglM);
    routines.check(aglM);
  }

  function step(dt: number, controls: MotionControls, wind: Horizontal) {
    if (result) return;
    const count = Math.ceil(dt * 120);
    state.dt = Number.isSafeInteger(count) && count > 0 ? dt : 0;
    if (!state.dt) return;
    checkAltitude();
    if (result) return;
    const from = state.time;
    const h = dt / count;
    air.x = air.z = 0;
    for (let i = 0; i < count; i++) {
      state.time = from + (i + 1) * h;
      const x = driftX,
        z = driftZ;
      advance(h, controls, wind);
      air.x += (x + driftX) * 0.5;
      air.z += (z + driftZ) * 0.5;
      if (result) break;
    }
    air.x /= count;
    air.z /= count;
  }

  function rebase(reproject: (x: number, z: number) => Horizontal) {
    const position = reproject(state.x, state.z);
    state.x = position.x;
    state.z = position.z;
  }

  checkAltitude();
  return {
    state,
    air,
    get inWake() {
      return !result && state.time < 0.85;
    },
    slipstream(change: { x: number; y: number; z: number }) {
      const gain = 1 - ease(0.36, 0.85, state.time);
      driftX += change.x * gain;
      driftZ += change.z * gain;
      state.vx += change.x * gain;
      state.vy += change.y * gain;
      state.vz += change.z * gain;
    },
    step,
    deploy,
    roll: routines.roll,
    technique: routines.technique,
    get rhythm() {
      return routines.rhythm;
    },
    get aerial() {
      return {
        yaw: state.yaw,
        pitch: state.pitch,
        brake: state.brake,
        ...routines.aerial,
        ...(!automatic && deploymentM !== null && { manualM: deploymentM }),
      };
    },
    rebase,
    get result() {
      return result;
    },
    get distanceM() {
      return distanceM;
    },
    get altitudeM() {
      return Math.max(0, aglM);
    },
  };
}
