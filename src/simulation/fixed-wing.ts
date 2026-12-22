import { flightEnvelope } from '@/config/flight-envelope';
import type { FixedWingProfile } from '@/config/flight-profiles';
import type { MotionDriver } from '@/config/vehicle-motion';
import { clamp, damp } from './flight-atmosphere';
import { LateralControl } from './lateral-control';
import { LongitudinalControl } from './longitudinal-control';
import { bankLoadFactor, cruisePropulsion, stepLongitudinalPropulsion } from './propulsion';

export function createFixedWingDriver(profile: FixedWingProfile): MotionDriver {
  const envelope = flightEnvelope(profile);
  const lateral = new LateralControl();
  const longitudinal = new LongitudinalControl();
  let engine = cruisePropulsion(profile);
  let flapsTarget = 0;
  let flapsActual = 0;
  let elevator = 0;
  let load = 1;
  return {
    get yawRad() {
      return lateral.yawRad;
    },
    get trackYawRad() {
      return lateral.trackYawRad;
    },
    get bankRightRad() {
      return lateral.bankRightRad;
    },
    get aileron() {
      return lateral.aileron;
    },
    get rudder() {
      return lateral.rudder;
    },
    get elevator() {
      return elevator;
    },
    get throttle() {
      return engine.throttle;
    },
    get speedMps() {
      return engine.speedMps;
    },
    get rpm() {
      return engine.rpm;
    },
    get flapsTarget() {
      return flapsTarget;
    },
    get flapsActual() {
      return flapsActual;
    },
    get loadFactor() {
      return load;
    },
    get verticalMode() {
      return longitudinal.mode;
    },
    set verticalMode(value) {
      longitudinal.mode = value;
    },
    setFlaps(target) {
      if (Math.abs(flapsTarget - target) >= 0.001) flapsTarget = target;
    },
    reset(state) {
      engine = cruisePropulsion(profile);
      engine.rpm = state.rpm ?? engine.rpm;
      flapsTarget = state.flapsTarget;
      flapsActual = state.flaps;
      elevator = state.elevator;
      lateral.reset(state.trackYawRad, state.pose.bankRightRad);
      longitudinal.reset(state.pose, engine.speedMps, state.verticalMode);
      load = bankLoadFactor(state.pose.bankRightRad);
    },
    advanceTrack(input, pose, targetBank) {
      const { dt, autopilot, throttleAxis, rollAxis, rudderAxis, level } = input;
      flapsActual = damp(flapsActual, flapsTarget, 2.8, dt);
      load = stepLongitudinalPropulsion(profile, engine, {
        dt,
        autopilot,
        throttleAxis,
        flapsActual,
        bankRightRad: lateral.bankRightRad,
        verticalSpeedMps: pose.vy,
      });
      return lateral.step({
        dt,
        speedMps: engine.speedMps,
        rollAxis,
        rudderAxis,
        tuning: profile.lateral,
        level,
        response: input.turnResponse,
        autoLevel: input.autoLevel,
        autopilotBankRad: targetBank(),
        gustRad: input.gustYawRad,
      });
    },
    advanceHeight(input, pose, targetAltitudeM) {
      const { dt, pitchAxis, level, heaveM } = input;
      const demand = longitudinal.step(pose, {
        dt,
        pitchAxis,
        rapidPitch: input.rapidPitch,
        level,
        speedMps: engine.speedMps,
        targetAltitudeM,
        heaveM,
        pitch: profile.pitch,
        envelope,
        tuning: profile.longitudinal,
        response: input.turnResponse,
        autoLevel: input.autoLevel,
        gustRad: input.gustPitchRad,
      });
      elevator = damp(elevator, clamp(demand + (load - 1) * 0.45, -1, 1), 7.5, dt);
    },
  };
}
