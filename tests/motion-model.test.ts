import { describe, expect, it } from 'vitest';
import { LIGHT_CRUISE, HEAVY_CRUISE, type FixedWingProfile } from '@/config/flight-profiles';
import { KT_TO_MPS } from '@/simulation/flight-atmosphere';
import { createFlightModel, type MotionStep } from '@/simulation/flight-model';

const environment = { sampleElevation: () => 0 };
const spawn = { label: 'Example', headingDeg: 126, altM: 5432, exactAltitude: true };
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
};

const testProfile: FixedWingProfile = {
  ...LIGHT_CRUISE,
  minimumKt: 90,
  cruiseKt: 115,
  maximumKt: 136,
  fullFlaps: { minimumKt: 82, cruiseKt: 100, maximumKt: 108 },
  speedResponse: 2,
  turbulence: 0,
  pitch: { curve: 'path', trimRad: 0.05 },
  lateral: { ...HEAVY_CRUISE.lateral, bank: 13 },
  rpm: {
    initial: 900,
    base: 900,
    throttleGain: 200,
    climbGain: 0,
    speedGain: 0,
    minimum: 850,
    maximum: 1100,
  },
};

describe('numerical flight model', () => {
  it('supports an independent speed envelope, engine, pitch, bank and gust response', () => {
    const aircraft = createFlightModel(testProfile, environment);
    const calm = createFlightModel(testProfile, environment);
    for (const model of [aircraft, calm]) {
      model.spawn(spawn);
      expect(model.telemetry.tasKt).toBeCloseTo(115);
      expect(model.telemetry.rpm).toBe(900);
      expect(model.getAltitudeState()).toMatchObject({ selectedAltM: 5000, currentAltM: 5432 });
    }
    for (let i = 1; i <= 420; i++) {
      const step = { ...neutral, elapsed: i * neutral.dt, rollAxis: 1, throttleAxis: 1 };
      aircraft.step({ ...step, inCloud: 1, weather: 'thunderstorm' });
      calm.step(step);
    }
    expect(aircraft.pose).toEqual(calm.pose);
    expect(aircraft.telemetry.rollDeg).toBeCloseTo(13, 2);
    expect(aircraft.telemetry.tasKt).toBeGreaterThan(135);
    expect(aircraft.telemetry.tasKt).toBeLessThan(136);
    expect(aircraft.telemetry.rpm).toBeCloseTo(1100, 2);
    expect(aircraft.autopilot).toBe(false);
    aircraft.setFlaps(2);
    expect(aircraft.flapsTarget).toBe(1);
    for (let i = 0; i < 500; i++)
      aircraft.step({ ...neutral, elapsed: 7 + i * neutral.dt, throttleAxis: -1 });
    expect(aircraft.telemetry.tasKt).toBeCloseTo(82, 2);
    expect(aircraft.telemetry.throttle).toBeCloseTo(0.24, 7);
  });

  it('transfers the selected altitude, route, climb, attitude and flaps without aliasing the old state', () => {
    const before = createFlightModel(LIGHT_CRUISE, environment);
    before.spawn(spawn);
    before.setTargetAltitude(7000);
    before.setFlaps(0.5);
    for (let i = 0; i < 40; i++) before.step({ ...neutral, rollAxis: -1, rudderAxis: -1 });
    const pose = { ...before.pose };
    const telemetry = { ...before.telemetry };
    const after = createFlightModel(HEAVY_CRUISE, environment, before);
    expect(after.getAltitudeState()).toEqual(before.getAltitudeState());
    expect(after.flapsTarget).toBe(0.5);
    expect(after.autopilot).toBe(false);
    expect(after.headingHoldRad).toBe(before.headingHoldRad);
    expect(after.pose).toMatchObject({
      x: pose.x,
      y: pose.y,
      z: pose.z,
      vy: pose.vy,
      pitchRad: pose.pitchRad,
      bankRightRad: pose.bankRightRad,
    });
    expect(after.pose.yawRad).toBeCloseTo(Math.atan2(-pose.vx, -pose.vz), 12);
    expect(Math.hypot(after.pose.vx, after.pose.vz)).toBeCloseTo(488 * KT_TO_MPS, 10);
    expect(after.telemetry).toMatchObject({
      activeWaypoint: 'EXAMPLE',
      flaps: telemetry.flaps,
      tourWaypointIndex: null,
    });
    after.applyOriginShift(10, -30);
    after.step(neutral);
    expect(before.telemetry).toEqual(telemetry);
    expect(before.pose).toEqual(pose);
  });

  it('advances along the tour on autopilot and retains the active leg through an aircraft change', () => {
    const model = createFlightModel(HEAVY_CRUISE, environment);
    const first = model.telemetry.activeWaypoint;
    for (let i = 0; i < 600 && model.telemetry.activeWaypoint === first; i++) {
      model.step({ ...neutral, dt: 0.2, elapsed: i * 0.2 });
    }
    expect(model.telemetry.activeWaypoint).not.toBe(first);
    expect(model.telemetry.tourWaypointIndex).toBe(1);
    const replacement = createFlightModel(LIGHT_CRUISE, environment, model);
    expect(replacement.telemetry.activeWaypoint).toBe(model.telemetry.activeWaypoint);
    expect(replacement.headingHoldRad).toBeNull();
    expect(replacement.autopilot).toBe(true);
  });

  it('does not integrate, consume manual input or advance a waypoint during a redraw', () => {
    const model = createFlightModel(HEAVY_CRUISE, environment);
    const pose = { ...model.pose };
    const index = model.telemetry.tourWaypointIndex;
    for (const dt of [0, -1, 0]) {
      model.step({ ...neutral, dt, rollAxis: 1, throttleAxis: 1, rudderAxis: 1, level: true });
      expect(model.autopilot).toBe(true);
      expect(model.pose).toEqual(pose);
      expect(model.telemetry.tourWaypointIndex).toBe(index);
    }
  });

  it('refreshes terrain and altitude readouts when paused without changing position', () => {
    let ground = 0;
    const model = createFlightModel(LIGHT_CRUISE, { sampleElevation: () => ground });
    model.spawn(spawn);
    const before = { ...model.pose };
    model.setTargetAltitude(4000);
    expect(model.telemetry.selectedAltM).toBe(4000);
    expect(model.telemetry.altMode).toBe('DES');
    ground = 4850;
    model.step({ ...neutral, dt: 0 });
    expect(model.pose).toEqual(before);
    expect(model.telemetry).toMatchObject({ msaFloorM: 6000, msaActive: true, altMode: 'CLB' });
  });

  it('supports manual nose-up and nose-down pitch, auto-level, hold, floor and ceiling', () => {
    const model = createFlightModel(LIGHT_CRUISE, environment);
    model.spawn({ label: 'Pitch', headingDeg: 90, altM: 5000, exactAltitude: true });
    expect(model.autopilot).toBe(true);

    // Pull nose up (pitchAxis = +1)
    for (let i = 1; i <= 90; i++) {
      model.step({ ...neutral, elapsed: i * neutral.dt, pitchAxis: 1 });
    }
    expect(model.autopilot).toBe(false);
    expect(model.telemetry.pitchDeg).toBeGreaterThan(8);
    expect(model.telemetry.vsiFpm).toBeGreaterThan(1000);
    expect(model.pose.y).toBeGreaterThan(5020);
    expect(model.elevator).toBeGreaterThan(0.2);

    // Release with autoLevel: true -> levels off and holds current altitude (doesn't snap back)
    const afterClimbAlt = model.pose.y;
    for (let i = 91; i <= 300; i++) {
      model.step({ ...neutral, elapsed: i * neutral.dt, autoLevel: true });
    }
    expect(Math.abs(model.telemetry.pitchDeg)).toBeLessThan(1);
    expect(model.pose.y).toBeGreaterThan(afterClimbAlt);

    // Push nose down (pitchAxis = -1) with autoLevel: false -> holds dive pitch until L is pressed
    for (let i = 301; i <= 390; i++) {
      model.step({ ...neutral, elapsed: i * neutral.dt, pitchAxis: -1, autoLevel: false });
    }
    expect(model.telemetry.pitchDeg).toBeLessThan(-8);
    expect(model.telemetry.vsiFpm).toBeLessThan(-1000);
    for (let i = 391; i <= 450; i++) {
      model.step({ ...neutral, elapsed: i * neutral.dt, autoLevel: false });
    }
    expect(model.telemetry.pitchDeg).toBeLessThan(-8);

    // Pressing L levels the nose
    for (let i = 451; i <= 600; i++) {
      model.step({ ...neutral, elapsed: i * neutral.dt, autoLevel: false, level: i === 451 });
    }
    expect(Math.abs(model.telemetry.pitchDeg)).toBeLessThan(1);
  });

  const malformed: readonly Partial<FixedWingProfile>[] = [
    { minimumKt: 0 },
    { minimumKt: LIGHT_CRUISE.maximumKt },
    { cruiseKt: 300 },
    { maximumKt: Infinity },
    { fullFlaps: { ...LIGHT_CRUISE.fullFlaps, cruiseKt: 0 } },
    { speedResponse: 0 },
    { turbulence: -1 },
    { lateral: { ...LIGHT_CRUISE.lateral, lag: 0 } },
    { lateral: { ...LIGHT_CRUISE.lateral, bank: 90 } },
    { throttle: { ...LIGHT_CRUISE.throttle, trim: 1.1 } },
    { rpm: { ...LIGHT_CRUISE.rpm, initial: 6000 } },
    { pitch: { ...LIGHT_CRUISE.pitch, exponent: 0 } },
    { pitch: { ...HEAVY_CRUISE.pitch, trimRad: NaN } },
  ];
  it.each(malformed)('rejects invalid tuning before the first step (%j)', (patch) => {
    expect(() => createFlightModel({ ...LIGHT_CRUISE, ...patch }, environment)).toThrow(RangeError);
  });
});
