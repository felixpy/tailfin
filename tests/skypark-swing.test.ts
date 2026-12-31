import { DisposableBag } from '@engine/core/disposable';
import {
  Group,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Raycaster,
  SkinnedMesh,
  Vector3,
  type Object3D,
} from 'three/webgpu';
import { describe, it, expect, onTestFinished, vi } from 'vitest';
import { bindFlightInputListeners } from '@/simulation/flight-input';
import { sampleIsaAtmosphere } from '@/simulation/flight-atmosphere';
import { completedActivity } from '@/gameplay/achievements';
import { layout as gate } from '@/plugins/builtin/skypark/sky-gate-layout';
import { layout as corona } from '@/plugins/builtin/skypark/corona-layout';
import { layout as nadir } from '@/plugins/builtin/skypark/nadir-layout';
import { createJumper } from '@/plugins/builtin/skypark/poses';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import { createSwing } from '@/plugins/builtin/skypark/swing';
import {
  createSwingMotion,
  attachment,
  bankAngle,
  bankX,
  pivotY,
  plunge,
  radius,
  type SwingMotion,
} from '@/plugins/builtin/skypark/swing-motion';
import { barY, barRadius, gripWidth } from '@/plugins/builtin/skypark/swing-pod';
import type { Model } from '@/plugins/sdk';
import { loadTestModel } from './glb';

