import type { FixedWingProfile } from '@/config/flight-profiles';
import type { TurnResponse } from '@/contracts';
import {
  clamp,
  damp,
  DEG_TO_RAD,
  GRAVITY,
  KT_TO_MPS,
  sampleIsaAtmosphere,
} from './flight-atmosphere';
import type { MotionPose } from './flight-model';
import type { Propulsion } from './propulsion';

/** Altitude at which each profile's cruise speed and trim angle describe level flight. */
export const REALISTIC_REFERENCE_ALTITUDE_M = 7000;
const REFERENCE_SIGMA = sampleIsaAtmosphere(REALISTIC_REFERENCE_ALTITUDE_M).sigma;
const RESPONSE = { gentle: 0.7, standard: 1, quick: 1.25 };
/** Share of cruise drag that is parasite drag. Cruise sits above minimum-drag speed. */
const PARASITE_SHARE = 0.75;
const IDLE_THRUST = 0.05;
/** The flight path stays short of vertical so heading and Euler attitude remain defined. */
export const MAX_FLIGHT_PATH_RAD = 80 * DEG_TO_RAD;
/** Full aft stick reaches a little past the critical angle. */
const AFT_AUTHORITY_RAD = 4 * DEG_TO_RAD;
const NEGATIVE_STALL_RATIO = 0.7;
const FLAP_LIFT_GAIN = 0.4;
const FLAP_DRAG_GAIN = 1.5;
const THROTTLE_MIN = 0.24;

/** Lift relative to the linear slope, in radians of equivalent angle of attack. */
export function liftShape(alphaRad: number, stallRad: number): number {
  const negativeStall = -stallRad * NEGATIVE_STALL_RATIO;
  if (alphaRad > stallRad) {
    const excess = (alphaRad - stallRad) / (stallRad * 0.8);
    return stallRad * Math.max(0.6, 1 - excess);
  }
  if (alphaRad < negativeStall) {
    const excess = (negativeStall - alphaRad) / (stallRad * 0.8);
    return negativeStall * Math.max(0.6, 1 - excess);
  }
  return alphaRad;
}

/** Thrust in units of cruise drag, from idle through the trim setting to full power. */
export function thrustRatio(profile: FixedWingProfile, throttle: number): number {
  const trim = clamp(trimThrottle(profile), THROTTLE_MIN + 0.01, 0.99);
  const v = profile.maximumKt / profile.cruiseKt;
  const full = PARASITE_SHARE * v * v + (1 - PARASITE_SHARE) / (v * v);
  if (throttle <= trim) {
    const t = (throttle - THROTTLE_MIN) / (trim - THROTTLE_MIN);
    return IDLE_THRUST + (1 - IDLE_THRUST) * clamp(t, 0, 1);
  }
  return 1 + (full - 1) * clamp((throttle - trim) / (1 - trim), 0, 1);
}

function trimThrottle(profile: FixedWingProfile): number {
  const { idle, range, trim } = profile.throttle;
  if (trim !== undefined) return trim;
  const { minimumKt, cruiseKt, maximumKt } = profile;
  return clamp(idle + (range * (cruiseKt - minimumKt)) / (maximumKt - minimumKt), 0.24, 1);
}

/** Dynamic pressure relative to cruise at the reference altitude. */
export function dynamicPressureRatio(
  profile: FixedWingProfile,
  speedMps: number,
  altitudeM: number,
) {
  const cruiseMps = profile.cruiseKt * KT_TO_MPS;
  const { sigma } = sampleIsaAtmosphere(altitudeM);
  return (sigma * speedMps * speedMps) / (REFERENCE_SIGMA * cruiseMps * cruiseMps);
}

export interface RealisticLongitudinalStep {
  h: number;
  pitchAxis: number;
  flaps: number;
  bankRightRad: number;
  response: TurnResponse;
  gustAoaRad: number;
}

/**
 * Point-mass longitudinal flight. The stick sets the commanded angle of attack;
 * releasing it returns to the trim angle, so the aircraft keeps its trimmed
 * speed rather than its attitude. Climbs trade speed for height.
 */
export class RealisticLongitudinal {
  alphaRad = 0;
  gammaRad = 0;
  loadFactor = 1;
  stalled = false;
  /** Normalized elevator demand for the rig. */
  elevator = 0;

