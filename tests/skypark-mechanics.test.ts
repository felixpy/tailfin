import { DisposableBag } from '@engine/core/disposable';
import {
  Group,
  Mesh,
  Object3D,
  PerspectiveCamera,
  Raycaster,
  SkinnedMesh,
  Vector3,
} from 'three/webgpu';
import { expect, it, onTestFinished } from 'vitest';
import { createBungee } from '@/plugins/builtin/skypark/bungee';
import { createJumper } from '@/plugins/builtin/skypark/poses';
import { layout } from '@/plugins/builtin/skypark/sky-gate-layout';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import { createSwing } from '@/plugins/builtin/skypark/swing';
import type { Model } from '@/plugins/sdk';
import { loadTestModel } from './glb';

async function rig(create: typeof createSwing | typeof createBungee) {
  const scene = await loadTestModel('sky-gate');
  const byName = new Map<string, Object3D>();
  scene.traverse((o) => byName.set(o.name, o));
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const ctx: ShipContext = {
    id: 'sky-gate',
    layout,
    bag,
    model: {
      scene,
      byName,
      getNode: (name) => byName.get(name),
      gltf: {} as Model['gltf'],
      animations: [],
    },
    lighting: { sunAzimuth: 40, sunElevation: 24 },
    sampleElevation: () => 60,
    reduceFlashes: () => true,
  };
  createJumper(ctx);
  const ship = new Group(),
    lens = new PerspectiveCamera(65, 16 / 9),
    still = new Vector3();
  ship.position.set(1200, 5400, -3580);
  ship.rotation.set(0.032, 0.62, -0.093, 'YXZ');
  const ride = create(ctx, ship);
  expect(ride.trigger(true)).toBe(true);
  const advance = (dt: number) => ride.step(dt, still, still, lens);
  advance(0);
  return { ship, ride, advance, byName, lens };
}

const at = (o: Object3D) => o.getWorldPosition(new Vector3());

it('submits no empty geometry for the swing, including its unlit moving parts', async () => {
  const { ship, ride, advance } = await rig(createSwing);
  const isMesh = (object: Object3D): object is Mesh => object instanceof Mesh;
  for (const view of [1, 2, 3]) {
    expect(ride.selectView?.(view)).toBe(true);
    advance(0);
    const empty: string[] = [];
    let lights = 0;
    ship.traverseVisible((mesh) => {
      if (!isMesh(mesh)) return;
      if (mesh.name === 'Deck lighting') lights++;
      const geo = mesh.geometry;
      const vertices = geo.getAttribute('position').count;
      const count = Math.min(
        geo.drawRange.count,
        (geo.index?.count ?? vertices) - geo.drawRange.start,
      );
      if (vertices < 3 || count < 3) empty.push(mesh.parent?.name + ' / ' + mesh.name);
    });
    expect(empty).toEqual([]);
    expect(lights).toBeGreaterThan(0);
  }
});

it('grips the trapeze through reversal and resets its single boarding dock on return', async () => {
  const { ship, ride, advance, byName } = await rig(createSwing);
  const guest = ship.getObjectByName('Swing passenger')!;
  const dock = ship.getObjectByName('Swing · west dock')!;
  const bridge = dock.getObjectByName('Swing boarding leaf')!;
  const latch = dock.getObjectByName('Swing receiver')!;
  const parked = latch.position.y;
  expect(ship.getObjectByName('Swing · east dock')).toBeUndefined();
  expect(ship.getObjectsByProperty('name', 'Swing · cantilever')).toHaveLength(1);
  expect(ship.getObjectsByProperty('name', 'Swing · main line')).toHaveLength(1);
  const grips = ship.getObjectsByProperty('name', 'Swing grip');
  const steps = ship.getObjectsByProperty('name', 'Swing boot');
  expect(guest.getObjectByName('PalmL')).not.toBe(byName.get('PalmL'));
  function contact() {
    for (const [i, side] of ['L', 'R'].entries()) {
      expect(at(guest.getObjectByName('Palm' + side)!).distanceTo(at(grips[i]!))).toBeLessThan(
        0.001,
      );
      expect(at(guest.getObjectByName('Foot' + side)!).distanceTo(at(steps[i]!))).toBeLessThan(
        0.001,
      );
    }
  }
  const hand = at(grips[0]!);
  expect(ride.trigger(false)).toBe(true);
  for (let i = 0; i < 18; i++) advance(0.2);
  contact();
  expect(at(grips[0]!).distanceTo(hand)).toBeGreaterThan(0.09);
  expect(bridge.position.z).toBeGreaterThan(2);
  const open = latch.position.y;
  expect(open - parked).toBeGreaterThan(0.8);
  for (let i = 0; i < 96; i++) {
    advance(0.2);
    contact();
    expect(latch.position.y).toBeCloseTo(open);
    expect(bridge.position.z).toBeGreaterThan(2);
  }
  expect(ride.status().phase).toBe('swing');
  expect(ship.getObjectByName('Swing · haul line')).toBeUndefined();
  expect(at(grips[0]!).distanceTo(hand)).toBeGreaterThan(900);
  for (let i = 0; i < 55; i++) {
    advance(0.2);
    contact();
  }
  expect(at(grips[0]!).distanceTo(hand)).toBeLessThan(600);
  expect(ride.trigger(false)).toBe(true);
  expect(ride.status().phase).toBe('complete');
  expect(ride.status().swingSpeedMps).toBeGreaterThan(90);
  expect(bridge.position.z).toBe(0);
  expect(latch.position.y).toBeCloseTo(parked);
  expect(at(grips[0]!).distanceTo(hand)).toBeLessThan(0.001);
});