function until(ride: SwingMotion, done: () => boolean, trim = 0) {
  for (let n = 0; n < 60 * 70 && !done(); n++) ride.step(1 / 60, trim);
  expect(done()).toBe(true);
}
function launch() {
  const r = createSwingMotion();
  expect(r.parked()).toBe(true);
  expect(r.trigger()).toBe(true);
  until(r, () => r.state.phase === 'swing');
  return r;
}
describe('Giant Canyon Swing', () => {
  it('keeps the 460 m line taut and reverses smoothly without a stop or a haul', () => {
    const ride = launch();
    const { state } = ride;
    expect(ride.load).toBeLessThan(0.08);
    ride.step(1);
    expect(ride.drop).toBeGreaterThan(4.8);
    expect(ride.drop).toBeLessThan(5.3);
    expect(ride.x + bankX).toBeLessThan(0.44);
    let lengthError = 0,
      minLoad = Infinity,
      maxLoad = 0,
      peakX = 0;
    const bottoms: { speed: number; lag: number; time: number; work: number }[] = [];
    const crests: { time: number; distance: number; x: number; drop: number }[] = [];
    for (let i = 0; i < 60 * 80 && state.pass < 3; i++) {
      const angle = state.angle;
      const pass = state.pass;
      ride.step(1 / 60);
      const length = Math.hypot(ride.x, pivotY + ride.drop - attachment);
      lengthError = Math.max(lengthError, Math.abs(length - radius));
      minLoad = Math.min(minLoad, ride.load);
      maxLoad = Math.max(maxLoad, ride.load);
      if (ride.speed === state.peak) peakX = ride.x;
      if (angle * state.angle < 0) {
        bottoms.push({
          speed: ride.speed,
          lag: -ride.lean * Math.sign(state.omega),
          time: state.freeTime,
          work: state.driveWork,
        });
      }
      if (state.pass === pass) continue;
      expect(Math.abs(state.thrust)).toBeLessThan(5e-5);
      expect(Math.abs(state.driveWork - state.brakeWork)).toBeLessThan(0.001);
      expect(ride.lean * Math.sign(ride.x)).toBeGreaterThan(1.12);
      crests.push({ time: state.freeTime, distance: state.distance, x: ride.x, drop: ride.drop });
      expect(ride.speed).toBeLessThan(0.17);
      expect(ride.x * (pass % 2 === 0 ? 1 : -1)).toBeGreaterThan(445);
      const atTurn = ride.drop;
      ride.step(0.25);
      expect(ride.speed).toBeGreaterThan(2.35);
      expect(ride.drop - atTurn).toBeGreaterThan(0.28);
      expect(Math.sign(state.omega)).toBe(pass % 2 ? 1 : -1);
    }
    expect(lengthError).toBeLessThan(1e-9);
    expect(state.maxDrop).toBeCloseTo(plunge, 8);
    expect(plunge).toBeGreaterThan(420);
    expect(minLoad).toBeGreaterThan(0.06);
    expect(maxLoad).toBeGreaterThan(3.7);
    expect(maxLoad).toBeLessThan(4);
    expect(state.peak * 3.6).toBeGreaterThan(400);
    expect(state.peak * 3.6).toBeLessThan(420);
    expect(Math.abs(peakX)).toBeLessThan(radius * 0.03);
    expect(bottoms).toHaveLength(3);
    expect(bottoms[0]!.time).toBeCloseTo(10, 1);
    expect(bottoms[0]!.work).toBeCloseTo(5.65 * plunge, 2);
    expect(state.peak - bottoms[0]!.speed).toBeLessThan(0.03);
    expect(bottoms[1]!.speed).toBeLessThan(bottoms[0]!.speed);
    expect(bottoms[2]!.speed).toBeLessThan(bottoms[1]!.speed);
    for (const { lag } of bottoms) {
      expect(lag).toBeGreaterThan(0.38);
      expect(lag).toBeLessThan(0.45);
    }
    expect(crests).toHaveLength(3);
    const first = crests[0]!;
    expect(first.time).toBeCloseTo(20.79, 1);
    expect(first.x + bankX).toBeGreaterThan(900);
    expect(first.distance).toBeGreaterThan(1350);
    expect(first.drop).toBeGreaterThan(10);
    expect(crests[1]!.drop).toBeGreaterThan(first.drop);
    expect(crests[2]!.drop).toBeGreaterThan(crests[1]!.drop);
    expect(state.phase).toBe('swing');
  });

  it('balances tangential fan work against braking, gravity, hinge and air losses', () => {
    const ride = launch();
    const energy = () => 0.5 * ride.speed ** 2 - 9.80665 * ride.drop;
    const { state } = ride;
    let work = state.driveWork,
      air = state.airLoss,
      hinge = state.hingeLoss,
      compensation = state.compensationWork,
      accounting = 0,
      error = 0,
      peakThrust = 0,
      peakJerk = 0;
    const hz = 180;
    for (let k = 0; k < hz * 78; k++) {
      const { angle, thrust, boost } = state;
      const previousDrop = ride.drop;
      ride.step(1 / hz, Math.sin(k / 510));
      const ds = radius * (state.angle - angle);
      const altitude = 12_000 + attachment - (previousDrop + ride.drop) * 0.5;
      const density = 1.225 * sampleIsaAtmosphere(altitude).sigma;
      const dragArea = 0.715 - 0.136 * state.trim;
      work += 0.5 * (boost + state.boost) * ds;
      air += (0.5 * density * dragArea * (ds * hz) ** 2 * Math.abs(ds)) / 210;
      hinge += 0.0007 * hz * ds ** 2;
      compensation += ds * state.compensation;
      peakThrust = Math.max(peakThrust, Math.abs(state.thrust));
      peakJerk = Math.max(peakJerk, Math.abs(state.thrust - thrust) * hz);
      accounting = Math.max(
        accounting,
        Math.abs(work - state.driveWork + state.brakeWork),
        Math.abs(air - state.airLoss),
        Math.abs(hinge - state.hingeLoss),
        Math.abs(compensation - state.compensationWork),
      );
      error = Math.max(error, Math.abs(energy() + air + hinge - work - compensation));
    }
    expect(peakThrust).toBeLessThan(11);
    expect(peakJerk).toBeLessThan(20);
    expect(accounting).toBeLessThan(0.001);
    expect(error).toBeLessThan(0.002);
    expect(air).toBeGreaterThan(16_000);
    expect(compensation / air).toBeCloseTo(0.972, 5);
    expect(air + hinge - compensation).toBeLessThan(0.3 * 9.80665 * plunge);
  });

  it.each([0, 1000, 10500, 11500, 12000, 14000])(
    'limits the total fan force at %s m without launching over the pivot',
    (altitude) => {
      const ride = createSwingMotion((_x, y) => altitude + y);
      ride.trigger();
      const s = ride.state;
      let peakForce = 0,
        maxAngle = 0,
        minLoad = 1;
      for (let i = 0; i < 180 * 50 && s.pass < 2; i++) {
        ride.step(1 / 180, -1);
        peakForce = Math.max(peakForce, 210 * Math.abs(s.thrust));
        minLoad = Math.min(minLoad, ride.load);
        maxAngle = Math.max(maxAngle, Math.abs(s.angle));
      }
      expect(s.pass).toBe(2);
      expect(s.peak * 3.6).toBeGreaterThan(altitude === 0 ? 395 : 400);
      expect(s.peak * 3.6).toBeLessThan(415);
      expect(maxAngle).toBeLessThanOrEqual(bankAngle);
      expect(minLoad).toBeGreaterThan(0);
      expect(peakForce).toBeLessThanOrEqual(6200.0001);
      expect(peakForce).toBeGreaterThan(altitude === 0 ? 6199 : 1700);
      expect(s.driveWork).toBeCloseTo(s.brakeWork, 3);
      expect(s.airLoss).toBeGreaterThan(s.compensationWork);
      expect(9.80665 * ride.drop).toBeCloseTo(s.airLoss + s.hingeLoss - s.compensationWork, 2);
    },
  );

  it('changes drag with posture and stays below the combined gravity and fan work limit', () => {
    const speeds = [-1, 0, 1].map((trim) => {
      const ride = launch();
      until(ride, () => ride.state.pass === 1, trim);
      expect(ride.drop).toBeGreaterThan(10);
      expect(ride.state.peak ** 2 / 2).toBeLessThan(9.80665 * plunge + ride.state.driveWork);
      expect(ride.state.driveWork).toBeCloseTo(ride.state.brakeWork, 3);
      return ride.state.peak;
    });
    expect(speeds[0]!).toBeLessThan(speeds[1]! - 0.14);
    expect(speeds[2]!).toBeGreaterThan(speeds[1]! + 0.14);
    expect(speeds[2]! * 3.6).toBeLessThan(420);
  });

  it('secures the grip before withdrawal and keeps the grip engaged throughout the free swing', () => {
    const r = createSwingMotion(),
      s = r.state;
    r.trigger();
    let unsafe = false;
    for (let n = 0; n < 60 * 54; n++) {
      r.step(1 / 60);
      if (s.lock < 1 && (s.bridge < 1 || s.latch < 1)) unsafe = true;
      if ((s.bridge > 0 || s.latch > 0) && r.drop > 1e-7) unsafe = true;
    }
    expect(unsafe).toBe(false);
    expect(s).toMatchObject({ phase: 'swing', pass: 2, lock: 1, bridge: 0, latch: 0, sit: 1 });
  });

  it.each([24, 30, 60, 144])('drops immediately on deck clearance at %i Hz', (hz) => {
    const ride = createSwingMotion();
    ride.trigger(1.117);
    let overlap = false;
    let unlocked = false;
    for (let frame = 0; frame < 3 * hz && ride.state.bridge > 0; frame++) {
      expect(ride.drop).toBe(0);
      if (ride.state.bridge < 1 && ride.state.lock !== 1) unlocked = true;
      if (ride.state.latch < 1) overlap = true;
      ride.step(1 / hz);
    }
    expect(unlocked).toBe(false);
    expect(overlap).toBe(true);
    expect(ride.state).toMatchObject({ phase: 'swing', latch: 0 });
    expect(ride.state.freeTime).toBeLessThanOrEqual(1 / hz + 1e-8);
    ride.step(1 / hz);
    expect(ride.speed).toBeGreaterThan(9.7 / hz);
    expect(ride.drop).toBeGreaterThan(4.8 / (hz * hz));
  });

  it('releases from rest, pitches into the drop and damps the sling at both reversals', () => {
    const ride = createSwingMotion();
    ride.trigger();
    ride.step(1);
    ride.step(1);
    expect(ride.state).toMatchObject({ phase: 'swing', bridge: 0, latch: 0 });
    expect(ride.lean).toBe(0);
    expect(ride.speed).toBe(0);
    expect(ride.state.thrust).toBe(0);
    let maxLean = 0,
      minLean = 0,
      maxRate = 0;
    function run(seconds: number) {
      for (let i = 0; i < 180 * seconds; i++) {
        const previous = ride.lean;
        ride.step(1 / 180);
        minLean = Math.min(minLean, ride.lean);
        maxLean = Math.max(maxLean, ride.lean);
        maxRate = Math.max(maxRate, 180 * Math.abs(ride.lean - previous));
      }
    }
    run(0.5);
    expect(Math.abs(ride.lean)).toBeLessThan(0.06);
    run(2.5);
    expect(ride.drop).toBeGreaterThan(60);
    expect(ride.lean).toBeCloseTo(-0.7, 1);
    run(1);
    expect(ride.lean).toBeLessThan(-1.2);
    run(38);
    expect(maxRate).toBeLessThan(0.95);
    expect(minLean).toBeLessThan(-1.3);
    expect(maxLean).toBeGreaterThan(1.28);
    expect(Math.max(maxLean, -minLean)).toBeLessThan(1.42);
  });

  it.each([0, 0.58, 1.23, 1.96, 2.32, 3.9, 12.32, 23.13, 32.98, 43.67])(
    'ends at +%s s at the original bank and can be boarded again immediately',
    (seconds) => {
      const r = createSwingMotion();
      r.trigger();
      for (let left = seconds; left > 0; left -= 1) r.step(Math.min(left, 1));
      const { distance, peak, maxDrop, time } = r.state;
      expect(r.trigger()).toBe(true);
      expect(r.state).toMatchObject({
        phase: distance ? 'complete' : 'ready',
        peak,
        maxDrop,
        distance,
        time: distance ? time : 0,
        bridge: 1,
        latch: 1,
        lock: 0,
        walk: 0,
        sit: 0,
        angle: -bankAngle,
        omega: 0,
        lean: 0,
        leanRate: 0,
        thrust: 0,
      });
      expect(r.x).toBeCloseTo(-bankX, 8);
      expect(r.drop).toBe(0);
      const parked = { ...r.state };
      r.step(1, -1);
      expect(r.state).toEqual(parked);
      expect(r.trigger()).toBe(true);
      expect(r.state).toMatchObject({
        phase: 'locking',
        pass: 0,
        peak: 0,
        time: 0,
        maxDrop: 0,
        distance: 0,
      });
    },
  );

  it('samples position and speed at the same instant between fixed ticks', () => {
    const ride = launch();
    until(ride, () => ride.x >= -65);
    let error = 0,
      energyGain = 0;
    for (let i = 0; i < 120; i++) {
      const x = ride.x,
        y = ride.drop,
        v = ride.speed;
      const { driveWork, brakeWork } = ride.state;
      ride.step(1 / 144);
      error = Math.max(error, Math.abs(Math.hypot(x - ride.x, y - ride.drop) * 144 - v));
      const assist = ride.state.driveWork - driveWork - (ride.state.brakeWork - brakeWork);
      energyGain = Math.max(
        energyGain,
        0.5 * (ride.speed ** 2 - v ** 2) - 9.80665 * (ride.drop - y) - assist,
      );
    }
    expect(error).toBeLessThan(0.1);
    expect(energyGain).toBeLessThan(1e-8);
  });

  it('has consistent 30 and 144 Hz motion and freezes for a pause or invalid delta', () => {
    const simulate = (hz: number) => {
      const r = createSwingMotion();
      r.trigger();
      for (let n = 0; n < 19 * hz; n++) r.step(1 / hz, n < hz * 5 ? 1 : -1);
      const before = { ...r.state };
      for (const dt of [0, -1, NaN, Infinity]) r.step(dt, 1);
      expect(r.state).toEqual(before);
      return before;
    };
    const a = simulate(30),
      b = simulate(144);
    expect(a.angle).toBeCloseTo(b.angle, 8);
    expect(a.omega).toBeCloseTo(b.omega, 8);
    expect(a.peak).toBeCloseTo(b.peak, 8);
    expect(a.lean).toBeCloseTo(b.lean, 8);
    expect(a.leanRate).toBeCloseTo(b.leanRate, 8);
    expect(a.driveWork).toBeCloseTo(b.driveWork, 8);
    expect(a.brakeWork).toBeCloseTo(b.brakeWork, 8);
    expect(a.airLoss).toBeCloseTo(b.airLoss, 8);
    expect(a.compensationWork).toBeCloseTo(b.compensationWork, 8);
  });
});

