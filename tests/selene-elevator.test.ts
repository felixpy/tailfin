import { describe, expect, it, vi } from 'vitest';
import { Group, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { DisposableBag } from '@engine/core/disposable';
import type { Model } from '@/plugins/sdk';
import { createElevator } from '@/plugins/sdk/orbital/elevator';
import { rendezvousPose } from '@/plugins/sdk/orbital/rendezvous';
import { cabinShots, transitFar } from '@/plugins/sdk/orbital/elevator-shots';
import { parkAltitudeM } from '@/plugins/sdk/orbital/park-stops';
import { ElevatorRide } from '@/plugins/sdk/orbital/elevator-ride';
import { approachStart, exteriorId, windowArrival } from '@/plugins/sdk/orbital/elevator-chase';
import { elevatorPrompt, elevatorView } from '@/plugins/sdk/orbital/elevator-view';

const start = new Vector3(300, 380000, -500);
const axes = (rollAxis: number) => ({
  rollAxis,
  pitchAxis: 0,
  rudderAxis: 0,
  throttleAxis: 0,
  level: false,
});

function board(height = start.y) {
  const ride = new ElevatorRide();
  ride.board(start.clone().setY(height));
  return ride;
}

describe('Selene orbital elevator', () => {
  it.each(['sky-gate', 'corona', 'nadir', 'selene'] as const)(
    'brings %s into the main window continuously without a far-plane cut',
    (station) => {
      const berth = new Group();
      const sign = station === 'selene' ? 1 : -1;
      let previous = 0;
      for (let gap = 0; gap <= 370000; gap += 500) {
        rendezvousPose(berth, station, sign * gap, 20);
        const distance = berth.position.length();
        expect(berth.visible).toBe(true);
        expect(distance).toBeGreaterThan(previous);
        expect(distance + 25000).toBeLessThan(transitFar);
        previous = distance;
      }
      rendezvousPose(berth, station, sign * 185000, 20);
      expect(185000 / berth.position.x).toBeGreaterThan(1);
      rendezvousPose(berth, station, 0, 43.55);
      expect(berth.visible).toBe(false);
    },
  );

  it('keeps the selected craft locked through transfer without detaching its hull', () => {
    const bag = new DisposableBag();
    const ship = new Group(),
      hull = new Group();
    ship.add(hull);
    ship.position.copy(start);
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    try {
      const action = createElevator(
        {
          id: 'selene',
          bag,
          model: {
            scene: new Group(),
            animations: [],
            byName: new Map(),
            getNode: () => undefined,
            gltf: {} as Model['gltf'],
          },
          sampleElevation: () => 0,
          lighting: { sunElevation: 43, sunAzimuth: 19 },
          reduceFlashes: () => false,
        },
        ship,
        undefined,
        hull,
      );
      const camera = new PerspectiveCamera(55, 1440 / 700);
      const frame = (dt: number) =>
        action.step(dt, new Vector3(0, 0, -7680), { x: 0, z: 0 }, camera);
      expect(action.trigger(true)).toBe(true);
      expect(frame(0)).toBe(true);
      expect(ship.visible).toBe(false);
      expect(hull.parent).toBe(ship);
      expect(action.localExterior).toBe(true);
      const berth = action.world.getObjectByName('Departure berth')!;
      expect(berth.children).toHaveLength(1);
      expect(berth.children[0]).not.toBe(hull);
      expect(berth.position.x).toBeGreaterThan(7000);
      expect(action.sound.sheltered).toBe(true);
      expect(action.status()).toMatchObject({ phase: 'boarding', following: true });
      expect(action.pilot?.locomotion).toBe('walk');
      expect(action.status().destinations).toBeUndefined();
      expect(action.trigger(true)).toBe(true);
      expect(action.status()).toMatchObject({
        phase: 'selecting',
        busy: false,
        activeView: 1,
        transferReady: false,
      });
      expect(action.status().destination).toBeUndefined();
      expect(action.status().destinations?.map((stop) => stop.id)).toEqual([
        'sky-gate',
        'corona',
        'nadir',
      ]);
      expect(action.status().destinations?.map((stop) => stop.altitudeM)).toEqual([
        12000, 10500, 11500,
      ]);
      expect(action.trigger(false)).toBe(false);
      expect(action.chooseDestination?.('selene')).toBe(false);
      expect(action.choose?.('roll', 1)).toBe(true);
      expect(action.status().destination).toBe('sky-gate');
      expect(action.choose?.('roll', 1)).toBe(true);
      expect(action.trigger(false)).toBe(true);
      expect(action.choose?.('roll', 1)).toBe(false);
      expect(action.trigger(true)).toBe(false);
      frame(18);
      expect(action.status()).toMatchObject({
        destination: 'corona',
        busy: true,
        transferReady: false,
      });
      action.releaseView();
      expect(ship.visible).toBe(true);
      expect(action.sound.sheltered).toBe(false);
      expect(hull.parent).toBe(ship);
      expect(action.pilot).toBeUndefined();
      action.trigger(true);
      expect(action.status().destination).toBeUndefined();
      expect(action.trigger(true)).toBe(true);
      action.pilot?.control(axes(-1));
      action.trigger(true);
      action.selectView?.(2);
      frame(40);
      expect(action.status().activeView).toBe(2);
      expect(action.sound.sheltered).toBe(true);
      frame(4.7);
      expect(action.status()).toMatchObject({
        destination: 'nadir',
        activeView: 2,
        transferReady: false,
      });
      frame(0.3);
      frame(3);
      expect(action.status()).toMatchObject({ destination: 'nadir', transferReady: true });
      expect(action.pilot?.position.y).toBe(11500);
      action.reset();
      expect(action.status()).toMatchObject({
        following: false,
        transferReady: false,
      });
      expect(hull.parent).toBe(ship);
    } finally {
      vi.unstubAllGlobals();
      bag.dispose();
    }
  });
  it.each(['sky-gate', 'corona', 'nadir'] as const)(
    'releases %s only after sealing and keeps both doors closed until room handover',
    (origin) => {
      const ride = new ElevatorRide(origin);
      const lower = parkAltitudeM[origin];
      ride.board(start.clone().setY(9200));
      expect(ride.selected).toBe(true);
      expect(ride.stop.id).toBe('selene');
      expect(ride.choose('corona')).toBe(false);
      expect(ride.distanceM).toBe(380000 - lower);
      expect(ride.doors).toBe(1);
      expect(ride.depart()).toBe(true);
      ride.advance(0.63, start);
      expect(ride.doors).toBeCloseTo(0.5);
      expect(ride.altitude).toBe(lower);
      ride.advance(0.72, start);
      expect(ride.doors).toBe(0);
      expect(ride.speed).toBe(0);
      ride.advance(21.25, start);
      expect(ride.altitude).toBeCloseTo((380000 + lower) / 2);
      expect(ride.velocity.y).toBeCloseTo(((380000 - lower) * 1.875) / (42 * 60), 3);
      expect(ride.moving).toBe(true);
      ride.advance(21.3, start);
      expect(ride.doors).toBe(0);
      expect(ride.speed).toBe(0);
      expect(ride.altitude).toBe(380000);
      expect(ride.transferReady).toBe(false);
      ride.advance(0.6, start);
      expect(ride.doors).toBe(0);
      ride.advance(0.5, start);
      expect(ride.distanceM).toBe(0);
      expect(ride.doors).toBe(0);
      expect(ride.transferReady).toBe(true);
    },
  );

  it.each(['sky-gate', 'corona', 'nadir'] as const)(
    'locks on the selected %s altitude before departure',
    (id) => {
      const ride = board(397500);
      ride.choose('corona');
      ride.choose('sky-gate');
      ride.choose(id);
      const target = parkAltitudeM[id];
      expect(ride.distanceM).toBe(397500 - target);
      expect(ride.depart()).toBe(true);
      ride.advance(0.63, start);
      expect(ride.doors).toBeCloseTo(0.5);
      expect(ride.speed).toBe(0);
      ride.advance(43, start);
      expect(ride.transferReady).toBe(false);
      expect(ride.altitude).toBe(target);
      expect(ride.distanceM).toBe(0);
      expect(ride.doors).toBe(0);
      ride.advance(20, start);
      expect(ride.transferReady).toBe(true);
      expect(ride.doors).toBe(0);
      expect(ride.velocity.length()).toBe(0);
    },
  );
  it('waits at the upper station until departure and cycles once per press', () => {
    const ride = board();
    ride.advance(72, start);
    expect(ride.tripTime).toBe(0);
    expect(ride.doors).toBe(1);
    expect(ride.stop.id).toBe('sky-gate');
    expect(ride.openStops()).toBe(true);
    ride.control(axes(-1));
    ride.control(axes(-1));
    expect(ride.stop.id).toBe('nadir');
    ride.control(axes(0));
    ride.control(axes(-0.78));
    ride.control(axes(-0.39));
    ride.control(axes(-0.89));
    expect(ride.stop.id).toBe('corona');
    expect(elevatorPrompt(ride).label.en).toContain('Suncrown');
    expect(ride.depart()).toBe(true);
    ride.control(axes(1));
    expect(ride.select(-1)).toBe(false);
    expect(ride.depart()).toBe(false);
    expect(ride.stop.id).toBe('corona');
  });

  it('seals before moving, settles at zero speed and waits for the transfer', () => {
    const ride = board();
    ride.choose('sky-gate');
    ride.depart();
    ride.advance(1.4, start);
    expect(ride.doors).toBe(0);
    expect(ride.travel).toBe(0);
    ride.advance(21.2, start);
    expect(ride.moving).toBe(true);
    expect(ride.progress).toBeCloseTo(0.5, 9);
    expect(ride.altitude).toBeCloseTo(196000);
    expect(ride.speed).toBeCloseTo(273.8095, 3);
    const before = ride.altitude;
    ride.advance(0.001, start);
    expect((before - ride.altitude) / 0.06).toBeCloseTo(ride.speed, 4);
    ride.advance(21.1, start);
    expect(ride.arrived).toBe(true);
    expect(ride.transferReady).toBe(false);
    expect(ride.speed).toBe(0);
    expect(ride.doors).toBe(0);
    ride.advance(1.3, start);
    expect(ride.transferReady).toBe(true);
    expect(ride.doors).toBe(0);
    const target = new Vector3(-150, 450000, 280);
    ride.advance(15, target);
    expect(ride.position.toArray()).toEqual([-150, 12000, 280]);
    expect(ride.tripTime).toBe(45);
    expect(ride.velocity.length()).toBe(0);
    expect(elevatorPrompt(ride).distanceM).toBe(0);
    ride.board(target);
    expect(ride.transferReady).toBe(false);
    expect(ride.departed).toBe(false);
    expect(ride.position).toEqual(target);
  });

  it.each([
    [24, 250000],
    [60, 380000],
    [120, 650000],
  ])('descends monotonically at %i Hz from %i metres', (fps, height) => {
    const ride = board(height);
    ride.choose('sky-gate');
    ride.depart();
    let maxClimb = 0,
      doorMotion = 0;
    for (let i = 0; i < 45 * fps; i++) {
      const prev = ride.altitude;
      ride.advance(1 / fps, start);
      maxClimb = Math.max(maxClimb, ride.altitude - prev);
      doorMotion = Math.max(doorMotion, ride.speed * ride.doors);
    }
    expect(maxClimb).toBeLessThan(1e-6);
    expect(doorMotion).toBe(0);
    expect(ride.transferReady).toBe(true);
    expect(ride.altitude).toBe(12000);
    expect(ride.travel).toBe(height - 12000);
  });

  it.each([true, false])('flies back through the window before docking (up=%s)', (up) => {
    const ride = new ElevatorRide(up ? 'corona' : undefined);
    ride.board(start.clone());
    if (!up) ride.choose('nadir');
    const camera = new PerspectiveCamera(55, 1440 / 700);
    const world = new Group();
    const eye = new Vector3(0, 1.56, 0.02);
    const view = elevatorView();
    const frame = (t: number) => {
      const dt = t - ride.tripTime;
      ride.advance(dt, start);
      return view.frame(camera, world, eye, ride, dt);
    };
    view.board();
    expect(view.select(exteriorId)).toBe(false);
    expect(ride.depart()).toBe(true);
    frame(2.5);
    expect(view.toggleLabel?.en).toBe('Exterior');
    expect(view.toggle()).toBe(true);
    expect(view.id).toBe(exteriorId);
    expect(frame(3)).toBe(true);
    expect(camera.position.length()).toBeGreaterThan(8);
    expect(view.toggle()).toBe(true);
    expect(view.third).toBe(false);
    expect(view.select(exteriorId)).toBe(true);
    view.orbit(-642, 160);
    view.zoom(220);
    frame(approachStart);
    expect(view.locked).toBe(true);
    expect(view.views).toHaveLength(0);
    expect(view.toggle()).toBe(false);
    expect(view.select(3)).toBe(false);
    frame(windowArrival - 0.001);
    const before = camera.position.clone();
    const attitude = camera.quaternion.clone();
    const lens = camera.fov;
    expect(frame(windowArrival)).toBe(false);
    expect(view.id).toBe(1);
    expect(view.third).toBe(false);
    expect(view.outside).toBe(false);
    expect(before.distanceTo(camera.position)).toBeLessThan(0.001);
    expect(attitude.angleTo(camera.quaternion)).toBeLessThan(0.001);
    expect(camera.fov).toBeCloseTo(lens, 4);
    expect(view.select(exteriorId)).toBe(false);
    frame(45);
    expect(view.outside).toBe(false);
    view.board();
    expect(view.third).toBe(true);
    expect(view.id).toBe(1);
  });

  it('keeps local camera poses stable while paused, with a single cut per shot', () => {
    const ride = board();
    const camera = new PerspectiveCamera(55, 1440 / 700);
    const world = new Group();
    const eye = new Vector3(0, 1.56, 0.02);
    const view = elevatorView();
    const frame = () => view.frame(camera, world, eye, ride);
    for (const id of [1, 2, 3, 4]) {
      expect(view.select(id)).toBe(true);
      expect(frame()).toBe(true);
      expect(frame()).toBe(false);
      const rotation = camera.quaternion.clone();
      view.orbit(41, 23);
      view.zoom(-145);
      ride.advance(0, start);
      expect(frame()).toBe(false);
      expect(camera.quaternion.equals(rotation)).toBe(false);
      expect(camera.projectionMatrix.elements.every(Number.isFinite)).toBe(true);
    }
    expect(view.select(5)).toBe(false);
    expect(view.id).toBe(4);
    expect(ride.elapsed).toBe(0);
  });

  it('retains extreme pitch and zoom behind closed shutters on a long frame', () => {
    const ride = board();
    const camera = new PerspectiveCamera(55, 0.6);
    const world = new Group(),
      eye = new Vector3(0, 1.56, cabinShots[3].z);
    const view = elevatorView();
    view.select(2);
    view.zoom(-9999);
    view.orbit(455, 9999);
    view.frame(camera, world, eye, ride);
    expect(camera.getWorldDirection(new Vector3()).y).toBeCloseTo(-1);
    expect(camera.position.y).toBe(1.56);
    expect(camera.position.z).toBe(cabinShots[1].z);
    ride.choose('sky-gate');
    ride.depart();
    ride.advance(40, start);
    view.orbit(0, -9999);
    view.frame(camera, world, eye, ride);
    expect(camera.getWorldDirection(new Vector3()).y).toBeCloseTo(1);
    const eyeBefore = camera.matrixWorld.clone();
    const fovBefore = camera.fov;
    ride.advance(5, start);
    view.frame(camera, world, eye, ride);
    expect(camera.matrixWorld.equals(eyeBefore)).toBe(true);
    expect(camera.fov).toBe(fovBefore);
    expect(ride.blackout).toBe(1);
    expect(view.select(2)).toBe(false);
    expect(view.id).toBe(2);
  });
});
