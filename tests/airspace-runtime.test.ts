import { Group, PerspectiveCamera, Quaternion, Vector3 } from 'three/webgpu';
import { describe, expect, it, vi } from 'vitest';
import { createAircraftRig } from '@/aircraft/aircraft-rig';
import type { loadContactView } from '@/aircraft/contact-view';
import { createAirspace } from '@/app/airspace/runtime';
import type { SceneActor } from '@/app/flight-actors';
import type { FormationPlan, TrafficLevel } from '@/config/airspace';
import { DEFAULT_FLIGHT_SETTINGS } from '@/config/constants';
import { cruisePose } from '@/gameplay/airspace/routes';
import { FlightSession } from '@/gameplay/session';
import { airspace } from '@/plugins/catalog';

function setup(traffic: TrafficLevel = 'off', extensions = airspace) {
  const player = cruisePose(0, 5600, 0, 0, 100);
  const primary: SceneActor = {
    position: new Vector3(0, player.y, 0),
    velocity: new Vector3(0, 0, player.vz),
    attitude: new Quaternion(),
    step(dt) {
      player.z += player.vz * dt;
      this.position.z = player.z;
    },
    applyOriginShift(x, z) {
      player.x -= x;
      player.z -= z;
      this.position.set(player.x, player.y, player.z);
    },
    dispose() {},
  };
  const locate = (x: number, z: number) => ({ lat: 46.55 - z / 111195, lon: 7.982 + x / 77000 });
  const session = new FlightSession(primary, locate);
  const group = new Group();
  const camera = new PerspectiveCamera(50, 1.8, 0.1, 50000);
  const release = vi.fn<(id: string) => void>();
  const cut = vi.fn<() => void>();
  let failAttach = false;
  const view: typeof loadContactView = (station, _environment, bag) => {
    const root = new Group();
    root.name = station.id;
    bag.add(() => {
      root.removeFromParent();
      release(station.id);
    });
    return Promise.resolve({
      rig: createAircraftRig(),
      frame: { root, exterior: root },
      attach(parent) {
        parent.add(root);
        if (failAttach) throw new Error('bad binding');
      },
      render({ position }) {
        root.position.copy(position);
      },
    });
  };
  const load = vi.fn<typeof view>(view);
  const world = createAirspace({
    session,
    group,
    camera,
    locate,
    player: () => player,
    cut,
    initialTraffic: traffic,
    extensions,
    wind: { x: 0, z: 0 },
    environment: {
      params: { ...DEFAULT_FLIGHT_SETTINGS, aircraft: 'sr22t' },
      sampleElevation: () => 0,
      sampleCloudDensity: () => 0,
      getSatelliteMapSource: () => null,
    },
    load,
  });
  const controls = world.controls;
  controls.setTraffic(traffic, 0);
  let elapsed = 0;
  function tick(dt = 1 / 30) {
    elapsed += dt;
    world.beforeStep(dt);
    session.step(dt, elapsed);
    camera.position.copy(primary.position);
    camera.updateMatrixWorld();
    world.present(dt, elapsed, 0, 0);
  }
  function delay() {
    let resume!: () => void;
    const wait = new Promise<void>((resolve) => {
      resume = resolve;
    });
    load.mockImplementationOnce(async (...args) => {
      await wait;
      return view(...args);
    });
    return resume;
  }
  return {
    world,
    controls,
    session,
    primary,
    group,
    camera,
    player,
    tick,
    cut,
    load,
    release,
    delay,
    fail: () => {
      failAttach = true;
    },
  };
}

const cast: FormationPlan[] = [
  { id: 'pair', vehicle: 'sr22t', includePlayer: true, count: 2, spacingM: 85, mode: 'track' },
  {
    id: 'rear',
    vehicle: 'c-17',
    parent: 'pair',
    offset: [0, -210, 650],
    pattern: 'line',
    count: 3,
    mode: 'track',
  },
];