function rig(id: ShipContext['id'], layout: ShipContext['layout'], scene = new Group()) {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const byName = new Map<string, Object3D>();
  scene.traverse((o) => byName.set(o.name, o));
  const ctx: ShipContext = {
    id,
    layout,
    bag,
    model: {
      scene,
      animations: [],
      gltf: {} as Model['gltf'],
      byName,
      getNode: (name) => byName.get(name),
    },
    lighting: { sunElevation: 31, sunAzimuth: 76 },
    reduceFlashes: () => true,
    sampleElevation: () => 0,
  };
  if (byName.has('Pelvis')) createJumper(ctx);
  const ship = new Group();
  ship.position.set(-24600, 11000, 83060);
  ship.rotation.set(-0.02, 0.71, 0.042, 'YXZ');
  const action = createSwing(ctx, ship);
  const camera = new PerspectiveCamera(64, 16 / 9);
  const speed = new Vector3(40, 0, -117);
  const advance = (dt: number) => {
    const cut = action.step(dt, speed, { x: 1, z: 0 }, camera);
    camera.updateMatrixWorld();
    return cut;
  };
  const move = (rollAxis: number, pitchAxis: number, sprint = false) =>
    action.pilot!.control({
      rollAxis,
      pitchAxis,
      sprint,
      throttleAxis: 0,
      rudderAxis: 0,
      level: false,
    });
  return { ship, action, camera, speed, advance, move };
}

it.for([
  ['sky-gate', gate],
  ['corona', corona],
  ['nadir', nadir],
] as const)(
  'walks to the cabin lift on %s without taking over boarding or a live swing',
  ([id, layout]) => {
    const { ship, action, advance, camera, move } = rig(id, layout);
    expect(action.atReturnDoor).toBe(false);
    expect(action.trigger(true, 'lift')).toBe(true);
    advance(0);
    const dock = ship.getObjectByName('Swing · west dock')!;
    const lift = dock.getObjectByName('Swing · deck lift')!;
    expect(lift.getObjectByName('Cabin lift call station')).toBeDefined();
    const location = () => lift.worldToLocal(action.pilot!.position.clone());
    const walk = (x: number, z: number, frames: number) => {
      move(x, z);
      for (let frame = 0; frame < frames; frame++) advance(1 / 60);
    };
    expect(location().z).toBeCloseTo(-4.52);
    expect(action.atReturnDoor).toBe(false);
    walk(0, -1, 110);
    expect(location().z).toBeCloseTo(-2.64);
    expect(action.atReturnDoor).toBe(true);
    expect(lift.worldToLocal(camera.position.clone()).z).toBeLessThan(-2.1);
    walk(1, 0, 185);
    expect(action.atReturnDoor).toBe(false);
    walk(-1, 0, 186);
    expect(action.atReturnDoor).toBe(true);
    walk(0, 1, 55);
    expect(action.atReturnDoor).toBe(false);
    expect(action.trigger(true)).toBe(true);
    expect(action.status().phase).toBe('locking');
    expect(action.atReturnDoor).toBe(false);
    walk(0, 0, 300);
    expect(action.status().phase).toBe('swing');
    expect(action.atReturnDoor).toBe(false);
    expect(action.trigger(true)).toBe(true);
    expect(action.status().phase).toBe('complete');
    expect(action.atReturnDoor).toBe(false);
    action.orbit((Math.PI + 0.421) / 0.00366, 0);
    walk(0, 1, 206);
    expect(action.atReturnDoor).toBe(true);
    action.releaseView();
    expect(action.atReturnDoor).toBe(false);
    action.trigger(true);
    expect(dock.worldToLocal(action.pilot!.position.clone()).z).toBeCloseTo(1.76);
  },
);

