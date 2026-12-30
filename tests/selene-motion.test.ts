import { describe, expect, it, vi } from 'vitest';
import { LIGHT_CRUISE } from '@/config/flight-profiles';
import { orbitalMotion } from '@/plugins/builtin/selene/motion';
import { shipMotion } from '@/plugins/builtin/skypark/motion';
import { KT_TO_MPS, type MotionStep } from '@/plugins/sdk';
import { createFlightModel, type FlightModel } from '@/simulation/flight-model';
import { createWingman } from '@/simulation/wingman';
import { flightInstruments } from '@/ui/flight-instruments';

const sea = { sampleElevation: () => 0 };
const neutral: MotionStep = {
  dt: 0.1,
  elapsed: 0,
  weather: 'sky-clear',
  inCloud: 0,
  autoLevel: true,
  turnResponse: 'standard',
  level: false,
  pitchAxis: 0,
  rollAxis: 0,
  rudderAxis: 0,
  throttleAxis: 0,
};
const start = { altM: 380_000, headingDeg: 0, label: 'Terminator' };

function flight() {
  const model = createFlightModel(orbitalMotion, sea);
  model.spawn(start);
  return model;
}

function fly(model: FlightModel, seconds: number, patch: Partial<MotionStep> = {}) {
  const input = { ...neutral, ...patch };
  for (let i = 0; i < Math.round(seconds / input.dt); i++)
    model.step({ ...input, elapsed: i * input.dt });
}

