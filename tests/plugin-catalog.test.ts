import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import {
  compatibleRiders,
  aircraftName,
  aircraftModel,
  FLEET,
  isPaintable,
  supportsMarkings,
  supportsRiders,
  ridersEnabled,
  resolveRider,
  supportsActionCamera,
  vehicleSpec,
} from '@/config/fleet.catalog';
import { LOCALES } from '@/i18n/language';
import { vehicles, riders } from '@/plugins/catalog';
import { composeRiders } from '@/riders/catalog';
import { registerPlugins } from '@/plugins/registry';
import type { TailfinPlugin, VehicleSpec, RiderSpec } from '@/plugins/sdk';
import { createFlightModel, type MotionStep } from '@/simulation/flight-model';
import { flightEnvelope } from '@/config/flight-envelope';
import northern from './fixtures/northern-pass/src/manifest';

it('keeps one model code and four localized craft names across all menu languages', () => {
  const craft = ['sky-gate', 'corona', 'nadir', 'selene'] as const;
  for (const locale of LOCALES) {
    const models = craft.map((id) => aircraftModel(id, locale));
    expect(new Set(models).size).toBe(4);
    for (const id of craft) {
      expect(vehicleSpec(id)?.localizedModel?.[locale]).toBeTruthy();
      expect(aircraftName(id, locale)).toBe(FLEET[id].tag + ' ' + aircraftModel(id, locale));
    }
  }
  expect(craft.map((id) => aircraftName(id, 'zh-CN'))).toEqual([
    'G-108 天阙',
    'R-032 日冕',
    'V-024 探渊',
    'O-245 望舒',
  ]);
});

describe('Airspace packages', () => {
  it('merges independent extensions and rejects bad callbacks, IDs and cooling periods', () => {
    const { airspace } = registerPlugins(northern);
    expect(Object.isFrozen(airspace.behaviors)).toBe(true);
    expect(airspace.formations['staircase']).toBe(northern.formations.staircase);
    expect(() => registerPlugins(northern, { ...northern, id: 'second' })).toThrow(
      'Duplicate formations',
    );
    expect(() =>
      registerPlugins({
        ...northern,
        trafficProviders: { constructor: northern.trafficProviders['south-coast'] },
      }),
    ).toThrow('identifier');
    expect(() =>
      registerPlugins({
        ...northern,
        behaviors: {
          bad: { create: null } as unknown as (typeof northern.behaviors)['gentle-bank'],
        },
      }),
    ).toThrow('Missing create');
    expect(() =>
      registerPlugins({
        ...northern,
        worldEvents: { bad: { ...northern.worldEvents['north-patrol'], cooldownS: Infinity } },
      }),
    ).toThrow('cooldown');
  });
});

function pack() {
  const vehicle = {
    ...vehicles.vesper,
    liveries: vehicles.vesper.liveries!.map(({ id, name, colors }) => ({ id, name, colors })),
    assets: { model: 'plugins/coast/kite.glb', requiredNodes: ['Spar'] },
    art: 'plugins/coast/kite',
    covers: { pilot: { exterior: 'plugins/coast/pilot', cockpit: 'plugins/coast/pilot-view' } },
    load: vi.fn<VehicleSpec['load']>(),
  };
  const rider = {
    ...riders.astronaut,
    covers: { kite: 'plugins/crew/kite' },
    assets: { model: 'plugins/crew/guide.glb', requiredNodes: ['Nape'] },
    load: vi.fn<RiderSpec['load']>(),
  };
  const coast = {
    id: 'coast',
    apiVersion: 1,
    vehicles: { kite: vehicle, swift: vehicle },
    riders: {},
  } as const;
  const crew = { id: 'crew', apiVersion: 1, vehicles: {}, riders: { guide: rider } } as const;
  return { vehicle, rider, coast, crew };
}