it.for([
  ['sky-gate', gate],
  ['corona', corona],
  ['nadir', nadir],
] as const)(
  'boards %s, switches views, rebases and immediately returns to the walking start without a kick',
  ([id, layout]) => {
    const { ship, action, camera, speed, advance, move } = rig(id, layout);
    expect(ship.children).toHaveLength(0);
    expect(action.selectView?.(1)).toBe(false);
    expect(action.trigger(true)).toBe(true);
    expect(advance(0)).toBe(true);
    expect(advance(0)).toBe(false);
    expect(action.status()).toMatchObject({
      phase: 'ready',
      activeView: 2,
      perspective: 'third',
      busy: false,
    });
    expect(action.pilot?.locomotion).toBe('walk');
    const west = ship.getObjectByName('Swing · west dock')!;
    const p = action.pilot!;
    const mount = ship.children[0]!;
    expect(west.worldToLocal(p.position.clone()).z).toBeCloseTo(1.76);
    const was = p.position.clone();
    move(1, -1, true);
    advance(0.96);
    expect(was.distanceTo(p.position)).toBeGreaterThan(1.7);
    move(0, 0);
    expect(p.button?.('perspective', true)).toBe(true);
    expect(p.button?.('perspective', false)).toBe(true);
    expect(advance(0)).toBe(true);
    expect(action.status()).toMatchObject({ activeView: 3, perspective: 'third' });
    p.button?.('perspective', true);
    p.button?.('perspective', false);
    expect(advance(0)).toBe(true);
    expect(action.status()).toMatchObject({ activeView: 1, perspective: 'first' });
    p.button?.('perspective', true);
    p.button?.('perspective', false);
    expect(advance(0)).toBe(true);
    expect(action.status().activeView).toBe(2);
    expect(action.trigger(true)).toBe(true);
    expect(action.status()).toMatchObject({ phase: 'locking', busy: false });
    for (let i = 0; i < 7; i++) advance(1);
    expect(action.status().phase).toBe('swing');
    expect(action.status().prompt?.dropM).toBeGreaterThan(25);
    const before = p.position.clone();
    action.orbit(114, -65);
    action.zoom(-51);
    advance(0);
    expect(p.position.distanceTo(before)).toBeLessThan(1e-6);
    expect(camera.position.distanceTo(before)).toBeGreaterThan(2.1);
    const shift = new Vector3(50000, 0, -25000);
    ship.position.add(shift);
    action.rebase((x, z) => ({ x: x + shift.x, z: z + shift.z }));
    advance(0);
    expect(p.position.distanceTo(before.add(shift))).toBeLessThan(1e-5);
    expect(p.velocity).toEqual(speed);
    const last = action.status().prompt!;
    expect(action.trigger(true)).toBe(true);
    expect(action.status()).toMatchObject({
      phase: 'complete',
      busy: false,
      following: true,
      activeView: 2,
      swingSpeedMps: last.speedMps,
      prompt: { maxSpeedMps: last.speedMps, distanceM: last.distanceM },
    });
    expect(action.status().prompt!.dropM).toBeCloseTo(last.dropM!, 8);
    expect(p.position.distanceTo(was.add(shift))).toBeLessThan(1e-6);
    expect(p.velocity).toEqual(speed);
    expect(advance(1 / 60)).toBe(true);
    expect(advance(1 / 60)).toBe(false);
    expect(p.velocity.distanceTo(speed)).toBeLessThan(1e-6);
    expect(action.selectView?.(1)).toBe(true);
    expect(action.selectView?.(4)).toBe(false);
    expect(west.worldToLocal(p.position.clone()).z).toBeCloseTo(1.76);
    const landed = p.position.clone();
    move(-1, 0);
    advance(1);
    expect(landed.distanceTo(p.position)).toBeGreaterThan(0.65);
    expect(action.status().swingSpeedMps).toBe(last.speedMps);
    expect(action.trigger(true)).toBe(true);
    expect(action.status().phase).toBe('locking');
    expect(action.status().swingSpeedMps).toBeUndefined();
    advance(1);
    expect(action.trigger(true)).toBe(true);
    expect(action.status()).toMatchObject({ phase: 'ready', busy: false });
    expect(p.position.distanceTo(landed)).toBeLessThan(1e-6);
    action.releaseView();
    expect(action.following).toBe(false);
    expect(action.pilot).toBeUndefined();
    expect(mount.visible).toBe(false);
    expect(advance(0)).toBe(true);
    expect(advance(0)).toBe(false);
    action.trigger(true);
    expect(ship.children).toHaveLength(1);
    expect(action.status()).toMatchObject({ activeView: 2, phase: 'ready', elapsedSeconds: 0 });
    expect(action.status().swingSpeedMps).toBeUndefined();
    action.reset();
    expect(mount.visible).toBe(false);
  },
);

it('cycles perspectives in menu order and lets the full arc zoom onto the rider', () => {
  const { action, ship, advance, camera } = rig('sky-gate', gate);
  action.trigger(true);
  const { views } = action.status();
  expect(views?.map((v) => v.id)).toEqual([1, 2, 3]);
  for (const expected of [3, 1, 2]) {
    expect(action.pilot!.button?.('perspective', true)).toBe(true);
    expect(action.pilot!.button?.('perspective', false)).toBe(true);
    expect(action.status().activeView).toBe(expected);
    expect(advance(0)).toBe(true);
  }
  expect(action.selectView?.(3)).toBe(true);
  const canyon = ship.getObjectByName('Swing · canyon')!;
  advance(0);
  expect(camera.position.distanceTo(action.pilot!.position)).toBeCloseTo(21, 0);
  action.zoom(1000);
  for (const aspect of [9 / 16, 16 / 9, 1440 / 700]) {
    camera.aspect = aspect;
    advance(0);
    for (const [x, y] of [
      [-bankX, 0],
      [bankX, 0],
      [0, pivotY],
      [0, -plunge],
    ] as const) {
      const p = canyon.localToWorld(new Vector3(x, y, 0)).project(camera);
      expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeLessThan(0.87);
      expect(Math.abs(p.z)).toBeLessThan(1);
    }
  }
  action.trigger(true);
  action.zoom(-2000);
  const rider = ship.getObjectByName('Swing · rider')!;
  for (let i = 0; i < 24; i++) {
    advance(1);
    const head = rider.localToWorld(new Vector3(0, 1.43, 0)).project(camera);
    const boot = rider.localToWorld(new Vector3(0, 0.16, -0.56)).project(camera);
    expect(head.distanceTo(boot)).toBeGreaterThan(0.24);
    expect(
      Math.max(Math.abs(head.x), Math.abs(head.y), Math.abs(boot.x), Math.abs(boot.y)),
    ).toBeLessThan(0.87);
  }
});

it('honours release edges on F during boarding, in flight and back at the platform', () => {
  const { action, advance, camera } = rig('corona', corona);
  const record = () =>
    completedActivity('corona', { ...action.status(), activeExperience: 'swing' });
  action.trigger(true);
  advance(0);
  const home = camera.position.clone();
  class Target extends EventTarget {
    tagName = 'BODY';
    closest() {
      return null;
    }
  }
  const events = new Target();
  vi.stubGlobal('window', events);
  vi.stubGlobal('HTMLElement', Target);
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  const unused = () => undefined;
  const input = bindFlightInputListeners({
    domElement: new EventTarget() as HTMLElement,
    isPaused: () => false,
    isDisposed: () => false,
    getLocomotion: () => action.pilot?.locomotion,
    getCameraMode: () => 'action',
    onSelectCameraMode: unused,
    onCycleFlaps: unused,
    onToggleAutopilot: unused,
    onPointerDrag: unused,
    onWheelZoom: unused,
    onAircraftAction: () => action.trigger(false),
  });
  onTestFinished(() => input.dispose());
  function press() {
    const key = (type: string, repeat = false) =>
      events.dispatchEvent(Object.assign(new Event(type), { code: 'KeyF', repeat }));
    key('keydown');
    for (let n = 0; n < 7; n++) key('keydown', true);
    key('keyup');
  }
  press();
  expect(action.status()).toMatchObject({ phase: 'locking', busy: false });
  advance(1);
  press();
  expect(action.status()).toMatchObject({ phase: 'ready', busy: false });
  expect(action.status().swingSpeedMps).toBeUndefined();
  expect(record()).toBeUndefined();
  expect(advance(0)).toBe(true);
  expect(camera.position.distanceTo(home)).toBeLessThan(1e-6);
  press();
  for (let n = 0; n < 15; n++) advance(1);
  expect(action.status().phase).toBe('swing');
  press();
  expect(action.status().phase).toBe('complete');
  expect(action.status().swingSpeedMps).toBeGreaterThan(90);
  expect(record()).toEqual({ kind: 'swingSpeedMps', value: action.status().swingSpeedMps });
  expect(advance(0)).toBe(true);
  expect(camera.position.distanceTo(home)).toBeLessThan(1e-6);
  press();
  expect(action.status().phase).toBe('locking');
  expect(action.status().swingSpeedMps).toBeUndefined();
  expect(record()).toBeUndefined();
});

