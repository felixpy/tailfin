import { describe, expect, it } from 'vitest';
import { destinationAltitudeM } from '@/app/scene-director';
import { flightDefaults } from '@/config/fleet.catalog';
import { altitudeScale } from '@/config/flight-envelope';
import { HEAVY_CRUISE, LIGHT_CRUISE } from '@/config/flight-profiles';
import { buildRegionTeleportInput } from '@/navigation/region-presets';
import { decodeFlightCode } from '@/navigation/flight-code';
import { overflight } from '@/navigation/overflight';
import { shipMotion, speedLimitsKmh } from '@/plugins/builtin/skypark/motion';
import type { ShipId } from '@/plugins/builtin/skypark/spec';
import { MPS_TO_KT, type MotionStep } from '@/plugins/sdk';
import { createFlightModel, type FlightModel } from '@/simulation/flight-model';
import { createWingman } from '@/simulation/wingman';
import { flightInstruments } from '@/ui/flight-instruments';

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

function flight(id: ShipId) {
  const motion = shipMotion(id);
  const model = createFlightModel(motion, sea);
  model.spawn({ label: 'Open water', headingDeg: 0, altM: motion.envelope.cruiseM });
  return model;
}

function fly(model: FlightModel, seconds: number, patch: Partial<MotionStep> = {}) {
  const input = { ...neutral, ...patch };
  for (let i = 0; i < Math.round(seconds / input.dt); i++)
    model.step({ ...input, elapsed: i * input.dt });
}