describe('Airspace lifecycle', () => {
  it('chooses the closest track across providers and keeps a slot for an encounter', async () => {
    const track = (lat: number) => ({
      id: 'route',
      lat,
      lon: 7.982,
      altitudeM: 5600,
      headingDeg: 90,
      speedMps: 100,
      vehicle: 'sr22t',
    });
    const { tick, controls, world, load } = setup('low', {
      ...airspace,
      trafficProviders: {
        west: { sample: () => [track(46.61)] },
        east: { sample: () => [track(46.57)] },
      },
    });
    tick();
    await Promise.resolve();
    expect(load).toHaveBeenCalledTimes(1);
    expect(controls.getAirspace()).toMatchObject({
      virtual: 1,
      contacts: [{ id: 'provider/east/route', visible: true }],
    });
    world.reset();
  });

  it('keeps a take repeatable and changes the encounter sequence independently of density', () => {
    const { tick, controls, world } = setup('high');
    const first = (seed: number) => {
      controls.setTraffic('high', seed);
      for (let i = 0; i < 35; i++) tick(0.1);
      const state = controls.getAirspace();
      expect(state.trafficSeed).toBe(seed);
      return state.contacts.find((c) => c.source === 'encounter')!.id;
    };
    const id = first(57);
    expect(first(42)).not.toBe(id);
    expect(() => controls.setTraffic('off', -1)).toThrow('seed');
    expect(controls.getTraffic()).toBe('high');
    world.reset();
  });

  it('falls back after bad guidance and drops a failed camera subject without losing pilot controls', async ({
    onTestFinished,
  }) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    onTestFinished(() => warn.mockRestore());
    const dispose = vi.fn<() => void>();
    const { controls, tick, session, primary, load, release, world } = setup('off', {
      ...airspace,
      behaviors: {
        broken: {
          create: () => ({
            guide: ({ intent }) => ({ ...intent, headingDeg: NaN }),
            dispose,
          }),
        },
      },
    });
    const original = load.getMockImplementation()!;
    let broken = false;
    load.mockImplementationOnce(async (...args) => {
      const view = await original(...args);
      return {
        ...view,
        render(...inputs) {
          if (broken) throw new Error('actor render');
          view.render(...inputs);
        },
      };
    });
    await controls.setFormations([
      { id: 'guests', vehicle: 'sr22t', behavior: 'broken', count: 2 },
    ]);
    controls.watchActor('guests/1');
    tick();
    tick();
    expect(warn).toHaveBeenCalledTimes(2);
    expect(controls.getAirspace().contacts.every((c) => Number.isFinite(c.pose.x))).toBe(true);
    broken = true;
    tick();
    expect(controls.getAirspace().watching).toBeNull();
    expect(controls.getAirspace().contacts.map((c) => c.id)).toEqual(['guests/2']);
    expect(release).toHaveBeenCalledExactlyOnceWith('guests/1');
    expect(session.controlled).toBe(primary);
    world.reset();
    expect(dispose).toHaveBeenCalledTimes(2);
  });

  it('commits a pending cast in the current frame and leaves a working shot intact on failure', async () => {
    const { controls, group, tick, player, load, delay, release, fail } = setup();
    const resume = delay();
    const pending = controls.setFormations(cast);
    for (let i = 0; i < 100; i++) tick();
    expect(group.children).toHaveLength(0);
    resume();
    await pending;
    expect(group.children).toHaveLength(4);
    expect(controls.getAirspace().contacts[0]!.pose.z).toBeCloseTo(player.z + 85);
    controls.watchActor('pair/2', 'group');
    tick();
    const original = [...group.children];
    load.mockRejectedValueOnce(new Error('missing model'));
    await expect(controls.setFormations(cast)).rejects.toThrow('missing model');
    expect(controls.getAirspace().watching).toBe('pair/2');
    expect(group.children).toEqual(original);
    expect(release).toHaveBeenCalledTimes(3);
    fail();
    await expect(controls.setFormations(cast)).rejects.toThrow('bad binding');
    expect(group.children).toEqual(original);
    expect(controls.getAirspace().watching).toBe('pair/2');
    await controls.setFormations([]);
    expect(controls.getAirspace().watching).toBeNull();
    expect(group.children).toHaveLength(0);
  });

  it('cancels old asynchronous loads and never resurrects an actor after reset', async () => {
    const { controls, world, group, delay, tick, release } = setup('high');
    const resume = delay();
    const pending = controls.setFormations(cast);
    await controls.setFormations(cast.slice(0, 1));
    resume();
    await expect(pending).rejects.toThrow('superseded');
    expect(group.children).toHaveLength(1);
    const ready = delay();
    for (let i = 0; i < 40; i++) tick(0.1);
    expect(controls.getAirspace().contacts.length).toBeGreaterThan(1);
    world.reset();
    ready();
    await Promise.resolve();
    expect(group.children).toHaveLength(0);
    expect(release.mock.calls.length).toBeGreaterThanOrEqual(6);
    expect(controls.getAirspace()).toMatchObject({
      contacts: [],
      elapsed: 0,
      virtual: 0,
      watching: null,
    });
  });

  it('keeps inputs with the player while cameras, commands and world origin move between actors', async () => {
    const { controls, world, camera, group, session, primary, cut, tick, player } = setup();
    await controls.setFormations(cast);
    controls.watchActor('rear/2', 'group');
    for (const aspect of [2.06, 1.5, 0.58]) {
      camera.aspect = aspect;
      tick();
      expect(controls.getAirspace().contacts.every((c) => c.inFrame)).toBe(true);
      for (const point of [primary.position, ...group.children.map((node) => node.position)]) {
        const ndc = point.clone().project(camera);
        expect(Math.max(Math.abs(ndc.x), Math.abs(ndc.y))).toBeLessThan(0.9);
      }
    }
    const a = controls.getAirspace();
    const shift = (x: number, z: number) => ({ x: x - 20000, z: z + 31000 });
    session.applyOriginShift(20000, -31000, shift);
    world.shift(20000, -31000, shift);
    tick(0);
    const b = controls.getAirspace();
    expect(a.elapsed).toBe(b.elapsed);
    expect(b.contacts.map((c) => c.pose.x)).toEqual(a.contacts.map((c) => c.pose.x - 20000));
    expect(b.contacts[1]!.distanceM).toBeCloseTo(a.contacts[1]!.distanceM);
    expect(session.controlled).toBe(primary);
    expect(controls.actorCommand('rear/2', 'wave')).toBe(false);
    expect(controls.actorCommand('rear/2', 'trigger')).toBe(false);
    expect(controls.actorCommand('bad/3', 'depart')).toBe(false);
    expect(() => controls.watchActor('missing')).toThrow('Unknown actor');
    for (const action of ['orbit', 'climb', 'dive', 'depart', 'rejoin'] as const) {
      expect(controls.actorCommand('rear/2', action)).toBe(true);
      tick();
      expect(controls.getAirspace().contacts[2]!.mode).toBe(
        action === 'rejoin' ? 'wingman' : action,
      );
    }
    controls.watchActor('rear/1', 'cockpit');
    tick();
    controls.watchActor(null);
    expect(cut).toHaveBeenCalledTimes(3);
    expect(player.x).toBe(-20000);
    expect(session.controlled).toBe(primary);
    world.reset();
  });

  it('bounds a half hour of encounters, releases old assets, and keeps scripted aircraft when disabled', async () => {
    const { controls, tick, group, release, world, load } = setup('high');
    await controls.setFormations(cast.slice(0, 1));
    const ids = new Set<string>();
    let peak = 0;
    let hasDeparture = false;
    for (let second = 0; second < 1800; second++) {
      for (let i = 0; i < 10; i++) tick(0.1);
      await Promise.resolve();
      const { contacts } = controls.getAirspace();
      peak = Math.max(peak, contacts.length - 1);
      for (const contact of contacts) {
        if (contact.source === 'encounter') ids.add(contact.id);
        if (contact.mode === 'depart') hasDeparture = true;
        expect(Number.isFinite(contact.distanceM)).toBe(true);
      }
    }
    expect(peak).toBeLessThanOrEqual(6);
    expect(ids.size).toBeGreaterThan(35);
    expect(hasDeparture).toBe(true);
    expect(release.mock.calls.length).toBeGreaterThan(30);
    controls.setTraffic('off');
    expect(controls.getAirspace().contacts.map((c) => c.id)).toEqual(['pair/2']);
    expect(group.children).toHaveLength(1);
    expect(controls.getAirspace().virtual).toBe(0);
    world.reset();
    expect(release).toHaveBeenCalledTimes(load.mock.calls.length);
  });
});