it('keeps both cable ends attached and avoids spinning the trapeze or camera at either crest', () => {
  const { action, ship, advance, camera } = rig('sky-gate', gate);
  action.trigger(true);
  action.selectView?.(2);
  action.trigger(true);
  const line = ship.getObjectByName('Swing · main line')!;
  const sling = ship.getObjectByName('Swing · flying trapeze')!;
  const frame = ship.getObjectByName('Swing · canyon')!;
  const pin = frame.localToWorld(new Vector3(0, pivotY, 0));
  const last = camera.quaternion.clone();
  const point = new Vector3(),
    hook = new Vector3();
  let gap = 0,
    turn = 0,
    yawError = 0;
  for (let k = 0; k < 55 * 30; k++) {
    advance(1 / 30);
    const { phase, elapsedSeconds } = action.status();
    if (phase !== 'swing') continue;
    gap = Math.max(
      gap,
      line.localToWorld(point.set(0, radius, 0)).distanceTo(pin),
      sling.localToWorld(point.set(0, attachment, 0)).distanceTo(line.getWorldPosition(hook)),
    );
    yawError = Math.max(yawError, Math.abs(sling.rotation.y + Math.PI / 2));
    if (Math.abs(elapsedSeconds - 23.13) < 2 || Math.abs(elapsedSeconds - 43.67) < 2)
      turn = Math.max(turn, camera.quaternion.angleTo(last));
    last.copy(camera.quaternion);
  }
  expect(gap).toBeLessThan(1e-6);
  expect(yawError).toBeLessThan(1e-9);
  expect(turn).toBeLessThan(0.025);
});

it('keeps the camera continuous while orbiting across the rear of the suspended trapeze', () => {
  const { action, camera, advance } = rig('nadir', nadir);
  action.trigger(true);
  action.trigger(true);
  action.selectView?.(2);
  advance(1);
  advance(1);
  let last: Vector3 | undefined;
  let jump = 0;
  for (let i = 0; i < 210; i++) {
    action.orbit(4, 0);
    advance(0);
    if (last) jump = Math.max(jump, camera.position.distanceTo(last));
    last = camera.position.clone();
  }
  expect(jump).toBeLessThan(0.1);
});

it('keeps the single arm and landing clear of the passenger at release and the closest free crest', () => {
  const { action, camera, ship, advance, move } = rig('nadir', nadir);
  action.trigger(true);
  action.selectView?.(2);
  action.trigger(true);
  move(0, 1);
  const beam = ship.getObjectByName('Swing · cantilever')!;
  const west = ship.getObjectByName('Swing · west dock')!;
  expect(ship.getObjectByName('Swing · east dock')).toBeUndefined();
  const sling = ship.getObjectByName('Swing · flying trapeze')!;
  const ray = new Raycaster();
  const blocked: number[] = [];
  const leaves = ship.getObjectsByProperty('name', 'Swing boarding leaf');
  let clearance = Infinity;
  const samples = [
    new Vector3(0, 1.46, 0),
    new Vector3(0, 0.82, -0.024),
    new Vector3(0, 0.14, -0.04),
    new Vector3(gripWidth, barY, 0),
  ];
  for (let i = 0; i < 350; i++) {
    advance(0.1);
    const { prompt, elapsedSeconds } = action.status();
    for (const leaf of leaves) {
      if (leaf.position.z > 0.006)
        clearance = Math.min(clearance, -0.094 - leaf.position.y - 0.006);
    }
    if (!prompt?.dropM || prompt.dropM > 18) continue;
    ship.updateMatrixWorld(true);
    for (const anchor of samples) {
      const axis = sling.localToWorld(anchor.clone()).sub(camera.position);
      ray.far = axis.length() - 0.07;
      ray.set(camera.position, axis.normalize());
      if (ray.intersectObjects([beam, west], true).length) blocked.push(elapsedSeconds);
    }
  }
  expect(action.status().phase).toBe('swing');
  expect(blocked).toEqual([]);
  expect(leaves).toHaveLength(1);
  expect(clearance).toBeGreaterThan(0.05);
});

async function walkingPassenger() {
  const { ship, action, advance, move } = rig('sky-gate', gate, await loadTestModel('sky-gate'));
  action.trigger(true);
  action.selectView?.(2);
  const rider = ship.getObjectByName('Swing passenger')!;
  const deck = ship.getObjectByName('Swing · west dock')!;
  const joint = (name: string) => rider.getObjectByName(name)!;
  const skin = (name: string): SkinnedMesh => {
    const node = joint(name);
    const skinned = (object: Object3D): object is SkinnedMesh => object instanceof SkinnedMesh;
    if (!skinned(node)) throw new Error(name);
    return node;
  };
  const shoes = skin('Boots'),
    suit = skin('Suit');
  const local = new Matrix4();
  function tick(dt = 1 / 120) {
    advance(dt);
    ship.updateMatrixWorld(true);
    shoes.skeleton.update();
    suit.skeleton.update();
    local.copy(deck.matrixWorld).invert().multiply(shoes.matrixWorld);
  }
  tick(0);
  const at = (name: string) => deck.worldToLocal(joint(name).getWorldPosition(new Vector3()));
  const vertex = (id: number) => shoes.getVertexPosition(id, new Vector3()).applyMatrix4(local);
  const width = (name: string) => at(name + 'R').x - at(name + 'L').x;
  const profile = [3019, 3057, 3034, 3063, 3053, 3102, 3097];
  function sample(side = 'R') {
    const sole = profile.map((id) => vertex(id + (side === 'R' ? 0 : 3105)));
    const contact = sole.reduce((i, p, j) => (p.y < sole[i]!.y ? j : i), 0);
    const knee = at('Knee' + side);
    return {
      sole,
      contact,
      floor: sole[contact]!.y,
      hip: at('Pelvis').y,
      flexion:
        (knee
          .clone()
          .sub(at('Hip' + side))
          .angleTo(at('Ankle' + side).sub(knee)) *
          180) /
        Math.PI,
      heelWidth: vertex(3019).x - vertex(6124).x,
      kneeWidth: width('Knee'),
    };
  }
  function insideGap(mesh: SkinnedMesh, pattern: RegExp) {
    mesh.skeleton.update();
    const root = joint('Root').matrixWorld.clone().invert().multiply(mesh.matrixWorld);
    const p = new Vector3(),
      skinIndex = mesh.geometry.getAttribute('skinIndex');
    let left = -Infinity,
      right = Infinity;
    for (let k = 0; k < skinIndex.count; k++) {
      const name = mesh.skeleton.bones[skinIndex.getX(k)]!.name;
      if (!pattern.test(name)) continue;
      mesh.getVertexPosition(k, p).applyMatrix4(root);
      if (name.endsWith('R')) right = Math.min(right, p.x);
      else left = Math.max(left, p.x);
    }
    return right - left;
  }
  return { ship, action, move, tick, at, joint, sample, width, insideGap, shoes, suit, skin };
}