describe.each([
  ['sky-gate', 12_000, 1200, 1700, 14_000, 18],
  ['corona', 10_500, 1500, 2000, 12_500, 24],
  ['nadir', 11_500, 900, 1350, 13_500, 14],
] as const)('%s bridge controls', (id, cruise, cruiseKmh, maximumKmh, ceiling, acceleration) => {
  const speed = cruiseKmh / 3.6,
    maximum = maximumKmh / 3.6;
  it('matches bridge and HUD references to world travel and the three-axis speed limit', () => {
    const motion = shipMotion(id);
    const model = flight(id);
    const display = flightInstruments(motion, String);
    expect(speedLimitsKmh(id)).toEqual({ cruise: cruiseKmh, maximum: maximumKmh });
    expect(display.speed(model.telemetry.tasKt)).toBe(cruiseKmh + ' km/h');
    expect(display.speed(motion.maximumKt)).toBe(maximumKmh + ' km/h');
    fly(model, 60);
    expect(-model.pose.z).toBeCloseTo((cruiseKmh * 1000) / 60, 4);
    fly(model, 24, { throttleAxis: 1 });
    const start = model.pose.z;
    fly(model, 10, { throttleAxis: 1 });
    expect(start - model.pose.z).toBeCloseTo(maximum * 10, 2);
    for (const pitchAxis of [1, -1]) {
      fly(model, 12, { pitchAxis, rapidPitch: true, throttleAxis: 1 });
      const { vx, vy, vz } = model.pose;
      expect(vy * pitchAxis).toBeGreaterThan(30);
      expect(Math.hypot(vx, vy, vz)).toBeCloseTo(maximum, 3);
      expect(display.speed(model.telemetry.tasKt)).toBe(maximumKmh + ' km/h');
    }
  });
  it('starts and resets at its own cruise without losing lower selector stops', () => {
    const motion = shipMotion(id);
    const model = createFlightModel(motion, sea);
    expect(flightDefaults(id).targetAltitudeMeters).toBe(cruise);
    expect(model.pose.y).toBe(cruise);
    expect(model.telemetry.tasKt).toBeCloseTo(speed * MPS_TO_KT);
    const scale = altitudeScale(motion.envelope);
    expect(scale.at(scale.last)).toBe(ceiling);
    expect(scale.at(0)).toBe(motion.envelope.minimumM);
    expect(model.setTargetAltitude(scale.at(0))).toBe(motion.envelope.minimumM);
    model.setRegion('open-ocean');
    expect(model.pose.y).toBe(motion.envelope.minimumM);
    model.setRegion('swiss-alps', 'cruise');
    expect(model.pose.y).toBe(cruise);
    expect(model.telemetry.tasKt).toBeCloseTo(speed * MPS_TO_KT);
    expect(model.requestedAltitudeM).toBeNull();
  });

  it.each(['full speed', 'close replay'])(
    'clears a 2300 m escarpment without a position jump at %s',
    (arrival) => {
      const motion = shipMotion(id);
      const replay = arrival === 'close replay';
      const ridge = replay ? { 'sky-gate': 9150, corona: 4700, nadir: 3500 }[id] : 24_000;
      const model = createFlightModel(motion, {
        sampleElevation: (_x, z) => (z <= -ridge ? 2300 : 0),
      });
      model.spawn({
        altM: motion.envelope.minimumM,
        exactAltitude: replay,
        headingDeg: 0,
        label: 'Approach',
      });
      const input = { ...neutral, throttleAxis: 1 };
      let approachSpeed = 0,
        maxLift = 0,
        maxBraking = 0;
      for (let i = 0; i < 1800; i++) {
        const { y, vz } = model.pose;
        model.step(input);
        if (maxBraking === 0) approachSpeed = -vz;
        maxLift = Math.max(maxLift, (model.pose.y - y) / input.dt);
        maxBraking = Math.max(maxBraking, (model.pose.vz - vz) / input.dt);
      }
      expect(approachSpeed).toBeCloseTo(replay ? speed : maximum, 3);
      expect(maxLift).toBeCloseTo(motion.envelope.climbMps, 3);
      expect(maxBraking).toBeGreaterThan(acceleration * (replay ? 1.01 : 1) - 1e-6);
      expect(maxBraking).toBeLessThanOrEqual(acceleration * (replay ? 1.5 : 1) + 1e-6);
      expect(model.pose.z).toBeLessThan(-ridge);
      expect(model.pose.y).toBeGreaterThanOrEqual(2300 + motion.envelope.minimumAglM);
      expect(-model.pose.vz).toBeCloseTo(maximum, 2);
    },
  );

  it('boards at cruise on the first frame while retaining location, heading and manual control', () => {
    const previous = createFlightModel(LIGHT_CRUISE, sea);
    previous.setTargetAltitude(5000);
    fly(previous, 3, { pitchAxis: -1, rollAxis: 1 });
    const ship = createFlightModel(shipMotion(id), sea, previous);
    const { x, z, yawRad } = previous.pose;
    expect(ship.pose).toMatchObject({
      x,
      z,
      y: cruise,
      yawRad,
      vy: 0,
      bankRightRad: 0,
      pitchRad: 0,
    });
    expect(ship.pose.vx).toBeCloseTo(-Math.sin(yawRad) * speed);
    expect(ship.pose.vz).toBeCloseTo(-Math.cos(yawRad) * speed);
    expect(ship.telemetry.tasKt).toBeCloseTo(speed * MPS_TO_KT);
    expect(ship.requestedAltitudeM).toBeNull();
    expect(ship.autopilot).toBe(false);
    expect(ship.getAltitudeState().selectedAltM).toBe(cruise);
    ship.step(neutral);
    expect(ship.pose.y).toBe(cruise);
    ship.step({ ...neutral, pitchAxis: 1 });
    expect(ship.pose.vy).toBeGreaterThan(0);
  });

  it('keeps manual lift above the last selector stop and caps it at the ship ceiling', () => {
    const model = flight(id);
    const top = ceiling + 1500;
    expect(model.setTargetAltitude(top)).toBe(ceiling);
    model.spawn({ altM: top - 100, exactAltitude: true, headingDeg: 0, label: 'Ascent' });
    fly(model, 50, { pitchAxis: 1, rapidPitch: true });
    expect(model.pose.y).toBeLessThanOrEqual(top);
    expect(model.pose.y).toBeCloseTo(top, 2);
    expect(model.pose.vy).toBeCloseTo(0, 2);
    fly(model, 2, { pitchAxis: -1 });
    expect(model.pose.y).toBeLessThan(top);
    model.setAutopilot(true);
    fly(model, 90);
    expect(model.pose.y).toBeCloseTo(ceiling, 2);
  });

  it('keeps cruise or the selected level for landmarks and place-only links', () => {
    const region = buildRegionTeleportInput('open-ocean');
    expect(destinationAltitudeM(id, cruise, region)).toBe(cruise);
    expect(destinationAltitudeM('sr22t', 5000, region)).toBe(region.recommendedAltM);
    for (const code of ['landmark=paris-seine', 'lat=48.85;lon=2.34']) {
      const link = decodeFlightCode('tf:version=1;' + code);
      if (link?.kind !== 'place') throw new Error('Missing location');
      const loc = overflight(link.place, 7);
      expect(destinationAltitudeM(id, cruise, loc)).toBe(cruise);
      expect(destinationAltitudeM(id, 3500, loc)).toBe(3500);
      expect(destinationAltitudeM('sr22t', 5000, loc)).toBe(loc.recommendedAltM);
    }
  });

  it('preserves alt and actualAlt in exact flight links above the terrain floor', () => {
    for (const [field, expected] of [
      ['alt=6135', 6135],
      ['alt=4000;actualAlt=2745', 2745],
    ] as const) {
      const link = decodeFlightCode(
        'tf:version=1;lat=48.85;lon=2.34;' +
          field +
          ';hdg=35;aircraft=' +
          id +
          ';shot=1;weather=sky-clear;cloud=0.3;sunEl=25;sunAz=85',
      );
      if (link?.kind !== 'view') throw new Error('Missing view');
      const loc = {
        ...link.frame,
        label: 'Paris',
        recommendedAltM: link.frame.altM,
        exactAltitude: true,
      };
      const altM = destinationAltitudeM(id, cruise, loc);
      const motion = shipMotion(id);
      const model = createFlightModel(motion, sea);
      model.spawn({ ...loc, altM });
      expect(model.pose.y).toBe(expected);
      const ridge = createFlightModel(motion, { sampleElevation: () => 6200 });
      ridge.spawn({ ...loc, altM });
      expect(ridge.pose.y).toBe(6200 + motion.envelope.minimumAglM);
    }
  });

  it('holds its starting course and keeps the selected level through a manual turn', () => {
    const model = flight(id);
    fly(model, 6);
    expect(model.pose.x).toBeCloseTo(0);
    expect(model.pose.z).toBeCloseTo(-speed * 6);
    expect(model.pose.y).toBe(cruise);
    expect(model.telemetry.throttle).toBeCloseTo(speed / maximum);
    expect(model.telemetry.tourWaypointIndex).toBeNull();
    const target = model.setTargetAltitude(cruise + 255);
    expect(target).toBe(cruise + 250);
    fly(model, 3, { rollAxis: 1 });
    expect(model.autopilot).toBe(false);
    expect(model.verticalMode).toBe('altitude');
    expect(model.pose.bankRightRad).toBeGreaterThan(0);
    expect(model.pose.vx).toBeGreaterThan(0);
    expect(model.pose.yawRad).toBeLessThan(0);
    expect(model.pose.vy).toBeGreaterThan(0);
    fly(model, 36);
    expect(model.pose.y).toBeCloseTo(target, 1);
    expect(model.telemetry.altMode).toBe('ALT');
    expect(model.pose.bankRightRad).toBeCloseTo(0);
  });

  it('brakes into a true hover, can pivot and climb in place, then accelerates along the new heading', () => {
    const model = flight(id);
    fly(model, 1, { throttleAxis: -1 });
    expect(model.telemetry.tasKt).toBeLessThan(speed * MPS_TO_KT);
    expect(model.telemetry.tasKt).toBeGreaterThan((speed - acceleration) * MPS_TO_KT);
    fly(model, Math.ceil(speed / acceleration) + 5, { throttleAxis: -1 });
    expect(model.telemetry).toMatchObject({ tasKt: 0, stall: false, throttle: 0 });
    const { x, z } = model.pose;
    fly(model, 2, { rudderAxis: 1 });
    expect(model.telemetry.headingDeg).toBeGreaterThan(1);
    expect(model.telemetry.headingDeg).toBeLessThan(4);
    expect(model.autopilot).toBe(false);
    fly(model, 3, { pitchAxis: 1 });
    expect(model.pose.pitchRad).toBeGreaterThan(0);
    expect(model.pose.y).toBeGreaterThan(cruise + 20);
    expect(model.pose).toMatchObject({ x, z, vx: 0, vz: 0 });
    fly(model, Math.ceil(maximum / acceleration) + 8, { throttleAxis: 1, level: true });
    expect(model.pose.x).toBeGreaterThan(x);
    expect(model.telemetry.tasKt).toBeCloseTo(maximum * MPS_TO_KT, 2);
  });

  it('holds manual trim, levels for an off-board pilot, then captures altitude again', () => {
    const model = flight(id);
    fly(model, 2, { pitchAxis: -1, rollAxis: -1, autoLevel: false });
    expect(model.verticalMode).toBe('pitch');
    fly(model, 3, { autoLevel: false });
    expect(model.pose.bankRightRad).toBeLessThan(-0.04);
    expect(model.pose.pitchRad).toBeLessThan(-0.02);
    const previous = { ...model.pose };
    model.step({ ...neutral, level: true });
    expect(Math.abs(model.pose.vy - previous.vy)).toBeLessThan(1);
    expect(Math.abs(model.pose.bankRightRad - previous.bankRightRad)).toBeLessThan(0.01);
    fly(model, 12, { level: true, autoLevel: false });
    expect(model.pose.bankRightRad).toBeCloseTo(0, 3);
    expect(model.pose.pitchRad).toBeCloseTo(0, 3);
    expect(model.pose.vy).toBeCloseTo(0, 3);
    const hold = { ...model.pose };
    fly(model, 10, { level: true, autoLevel: false });
    expect(model.pose.y).toBeCloseTo(hold.y, 2);
    expect(model.pose.yawRad).toBeCloseTo(hold.yawRad, 3);
    model.setAutopilot(true);
    fly(model, 40);
    expect(model.pose.y).toBeCloseTo(cruise, 1);
    expect(model.pose.yawRad).toBeCloseTo(hold.yawRad, 3);
  });

  it('can opt into a continuous high-speed handoff and return from above the ceiling', () => {
    const jet = createFlightModel(HEAVY_CRUISE, sea);
    jet.spawn({ altM: 16500, headingDeg: 73, label: 'Photo', exactAltitude: true });
    const model = createFlightModel({ ...shipMotion(id), enterAtCruise: false }, sea, jet);
    model.step({ ...neutral, dt: 0 });
    expect(model.pose).toEqual(jet.pose);
    model.step(neutral);
    expect(model.pose.vy).toBeLessThan(0);
    expect(model.pose.y).toBeGreaterThan(jet.pose.y - 1);
    expect(model.pose.yawRad).toBeCloseTo(jet.pose.yawRad);
    expect(model.telemetry.tasKt).toBeGreaterThan(jet.telemetry.tasKt - 5);
    fly(model, 25);
    expect(Math.hypot(model.pose.vx, model.pose.vz)).toBeCloseTo(speed, 1);
  });

  it('respects sensitivity and Shift without changing full stick limits', () => {
    const slow = flight(id),
      fast = flight(id);
    const controls = { pitchAxis: 1, rollAxis: -1 };
    fly(slow, 1, { ...controls, turnResponse: 'gentle' });
    fly(fast, 1, { ...controls, turnResponse: 'quick', rapidPitch: true });
    expect(fast.pose.pitchRad).toBeGreaterThan(slow.pose.pitchRad);
    expect(fast.pose.vy).toBeGreaterThan(slow.pose.vy);
    expect(fast.pose.bankRightRad).toBeLessThan(slow.pose.bankRightRad);
    fly(slow, 16, { ...controls, turnResponse: 'gentle' });
    fly(fast, 16, { ...controls, turnResponse: 'quick', rapidPitch: true });
    expect(fast.pose.pitchRad).toBeCloseTo(slow.pose.pitchRad, 4);
    expect(fast.pose.bankRightRad).toBeCloseTo(slow.pose.bankRightRad, 4);
  });
});

