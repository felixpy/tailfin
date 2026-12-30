import { afterEach, describe, expect, it, vi } from 'vitest';
import { Group, type WebGPURenderer } from 'three/webgpu';
import { DisposableBag } from '@engine/core/disposable';
import { createExperienceTransfer, syncAircraft } from '@/app/experience-transfer';
import { createFleet } from '@/aircraft/fleet';
import * as registry from '@/aircraft/registry';
import type { AircraftAction } from '@/aircraft/runtime';
import { DEFAULT_FLIGHT_SETTINGS } from '@/config/constants';
import type { AircraftId, FlightSettings } from '@/contracts';
import { ElevatorRide } from '@/plugins/sdk/orbital/elevator-ride';
import { createFlightDynamics } from '@/simulation/flight-dynamics';

const scopes = new Set<DisposableBag>();
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
afterEach(() => {
  for (const scope of scopes) scope.dispose();
  scopes.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

type Port = 'selene' | 'nadir' | 'corona' | 'sky-gate';
const altitude = { selene: 380_000, nadir: 11_500, corona: 10_500, 'sky-gate': 12_000 };
async function setup(origin: Port = 'selene', rooms = false) {
  const height = altitude[origin];
  const enter = vi.fn<(experience: string, arrival?: string) => boolean>(
    (experience) => experience === 'quarters',
  );

  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('HTMLElement', class extends EventTarget {});
  const scope = new DisposableBag();
  scopes.add(scope);
  const flags = { paused: false, following: true, experience: 'elevator' };
  const params: FlightSettings = {
    ...DEFAULT_FLIGHT_SETTINGS,
    aircraft: origin,
    targetAltitudeMeters: height,
  };
  const ride = new ElevatorRide(origin === 'selene' ? undefined : origin);
  const action: AircraftAction = {
    id: 'primary',
    world: new Group(),
    pilot: ride,
    get following() {
      return flags.following;
    },
    trigger: () => ride.depart(),
    step: () => false,
    rebase() {},
    releaseView() {
      flags.following = false;
    },
    reset() {
      flags.following = false;
    },
    orbit() {},
    zoom() {},
    status: () => ({
      activeExperience: flags.experience,
      following: flags.following,
      busy: ride.departed,
      elapsedSeconds: ride.elapsed,
      destination: ride.stop.id,
      transferReady: ride.transferReady,
    }),
  };
  const load = vi.spyOn(registry, 'loadAirframe').mockImplementation(async (id) => {
    const root = new Group();
    root.name = id;
    const aboard =
      id === origin
        ? action
        : rooms
          ? { ...action, pilot: undefined, following: false, startExperience: enter }
          : undefined;
    return { id, frame: { root, exterior: root, ...(aboard && { action: aboard }) } };
  });
  const fleet = createFleet({
    disposables: scope,
    params,
    renderer: {} as WebGPURenderer,
    sampleElevation: () => 0,
    sampleCloudDensity: () => 0,
    getSatelliteMapSource: () => null,
  });
  const flight = scope.track(
    createFlightDynamics({
      initialAircraft: origin,
      initialTargetAltM: height,
      domElement: new EventTarget() as HTMLElement,
      isPaused: () => flags.paused,
      sampleElevation: () => 0,
    }),
  );
  await fleet.select(origin, flight);
  flight.teleportToGlobalSpawn({
    lat: 36,
    lon: 17,
    altM: height,
    exactAltitude: true,
    headingDeg: 58,
    label: 'Sea',
  });
  flight.applyOriginShift(-14200, 19000);
  ride.board(flight.aircraftPosition);
  ride.choose('sky-gate');
  const preload = vi.spyOn(fleet, 'preload');
  const select = vi.spyOn(fleet, 'select');
  const reset = vi.fn<(id: AircraftId) => void>();
  const present = vi.fn<() => void>();
  const getGeoAtWorld = vi.fn<(x: number, z: number) => { lat: number; lon: number }>(() => ({
    lat: 36,
    lon: 17,
  }));
  const sync = vi.fn<(patch: Partial<FlightSettings>) => void>();
  const menu = vi.fn<() => boolean>(() => true);
  const transfer = createExperienceTransfer({
    fleet,
    flightDynamics: flight,
    params,
    state: { currentTargetAltM: height, locationLabel: 'Sea' },
    terrain: { getGeoAtWorld },
    callbacks: { onParamsSync: sync },
    paused: () => flags.paused,
    disposed: () => scope.isDisposed,
    showExperienceMenu: menu,
    reset,
    present,
  });
  function tick(dt = 0) {
    if (!flags.paused) ride.advance(dt, flight.aircraftPosition);
    return transfer.update(dt);
  }
  return {
    action,
    enter,
    flags,
    ride,
    params,
    scope,
    fleet,
    flight,
    transfer,
    menu,
    preload,
    select,
    reset,
    present,
    getGeoAtWorld,
    sync,
    tick,
    load,
  };
}

describe('orbital elevator transfer', () => {
  it.each([
    ['corona', 'sky-gate', 1200 / 3.6],
    ['sky-gate', 'nadir', 900 / 3.6],
    ['nadir', 'corona', 1500 / 3.6],
    ['corona', 'selene', 7680],
  ] as const)(
    'presents a normal switch from %s to %s already at cruise',
    async (from, to, speed) => {
      const h = await setup(from);
      h.flags.following = false;
      h.flight.setTargetAltitude(3500);
      await h.transfer.setAircraft(to);
      const y = altitude[to];
      expect(h.params.targetAltitudeMeters).toBe(y);
      expect(h.flight.getMotion()).toMatchObject({
        x: 14200,
        y,
        z: -19000,
        vy: 0,
        pitchRad: 0,
        bankRightRad: 0,
      });
      expect(h.flight.aircraftVelocity.length()).toBeCloseTo(speed, 6);
      expect(h.flight.getTelemetry().headingDeg).toBeCloseTo(58, 5);
      expect(h.present).toHaveBeenCalledOnce();
      expect(h.menu).not.toHaveBeenCalled();
      expect(h.getGeoAtWorld).not.toHaveBeenCalled();
    },
  );

  it('keeps an exact shared view and subsequent pilot input on reselecting the current ship', async () => {
    const h = await setup('nadir');
    h.flags.following = false;
    h.flight.teleportToGlobalSpawn({
      lat: 36,
      lon: 17,
      label: 'Harbour',
      altM: 4286,
      exactAltitude: true,
      headingDeg: 112,
    });
    h.flight.setTargetAltitude(5250);
    await h.transfer.setAircraft('nadir');
    expect(h.flight.getMotion().y).toBe(4286);
    expect(h.flight.getTelemetry().headingDeg).toBeCloseTo(112, 5);
    expect(h.params.targetAltitudeMeters).toBe(5250);
    expect(h.reset).not.toHaveBeenCalled();
  });

  it.each([
    ['selene', 'sky-gate'],
    ['selene', 'nadir'],
    ['selene', 'corona'],
    ['sky-gate', 'selene'],
    ['nadir', 'selene'],
    ['corona', 'selene'],
  ] as const)(
    'opens the destination quarters before presenting the first frame from %s to %s',
    async (origin, destination) => {
      const h = await setup(origin, true);
      const ascending = destination === 'selene';
      const altitudeM = altitude[destination];
      expect(h.ride.choose(destination)).toBe(!ascending);
      expect(h.ride.depart()).toBe(true);
      h.tick();
      expect(h.preload).toHaveBeenCalledExactlyOnceWith(destination);
      await settle();
      expect(h.ride.recoveryMount.children.map((hull) => hull.name)).toEqual([destination]);
      const demand = h.tick(44.93);
      expect(h.select).not.toHaveBeenCalled();
      expect(h.enter).not.toHaveBeenCalled();
      expect(demand).toEqual(ascending ? undefined : { x: 14200, z: -19000, altitudeM });
      h.tick(0.07);
      await settle();
      expect(h.ride.recoveryMount.children).toHaveLength(0);
      h.tick();
      expect(h.params.aircraft).toBe(destination);
      expect(h.params.targetAltitudeMeters).toBe(altitudeM);
      expect(h.flight.getMotion()).toMatchObject({
        x: 14200,
        y: altitudeM,
        z: -19000,
      });
      expect(h.enter).toHaveBeenCalledExactlyOnceWith('quarters', 'elevator');
      expect(h.enter).toHaveBeenCalledBefore(h.present);
      expect(h.present).toHaveBeenCalledOnce();
      expect(h.menu).not.toHaveBeenCalled();
    },
  );
  it.each(['sky-gate', 'corona', 'nadir'] as const)(
    'falls back to the activity list if %s has no private quarters',
    async (id) => {
      const h = await setup();
      const altitudeM = altitude[id];
      h.tick(60);
      expect(h.preload).not.toHaveBeenCalled();
      while (h.ride.stop.id !== id) h.ride.select(1);
      h.ride.depart();
      h.tick();
      h.tick();
      expect(h.preload).toHaveBeenCalledExactlyOnceWith(id);
      await settle();
      expect(h.tick(20)).toBeUndefined();
      expect(h.select).not.toHaveBeenCalled();
      expect(h.tick(10)).toEqual({ x: 14200, z: -19000, altitudeM });
      h.flight.applyOriginShift(13000, -18000);
      expect(h.tick(1)).toEqual({ x: 1200, z: -1000, altitudeM });
      h.tick(14);
      h.tick();
      await settle();
      h.tick();
      await settle();
      expect(h.params.aircraft).toBe(id);
      expect(h.params.targetAltitudeMeters).toBe(altitudeM);
      expect(h.flight.getMotion()).toMatchObject({ x: 1200, y: altitudeM, z: -1000 });
      expect(h.flight.getTelemetry().headingDeg).toBeCloseTo(58, 5);
      expect(h.getGeoAtWorld).toHaveBeenCalledExactlyOnceWith(1200, -1000);
      expect(h.reset).toHaveBeenCalledExactlyOnceWith(id);
      expect(h.present).toHaveBeenCalledOnce();
      expect(h.select).toHaveBeenCalledOnce();
      expect(h.sync).toHaveBeenCalledExactlyOnceWith({
        aircraft: id,
        cameraMode: h.params.cameraMode,
        targetAltitudeMeters: altitudeM,
      });
      expect(h.menu).toHaveBeenCalledOnce();
      expect(h.load).toHaveBeenCalledTimes(2);
      expect(h.tick()).toBeUndefined();
    },
  );

  it('unmounts a delayed exterior even if a second trip has the same destination', async () => {
    const h = await setup();
    const mount = vi.spyOn(h.fleet, 'mountExterior');
    let finish!: (release: () => void) => void;
    const release = vi.fn<() => void>();
    mount.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    h.ride.choose('corona');
    h.ride.depart();
    h.tick();
    await settle();
    expect(mount).toHaveBeenCalledWith('corona', h.ride.recoveryMount);
    h.flags.following = false;
    h.tick();
    h.flags.following = true;
    h.tick();
    await settle();
    finish(release);
    await settle();
    expect(release).toHaveBeenCalledTimes(1);
    expect(h.ride.recoveryMount.children.map((hull) => hull.name)).toEqual(['corona']);
    h.flags.following = false;
    h.tick();
    expect(h.ride.recoveryMount.children).toHaveLength(0);
    expect(h.select).not.toHaveBeenCalled();
  });

  it('preloads from the actual altitude if the first observed frame is late and stops on dismissal', async () => {
    const h = await setup();
    h.ride.depart();
    h.flags.experience = 'quarters';
    expect(h.tick(34)).toBeUndefined();
    expect(h.preload).not.toHaveBeenCalled();
    h.flags.experience = 'elevator';
    expect(h.tick()).toEqual({ x: 14200, z: -19000, altitudeM: 12000 });
    h.flags.following = false;
    expect(h.tick()).toBeUndefined();
    await settle();
    h.tick(11);
    expect(h.select).not.toHaveBeenCalled();
    expect(h.menu).not.toHaveBeenCalled();
  });

  it.each(['cancel', 'dispose', 'manual'] as const)(
    'rechecks %s after the destination lease resolves',
    async (kind) => {
      const h = await setup();
      h.ride.select(1);
      h.ride.depart();
      h.tick();
      await settle();
      h.tick(45);
      expect(h.select).toHaveBeenCalledOnce();
      if (kind === 'cancel') h.flags.following = false;
      if (kind === 'dispose') h.scope.dispose();
      if (kind === 'manual') await h.transfer.setAircraft('nadir');
      await settle();
      expect(h.params.aircraft).toBe(kind === 'manual' ? 'nadir' : 'selene');
      expect(h.menu).not.toHaveBeenCalled();
    },
  );

  it('resumes the elevator after an unsuccessful manual selection at the berth', async () => {
    const h = await setup();
    h.ride.depart();
    h.tick();
    await settle();
    h.load.mockRejectedValueOnce(new Error('manual offline'));
    const manual = h.transfer.setAircraft('nadir');
    h.tick(45);
    expect(h.select).toHaveBeenCalledOnce();
    await expect(manual).rejects.toThrow('manual offline');
    h.tick();
    await settle();
    expect(h.preload).toHaveBeenCalledOnce();
    expect(h.params.aircraft).toBe('sky-gate');
    expect(h.menu).toHaveBeenCalledOnce();
  });

  it('ignores the result of an abandoned preload on a second ride to the same station', async () => {
    const h = await setup();
    let finish!: () => void;
    h.preload.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    h.ride.depart();
    h.tick(10);
    h.ride.board(h.flight.aircraftPosition);
    h.ride.choose('sky-gate');
    h.ride.depart();
    h.tick();
    await settle();
    expect(h.preload).toHaveBeenCalledTimes(2);
    finish();
    await settle();
    expect(h.select).not.toHaveBeenCalled();
    h.tick(45);
    await settle();
    expect(h.select).toHaveBeenCalledOnce();
    expect(h.menu).toHaveBeenCalledOnce();
  });

  it('checks pause before committing a loaded aircraft and resumes without another preload', async () => {
    const h = await setup();
    h.ride.select(1);
    h.ride.depart();
    h.tick();
    await settle();
    h.tick(45);
    h.flags.paused = true;
    await settle();
    h.tick(1);
    expect(h.params.aircraft).toBe('selene');
    expect(h.select).toHaveBeenCalledOnce();
    expect(h.menu).not.toHaveBeenCalled();
    h.flags.paused = false;
    h.tick();
    await settle();
    expect(h.preload).toHaveBeenCalledOnce();
    expect(h.params.aircraft).toBe('corona');
    expect(h.menu).toHaveBeenCalledOnce();
  });

  it('respects loading and retry backoff on the simulation clock, even while docked', async () => {
    const h = await setup();
    h.preload.mockRejectedValueOnce(new Error('offline'));
    h.select.mockRejectedValueOnce(new Error('retry'));
    h.ride.depart();
    h.tick();
    await settle();
    h.flags.paused = true;
    h.tick(120);
    h.flags.paused = false;
    h.tick(0.6);
    expect(h.preload).toHaveBeenCalledOnce();
    h.tick(0.5);
    await settle();
    expect(h.preload).toHaveBeenCalledTimes(2);
    h.tick(44);
    await settle();
    h.tick(0.5);
    await settle();
    expect(h.select).toHaveBeenCalledOnce();
    h.tick(2);
    await settle();
    expect(h.select).toHaveBeenCalledTimes(2);
    expect(h.params.aircraft).toBe('sky-gate');
    expect(h.menu).toHaveBeenCalledOnce();
  });

  it('waits for a menu subscriber without repeating the transfer or simulating an action', async () => {
    const h = await setup();
    h.menu.mockReturnValueOnce(false);
    h.ride.depart();
    h.tick();
    await settle();
    h.tick(45);
    await settle();
    h.tick();
    h.tick();
    expect(h.menu).toHaveBeenCalledTimes(2);
    expect(h.select).toHaveBeenCalledOnce();
  });

  it('keeps the normal aircraft change and initial camera normalization independent of elevator altitude', async () => {
    const h = await setup();
    syncAircraft(h.params, 'selene', { onParamsSync: h.sync });
    expect(h.sync).not.toHaveBeenCalled();
    await h.transfer.setAircraft('corona');
    expect(h.flight.getMotion().y).toBe(10500);
    expect(h.params.targetAltitudeMeters).toBe(10500);
    expect(h.getGeoAtWorld).not.toHaveBeenCalled();
    expect(h.menu).not.toHaveBeenCalled();
  });
});
