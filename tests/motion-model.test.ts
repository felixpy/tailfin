import { describe, expect, it } from 'vitest';
import { FLEET } from '@/config/fleet.catalog';
import {
  LIGHT_CRUISE,
  HEAVY_CRUISE,
  SUPER_HEAVY_CRUISE,
  type FixedWingProfile,
} from '@/config/flight-profiles';
import { flightEnvelope } from '@/config/flight-envelope';
import { KT_TO_MPS } from '@/simulation/flight-atmosphere';
import { LaunchCycle, HANDOFF, RELEASE } from '@/gameplay/launch';
import { createFlightModel, type FlightModel, type MotionStep } from '@/simulation/flight-model';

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

function advance(model: FlightModel, frames: number, input: Partial<MotionStep> = {}, offset = 0) {
  const step = { ...neutral, ...input };
  for (let i = 1; i <= frames; i++) {
    model.step({ ...step, elapsed: (i + offset) * step.dt });
  }
}

const testProfile: FixedWingProfile = {
  ...LIGHT_CRUISE,
  minimumKt: 90,
  cruiseKt: 115,
  maximumKt: 136,
  fullFlaps: { minimumKt: 82, cruiseKt: 100, maximumKt: 108 },
  speedResponse: 2,
  turbulence: 0,
  pitch: { curve: 'path', trimRad: 0.05 },
  longitudinal: { ...HEAVY_CRUISE.longitudinal, noseUp: 13, noseDown: 10 },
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
  it.each(Object.entries(FLEET))(
    '%s responds faster in both directions while respecting its pitch limits',
    (_, card) => {
      for (const pitchAxis of [-1, 1]) {
        function fly(rapidPitch: boolean) {
          const model = createFlightModel(card.motion, environment);
          model.spawn(spawn);
          advance(model, 30, { pitchAxis, rapidPitch });
          return model;
        }
        const normal = fly(false);
        const rapid = fly(true);
        expect(rapid.autopilot).toBe(false);
        expect(rapid.pose.pitchRad * pitchAxis).toBeGreaterThan(
          normal.pose.pitchRad * pitchAxis * 1.4,
        );
        expect(rapid.pose.vy * pitchAxis).toBeGreaterThan(normal.pose.vy * pitchAxis * 1.35);
        expect(rapid.pose.bankRightRad).toBeCloseTo(normal.pose.bankRightRad, 5);
        advance(normal, 300, { pitchAxis }, 30);
        advance(rapid, 300, { pitchAxis, rapidPitch: true }, 30);
        expect(rapid.pose.pitchRad).toBeCloseTo(normal.pose.pitchRad, 2);
        advance(rapid, 360, {}, 330);
        expect(Math.abs(rapid.pose.pitchRad)).toBeLessThan(0.01);
        expect(rapid.pose.y).toBeGreaterThan(flightEnvelope(card.motion).minimumAglM);
      }
    },
  );

  it('eases out of the launch climb without retargeting the autopilot or overriding manual flight', () => {
    const cycle = new LaunchCycle();
    const aircraft = createFlightModel(SUPER_HEAVY_CRUISE, environment);
    const manual = createFlightModel(SUPER_HEAVY_CRUISE, environment);
    const reference = createFlightModel(SUPER_HEAVY_CRUISE, environment);
    const cruise = SUPER_HEAVY_CRUISE.envelope.cruiseM;
    for (const model of [aircraft, manual, reference]) model.spawn({ ...spawn, altM: cruise });
    manual.setAutopilot(false);
    reference.setAutopilot(false);
    cycle.trigger();
    let frame = 0;
    function flyUntil(seconds: number) {
      for (; frame < Math.ceil(seconds / neutral.dt); frame++) {
        const step = { ...neutral, elapsed: frame * neutral.dt };
        const input = { ...step, actionClimbM: cycle.climbM };
        aircraft.step(input);
        manual.step(input);
        reference.step(step);
        cycle.advance(step.dt);
      }
    }
    flyUntil(RELEASE);
    expect(aircraft.pose.vy).toBeGreaterThan(4);
    expect(aircraft.pose.pitchRad).toBeGreaterThan(0.04);
    flyUntil(RELEASE + 1.62);
    expect(aircraft.pose.vy).toBeLessThan(0);
    flyUntil(HANDOFF);
    expect(manual.pose).toEqual(reference.pose);
    expect(aircraft.getAltitudeState().selectedAltM).toBe(cruise);
    expect(Math.abs(aircraft.pose.y - cruise)).toBeLessThan(1);
  });

  it('supports an independent speed envelope, engine, pitch, bank and gust response', () => {
    const aircraft = createFlightModel(testProfile, environment);
    const calm = createFlightModel(testProfile, environment);
    for (const model of [aircraft, calm]) {
      model.spawn(spawn);
      expect(model.telemetry.tasKt).toBeCloseTo(115);
      expect(model.telemetry.rpm).toBe(900);
      expect(model.getAltitudeState()).toMatchObject({
        selectedAltM: LIGHT_CRUISE.envelope.cruiseM,
        currentAltM: 5432,
      });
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
    const prior = before.getAltitudeState();
    const next = after.getAltitudeState();
    expect(next.selectedAltM).toBeCloseTo(prior.selectedAltM, 6);
    expect(next.effectiveTargetAltM).toBeCloseTo(prior.effectiveTargetAltM, 6);
    expect(next).toMatchObject({
      currentAltM: prior.currentAltM,
      msaActive: prior.msaActive,
      mode: prior.mode,
      msaFloorM: HEAVY_CRUISE.envelope.minimumM,
    });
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
      model.step({
        ...neutral,
        dt,
        rollAxis: 1,
        pitchAxis: 1,
        throttleAxis: 1,
        rudderAxis: 1,
        level: true,
      });
      expect(model.autopilot).toBe(true);
      expect(model.pose).toEqual(pose);
      expect(model.telemetry.tourWaypointIndex).toBe(index);
    }
  });

  it.each([LIGHT_CRUISE, HEAVY_CRUISE])(
    'hands a climb to the pilot and back without a jump at $cruiseKt kt',
    (profile) => {
      const model = createFlightModel(profile, environment);
      model.spawn({ ...spawn, altM: 7000 });
      model.setTargetAltitude(12000);
      advance(model, 120);
      const before = { ...model.telemetry };
      expect(before.pitchDeg).toBeGreaterThan(0);
      advance(model, 1, { pitchAxis: -1 }, 120);
      expect(model.autopilot).toBe(false);
      expect(Math.abs(model.telemetry.pitchDeg - before.pitchDeg)).toBeLessThan(1);
      expect(Math.abs(model.telemetry.vsiFpm / before.vsiFpm - 1)).toBeLessThan(0.05);
      advance(model, 299, { pitchAxis: -1 }, 121);
      expect(model.pose.vy).toBeLessThan(0);
      expect(model.getAltitudeState().mode).toBe('DES');
      const pitch = model.telemetry.pitchDeg;
      model.setAutopilot(true);
      advance(model, 1, {}, 420);
      expect(Math.abs(model.telemetry.pitchDeg - pitch)).toBeLessThan(1);
      advance(model, 239, {}, 421);
      expect(model.telemetry.altMode).toBe('CLB');
      expect(model.pose.vy).toBeGreaterThan(0);
    },
  );

  it('preserves the magnitude of an analog pitch command up to full deflection', () => {
    const pitchFor = (pitchAxis: number) => {
      const model = createFlightModel(testProfile, environment);
      advance(model, 480, { pitchAxis });
      return model.telemetry.pitchDeg;
    };
    const { noseUp, noseDown } = testProfile.longitudinal;
    expect(pitchFor(0.001)).toBeCloseTo(0.001 * noseUp);
    expect(pitchFor(0.5)).toBeCloseTo(0.5 * noseUp);
    expect(pitchFor(1)).toBeCloseTo(noseUp);
    expect(pitchFor(-0.5)).toBeCloseTo(-0.5 * noseDown);
    expect(pitchFor(-1)).toBeCloseTo(-noseDown);
  });

  it('sustains a pitch command as the stick fluctuates', () => {
    const steady = createFlightModel(testProfile, environment);
    const varying = createFlightModel(testProfile, environment);
    advance(steady, 60, { pitchAxis: 1 });
    for (let i = 0; i < 60; i++) {
      advance(varying, 1, { pitchAxis: i % 2 ? 0.99 : 1 }, i);
    }
    expect(varying.telemetry.pitchDeg).toBeCloseTo(steady.telemetry.pitchDeg, 1);
  });

  it('keeps manual guidance and actual climb indications through an aircraft change', () => {
    const model = createFlightModel(HEAVY_CRUISE, environment);
    model.spawn({ ...spawn, altM: 7000 });
    advance(model, 300, { pitchAxis: 1 });
    expect(model.pose.vy).toBeGreaterThan(0);
    expect(model.telemetry.altMode).toBe('CLB');
    expect(model.getAltitudeState().mode).toBe('CLB');
    const climbing = createFlightModel(LIGHT_CRUISE, environment, model);
    advance(climbing, 1, { autoLevel: false }, 300);
    expect(climbing.telemetry.pitchDeg).toBeCloseTo(model.telemetry.pitchDeg, 1);
    expect(Math.abs(climbing.pose.vy / model.pose.vy - 1)).toBeLessThan(0.05);
    advance(model, 600, {}, 300);
    expect(model.telemetry.altMode).toBe('ALT');
    expect(Math.abs(model.pose.vy)).toBeLessThan(1);
    const next = createFlightModel(LIGHT_CRUISE, environment, model);
    advance(next, 120, {}, 900);
    expect(next.autopilot).toBe(false);
    expect(Math.abs(next.pose.y - model.pose.y)).toBeLessThan(5);
    expect(next.telemetry.altMode).toBe('ALT');
  });

  it('levels both axes on one command even when automatic leveling is disabled', () => {
    const model = createFlightModel(testProfile, environment);
    const hold = { autoLevel: false };
    advance(model, 120, { ...hold, pitchAxis: 1, rollAxis: -1 });
    advance(model, 60, hold, 120);
    expect(model.pose.pitchRad).toBeGreaterThan(0.1);
    expect(model.pose.bankRightRad).toBeLessThan(-0.1);
    advance(model, 1, { ...hold, level: true }, 180);
    advance(model, 360, hold, 181);
    expect(model.pose.pitchRad).toBeCloseTo(0, 4);
    expect(model.pose.bankRightRad).toBeCloseTo(0, 4);
  });

  it('replays a pitch reversal and release at different refresh rates', () => {
    const fly = (fps: number) => {
      const model = createFlightModel(testProfile, environment);
      const dt = 1 / fps;
      advance(model, fps, { pitchAxis: 0.75, dt });
      advance(model, fps * 2, { pitchAxis: -1, dt }, fps);
      advance(model, fps, { dt }, fps * 3);
      return model.pose;
    };
    const reference = fly(120);
    for (const fps of [15, 30, 60, 90, 240]) {
      const result = fly(fps);
      expect(Math.abs(result.y - reference.y)).toBeLessThan(0.1);
      expect(Math.abs(result.pitchRad - reference.pitchRad)).toBeLessThan(0.001);
    }
  });

  it('smoothly pitches to climb and descend and holds attitude when auto-level is off', () => {
    const model = createFlightModel(testProfile, environment);
    model.spawn(spawn);
    const hold = { autoLevel: false };
    advance(model, 1, { ...hold, pitchAxis: 1 });
    expect(model.pose.pitchRad).toBeLessThan(0.01);
    advance(model, 119, { ...hold, pitchAxis: 1 }, 1);
    expect(model.autopilot).toBe(false);
    expect(model.pose.pitchRad).toBeGreaterThan(0.15);
    expect(model.pose.pitchRad).toBeLessThan(0.25);
    expect(model.pose.vy).toBeGreaterThan(0);
    const climbed = model.pose.y;
    expect(climbed).toBeGreaterThan(spawn.altM + 1);
    advance(model, 240, hold, 120);
    expect(model.pose.pitchRad).toBeGreaterThan(0.15);
    expect(model.pose.vy).toBeGreaterThan(0);
    expect(model.pose.y).toBeGreaterThan(climbed + 10);
    advance(model, 300, { ...hold, pitchAxis: -1 }, 360);
    expect(model.pose.pitchRad).toBeLessThan(-0.1);
    expect(model.pose.vy).toBeLessThan(0);
    const released = model.pose.y;
    advance(model, 300, hold, 660);
    expect(model.pose.pitchRad).toBeLessThan(-0.05);
    expect(model.pose.vy).toBeLessThan(0);
    expect(model.pose.y).toBeLessThan(released - 10);
  });

  it('levels the nose without chasing the selected altitude when auto-level is on', () => {
    const model = createFlightModel(testProfile, environment);
    model.spawn(spawn);
    model.setTargetAltitude(6000);
    advance(model, 240, { pitchAxis: -1 });
    expect(model.pose.y).toBeLessThan(6000);
    expect(model.pose.pitchRad).toBeLessThan(-0.1);
    advance(model, 600, {}, 240);
    expect(Math.abs(model.pose.pitchRad)).toBeLessThan(0.02);
    expect(Math.abs(model.pose.vy)).toBeLessThan(1);
    expect(model.pose.y).toBeLessThan(5900);
    const settled = model.pose.y;
    advance(model, 120, {}, 840);
    expect(Math.abs(model.pose.y - settled)).toBeLessThan(1);
    model.setTargetAltitude(7000);
    advance(model, 1, {}, 960);
    expect(model.telemetry.altMode).toBe('CLB');
  });

  it.each([
    { ground: -20, limit: LIGHT_CRUISE.envelope.minimumAglM, direction: -1 },
    { ground: 2000, limit: 2000 + LIGHT_CRUISE.envelope.minimumAglM, direction: -1 },
    { ground: 0, limit: LIGHT_CRUISE.envelope.manualCeilingM, direction: 1 },
  ])('stops at $limit m and responds to a reversal', ({ ground, limit, direction }) => {
    const model = createFlightModel(LIGHT_CRUISE, { sampleElevation: () => ground });
    model.spawn({ ...spawn, altM: limit - direction * 10 });
    advance(model, 180, { pitchAxis: direction });
    expect(model.pose.y).toBe(limit);
    expect(model.pose.vy).toBe(0);
    advance(model, 240, { pitchAxis: -direction }, 180);
    expect((model.pose.y - limit) * direction).toBeLessThan(0);
  });

  it('refreshes terrain and altitude readouts when paused without changing position', () => {
    let ground = 0;
    const model = createFlightModel(LIGHT_CRUISE, { sampleElevation: () => ground });
    model.spawn(spawn);
    const before = { ...model.pose };
    model.setTargetAltitude(4000);
    expect(model.telemetry.selectedAltM).toBeCloseTo(3962.4);
    expect(model.telemetry.altMode).toBe('DES');
    ground = 4850;
    model.step({ ...neutral, dt: 0 });
    expect(model.pose).toEqual(before);
    expect(model.telemetry.msaFloorM).toBeCloseTo(5943.6);
    expect(model.telemetry).toMatchObject({
      msaActive: true,
      altMode: 'CLB',
    });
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
    { longitudinal: { ...LIGHT_CRUISE.longitudinal, noseUp: 90 } },
    { longitudinal: { ...LIGHT_CRUISE.longitudinal, noseDown: 0 } },
    { longitudinal: { ...LIGHT_CRUISE.longitudinal, ramp: NaN } },
    { throttle: { ...LIGHT_CRUISE.throttle, trim: 1.1 } },
    { rpm: { ...LIGHT_CRUISE.rpm, initial: 6000 } },
    { pitch: { ...LIGHT_CRUISE.pitch, exponent: 0 } },
    { pitch: { ...HEAVY_CRUISE.pitch, trimRad: NaN } },
  ];
  it.each(malformed)('rejects invalid tuning before the first step (%j)', (patch) => {
    expect(() => createFlightModel({ ...LIGHT_CRUISE, ...patch }, environment)).toThrow(RangeError);
  });
});
