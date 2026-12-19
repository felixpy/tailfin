import { describe, expect, it } from 'vitest';
import {
  HEAVY_CRUISE,
  LIGHT_CRUISE,
  TRANSPORT_CRUISE,
  type FixedWingProfile,
} from '@/config/flight-profiles';
import { createFlightModel, type FlightModel, type MotionStep } from '@/simulation/flight-model';
import {
  liftShape,
  REALISTIC_REFERENCE_ALTITUDE_M,
  thrustRatio,
} from '@/simulation/realistic-flight';
import { preferences } from '@/platform/storage/preferences';

const neutral: MotionStep = {
  dt: 1 / 60,
  elapsed: 0,
  weather: 'sky-clear',
  inCloud: 0,
  turnResponse: 'standard',
  autoLevel: true,
  rollAxis: 0,
  pitchAxis: 0,
  rudderAxis: 0,
  throttleAxis: 0,
  level: false,
  handling: 'realistic',
};

function fly(profile: FixedWingProfile = LIGHT_CRUISE) {
  const model = createFlightModel(profile, {
    sampleElevation: () => 0,
    initialAutopilot: false,
  });
  model.spawn({
    label: 'Test',
    headingDeg: 90,
    altM: REALISTIC_REFERENCE_ALTITUDE_M,
    exactAltitude: true,
  });
  let elapsed = 0;
  const run = (
    seconds: number,
    input: Partial<MotionStep> | ((m: FlightModel) => Partial<MotionStep>) = {},
  ) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      elapsed += neutral.dt;
      const extra = typeof input === 'function' ? input(model) : input;
      model.step({ ...neutral, ...extra, elapsed });
    }
  };
  return { model, run };
}

/** Holds altitude with the elevator alone while the speed bleeds off at idle. */
function slowToStall() {
  let trim = 0;
  return (model: FlightModel): Partial<MotionStep> => {
    const { vsiFpm, posY } = model.telemetry;
    const error = (REALISTIC_REFERENCE_ALTITUDE_M - posY) / 30 - vsiFpm / 600;
    // Like a pilot easing back, the integral keeps adding aft stick as the speed decays.
    trim = Math.max(-1, Math.min(1, trim + error * 0.002));
    return { throttleAxis: -1, pitchAxis: Math.max(-1, Math.min(1, trim + error * 0.1)) };
  };
}

function enterStall(model: FlightModel, run: ReturnType<typeof fly>['run']) {
  const pilot = slowToStall();
  for (let t = 0; t < 300 && !model.telemetry.stall; t += 0.25) run(0.25, pilot);
  return model.telemetry.stall;
}

function stallIasKt(profile: FixedWingProfile, flaps = 0) {
  const { model, run } = fly(profile);
  model.setFlaps(flaps);
  run(8);
  if (!enterStall(model, run)) throw new Error('No stall');
  return model.telemetry.iasKt;
}