describe('Selene assisted orbital flight', () => {
  it('holds cruise for ten minutes across weather and terrain changes', () => {
    const terrain = vi.fn<() => number>(() => 8800);
    const model = createFlightModel(orbitalMotion, {
      sampleElevation: terrain,
      getMaxElevationNear: terrain,
    });
    model.spawn(start);
    fly(model, 600, { weather: 'thunderstorm', inCloud: 1, dt: 0.2 });
    expect(terrain).not.toHaveBeenCalled();
    expect(model.pose.y).toBe(380_000);
    expect(model.pose.z).toBeCloseTo(-7680 * 600);
    expect(model.pose).toMatchObject({ x: 0, vy: 0, bankRightRad: 0 });
    expect(model.pose.yawRad).toBeCloseTo(0, 12);
    expect(model.telemetry).toMatchObject({
      gLoad: 0,
      inCloud: 0,
      stall: false,
      tourWaypointIndex: null,
      msaActive: false,
    });
    const display = flightInstruments(orbitalMotion, String);
    expect(display.speed(model.telemetry.tasKt)).toBe('7.68 km/s');
    expect(display.selection(model.telemetry.selectedAltM)).toBe('380 km');
  });

  it('yaws without banking, with the track following the nose and coasting after release', () => {
    const model = flight();
    fly(model, 2, { rudderAxis: 1 });
    const { yawRad, vx, vz } = model.pose;
    expect(yawRad).toBeLessThan(0);
    expect(model.pose.bankRightRad).toBe(0);
    expect(vx).toBeGreaterThan(0);
    expect(Math.atan2(-vx, -vz)).toBeGreaterThan(yawRad);
    expect(model.autopilot).toBe(false);
    fly(model, 0.2);
    expect(model.pose.yawRad).toBeLessThan(yawRad);
    const captured = model.pose.yawRad;
    model.setAutopilot(true);
    fly(model, 40);
    expect(model.pose.yawRad).toBeCloseTo(captured, 6);
    expect(Math.atan2(-model.pose.vx, -model.pose.vz)).toBeCloseTo(captured, 5);
    fly(model, 5, { rudderAxis: -1 });
    expect(model.pose.yawRad).toBeGreaterThan(0);
  });

  it('banks into a turn and captures the selected altitude independently of heading', () => {
    const model = flight();
    expect(model.setTargetAltitude(392_000)).toBe(390_000);
    fly(model, 4, { rollAxis: -1 });
    expect(model.autopilot).toBe(false);
    expect(model.verticalMode).toBe('altitude');
    expect(model.pose.bankRightRad).toBeLessThan(0);
    expect(model.pose.yawRad).toBeGreaterThan(0);
    expect(model.pose.vx).toBeLessThan(0);
    expect(model.pose.vy).toBeGreaterThan(0);
    fly(model, 180);
    expect(model.pose.y).toBeCloseTo(390_000);
    expect(model.pose.vy).toBeCloseTo(0);
    expect(model.pose.bankRightRad).toBeCloseTo(0);
    expect(model.telemetry.tasKt).toBeCloseTo(orbitalMotion.cruiseKt);
  });

  it('keeps trim with auto-level off and responds to one press of level', () => {
    const model = flight();
    const manual = { autoLevel: false };
    fly(model, 2, { ...manual, pitchAxis: -1, rollAxis: 1 });
    const before = { ...model.pose };
    fly(model, 2, manual);
    expect(model.pose.pitchRad).toBeLessThan(before.pitchRad);
    expect(model.pose.bankRightRad).toBeGreaterThan(before.bankRightRad);
    expect(model.pose.vy).toBeLessThan(0);
    model.step({ ...neutral, ...manual, level: true });
    fly(model, 26, manual);
    expect(model.pose.pitchRad).toBeCloseTo(0, 5);
    expect(model.pose.bankRightRad).toBeCloseTo(0, 5);
    expect(model.pose.vy).toBeCloseTo(0, 3);
    const held = model.pose.y;
    fly(model, 12, manual);
    expect(model.pose.y).toBeCloseTo(held);
    model.setAutopilot(true);
    fly(model, 135);
    expect(model.pose.y).toBeCloseTo(start.altM);
  });

  it.each([-1, 1])('varies response without changing the pitch stop for %i', (pitchAxis) => {
    const regular = flight(),
      rapid = flight();
    fly(regular, 0.5, { pitchAxis });
    fly(rapid, 0.5, { pitchAxis, rapidPitch: true });
    expect(rapid.pose.pitchRad * pitchAxis).toBeGreaterThan(
      regular.pose.pitchRad * pitchAxis * 1.4,
    );
    expect(rapid.pose.vy * pitchAxis).toBeGreaterThan(regular.pose.vy * pitchAxis * 1.35);
    fly(regular, 10, { pitchAxis, turnResponse: 'gentle' });
    fly(rapid, 10, { pitchAxis, turnResponse: 'quick', rapidPitch: true });
    expect(rapid.pose.pitchRad).toBeCloseTo(regular.pose.pitchRad, 4);
  });

  it.each([
    [250_000, -1],
    [650_000, 1],
  ] as const)('arrests vertical motion at %i m and permits reversal', (edge, pitchAxis) => {
    const model = flight();
    model.spawn({ ...start, altM: edge - 3000 * pitchAxis, exactAltitude: true });
    fly(model, 145, { pitchAxis });
    expect(model.pose.y).toBeCloseTo(edge);
    expect((edge - model.pose.y) * pitchAxis).toBeGreaterThanOrEqual(0);
    expect(model.pose.vy).toBeCloseTo(0);
    fly(model, 3, { pitchAxis: -pitchAxis });
    expect((edge - model.pose.y) * pitchAxis).toBeGreaterThan(1);
  });

  it('limits throttle acceleration and retains speed during a sustained combined turn', () => {
    const model = flight();
    fly(model, 1, { throttleAxis: 1 });
    expect(model.telemetry.tasKt * KT_TO_MPS).toBeGreaterThan(7680);
    expect(model.telemetry.tasKt * KT_TO_MPS).toBeLessThanOrEqual(7700);
    fly(model, 95, { throttleAxis: 1, rollAxis: 1, rudderAxis: 1 });
    expect(model.telemetry.tasKt).toBeCloseTo(orbitalMotion.maximumKt);
    expect(model.telemetry.throttle).toBe(1);
    expect(model.pose.y).toBe(start.altM);
    fly(model, 80, { throttleAxis: -1 });
    expect(model.telemetry.tasKt).toBeCloseTo(orbitalMotion.minimumKt);
    expect(model.telemetry.throttle).toBe(0);
    model.spawn(start);
    expect(model.telemetry.throttle).toBe(0.5);
    fly(model, 1);
    expect(model.pose.z).toBeCloseTo(-7680);
    expect(model.pose.yawRad).toBeCloseTo(0, 12);
  });

  it.each([15, 90, 240])(
    'replays controls at %i Hz across a redraw and floating origin shift',
    (fps) => {
      const a = flight(),
        b = flight();
      const controls = { pitchAxis: 0.4, rollAxis: 0.8, rudderAxis: -0.3, throttleAxis: -0.2 };
      b.applyOriginShift(125_352.4, -241_025.5);
      b.step({ ...neutral, ...controls, dt: 0 });
      expect(b.autopilot).toBe(true);
      fly(a, 9, { ...controls, dt: 1 / fps });
      fly(b, 9, { ...controls, dt: 1 / 120 });
      expect(a.pose.x).toBeCloseTo(b.pose.x + 125_352.4, 1);
      expect(a.pose.z).toBeCloseTo(b.pose.z - 241_025.5, 1);
      expect(a.pose.y).toBeCloseTo(b.pose.y, 1);
      expect(a.pose.yawRad).toBeCloseTo(b.pose.yawRad, 5);
    },
  );

  it('resolves heading across north and tracks the speed requested by another pilot', () => {
    const model = flight();
    model.spawn({ ...start, headingDeg: 359 });
    const pilot = createWingman(orbitalMotion, model.pose, sea.sampleElevation);
    const intent = { headingDeg: 3, speedMps: 7600, altitudeM: start.altM };
    for (let i = 0; i < 480; i++) pilot.step(intent, 0.1, i * 0.1, 'sky-clear');
    expect(pilot.pose.yawRad).toBeCloseTo(-Math.PI / 60, 5);
    expect(Math.hypot(pilot.pose.vx, pilot.pose.vz)).toBeCloseTo(7600);
  });
});

