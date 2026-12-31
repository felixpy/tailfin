import { DisposableBag } from '@engine/core/disposable';
import * as T from 'three/webgpu';
import { expect, it, onTestFinished } from 'vitest';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { poolBerths } from '@/plugins/builtin/skypark/pool-berths';
import { poolSocket, poolSuite } from '@/plugins/builtin/skypark/sky-gate-pavilion';
import { Works } from '@/plugins/builtin/skypark/sky-gate-works';
import type { Coatings } from '@/plugins/builtin/skypark/sky-gate-finish';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import { createShell } from '@/plugins/sdk/pool/shell';
import { poolMotion } from '@/plugins/sdk/pool/swim-motion';
import { poolReturn } from '@/plugins/sdk/pool/pool-return';
import { indexStaticRaycasts } from './static-raycasts';

function context(id: string): VehicleContext {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  return {
    id,
    bag,
    lighting: { sunElevation: 21, sunAzimuth: 82 },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
    model: {
      scene: new T.Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      byName: new Map(),
      getNode: () => undefined,
    },
  };
}

it.each(['corona', 'sky-gate', 'nadir'])(
  'keeps a continuous floor and an unobstructed doorway inside %s',
  (id) => {
    const ctx = context(id);
    const room = createShell(ctx);
    const vestibule = new T.Group();
    room.add(vestibule);
    const lobby = poolReturn(ctx, vestibule);
    indexStaticRaycasts(room);
    const ray = new T.Raycaster();
    function hit(x: number, y: number, z: number, dx: number, dy: number, dz: number) {
      ray.ray.origin.set(x, y, z);
      ray.ray.direction.set(dx, dy, dz).normalize();
      const target = z > 10.16 && dz >= 0 ? vestibule : room;
      return ray.intersectObject(target)[0]?.point;
    }
    lobby.reset(false);
    room.updateMatrixWorld(true);
    expect(hit(0.28, 1.3, 8.99, 0, 0, 1)?.z).toBeCloseTo(9.87, 1);
    lobby.reset(true);
    room.updateMatrixWorld(true);
    for (const x of [-0.797, 0, 0.797]) {
      for (const y of [0.12, 0.867, 1.56, 2.42]) {
        const back = hit(x, y, 8.99, 0, 0, 1);
        expect(back?.z, `ray through (${x}, ${y})`).toBeGreaterThan(12.89);
        expect(back?.z).toBeLessThan(13.27);
      }
      for (const z of [9.81, 10.02, 10.19, 10.8, 11.6, 12.77]) {
        const ground = hit(x, 0.12, z, 0, -1, 0);
        expect(Math.abs(ground?.y ?? 1), `floor at (${x}, ${z})`).toBeLessThan(0.022);
      }
    }
    for (const x of [-1, 0, 1])
      for (const y of [-1, 0, 1])
        for (const z of [-1, 0, 1]) {
          if (x === 0 && y === 0 && z <= 0) continue;
          expect(hit(0, 1.56, 11.57, x, y, z)).toBeDefined();
        }
  },
);

it('does not leave a wall across Sky Gate’s throat or a cutaway in the parked exterior', () => {
  const { bag } = context('sky-gate');
  const works = new Works('hull');
  poolSocket(works);
  const grey = bag.track(new T.MeshBasicMaterial({ side: T.DoubleSide }));
  const paint = new Proxy({} as Coatings, { get: () => grey });
  const ship = { bag } as ShipContext;
  const hull = works.finish(ship, paint);
  const proxy = poolSuite(ship, paint);
  proxy.updateMatrixWorld(true);
  const [x, y, z] = poolBerths['sky-gate'].origin;
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 0, -1), 0, 3.33);
  for (const u of [-1.01, 0, 1.01])
    for (const h of [0.054, 1.7, 2.53]) {
      ray.ray.origin.set(x - u, y + h, z - 9.755);
      expect(ray.intersectObject(hull)).toHaveLength(0);
      expect(ray.intersectObject(proxy).length).toBeGreaterThan(0);
    }
  for (const u of [-1.368, 1.368, 0]) {
    ray.ray.origin.set(x - u, y + (u === 0 ? 2.86 : 1.7), z - 9.755);
    expect(ray.intersectObject(hull)[0]?.distance).toBeCloseTo(0.385, 3);
  }
});

