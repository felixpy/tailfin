import { describe, expect, it } from 'vitest';
import { DEFAULT_FLIGHT_SETTINGS } from '@/config/constants';
import { FLEET, flightDefaults, motionFor } from '@/config/fleet.catalog';
import { altitudeScale, flightEnvelope, type FlightEnvelope } from '@/config/flight-envelope';
import { HEAVY_CRUISE, LIGHT_CRUISE, SUPER_HEAVY_CRUISE } from '@/config/flight-profiles';
import { FEET_TO_METERS } from '@/config/units';
import { decodeFlightCode, flightCode } from '@/navigation/flight-code';
import { describeFrame } from '@/navigation/flight-frame';
import { createFlightModel, type MotionStep } from '@/simulation/flight-model';
import { computeMsaFloorM, snapTargetAltitudeM } from '@/simulation/flight-atmosphere';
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
const format = (n: number) => n.toLocaleString('en-US');

describe('vehicle altitude envelopes', () => {
  it.each([
    ['sr22t', 8000 * FEET_TO_METERS],
    ['a350-1000', 13_000 * FEET_TO_METERS],
    ['c-17', 10_000 * FEET_TO_METERS],
    ['an-225', 10_000 * FEET_TO_METERS],
    ['vesper', 1000],
    ['sky-gate', 2000],
    ['corona', 1000],
    ['nadir', 1750],
    ['selene', 250_000],
  ] as const)(
    'restores %s selector endpoints and cruise through v1 flight codes',
    (id, minimum) => {
      const profile = motionFor(id);
      const e = flightEnvelope(profile);
      const model = createFlightModel(profile, sea);
      expect(model.getAltitudeState().selectedAltM).toBe(e.cruiseM);
      expect(model.setTargetAltitude(0)).toBe(minimum);
      for (const altM of [minimum, e.cruiseM, e.maximumM]) {
        model.spawn({ altM, headingDeg: 0, label: 'Open water' });
        const frame = describeFrame({ ...DEFAULT_FLIGHT_SETTINGS, aircraft: id }, model.telemetry);
        const token = flightCode({ kind: 'view', frame });
        const link = decodeFlightCode(token);
        if (link?.kind !== 'view') throw new Error('Invalid flight code');
        expect(link.frame.altM).toBe(Math.round(altM));
        model.spawn({ ...link.frame, label: 'Replay', exactAltitude: true });
        expect(model.getAltitudeState().selectedAltM).toBeCloseTo(altM, 6);
        expect(model.pose.y).toBeCloseTo(Math.round(altM), 6);
      }
    },
  );

  it.each([
    ['sr22t', 18_000 * FEET_TO_METERS, 25_000 * FEET_TO_METERS, 8763],
    ['a350-1000', 35_000 * FEET_TO_METERS, 41_450 * FEET_TO_METERS, 14529.054],
    ['c-17', 28_000 * FEET_TO_METERS, 45_000 * FEET_TO_METERS, 15773.4],
    ['an-225', 29_000 * FEET_TO_METERS, 9000, 10350],
    ['vesper', 6000, 15000, 20000],
  ] as const)(
    '%s starts at cruise, reaches the final selector stop and has manual headroom',
    (id, cruise, maximum, ceiling) => {
      const profile = motionFor(id);
      const e = flightEnvelope(profile);
      const scale = altitudeScale(e);
      const model = createFlightModel(profile, sea);
      expect(model.pose.y).toBeCloseTo(cruise, 6);
      expect(flightDefaults(id).targetAltitudeMeters).toBeCloseTo(cruise, 6);
      expect(model.telemetry.selectedAltM).toBeCloseTo(cruise, 6);
      expect(model.telemetry.tasKt).toBeCloseTo(profile.cruiseKt);
      expect(model.setTargetAltitude(1e8)).toBeCloseTo(maximum, 6);
      expect(e.manualCeilingM).toBeCloseTo(ceiling, 6);
      expect(scale.at(0)).toBe(e.minimumM);
      expect(scale.at(scale.last)).toBe(e.maximumM);
      for (let i = 0; i <= scale.last; i++) {
        const m = scale.at(i);
        expect(model.setTargetAltitude(m)).toBeCloseTo(m, 7);
        expect(scale.nearest(m)).toBe(i);
        expect(scale.above(m)).toBe(i);
      }
      for (let i = 1; i <= scale.last; i++) {
        const distance = scale.at(i) - scale.at(i - 1);
        expect(distance).toBeGreaterThan(0);
        expect(distance).toBeLessThanOrEqual(e.stepM + 1e-7);
      }
      model.spawn({ label: 'Sea', headingDeg: 70, altM: ceiling - 5, exactAltitude: true });
      for (let i = 0; i < 60; i++) model.step({ ...neutral, pitchAxis: 1, rapidPitch: true });
      expect(model.pose.y).toBeCloseTo(ceiling, 6);
      expect(model.pose.vy).toBe(0);
      for (let i = 0; i < 60; i++) model.step({ ...neutral, pitchAxis: -1, rapidPitch: true });
      expect(model.pose.y).toBeLessThan(ceiling);
    },
  );

  it('handles partial intervals on both sides of cruise, including the last 450 feet on the A350', () => {
    const e = { ...LIGHT_CRUISE.envelope, minimumM: 75, cruiseM: 350, maximumM: 425, stepM: 100 };
    const scale = altitudeScale(e);
    expect(Array.from({ length: scale.last + 1 }, (_, i) => scale.at(i))).toEqual([
      75, 150, 250, 350, 425,
    ]);
    expect(snapTargetAltitudeM(111, e)).toBe(75);
    expect(snapTargetAltitudeM(113, e)).toBe(150);
    expect(snapTargetAltitudeM(389, e)).toBe(425);
    expect(snapTargetAltitudeM(NaN, e)).toBe(350);
    const airbus = HEAVY_CRUISE.envelope;
    expect(snapTargetAltitudeM(41_210 * FEET_TO_METERS, airbus)).toBeCloseTo(
      41_000 * FEET_TO_METERS,
    );
    expect(snapTargetAltitudeM(41_230 * FEET_TO_METERS, airbus)).toBe(airbus.maximumM);
    const panel = flightInstruments(HEAVY_CRUISE, format);
    expect(panel.selection(airbus.maximumM)).toBe('12,634 m   ·   41,450 FT');
    expect(panel.selection(airbus.cruiseM)).toBe('10,668 m   ·   FL350');
  });

  it('keeps position continuous when entering an aircraft below the current altitude', () => {
    const jet = createFlightModel(HEAVY_CRUISE, sea);
    const light = createFlightModel(LIGHT_CRUISE, sea, jet);
    expect(light.pose.y).toBe(jet.pose.y);
    expect(light.telemetry.selectedAltM).toBe(DEFAULT_FLIGHT_SETTINGS.targetAltitudeMeters);
    light.step({ ...neutral, dt: 0 });
    expect(light.pose.y).toBe(jet.pose.y);
    light.step(neutral);
    expect(light.pose.vy).toBeLessThan(0);
    expect(jet.pose.y - light.pose.y).toBeLessThan(1);
    for (let i = 0; i < 2200; i++) light.step({ ...neutral, elapsed: i * neutral.dt });
    expect(light.pose.y).toBeCloseTo(LIGHT_CRUISE.envelope.cruiseM, 0);
    expect(light.telemetry.altMode).toBe('ALT');
  });

  it('retains explicit pilot requests across a narrower range until reset or a new destination', () => {
    const jet = createFlightModel(HEAVY_CRUISE, sea);
    const old = jet.setTargetAltitude(39000 * FEET_TO_METERS);
    const sr = createFlightModel(LIGHT_CRUISE, sea, jet);
    expect(sr.getAltitudeState().selectedAltM).toBe(LIGHT_CRUISE.envelope.maximumM);
    const resumed = createFlightModel(HEAVY_CRUISE, sea, sr);
    expect(resumed.getAltitudeState().selectedAltM).toBe(old);
    resumed.spawn({ altM: 8000, label: 'Destination', headingDeg: 180 });
    const next = createFlightModel(FLEET.vesper.motion, sea, resumed);
    expect(next.telemetry.selectedAltM).toBe(6000);
    expect(next.headingHoldRad).toBe(resumed.headingHoldRad);
  });

  it('keeps the selection reachable after high terrain forces a temporary climb beyond a lower ceiling', () => {
    let peak = 8848;
    const light = createFlightModel(LIGHT_CRUISE, { ...sea, getMaxElevationNear: () => peak });
    const { cruiseM, manualCeilingM } = LIGHT_CRUISE.envelope;
    expect(light.pose.y).toBe(9848);
    expect(light.pose.y).toBeGreaterThan(manualCeilingM);
    expect(light.telemetry.selectedAltM).toBe(cruiseM);
    expect(light.telemetry.msaActive).toBe(true);
    peak = 0;
    light.step(neutral);
    expect(light.pose.y).toBeGreaterThan(9847);
    expect(light.telemetry.msaActive).toBe(false);
    expect(light.getAltitudeState().effectiveTargetAltM).toBe(cruiseM);
    expect(computeMsaFloorM(NaN, LIGHT_CRUISE.envelope)).toBe(LIGHT_CRUISE.envelope.minimumM);
  });

  it('ignores missing terrain samples without losing known peaks', () => {
    const model = createFlightModel(LIGHT_CRUISE, {
      sampleElevation: () => Number.NaN,
      getMaxElevationNear: () => 8100,
    });
    model.step(neutral);
    expect(model.telemetry.msaFloorM).toBe(9100);
    expect(model.pose.y).toBeGreaterThan(9099);
    expect(model.telemetry.aglFt).toBeCloseTo(model.telemetry.altFt);
  });

  it('clears both flap position and input when switching to an unequipped wing', () => {
    const from = createFlightModel(LIGHT_CRUISE, sea);
    from.setFlaps(1);
    from.step(neutral);
    expect(from.telemetry.flaps).toBeGreaterThan(0);
    const to = createFlightModel({ ...LIGHT_CRUISE, flaps: false }, sea, from);
    to.setFlaps(1);
    to.step(neutral);
    expect(to.telemetry.flaps).toBe(0);
    expect(to.flapsTarget).toBe(0);
  });

  it('pulls up for a launch even when restoring between altitude stops', () => {
    const model = createFlightModel(SUPER_HEAVY_CRUISE, sea);
    model.spawn({ altM: 5000, headingDeg: 0, exactAltitude: true, label: 'Photo' });
    const selected = model.telemetry.selectedAltM;
    expect(selected).toBeLessThan(5000);
    for (let i = 0; i < 14; i++) model.step({ ...neutral, actionClimbM: 24 });
    expect(model.pose.vy).toBeGreaterThan(4);
    expect(model.pose.y).toBeGreaterThan(5000);
    for (let i = 0; i < 150; i++) model.step(neutral);
    expect(model.telemetry.selectedAltM).toBe(selected);
    expect(model.pose.y).toBeCloseTo(selected, 0);
  });

  const invalid: Partial<FlightEnvelope>[] = [
    { minimumM: -1 },
    { maximumM: 400 },
    { cruiseM: NaN },
    { stepM: 0 },
    { manualCeilingM: 6000 },
    { manualCeilingM: Infinity },
    { climbMps: -3 },
    { descentMps: 0 },
    { captureM: 0 },
    { minimumAglM: -2 },
    { terrainClearanceM: 20 },
  ];
  it.each(invalid)('rejects invalid limits %j before changing a live aircraft', (patch) => {
    const previous = createFlightModel(HEAVY_CRUISE, sea);
    const pose = { ...previous.pose };
    const envelope = { ...LIGHT_CRUISE.envelope, ...patch };
    expect(() => createFlightModel({ ...LIGHT_CRUISE, envelope }, sea, previous)).toThrow(
      RangeError,
    );
    expect(previous.pose).toEqual(pose);
  });
});