  /** Continue from the current pose in one-g flight. */
  begin(pose: Readonly<MotionPose>, speedMps: number, profile: FixedWingProfile) {
    const r = profile.realistic;
    const trim = r.trimAoaDeg * DEG_TO_RAD;
    const stall = r.stallAoaDeg * DEG_TO_RAD;
    this.gammaRad = clamp(
      Math.asin(clamp(pose.vy / Math.max(1, speedMps), -1, 1)),
      -MAX_FLIGHT_PATH_RAD,
      MAX_FLIGHT_PATH_RAD,
    );
    const q = Math.max(0.05, dynamicPressureRatio(profile, speedMps, pose.y));
    this.alphaRad = clamp((trim * Math.cos(this.gammaRad)) / q, -stall, stall);
    this.loadFactor = (q * liftShape(this.alphaRad, stall)) / trim;
    this.stalled = false;
    this.elevator = 0;
  }

  /** Advance one substep. Updates pose height, climb rate, pitch and the engine's speed. */
  step(
    pose: MotionPose,
    engine: Propulsion,
    profile: FixedWingProfile,
    input: RealisticLongitudinalStep,
  ) {
    const { h, pitchAxis, flaps, bankRightRad } = input;
    const r = profile.realistic;
    const trim = r.trimAoaDeg * DEG_TO_RAD;
    const stall = r.stallAoaDeg * DEG_TO_RAD;
    const cruiseMps = profile.cruiseKt * KT_TO_MPS;
    const speed = engine.speedMps;
    const { sigma } = sampleIsaAtmosphere(pose.y);
    const q = Math.max(0.02, (sigma * speed * speed) / (REFERENCE_SIGMA * cruiseMps * cruiseMps));
    const flapLift = 1 + FLAP_LIFT_GAIN * flaps;

    // Stick position maps to angle of attack around trim.
    const aft = stall + AFT_AUTHORITY_RAD;
    const forward = -stall * NEGATIVE_STALL_RATIO - AFT_AUTHORITY_RAD;
    let command =
      pitchAxis >= 0 ? trim + pitchAxis * (aft - trim) : trim + pitchAxis * (trim - forward);
    // Stick force grows with speed; the elevator runs out of authority near the load limit.
    const loadPerRad = (q * flapLift) / trim;
    command = clamp(
      command,
      Math.min(trim, (-0.4 * r.loadLimit) / loadPerRad),
      Math.max(trim, r.loadLimit / loadPerRad),
    );
    this.elevator = clamp(
      command >= trim ? (command - trim) / (aft - trim) : (command - trim) / (trim - forward),
      -1,
      1,
    );

    const shortPeriod = r.pitchResponse * RESPONSE[input.response] * clamp(Math.sqrt(q), 0.35, 1.4);
    this.alphaRad = damp(this.alphaRad, command, shortPeriod, h);
    const alpha = this.alphaRad + input.gustAoaRad;
    this.stalled = alpha > stall || alpha < -stall * NEGATIVE_STALL_RATIO;
    this.loadFactor = loadPerRad * liftShape(alpha, stall);

    const cosGamma = Math.cos(this.gammaRad);
    const gammaRate =
      (GRAVITY / Math.max(1, speed)) * (this.loadFactor * Math.cos(bankRightRad) - cosGamma);
    this.gammaRad = clamp(this.gammaRad + gammaRate * h, -MAX_FLIGHT_PATH_RAD, MAX_FLIGHT_PATH_RAD);

    // Specific forces in g, normalized so cruise thrust balances cruise drag.
    const perDrag = GRAVITY / r.glideRatio;
    const thrust = thrustRatio(profile, engine.throttle) * Math.pow(sigma / REFERENCE_SIGMA, 0.75);
    const parasite = PARASITE_SHARE * q * (1 + FLAP_DRAG_GAIN * flaps);
    const induced = ((1 - PARASITE_SHARE) * this.loadFactor * this.loadFactor) / q;
    const separated = this.stalled ? 3 * ((Math.abs(alpha) - stall * 0.85) / stall) * q : 0;
    const acceleration =
      perDrag * (thrust - parasite - induced - Math.max(0, separated)) -
      GRAVITY * Math.sin(this.gammaRad);
    engine.speedMps = clamp(
      speed + acceleration * h,
      0.2 * cruiseMps,
      1.25 * profile.maximumKt * KT_TO_MPS,
    );

    const previousVy = pose.vy;
    pose.vy = engine.speedMps * Math.sin(this.gammaRad);
    pose.y += (previousVy + pose.vy) * 0.5 * h;
    pose.pitchRad = this.gammaRad + this.alphaRad * Math.cos(bankRightRad);
  }

  /** The ground or ceiling stopped the climb or descent. */
  stopVertical(direction: 1 | -1) {
    if (direction > 0) this.gammaRad = Math.min(this.gammaRad, 0);
    else this.gammaRad = Math.max(this.gammaRad, 0);
  }
}
