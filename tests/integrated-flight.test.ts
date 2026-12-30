import { describe, expect, it, vi } from 'vitest';
import { hasAltitudeSelector } from '@/config/flight-envelope';
import { LIGHT_CRUISE } from '@/config/flight-profiles';
import { registerPlugins } from '@/plugins/registry';
import {
  MPS_TO_KT,
  speedsFromMps,
  type IntegratedMotion,
  type IntegratedStep,
  type MotionStep,
  type MotionPose,
} from '@/plugins/sdk';
import { createFlightModel } from '@/simulation/flight-model';
import { createWingman } from '@/simulation/wingman';
import { cruisePose } from '@/gameplay/airspace/routes';
import { flightInstruments } from '@/ui/flight-instruments';
import pack from './fixtures/vector-flight/src/manifest';

const { probe } = registerPlugins(pack).vehicles;
const motion = pack.vehicles.probe.motion;
const sea = { sampleElevation: () => 0 };
const neutral: MotionStep = {
  dt: 0.1,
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

describe('SDK-owned integration', () => {
  it('preserves the incoming flight unless the new driver opts into a fresh cruise', () => {
    const jet = createFlightModel(LIGHT_CRUISE, sea);
    jet.spawn({ label: 'Handoff', altM: 6400, exactAltitude: true, headingDeg: 88 });
    const requested = jet.setTargetAltitude(4200);
    jet.step({ ...neutral, rollAxis: 1 });
    const continuous = createFlightModel(motion, sea, jet);
    expect(continuous.pose).toEqual(jet.pose);
    expect(continuous.requestedAltitudeM).toBe(requested);
    const optedIn = { ...motion, enterAtCruise: true };
    const cruise = createFlightModel(optedIn, sea, jet);
    const { x, z, yawRad } = jet.pose;
    expect(cruise.pose).toMatchObject({
      x,
      z,
      yawRad,
      y: 30000,
      vy: 0,
      pitchRad: 0,
      bankRightRad: 0,
    });
    expect(cruise.telemetry.tasKt).toBeCloseTo(320 * MPS_TO_KT);
    expect(cruise.requestedAltitudeM).toBeNull();
    const explicit = createFlightModel(optedIn, { ...sea, initialTargetAltM: 25000 });
    expect(explicit.pose.y).toBe(25000);
  });

  it('exposes AI intent so a hovering plugin can fly east while looking north', () => {
    const agent = createWingman(probe.motion, cruisePose(0, 30000, 0, 0, 0), sea.sampleElevation);
    agent.step({ headingDeg: -270, speedMps: 900, altitudeM: 32000 }, 0.1, 0.1, 'sky-clear');
    expect(agent.pose.x).toBeCloseTo(50);
    expect(agent.pose.z).toBeCloseTo(0);
    expect(agent.pose.y).toBeCloseTo(30010);
    expect(agent.pose.yawRad).toBeCloseTo(0);
    agent.rebase(200, 0);
    agent.step({ headingDeg: 0, speedMps: 0, altitudeM: 30010 }, 0.1, 0.2, 'sky-clear');
    expect(agent.pose.x).toBeCloseTo(-150);
    expect(agent.pose.vx).toBeCloseTo(0);
  });

  it('hovers above the v1 ceiling, slides sideways, and reacquires a rebased hold point', () => {
    const a = createFlightModel(probe.motion, sea);
    const b = createFlightModel(probe.motion, sea);
    a.step(neutral);
    const origin = { ...a.pose };
    expect(a.pose.y).toBe(30000);
    expect(a.telemetry).toMatchObject({ tasKt: 0, stall: false, tourWaypointIndex: null });
    a.step({ ...neutral, rollAxis: 1 });
    expect(a.autopilot).toBe(false);
    expect(a.pose.vz).toBeCloseTo(0);
    expect(a.pose).toMatchObject({
      vx: 320,
      x: origin.x + 32,
      z: origin.z,
      yawRad: origin.yawRad,
    });
    a.applyOriginShift(1234, -321);
    a.setAutopilot(true);
    expect(a.setTargetAltitude(32999)).toBe(32500);
    a.step(neutral);
    expect(a.pose.vz).toBeCloseTo(0);
    expect(a.pose).toMatchObject({ vx: -32, vy: 100, y: 30010 });
    expect(a.telemetry.tasKt).toBeCloseTo(Math.hypot(32, 100) * MPS_TO_KT);
    const next = createFlightModel(LIGHT_CRUISE, sea, a);
    expect(next.pose.yawRad).toBeCloseTo(origin.yawRad);
    expect(next.pose.y).toBe(a.pose.y);
    const paused = { ...a.pose };
    a.step({ ...neutral, dt: 0, pitchAxis: 1 });
    expect(a.pose).toEqual(paused);
    expect(a.autopilot).toBe(true);
    b.step(neutral);
    expect(b.pose).toEqual(origin);
  });

  it('accepts plugin units without changing physical telemetry', () => {
    const display = flightInstruments(probe.motion, String);
    expect(display.speed(320 * MPS_TO_KT)).toBe('320 m/s');
    expect(display.selection(32500)).toBe('32.5 km');
    expect(display.verticalSpeed(-1968.50394)).toBe('-10 m/s');
    expect(display.speedLabel).toBe('SPD');
    const highSpeed = flightInstruments(
      { ...motion, instruments: { speed: 'km/s', altitude: 'ft' } },
      String,
    );
    expect(highSpeed.speed(7800 * MPS_TO_KT)).toBe('7.8 km/s');
    expect(highSpeed.altitude(3048)).toBe('10000 ft');
    expect(highSpeed.verticalSpeed(-1)).toBe('0 fpm');
    const metric = flightInstruments({ ...motion, instruments: { speed: 'km/h' } }, String);
    expect(metric.speed(488)).toBe('904 km/h');
  });

  it('supports manual-only flight and never invokes a regional tour for that mode', () => {
    const profile = { ...motion, guidance: 'manual' } as const;
    const manual = createFlightModel(profile, sea);
    expect(hasAltitudeSelector(profile)).toBe(false);
    manual.setAutopilot(true);
    manual.setTargetAltitude(42500);
    manual.step(neutral);
    expect(manual.autopilot).toBe(false);
    expect(manual.verticalMode).toBe('pitch');
    expect(manual.telemetry.selectedAltM).toBe(30000);
    expect(manual.telemetry.tourWaypointIndex).toBeNull();
    manual.spawn({ altM: 42500, headingDeg: 180, label: 'High pass' });
    expect(manual.pose.y).toBe(42500);
    manual.setRegion('swiss-alps', 'cruise');
    expect(manual.pose.y).toBe(30000);
    expect(manual.getAltitudeState().selectedAltM).toBe(30000);
    const jet = createFlightModel(LIGHT_CRUISE, sea, manual);
    jet.setAutopilot(true);
    expect(jet.autopilot).toBe(true);
    expect(jet.verticalMode).toBe('altitude');
  });

  it('passes the current terrain, route, exact reset pose and output channels across the SDK boundary', () => {
    const reset = vi.fn<(pose: MotionPose) => void>();
    const step = vi.fn<(input: IntegratedStep) => void>();
    const profile: IntegratedMotion = {
      ...motion,
      guidance: 'tour',
      create: () => ({
        reset: (s) => reset({ ...s.pose }),
        advance: (input, pose) => {
          step(input);
          pose.vx = 3;
          pose.vy = 4;
          pose.vz = 0;
          pose.pitchRad = 0.52;
          pose.bankRightRad = 0.31;
          pose.x += input.dt * pose.vx;
          pose.y += input.dt * pose.vy;
        },
        throttle: 0.7,
        aileron: -0.2,
        rudder: 0.3,
        elevator: 0.4,
        stalled: true,
      }),
    };
    const craft = createFlightModel(profile, { sampleElevation: (x) => (x === 0 ? 870 : 400) });
    craft.step(neutral);
    const command = step.mock.calls[0]![0];
    expect(command).toMatchObject({ groundM: 400, autopilot: true, altitudeHold: true });
    expect(command.targetBankRad).toBeTypeOf('number');
    expect(command.heaveM).toBeCloseTo(0);
    craft.spawn({ altM: 38700, exactAltitude: true, label: 'Arrival', headingDeg: 180 });
    expect(reset).toHaveBeenLastCalledWith(
      expect.objectContaining({ x: 0, y: 38700, z: 0, vz: 320 }),
    );
    craft.step(neutral);
    expect(step).toHaveBeenLastCalledWith(expect.objectContaining({ groundM: 870 }));
    expect(craft.pose).toMatchObject({
      vx: 3,
      vy: 4,
      vz: 0,
      pitchRad: 0.52,
      bankRightRad: 0.31,
    });
    expect(craft.telemetry.tasKt).toBeCloseTo(5 * MPS_TO_KT);
    expect(craft.telemetry.stall).toBe(true);
    expect(craft.telemetry.throttle).toBe(0.7);
    expect(craft.aileron).toBe(-0.2);
    expect(craft.rudder).toBe(0.3);
    expect(craft.elevator).toBe(0.4);
  });

  it('applies safety at the new position and rejects non-finite motion before committing', () => {
    const write = vi.fn<(pose: MotionPose) => void>();
    const model = createFlightModel(
      { ...motion, create: () => ({ advance: (_, p) => write(p) }) },
      { sampleElevation: (x) => (x === 900 ? 2101 : 0) },
    );
    write.mockImplementationOnce((p) => {
      p.x = 900;
      p.y = -100;
      p.vy = -900;
    });
    model.step(neutral);
    expect(model.pose.y).toBe(2126);
    expect(model.telemetry.msaFloorM).toBe(5000);
    expect(model.pose.vy).toBe(0);
    write.mockImplementationOnce((p) => {
      p.y = 95000;
      p.vy = 8000;
    });
    model.step(neutral);
    expect(model.pose.y).toBe(60000);
    expect(model.pose.vy).toBe(0);
    const prior = { ...model.pose };
    write.mockImplementationOnce((p) => {
      p.x = NaN;
    });
    expect(() => model.step(neutral)).toThrow(RangeError);
    expect(model.pose).toEqual(prior);
    write.mockImplementationOnce((p) => {
      Reflect.deleteProperty(p, 'vz');
    });
    expect(() => model.step(neutral)).toThrow(RangeError);
    expect(model.pose).toEqual(prior);
  });

  it.each([
    { ...speedsFromMps(-1, 30, 40) },
    { ...speedsFromMps(0, 30, 20) },
    { envelope: undefined },
    { create: undefined },
    { guidance: 'reverse' },
    { enterAtCruise: 'false' },
    { altitudeSelector: 2 },
    { flaps: 'auto' },
    { instruments: { speed: 'mph' } },
    { instruments: { altitude: 'mph' } },
    { instruments: { verticalSpeed: 'kt' } },
  ])('fails fast on malformed profile data %j', (patch) => {
    const vehicle = { ...probe, motion: { ...motion, ...patch } as IntegratedMotion };
    expect(() => registerPlugins({ ...pack, vehicles: { probe: vehicle } })).toThrow(RangeError);
  });
});