it('keeps the standing knees softly flexed on the hip to ankle line with room for the suit', async () => {
  const { joint, sample, insideGap, shoes, suit, skin } = await walkingPassenger();
  const root = joint('Root');
  for (const side of ['L', 'R']) {
    const point = (part: string) =>
      root.worldToLocal(joint(part + side).getWorldPosition(new Vector3()));
    const hip = point('Hip'),
      knee = point('Knee'),
      ankle = point('Ankle');
    const axis = hip.lerp(ankle, (knee.z - hip.z) / (ankle.z - hip.z));
    expect(Math.abs(knee.x - axis.x)).toBeLessThan(0.002);
    const { flexion } = sample(side);
    expect(flexion).toBeGreaterThan(6);
    expect(flexion).toBeLessThan(17);
  }
  expect(insideGap(suit, /^(Hip|Knee|SeatFold)/)).toBeGreaterThan(0.008);
  expect(insideGap(shoes, /^(Ankle|Knee)/)).toBeGreaterThan(0.08);
  expect(insideGap(skin('Gasket'), /^(Hip|Knee|Ankle)/)).toBeGreaterThan(0.08);
});

it.for([30, 120])(
  'keeps the boots close to the platform on a lateral nudge at %i Hz',
  async (hz) => {
    const { action, move, tick, sample } = await walkingPassenger();
    action.orbit(0.314 / 0.00366, 0);
    tick(0);
    for (const sign of [-1, 1]) {
      let peak = 0;
      move(sign, 0);
      for (let n = 0; n < hz; n++) {
        if (n === hz / 30) move(0, 0);
        tick(1 / hz);
        peak = Math.max(peak, sample('L').floor, sample('R').floor);
      }
      expect(peak).toBeLessThan(0.012);
    }
  },
);

it.for([30, 120])(
  'transfers weight on stopping and holds the loaded sole on sidesteps at %i Hz',
  async (hz) => {
    const { action, move, tick, sample } = await walkingPassenger();
    action.orbit(0.314 / 0.00366, 0);
    tick(0);
    let peakSlip = 0,
      unsupported = 0,
      lateralContacts = 0;
    for (const [right, forward] of [
      [0, -1],
      [0, 1],
      [1, 0],
      [-1, 0],
    ] as const) {
      move(right, forward);
      let last = [sample('L'), sample('R')];
      const brake = Math.round(hz * 1.05);
      for (let n = 0; n < brake + Math.round(hz * 0.72); n++) {
        if (n === brake) move(0, 0);
        tick(1 / hz);
        const feet = [sample('L'), sample('R')];
        if (!right || n >= brake)
          unsupported = Math.max(unsupported, Math.min(feet[0]!.floor, feet[1]!.floor));
        for (const [index, step] of feet.entries()) {
          const old = last[index]!;
          if (!right || step.floor > 0.00101 || old.floor > 0.00101) continue;
          lateralContacts++;
          peakSlip = Math.max(
            peakSlip,
            step.sole[step.contact]!.distanceTo(old.sole[step.contact]!),
          );
        }
        last = feet;
      }
      for (const foot of last) expect(foot.floor).toBeCloseTo(0.001, 4);
    }
    expect(unsupported).toBeLessThan(0.0011);
    expect(lateralContacts).toBeGreaterThan(hz);
    expect(peakSlip).toBeLessThan(0.004);
  },
);

it.for([0.8, -2.8])(
  'clears the opposite leg when turning from %f radians onto the plate',
  async (yaw) => {
    const { action, tick, at } = await walkingPassenger();
    action.orbit((0.314 - yaw) / 0.00366, 0);
    tick(0);
    action.trigger(true);
    let kneeGap = Infinity,
      bootGap = Infinity;
    for (let n = 0; n < 100; n++) {
      tick();
      kneeGap = Math.min(kneeGap, at('KneeL').distanceTo(at('KneeR')));
      bootGap = Math.min(bootGap, at('AnkleL').distanceTo(at('AnkleR')));
    }
    expect(kneeGap).toBeGreaterThan(0.18);
    expect(bootGap).toBeGreaterThan(0.15);
  },
);

it('rolls over the loaded boot without slipping, crossing knees or locking the leg', async () => {
  const { action, move, tick, at, sample, width, insideGap, shoes, suit } =
    await walkingPassenger();
  action.orbit(0.314 / 0.00366, 0);
  tick(0);
  expect(width('Hip')).toBeCloseTo(0.212, 3);
  expect(width('Knee')).toBeCloseTo(0.214, 2);
  expect(sample().heelWidth).toBeCloseTo(0.202, 2);
  move(0, -1, true);
  for (let n = 0; n < 180; n++) tick();
  move(0, 0);
  for (let n = 0; n < 60; n++) tick();
  move(0, 0.606);
  for (let n = 0; n < 84; n++) tick();
  let last = sample(),
    support = 0,
    slip = 0,
    innerBoot = Infinity,
    innerLeg = Infinity;
  const cycle = Array.from({ length: 147 }, (_, n) => {
    tick();
    const step = sample();
    if (step.floor <= 0.00101 && last.floor <= 0.00101) {
      support++;
      slip += step.sole[step.contact]!.distanceTo(last.sole[step.contact]!);
    }
    if (n % 6 === 0) {
      innerBoot = Math.min(innerBoot, insideGap(shoes, /^(Ankle|Knee)/));
      innerLeg = Math.min(innerLeg, insideGap(suit, /^(Hip|Knee)/));
    }
    last = step;
    const pelvis = at('HipR').z;
    return { ...step, wrist: pelvis - at('WristR').z, ankle: pelvis - at('AnkleR').z };
  });
  const wrist = cycle.map((r) => r.wrist);
  const excursion = Math.max(...wrist) - Math.min(...wrist);
  expect(excursion).toBeGreaterThan(0.21);
  expect(excursion).toBeLessThan(0.33);
  const extended = cycle[wrist.indexOf(Math.max(...wrist))]!;
  const trailing = cycle[wrist.indexOf(Math.min(...wrist))]!;
  expect(trailing.ankle - extended.ankle).toBeGreaterThan(0.45);
  const knees = cycle.map((r) => r.kneeWidth),
    heels = cycle.map((r) => r.heelWidth);
  const flex = cycle.map((r) => r.flexion),
    hip = cycle.map((r) => r.hip);
  expect(Math.min(...knees)).toBeGreaterThan(0.18);
  expect(Math.max(...knees)).toBeLessThan(0.22);
  expect(Math.min(...heels)).toBeGreaterThan(0.15);
  expect(Math.max(...heels)).toBeLessThan(0.17);
  expect(innerBoot).toBeGreaterThan(0.04);
  expect(innerLeg).toBeGreaterThan(0);
  expect(Math.min(...flex)).toBeGreaterThan(6);
  expect(Math.max(...flex)).toBeGreaterThan(60);
  expect(Math.max(...flex)).toBeLessThan(76);
  expect(Math.max(...hip) - Math.min(...hip)).toBeGreaterThan(0.03);
  expect(Math.max(...hip) - Math.min(...hip)).toBeLessThan(0.055);
  expect(support / cycle.length).toBeGreaterThan(0.6);
  expect(support / cycle.length).toBeLessThan(0.66);
  expect(slip).toBeLessThan(0.004);
  expect(Math.min(...cycle.map((r) => r.floor))).toBeGreaterThan(0.0009);
});