it('takes off from the cantilever, brakes to a walk and returns through the edge exit', async () => {
  const { ride, advance } = await rig(createBungee);
  const pilot = ride.pilot!;
  const doors = ride.world.getObjectsByProperty('name', 'Skybound · exit leaf');
  expect(doors).toHaveLength(2);
  const width = () => Math.abs(doors[0]!.position.x - doors[1]!.position.x);
  expect(width()).toBe(0);
  const home = pilot.position.clone();
  expect(pilot.locomotion).toBe('walk');
  expect(ride.trigger(false)).toBe(true);
  advance(2.54);
  const low = pilot.position.y;
  expect(ride.status().phase).toBe('compression');
  advance(1.9);
  expect(pilot.position.y - low).toBeGreaterThan(15);
  expect(ride.status().trampoline?.bounces).toBe(1);
  expect(pilot.button?.('absorb', true)).toBe(true);
  expect(pilot.button?.('absorb', false)).toBe(true);
  advance(12);
  expect(ride.status().phase).toBe('net');
  expect(ride.status().trampoline?.atExit).toBe(false);
  pilot.control({ rollAxis: 0, pitchAxis: 1, rudderAxis: 0, throttleAxis: 0, level: false });
  advance(4);
  expect(ride.status().trampoline?.atExit).toBe(true);
  expect(width()).toBeGreaterThan(1.9);
  ride.world.updateMatrixWorld(true);
  const outward = new Vector3(0, 0, -1).transformDirection(ride.world.matrixWorld);
  const entry = new Raycaster(pilot.position, outward, 0.18, 1.35);
  expect(entry.intersectObjects(doors)).toHaveLength(0);
  expect(entry.intersectObject(ride.world.getObjectByName('Skybound · cantilever')!)).toHaveLength(
    0,
  );
  expect(ride.trigger(false)).toBe(true);
  advance(0);
  expect(ride.status().phase).toBe('deck');
  expect(pilot.position.distanceTo(home)).toBeLessThan(0.001);
  expect(width()).toBe(0);
});

it('keeps the first-person dive sightline clear and restores the helmet for the chase camera', async () => {
  const { ride, advance, byName, lens } = await rig(createBungee);
  const original = byName.get('Gasket') as SkinnedMesh;
  const seal = ride.world.getObjectByName('Gasket') as SkinnedMesh;
  const full = original.geometry;
  expect(ride.selectView?.(1)).toBe(true);
  expect(ride.trigger(false)).toBe(true);
  advance(2.6);
  ride.world.updateMatrixWorld(true);
  const sightline = new Raycaster(
    lens.position,
    lens.getWorldDirection(new Vector3()),
    lens.near,
    0.45,
  );
  expect(sightline.intersectObject(seal)).toHaveLength(0);
  expect(seal.geometry.index!.count).toBeGreaterThan(0);
  expect(seal.geometry.index!.count).toBeLessThan(full.index!.count);
  expect(ride.selectView?.(2)).toBe(true);
  advance(0);
  expect(seal.geometry).toBe(full);
  expect(original.geometry).toBe(full);
});