describe('ship clearance and integration', () => {
  it('clears both lowered corners when taking over a banked aircraft near the ground', () => {
    const plane = createFlightModel(LIGHT_CRUISE, sea);
    plane.spawn({ label: 'Low pass', altM: 1600, headingDeg: 0, exactAltitude: true });
    fly(plane, 3, { pitchAxis: 1, rollAxis: 1 });
    const ship = createFlightModel({ ...shipMotion('sky-gate'), enterAtCruise: false }, sea, plane);
    const original = { ...plane.pose };
    expect(ship.pose).toEqual(original);
    ship.step({ ...neutral, level: true });
    const { pitchRad, bankRightRad, y } = ship.pose;
    expect(bankRightRad).toBeCloseTo(original.bankRightRad, 2);
    expect(pitchRad).toBeCloseTo(original.pitchRad, 2);
    expect(y - 3600 * Math.sin(bankRightRad) - 5400 * Math.sin(pitchRad) - 1110).toBeGreaterThan(
      100,
    );
    fly(ship, 18, { level: true });
    expect(ship.pose.pitchRad).toBeCloseTo(0, 3);
    expect(ship.pose.bankRightRad).toBeCloseTo(0, 3);
  });

  it.each([
    ['sky-gate', 2800, 3600, 5400, 1110],
    ['corona', 1500, 1668, 0, 37],
    ['nadir', 900, 4, 0, 1200],
  ] as const)(
    'keeps %s clear of a side ridge on a low transfer and during a banked descent',
    (id, ridge, span, length, depth) => {
      const terrain = { sampleElevation: (x: number) => (Math.abs(x - ridge) < 190 ? 1100 : 0) };
      const light = createFlightModel(LIGHT_CRUISE, sea);
      light.spawn({ altM: 100, headingDeg: 0, label: 'Low pass', exactAltitude: true });
      const model = createFlightModel({ ...shipMotion(id), enterAtCruise: false }, terrain, light);
      model.step(neutral);
      expect(model.pose.y).toBeGreaterThan(1100 + depth);
      fly(model, 6, { rollAxis: 1, pitchAxis: -1, throttleAxis: -1 });
      const { bankRightRad, pitchRad, y } = model.pose;
      const drop = depth + span * Math.sin(bankRightRad) - length * Math.sin(pitchRad);
      expect(y - drop).toBeGreaterThan(1100 + 100);
    },
  );

  it('starts lifting for a distant shelf well before the nose reaches it', () => {
    const motion = shipMotion('sky-gate');
    const shelf = (_x: number, z: number) => (z <= -9000 ? 500 : 0);
    const model = createFlightModel(motion, { sampleElevation: shelf });
    model.spawn({ altM: 2000, headingDeg: 0, label: 'Shelf' });
    fly(model, 10, { level: true });
    expect(model.pose.y).toBeGreaterThan(2100);
    expect(model.pose.z - 5400).toBeGreaterThan(-9000);
    let largestStep = 0;
    for (let i = 0; i < 300; i++) {
      const y = model.pose.y;
      model.step({ ...neutral, level: true });
      largestStep = Math.max(largestStep, model.pose.y - y);
    }
    expect(model.pose.y).toBeGreaterThanOrEqual(500 + motion.envelope.minimumAglM);
    expect(largestStep).toBeLessThanOrEqual(motion.envelope.climbMps * neutral.dt + 0.001);
  });

  it('makes room for a steep climb by slowing down, then resumes the commanded speed', () => {
    const motion = shipMotion('sky-gate');
    const model = createFlightModel(motion, {
      sampleElevation: (_x, z) => (z <= -9300 ? 1600 : 0),
    });
    model.spawn({ altM: 2000, headingDeg: 0, label: 'Valley' });
    let slowest = -model.pose.vz,
      largestStep = 0;
    for (let i = 0; i < 1000; i++) {
      const y = model.pose.y;
      model.step(neutral);
      slowest = Math.min(slowest, -model.pose.vz);
      largestStep = Math.max(largestStep, model.pose.y - y);
    }
    expect(slowest).toBeLessThan(80);
    expect(largestStep).toBeLessThanOrEqual(motion.envelope.climbMps * neutral.dt + 0.001);
    expect(model.pose.z - 5400).toBeLessThan(-9300);
    expect(model.pose.y).toBeGreaterThanOrEqual(1600 + motion.envelope.minimumAglM);
    expect(model.pose.vz).toBeCloseTo(-1200 / 3.6);
  });

  it('stays consistent across frame rates and a floating origin shift', () => {
    const a = flight('corona'),
      b = flight('corona');
    b.applyOriginShift(-3800.25, 117.75);
    const controls = { rollAxis: 0.6, rudderAxis: -0.3, pitchAxis: 0.4, throttleAxis: -0.1 };
    fly(a, 8, { ...controls, dt: 1 / 15 });
    fly(b, 8, { ...controls, dt: 1 / 120 });
    expect(a.pose.x).toBeCloseTo(b.pose.x - 3800.25, 1);
    expect(a.pose.z).toBeCloseTo(b.pose.z + 117.75, 1);
    expect(a.pose.y).toBeCloseTo(b.pose.y, 1);
    expect(a.pose.yawRad).toBeCloseTo(b.pose.yawRad, 3);
  });

  it('keeps the same terrain samples across a rebase and discards the scan on teleport', () => {
    const motion = shipMotion('corona');
    let shift = 0,
      peak = 2200;
    const model = createFlightModel(motion, {
      sampleElevation: (x) => (Math.abs(x + shift - 1500) < 30 ? peak : 0),
    });
    const low = { altM: 1000, label: 'Coast', headingDeg: 0 };
    model.spawn(low);
    model.step(neutral);
    const altitude = model.pose.y;
    expect(altitude).toBeGreaterThan(peak);
    shift = 113;
    model.applyOriginShift(shift, -30);
    fly(model, 2, { pitchAxis: -1 });
    expect(model.pose.y).toBeCloseTo(altitude);
    peak = 0;
    model.spawn(low);
    model.step(neutral);
    expect(model.pose.y).toBe(low.altM);
    expect(model.telemetry.tasKt).toBeCloseTo(motion.cruiseKt);
  });

  it('takes the short way around north for an airspace heading and follows its speed intent', () => {
    const motion = shipMotion('nadir');
    const start = flight('nadir');
    start.spawn({ altM: 5500, headingDeg: 359, label: 'North' });
    const agent = createWingman(motion, start.pose, () => Number.NaN);
    for (let i = 0; i < 400; i++)
      agent.step({ headingDeg: 3, speedMps: 45, altitudeM: 5750 }, 0.1, i * 0.1, 'sky-clear');
    expect(agent.pose.yawRad).toBeCloseTo((-3 * Math.PI) / 180, 3);
    expect(agent.pose.y).toBeCloseTo(5750, 1);
    expect(Math.hypot(agent.pose.vx, agent.pose.vz)).toBeCloseTo(45);
  });
});