it('opens smoothly ahead of the player, holds at the sill and closes only after they leave', () => {
  const gate = poolReturn(context('corona'), new T.Group());
  const player = new T.Vector3(0, 1.562, 8.12);
  gate.reset(false);
  expect(gate.clear(0, 9.81)).toBe(false);
  gate.step(0.15, player);
  expect(gate.opening).toBeGreaterThan(0);
  expect(gate.opening).toBeLessThan(0.25);
  expect(gate.clear(0, 9.81)).toBe(false);
  gate.step(0.245, player);
  expect(gate.clear(0, 9.81)).toBe(true);
  expect(gate.clear(0.62, 9.81)).toBe(false);
  gate.step(0.46, player);
  expect(gate.clear(0.805, 9.81)).toBe(true);
  expect(gate.clear(0.811, 9.81)).toBe(false);
  for (const z of [9.9, 10.47, 11.5, 12.79, 10.32, 9.9, 7.59]) {
    player.z = z;
    gate.step(1, player);
    expect(gate.atDoor).toBe(z >= 10.47);
    expect(gate.opening).toBe(1);
  }
  player.z = 7.42;
  gate.step(0.32, player);
  expect(gate.opening).toBeGreaterThan(0.5);
  expect(gate.opening).toBeLessThan(1);
  gate.step(0.56, player);
  expect(gate.opening).toBe(0);
  gate.step(1, player.set(0.24, 4.38, 8.01));
  expect(gate.opening).toBe(0);
  gate.reset(true);
  expect(gate.atDoor).toBe(true);
  expect(gate.opening).toBe(1);
  gate.reset(false);
  expect(gate.atDoor).toBe(false);
  expect(gate.opening).toBe(0);
});

it('walks and sprints through both ways without changing normal deck speed or bypassing the jambs', () => {
  const gate = poolReturn(context('nadir'), new T.Group());
  const eye = new T.Vector3();
  const motion = poolMotion(eye, -0.001, false, undefined, gate.clear);
  const input = { pitchAxis: 1, rollAxis: 0, throttleAxis: 0, sprint: false };
  for (const hz of [10, 30, 120])
    for (const sprint of [false, true]) {
      gate.reset(false);
      eye.set(0, 1.562, 6.71);
      motion.reset();
      input.sprint = sprint;
      const step = (yaw: number) => {
        motion.step(1 / hz, input, yaw, 0);
        gate.step(1 / hz, eye);
      };
      for (let frame = 0; frame <= Math.round(hz * 0.52); frame++) step(Math.PI);
      expect(motion.pace).toBeCloseTo(sprint ? 3.45 : 1.83, 2);
      for (let frame = 0; frame < hz * 4; frame++) step(Math.PI);
      expect(eye.z).toBeGreaterThan(12.71);
      expect(eye.z).toBeLessThanOrEqual(12.79);
      expect(gate.atDoor).toBe(true);
      for (let frame = 0; frame < hz * 5 && eye.z > 7.05; frame++) step(0);
      expect(eye.z).toBeLessThan(7.1);
      expect(gate.atDoor).toBe(false);
      expect(motion.place).toBe('deck');
      for (const x of [-1.03, 1.03]) {
        gate.reset(true);
        eye.set(x, 1.562, 11.5);
        motion.reset();
        for (let frame = 0; frame < hz * 4 && eye.z > 8.46; frame++) step(0);
        expect(eye.z).toBeLessThanOrEqual(8.46);
        expect(Math.abs(eye.x)).toBeLessThanOrEqual(0.805);
        for (let frame = 0; frame < hz * 2 && Math.abs(eye.x) > 0.19; frame++)
          step((Math.sign(x) * Math.PI) / 2);
        expect(Math.abs(eye.x)).toBeLessThan(0.2);
        for (let frame = 0; frame < hz * 2 && eye.z > 7.35; frame++) step(0);
        expect(eye.z).toBeLessThanOrEqual(7.35);
      }
      eye.set(0.95, 1.562, 8.41);
      motion.reset();
      for (let frame = 0; frame < hz * 2; frame++) step(Math.PI);
      expect(eye.z).toBeLessThanOrEqual(9.448);
    }
});