describe('vehicle and rider catalogs', () => {
  it('indexes separate packs with literal keys without importing their renderers', () => {
    const { coast, crew, vehicle, rider } = pack();
    const catalog = registerPlugins(coast, crew);
    expectTypeOf<keyof typeof catalog.vehicles>().toEqualTypeOf<'kite' | 'swift'>();
    expectTypeOf<keyof typeof catalog.riders>().toEqualTypeOf<'guide'>();
    expect(catalog.vehicles.swift).toBe(vehicle);
    expect(catalog.riders.guide).toBe(rider);
    expect(Object.isFrozen(catalog.vehicles)).toBe(true);
    expect(vehicle.load).not.toHaveBeenCalled();
    expect(rider.load).not.toHaveBeenCalled();
  });

  it('keeps the core pilot available without an extension and rejects shadowing', () => {
    const core = composeRiders({});
    expect(Object.keys(core)).toEqual(['pilot', 'robot']);
    expect(core.robot.assets.model).toBe('riders/robot/robot.glb');
    expect(() => composeRiders({ robot: riders.astronaut })).toThrow('Duplicate rider robot');
    expect(core.pilot.assets.model).toEqual('riders/pilot/pilot.glb');
    expect(Object.hasOwn(riders, 'pilot')).toBe(false);
    expect(composeRiders(riders).astronaut).toBe(riders.astronaut);
    expect(composeRiders(riders).astronaut.assets.model).toMatch(/^plugins\/astronaut\//);
    expect(() => composeRiders({ pilot: riders.astronaut })).toThrow('Duplicate rider pilot');
    expect(compatibleRiders('vesper').slice(0, 3)).toEqual(['pilot', 'robot', 'astronaut']);
    expect(resolveRider('vesper', 'astronaut')).toBe('astronaut');
  });

  it('rejects conflicts and incompatible APIs at composition', () => {
    const { coast, crew } = pack();
    expect(() =>
      registerPlugins({
        ...crew,
        riders: { guide: { ...crew.riders.guide, covers: { kite: 'plugins/coast/kite' } } },
      }),
    ).toThrow('art must be packaged');
    expect(() =>
      registerPlugins({
        ...coast,
        vehicles: {
          kite: {
            ...coast.vehicles.kite,
            covers: { guide: { exterior: 'plugins/coast/guide', cockpit: 'plugins/crew/inside' } },
          },
        },
      }),
    ).toThrow('art must be packaged');
    expect(() => registerPlugins(coast, coast)).toThrow('Duplicate plugin');
    expect(() => registerPlugins(coast, { ...coast, id: 'air' })).toThrow('Duplicate vehicle');
    expect(() => registerPlugins(crew, { ...crew, id: 'crew-2' })).toThrow('Duplicate rider');
    expect(() => registerPlugins({ ...crew, apiVersion: 2 } as unknown as TailfinPlugin)).toThrow(
      'Unsupported',
    );
    expect(() => registerPlugins({ ...crew, id: 'constructor' })).toThrow('Invalid plugin');
    expect(() => registerPlugins({ ...crew, riders: { 'x/y': crew.riders.guide } })).toThrow(
      'Invalid rider',
    );
  });

  it('guards namespaces, seats and physical envelopes before boot', () => {
    const { coast, crew, vehicle, rider } = pack();
    for (const model of [
      'other.glb',
      'plugins/crew/a.glb',
      'plugins/coast/../a.glb',
      'plugins/coast/x.glb?url',
    ]) {
      const bad = { ...vehicle, assets: { ...vehicle.assets, model } };
      expect(() => registerPlugins({ ...coast, vehicles: { bad } })).toThrow('packaged within');
    }
    for (const patch of [
      { span: Infinity },
      { span: 0 },
      { shadowHalfExtentM: -2 },
      { motion: { ...vehicle.motion, maximumKt: 1 } },
    ]) {
      expect(() =>
        registerPlugins({ ...coast, vehicles: { bad: { ...vehicle, ...patch } } }),
      ).toThrow('envelope');
    }
    expect(() =>
      registerPlugins({ ...coast, vehicles: { bad: { ...vehicle, art: 'elsewhere' } } }),
    ).toThrow('art');
    expect(() => registerPlugins({ ...crew, riders: { bad: { ...rider, seats: [] } } })).toThrow(
      'No compatible seat',
    );
    expect(() => registerPlugins({ ...crew, riders: { bad: { ...rider, seats: [''] } } })).toThrow(
      'Invalid seat',
    );
  });

  it('scopes swatches to one vehicle and rejects invalid or ambiguous choices', () => {
    const { vehicle, coast } = pack();
    const preset = vehicle.liveries[0]!;
    const compose = (liveries: NonNullable<VehicleSpec['liveries']>) =>
      registerPlugins({
        ...coast,
        vehicles: { ...coast.vehicles, kite: { ...vehicle, liveries } },
      });
    expect(() => compose([preset])).not.toThrow();
    expect(() =>
      compose([
        { ...preset, photos: { exterior: 'plugins/foreign/view', cockpit: 'plugins/coast/kite' } },
      ]),
    ).toThrow(/packaged within coast/i);
    expect(() => compose([preset, preset])).toThrow(/duplicate livery/i);
    expect(() => compose([{ ...preset, colors: ['#111111', 'url(x)'] }])).toThrow(
      /invalid livery/i,
    );
    expect(() => compose([{ ...preset, name: { en: ' ' } }])).toThrow(/invalid livery/i);
  });

  it('offers tracking only for a vehicle with a tracking action', () => {
    expect(supportsActionCamera('sr22t')).toBe(false);
    expect(supportsActionCamera('c-17')).toBe(true);
    expect(supportsActionCamera('vesper')).toBe(true);
  });

  it('keeps per-seat defaults separate from explicit empty seats and paint', () => {
    expect(isPaintable('vesper')).toBe(true);
    expect(supportsMarkings('vesper')).toBe(false);
    expect(ridersEnabled('vesper')).toBe(true);
    expect(isPaintable('sr22t')).toBe(true);
    expect(supportsMarkings('sr22t')).toBe(true);
    expect(supportsRiders('sr22t')).toBe(true);
    for (const id of ['sr22t', 'a350-1000', 'c-17', 'an-225'] as const) {
      expect(ridersEnabled(id)).toBe(true);
      expect(compatibleRiders(id)).toEqual(['pilot', 'robot']);
      expect(resolveRider(id, undefined)).toBeNull();
      expect(resolveRider(id, 'unknown')).toBeNull();
      expect(resolveRider(id, 'robot')).toBe('robot');
      expect(resolveRider(id, null)).toBeNull();
      expect(resolveRider(id, 'pilot')).toBe('pilot');
    }
    expect(vehicleSpec('sr22t')).toBeUndefined();
    expect(resolveRider('vesper', 'robot')).toBe('robot');
    expect(compatibleRiders('vesper')).toContain('pilot');
    expect(resolveRider('vesper', 'pilot')).toBe('pilot');
    expect(resolveRider('vesper', undefined)).toBe('pilot');
    expect(resolveRider('vesper', null)).toBeNull();
    expect(resolveRider('vesper', 'missing')).toBe(compatibleRiders('vesper')[0]);
  });
});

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
const environment = { sampleElevation: () => 0 };
const spawn = { headingDeg: 73, altM: 5000, label: 'Ridge', exactAltitude: true };
function trial(hz = 60) {
  const flight = createFlightModel(vehicles.vesper.motion, environment);
  flight.spawn(spawn);
  let elapsed = 0;
  return {
    flight,
    run(seconds: number, input: Partial<MotionStep> = {}) {
      for (let i = 0; i < Math.round(seconds * hz); i++) {
        elapsed += 1 / hz;
        flight.step({ ...neutral, dt: 1 / hz, elapsed, ...input });
      }
    },
  };
}
describe('articulated flight under shared guidance', () => {
  it('starts and respawns at full power with airliner cruise speed', () => {
    const { flight, run } = trial();
    const cruise = FLEET['a350-1000'].motion.cruiseKt;
    expect(flight.telemetry.throttle).toBe(1);
    expect(flight.telemetry.tasKt).toBeCloseTo(cruise);
    run(10);
    expect(Math.hypot(flight.pose.x, flight.pose.z)).toBeCloseTo((cruise * 1852) / 360, -1);
    run(1.6, { throttleAxis: -1 });
    run(5);
    expect(flight.telemetry.throttle).toBe(0);
    expect(flight.telemetry.tasKt).toBeLessThan(55);
    flight.spawn(spawn);
    expect(flight.telemetry.throttle).toBe(1);
    expect(flight.telemetry.tasKt).toBeCloseTo(cruise);
  });

  it('alternates powered strokes and glides, maintaining course without an engine or flaps', () => {
    const { flight, run } = trial();
    const idle = trial().flight;
    expect(idle.cycle).not.toBe(flight.cycle);
    const initial = { ...idle.cycle };
    run(3);
    expect(flight.cycle!.intensity).toBeGreaterThan(0.58);
    run(6);
    expect(flight.cycle!.intensity).toBeLessThan(0.06);
    run(3);
    expect(flight.cycle!.intensity).toBeGreaterThan(0.54);
    flight.setFlaps(1);
    expect(flight.flapsTarget).toBe(0);
    expect(flight.telemetry.rpm).toBe(0);
    expect(flight.telemetry.headingDeg).toBeCloseTo(73, 1);
    expect(flight.pose.y).toBeCloseTo(5000, 0);
    const paused = { ...flight.pose, ...flight.cycle };
    flight.step({ ...neutral, dt: 0, pitchAxis: 1 });
    expect({ ...flight.pose, ...flight.cycle }).toEqual(paused);
    expect(flight.autopilot).toBe(true);
    expect(idle.cycle).toEqual(initial);
  });

  it('lets the pilot choose a glide before the next rest cycle', () => {
    const { flight, run } = trial();
    run(2, { throttleAxis: -1 });
    expect(flight.cycle!.intensity).toBeLessThan(0.057);
    run(1.8, { throttleAxis: 1 });
    expect(flight.cycle!.intensity).toBeGreaterThan(0.611);
  });

  it('opens into the recovery stroke before the descent ends without jumping phase', () => {
    for (const hz of [30, 60, 120]) {
      const { flight, run } = trial(hz);
      run(1.75, { pitchAxis: -1, rapidPitch: true });
      const cycle = flight.cycle!;
      expect(cycle.intensity).toBeLessThan(0.05);
      for (let step = 0; step < Math.round(hz * 0.25); step++) {
        const from = cycle.phaseRad;
        run(1 / hz, { pitchAxis: 1, rapidPitch: true });
        const advance = (cycle.phaseRad - from + Math.PI * 2) % (Math.PI * 2);
        expect(advance).toBeGreaterThan(0);
        expect(advance).toBeLessThanOrEqual(7.01 / hz);
      }
      expect(flight.pose.vy).toBeLessThan(-10);
      expect(cycle.intensity).toBeGreaterThan(0.55);
      run(1.9, { pitchAxis: 1, rapidPitch: true });
      expect(flight.pose.vy).toBeGreaterThan(10);
      expect(cycle.intensity).toBeGreaterThan(0.9);
    }
  });

  it('folds the wings in a dive, recovers on climb and runs at stable rates', () => {
    const results = [30, 60, 120].map((hz) => {
      const { flight, run } = trial(hz);
      run(2, { pitchAxis: -1, throttleAxis: 0.4 });
      expect(flight.autopilot).toBe(false);
      expect(flight.cycle!.intensity).toBeLessThan(0.1);
      expect(flight.pose.vy).toBeLessThan(-10);
      const fast = flight.telemetry.tasKt;
      expect(fast).toBeGreaterThan(vehicles.vesper.motion.cruiseKt);
      run(4, { pitchAxis: 1 });
      expect(flight.pose.vy).toBeGreaterThan(10);
      expect(flight.cycle!.intensity).toBeGreaterThan(0.94);
      expect(flight.telemetry.tasKt).toBeLessThan(fast);
      return flight.pose.y;
    });
    expect(Math.max(...results) - Math.min(...results)).toBeLessThan(2);
  });

  it('shares terrain safety, origin shifts and live handoff with fixed-wing flight', () => {
    const { flight, run } = trial();
    run(2, { rollAxis: 1, rudderAxis: 0.3 });
    expect(flight.pose.bankRightRad).toBeGreaterThan(0.53);
    const { x, z } = flight.pose;
    flight.applyOriginShift(370, -242);
    expect(flight.pose.x).toBeCloseTo(x - 370);
    expect(flight.pose.z).toBeCloseTo(z + 242);
    const jet = createFlightModel(FLEET['c-17'].motion, environment, flight);
    const ground = 6820;
    const resumed = createFlightModel(
      vehicles.vesper.motion,
      { sampleElevation: () => ground },
      jet,
    );
    expect(resumed.pose.y).toBeCloseTo(flight.pose.y);
    expect(resumed.telemetry.throttle).toBe(1);
    expect(resumed.telemetry.tasKt).toBeCloseTo(vehicles.vesper.motion.cruiseKt);
    expect(resumed.pose.bankRightRad).toBeCloseTo(flight.pose.bankRightRad);
    resumed.step({ ...neutral, pitchAxis: -1 });
    expect(resumed.pose.y).toBeGreaterThanOrEqual(
      ground + flightEnvelope(vehicles.vesper.motion).minimumAglM,
    );
    expect(resumed.telemetry.flaps).toBe(0);
  });
});