it('opposes the thumb before the fingers wrap a round grip without crossing the bar', async () => {
  const { ship, action, tick, skin, at } = await walkingPassenger();
  ship.position.set(0, 0, 0);
  tick(0);
  const gloves = skin('Gloves');
  const support = ship.getObjectByName('Swing · flying trapeze')!;
  const p = new Vector3(),
    local = new Matrix4();
  const indices = gloves.geometry.getAttribute('skinIndex');
  const digits = Array.from({ length: indices.count }, (_, i) =>
    gloves.skeleton.bones[indices.getX(i)]!.name.replace(/\d/, ''),
  );
  function contact() {
    gloves.skeleton.update();
    local.copy(support.matrixWorld).invert().multiply(gloves.matrixWorld);
    const gap = new Map<string, number>();
    for (const [i, digit] of digits.entries()) {
      gloves.getVertexPosition(i, p).applyMatrix4(local);
      const d = Math.hypot(p.y - barY, p.z) - (barRadius + 0.0008);
      gap.set(digit, Math.min(d, gap.get(digit) ?? Infinity));
    }
    expect(Math.min(...gap.values())).toBeGreaterThan(-0.001);
    return gap;
  }
  const aperture = () => at('Thumb2R').distanceTo(at('Index2R'));
  const idle = aperture();
  action.trigger(true);
  for (let i = 0; i < 118; i++) tick();
  let widest = 0;
  for (let n = 118; n < 155; n++) {
    tick();
    widest = Math.max(widest, aperture());
    contact();
  }
  const gap = contact();
  expect(widest).toBeGreaterThan(aperture() + 0.008);
  for (const side of ['L', 'R'])
    for (const part of ['Wrist', 'Thumb', 'Index', 'Middle', 'Ring', 'Little'])
      expect(gap.get(part + side)).toBeLessThan(0.0015);
  for (let i = 0; i < 14; i++) tick(0.1);
  action.trigger(true);
  tick(0);
  expect(aperture()).toBeCloseTo(idle, 4);
});

it('fits the reach and tuck to unequal arm lengths without losing either grip', async () => {
  const scene = await loadTestModel('sky-gate');
  for (const part of ['Elbow', 'Wrist']) {
    scene.getObjectByName(part + 'L')!.position.multiplyScalar(0.8);
    scene.getObjectByName(part + 'R')!.position.multiplyScalar(1.3);
  }
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (o instanceof SkinnedMesh) o.skeleton.calculateInverses();
  });
  const { ship, action, advance, move } = rig('sky-gate', gate, scene);
  action.trigger(true);
  const guest = ship.getObjectByName('Swing passenger')!;
  const anchors = ship.getObjectsByProperty('name', 'Swing grip');
  const web = ship.getObjectByName('Swing · flying trapeze')!;
  const point = (name: string) => guest.getObjectByName(name)!.getWorldPosition(new Vector3());
  const arm = (side: string) => point('Arm' + side).distanceTo(point('Elbow' + side));
  expect(arm('R') / arm('L')).toBeCloseTo(1.3 / 0.8, 4);
  let error = 0,
    inner = Infinity,
    outer = 0,
    gap = 0,
    contact = 0,
    wrist = 0;
  move(0, -1);
  for (let n = 0; n < 440; n++) {
    if (n === 60) action.trigger(true);
    if (n === 100) move(0, 1);
    if (n === 320) move(0, -1);
    advance(n < 160 ? 1 / 60 : 0.08);
    for (const [i, side] of ['L', 'R'].entries()) {
      const palm = point('Palm' + side),
        hand = point('Wrist' + side);
      error = Math.max(error, palm.distanceTo(anchors[i]!.getWorldPosition(new Vector3())));
      if (action.status().phase === 'swing') {
        const actual = web.worldToLocal(palm.clone());
        inner = Math.min(inner, Math.abs(actual.x));
        outer = Math.max(outer, Math.abs(actual.x));
        gap = Math.max(gap, Math.hypot(actual.y - barY, actual.z));
        contact++;
      }
      wrist = Math.max(wrist, palm.sub(hand).angleTo(hand.sub(point('Elbow' + side))));
    }
  }
  expect(contact).toBeGreaterThan(450);
  expect(inner).toBeGreaterThan(0.231);
  expect(outer).toBeLessThan(0.425);
  expect(gap).toBeLessThan(0.008);
  expect(error).toBeLessThan(0.001);
  expect(wrist).toBeLessThan(0.65);
});

it('braces both boots on the boarding plate before transferring weight and closing the gloves', async () => {
  const { ship, action, tick, joint, at } = await walkingPassenger();
  action.trigger(true);
  const webbing = ship.getObjectByName('Swing · flying trapeze')!;
  const ray = new Raycaster();
  for (let n = 0; n < 95; n++) tick();
  const left = at('AnkleL'),
    right = at('AnkleR'),
    hip = at('Pelvis');
  let drift = 0;
  for (let n = 95; n < 135; n++) {
    tick();
    drift = Math.max(drift, at('AnkleL').distanceTo(left), at('AnkleR').distanceTo(right));
  }
  expect(drift).toBeLessThan(0.001);
  expect(Math.abs(hip.z - at('Pelvis').z)).toBeLessThan(0.012);
  expect(Math.abs(hip.y - at('Pelvis').y)).toBeLessThan(0.008);
  for (let n = 135; n < 156; n++) tick();
  for (const [index, side] of ['L', 'R'].entries()) {
    const world = (part: string) => joint(part + side).getWorldPosition(new Vector3());
    const point = webbing.localToWorld(new Vector3((index * 2 - 1) * gripWidth, barY, 0));
    expect(world('Palm').distanceTo(point)).toBeLessThan(0.007);
    const finger = world('Index2'),
      gap = world('Thumb2').sub(finger);
    ray.far = gap.length();
    ray.set(finger, gap.normalize());
    expect(ray.intersectObject(webbing, true)[0]?.distance).toBeLessThan(0.021);
  }
  for (let n = 156; n < 230; n++) tick();
  expect(Math.abs(at('AnkleL').y - left.y)).toBeLessThan(0.013);
  expect(Math.abs(at('AnkleR').y - right.y)).toBeLessThan(0.013);
});