describe('crossing between surface flight and orbit', () => {
  it('uses orbit cruise for ordinary links and restores valid orbital camera heights exactly', () => {
    const model = createFlightModel(orbitalMotion, { ...sea, initialTargetAltM: 8000 });
    expect(model.pose.y).toBe(start.altM);
    model.spawn({ ...start, altM: 5400, exactAltitude: true });
    expect(model.pose.y).toBe(start.altM);
    expect(model.getAltitudeState().selectedAltM).toBe(start.altM);
    model.spawn({ ...start, altM: 287_321, exactAltitude: true });
    expect(model.pose.y).toBe(287_321);
    expect(model.getAltitudeState().selectedAltM).toBe(290_000);
  });

  it('keeps the location and azimuth while restarting at the new cruise speed and height', () => {
    const plane = createFlightModel(LIGHT_CRUISE, sea);
    plane.setTargetAltitude(4600);
    plane.setFlaps(1);
    fly(plane, 2, { pitchAxis: -1, rollAxis: 1, rudderAxis: 1 });
    const orbit = createFlightModel(orbitalMotion, sea, plane);
    expect(orbit.pose).toMatchObject({
      x: plane.pose.x,
      z: plane.pose.z,
      y: start.altM,
      yawRad: plane.pose.yawRad,
      pitchRad: 0,
      bankRightRad: 0,
      vy: 0,
    });
    expect(orbit.requestedAltitudeM).toBeNull();
    expect(orbit.telemetry.tasKt).toBeCloseTo(orbitalMotion.cruiseKt);
    expect(orbit.telemetry.flaps).toBe(0);
    expect(orbit.verticalMode).toBe('altitude');
    orbit.setTargetAltitude(440_000);
    fly(orbit, 5, { rollAxis: -1 });
    const ship = shipMotion('corona');
    const surface = createFlightModel(ship, sea, orbit);
    expect(surface.pose).toMatchObject({
      x: orbit.pose.x,
      z: orbit.pose.z,
      y: ship.envelope.cruiseM,
      yawRad: orbit.pose.yawRad,
      pitchRad: 0,
      bankRightRad: 0,
      vy: 0,
    });
    expect(surface.telemetry.tasKt).toBeCloseTo(ship.cruiseKt);
    expect(surface.requestedAltitudeM).toBeNull();
    const planeAgain = createFlightModel(LIGHT_CRUISE, sea, surface);
    expect(planeAgain.pose.y).toBe(surface.pose.y);
    const ridge = createFlightModel(LIGHT_CRUISE, { sampleElevation: () => 8000 }, orbit);
    expect(ridge.pose.y).toBeGreaterThanOrEqual(9000);
    expect(ridge.telemetry.tasKt).toBeCloseTo(LIGHT_CRUISE.cruiseKt);
  });
});