describe('realistic handling', () => {
  it('holds trimmed cruise with the stick released', () => {
    for (const profile of [LIGHT_CRUISE, HEAVY_CRUISE, TRANSPORT_CRUISE]) {
      const { model, run } = fly(profile);
      run(60);
      expect(Math.abs(model.pose.y - REALISTIC_REFERENCE_ALTITUDE_M)).toBeLessThan(30);
      expect(model.telemetry.tasKt).toBeCloseTo(profile.cruiseKt, 0);
      expect(model.telemetry.stall).toBe(false);
    }
  });

  it('keeps the bank the pilot leaves instead of levelling', () => {
    const realistic = fly();
    realistic.run(0.5, { rollAxis: 1 });
    realistic.run(3);
    const assisted = fly();
    assisted.run(0.5, { rollAxis: 1, handling: 'assisted' });
    assisted.run(3, { handling: 'assisted' });
    expect(Math.abs(realistic.model.telemetry.rollDeg)).toBeGreaterThan(20);
    expect(Math.abs(assisted.model.telemetry.rollDeg)).toBeLessThan(5);
  });

  it('rolls past the assisted bank limit and through inverted', () => {
    const { model, run } = fly();
    let steepest = 0;
    run(5, (m) => {
      steepest = Math.max(steepest, Math.abs(m.telemetry.rollDeg));
      return { rollAxis: 1 };
    });
    expect(steepest).toBeGreaterThan(170);
    expect(Number.isFinite(model.pose.yawRad)).toBe(true);
  });

  it('rolls faster in a light aircraft than in a widebody', () => {
    const rollAfter = (profile: FixedWingProfile) => {
      const { model, run } = fly(profile);
      run(1, { rollAxis: 1 });
      return model.telemetry.rollDeg;
    };
    expect(rollAfter(LIGHT_CRUISE)).toBeGreaterThan(rollAfter(HEAVY_CRUISE) * 2);
  });

  it('trades airspeed for height in a climb', () => {
    const { model, run } = fly();
    run(2, { pitchAxis: 0.3 });
    run(4);
    expect(model.pose.y).toBeGreaterThan(REALISTIC_REFERENCE_ALTITUDE_M + 50);
    expect(model.telemetry.tasKt).toBeLessThan(LIGHT_CRUISE.cruiseKt - 15);
  });

  it('turns with bank and pulls more than one g in a level turn', () => {
    const { model, run } = fly();
    const heading = model.telemetry.headingDeg;
    run(0.8, { rollAxis: 1 });
    run(8, (m) => ({ pitchAxis: m.telemetry.vsiFpm < 0 ? 0.15 : 0.05 }));
    expect(Math.abs(model.telemetry.headingDeg - heading)).toBeGreaterThan(20);
    expect(model.telemetry.gLoad).toBeGreaterThan(1.1);
  });

  it('stalls at a different indicated airspeed for each aircraft, lower with flaps', () => {
    const light = stallIasKt(LIGHT_CRUISE);
    const heavy = stallIasKt(HEAVY_CRUISE);
    const transport = stallIasKt(TRANSPORT_CRUISE);
    expect(light).toBeGreaterThan(55);
    expect(light).toBeLessThan(80);
    expect(heavy).toBeGreaterThan(transport);
    expect(transport).toBeGreaterThan(light * 1.5);
    expect(stallIasKt(LIGHT_CRUISE, 1)).toBeLessThan(light * 0.92);
  });

  it('recovers from a stall when the pilot lowers the nose', () => {
    const { model, run } = fly();
    expect(enterStall(model, run)).toBe(true);
    run(3, { pitchAxis: -0.3, throttleAxis: 1, level: true });
    expect(model.telemetry.stall).toBe(false);
    expect(model.telemetry.aoaDeg).toBeLessThan(LIGHT_CRUISE.realistic.stallAoaDeg);
  });

  it('hands back to the autopilot without losing the flight', () => {
    const { model, run } = fly();
    run(1, { rollAxis: 1 });
    run(1, { pitchAxis: 0.4 });
    model.setAutopilot(true);
    run(30);
    expect(model.autopilot).toBe(true);
    expect(Math.abs(model.telemetry.rollDeg)).toBeLessThanOrEqual(LIGHT_CRUISE.lateral.bank + 1);
    for (const value of Object.values(model.pose)) expect(Number.isFinite(value)).toBe(true);
  });

  it('is ignored while the autopilot flies', () => {
    const model = createFlightModel(LIGHT_CRUISE, { sampleElevation: () => 0 });
    const twin = createFlightModel(LIGHT_CRUISE, { sampleElevation: () => 0 });
    for (let i = 1; i <= 120; i++) {
      model.step({ ...neutral, elapsed: i / 60 });
      twin.step({ ...neutral, handling: 'assisted', elapsed: i / 60 });
    }
    expect(model.pose).toEqual(twin.pose);
  });

  it('shapes lift and thrust around the trim point', () => {
    const stall = 15;
    expect(liftShape(5, stall)).toBe(5);
    expect(liftShape(20, stall)).toBeLessThan(stall);
    expect(liftShape(-20, stall)).toBeGreaterThan(-stall);
    const trim = LIGHT_CRUISE.throttle.idle + (LIGHT_CRUISE.throttle.range * 48) / 75;
    expect(thrustRatio(LIGHT_CRUISE, trim)).toBeCloseTo(1);
    expect(thrustRatio(LIGHT_CRUISE, 1)).toBeGreaterThan(1);
    expect(thrustRatio(LIGHT_CRUISE, 0.24)).toBeLessThan(0.1);
  });

  it('remembers the handling preference', () => {
    expect(preferences.handling.read()).toBe('assisted');
    preferences.handling.write('realistic');
    expect(preferences.handling.read()).toBe('realistic');
    preferences.handling.write('assisted');
  });
});