it('pulls the third-person lens out on departure, then respects zoom and view changes', () => {
  const { action, camera, advance } = rig('nadir', nadir);
  action.trigger(true);
  advance(0);
  const atRest = camera.fov;
  action.trigger(true);
  for (let i = 0; i < 34; i++) advance(0.1);
  expect(action.status().phase).toBe('swing');
  advance(0);
  const wide = camera.fov;
  expect(wide).toBeGreaterThan(atRest);
  action.zoom(900);
  advance(0);
  expect(camera.fov).toBeCloseTo(wide);
  action.zoom(-390);
  advance(0);
  const zoomed = camera.fov;
  expect(zoomed).toBeLessThan(wide);
  action.selectView?.(1);
  advance(0);
  action.selectView?.(2);
  advance(0);
  expect(camera.fov).toBeCloseTo(zoomed);
});

it('clears the helmet beneath both duct lips and withdraws the jaws before the drop', async () => {
  const { ship, action, advance } = rig('sky-gate', gate, await loadTestModel('sky-gate'));
  action.trigger(true);
  action.selectView?.(2);
  action.trigger(true);
  const line = ship.getObjectByName('Swing · main line')!;
  const shell = ship.getObjectByName('Swing passenger')!.getObjectByName('Shell')!;
  const skinned = (object: Object3D): object is SkinnedMesh => object instanceof SkinnedMesh;
  if (!skinned(shell)) throw new Error('Missing helmet shell');
  const west = ship.getObjectByName('Swing · west dock')!;
  const pins = west.getObjectsByProperty('name', 'Swing · release pin');
  expect(pins).toHaveLength(2);
  const point = new Vector3(),
    local = new Matrix4();
  let nearest = Infinity;
  for (let k = 0; k < 48; k++) {
    advance(1 / 60);
    ship.updateMatrixWorld(true);
    shell.skeleton.update();
    local.copy(line.matrixWorld).invert().multiply(shell.matrixWorld);
    for (let i = 0; i < shell.geometry.getAttribute('position').count; i++) {
      shell.getVertexPosition(i, point).applyMatrix4(local);
      const rim = Math.hypot(point.y - 0.344, Math.abs(point.z) - 0.49) - 0.246;
      nearest = Math.min(
        nearest,
        Math.hypot(Math.max(0, rim), Math.max(0, Math.abs(point.x) - 0.16)),
      );
    }
  }
  expect(nearest).toBeGreaterThan(0.1);
  for (const pin of pins) expect(Math.abs(pin.position.x)).toBeLessThan(0.101);
  advance(1);
  const leaf = west.getObjectByName('Swing boarding leaf')!;
  expect(leaf.position.z).toBeGreaterThan(0);
  expect(leaf.position.z).toBeLessThan(2.394);
  advance(0.2);
  expect(leaf.position.z).toBeCloseTo(2.394, 8);
  expect(line.position.y).toBeCloseTo(attachment, 8);
  for (const pin of pins) expect(Math.abs(pin.position.x)).toBeGreaterThan(0.125);
  advance(0.1);
  expect(line.position.y).toBeLessThan(attachment - 0.04);
});

it('keeps the parachute on, the gloves on the bar and the eye level in the visor', async () => {
  const { ship, action, camera, advance, move } = rig(
    'sky-gate',
    gate,
    await loadTestModel('sky-gate'),
  );
  action.trigger(true);
  expect(action.selectView?.(1)).toBe(true);
  action.trigger(true);
  const rider = ship.getObjectByName('Swing passenger')!;
  const helmet = rider.getObjectByName('Helmet')!;
  const sling = ship.getObjectByName('Swing · flying trapeze')!;
  for (const name of ['Harness', 'Hardware', 'Hardware_covers'])
    expect(rider.getObjectByName(name)?.visible).toBe(true);
  const boots = ship.getObjectsByProperty('name', 'Swing boot');
  const at = (n: Object3D) => n.getWorldPosition(new Vector3());
  const ray = new Raycaster();
  const contacts: number[] = [];
  const projected: number[] = [];
  let handError = 0,
    footError = 0,
    eyeError = 0,
    roll = 0,
    flex = 0;
  for (let i = 0; i < 780; i++) {
    move(0, i < 265 ? 1 : i < 535 ? 0 : -1);
    advance(0.1);
    if (action.status().phase !== 'swing') continue;
    const eye = helmet.worldToLocal(camera.position.clone());
    eyeError = Math.max(eyeError, eye.distanceTo(new Vector3(0, 0.11, 0.102)));
    roll = Math.max(roll, Math.abs(new Vector3(1, 0, 0).applyQuaternion(camera.quaternion).y));
    if (i === 122) {
      action.orbit(0, -300);
      advance(0);
    }
    for (const [index, side] of ['L', 'R'].entries()) {
      const handle = sling.localToWorld(new Vector3((index * 2 - 1) * gripWidth, barY, 0));
      const joint = (name: string) => at(rider.getObjectByName(name + side)!);
      const palm = joint('Palm'),
        wrist = joint('Wrist');
      handError = Math.max(handError, palm.distanceTo(handle));
      flex = Math.max(flex, palm.sub(wrist).angleTo(wrist.sub(joint('Elbow'))));
      if (i === 122) {
        const p = handle.clone().project(camera);
        projected.push(Math.max(Math.abs(p.x), Math.abs(p.y)));
      }
      if (i % 30 === 0) {
        const finger = joint('Index2'),
          gap = joint('Thumb2').sub(finger);
        ray.far = gap.length();
        ray.set(finger, gap.normalize());
        sling.updateWorldMatrix(true, true);
        const [hit] = ray.intersectObject(sling, true);
        contacts.push(hit?.distance ?? Infinity);
      }
      footError = Math.max(
        footError,
        at(rider.getObjectByName('Foot' + side)!).distanceTo(at(boots[index]!)),
      );
    }
    if (i === 122) action.selectView?.(1);
  }
  expect(projected).toHaveLength(2);
  expect(Math.max(...projected)).toBeLessThan(0.7);
  expect(contacts).toHaveLength(50);
  expect(Math.min(...contacts)).toBeGreaterThan(0.01);
  expect(Math.max(...contacts)).toBeLessThan(0.021);
  expect(eyeError).toBeLessThan(0.001);
  expect(roll).toBeLessThan(1e-8);
  expect(flex).toBeLessThan(Math.PI / 12);
  expect(handError).toBeLessThan(0.007);
  expect(footError).toBeLessThan(0.001);
  action.selectView?.(2);
  advance(0);
  expect(rider.getObjectByName('Shell')?.visible).toBe(true);
  let invalid = 0;
  const isMesh = (object: Object3D): object is Mesh => object instanceof Mesh;
  ship.traverseVisible((node) => {
    if (!isMesh(node)) return;
    const p = node.geometry.getAttribute('position');
    if (p.count < 3) invalid++;
    for (let i = 0; i < p.count; i++)
      if (!Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i))) invalid++;
  });
  expect(invalid).toBe(0);
});
