import { beforeAll, afterAll, expect, it, onTestFinished, vi } from 'vitest';
import {
  Group,
  Mesh,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Vector3,
  type Object3D,
} from 'three/webgpu';
import { DisposableBag } from '@engine/core/disposable';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { createExperiences, localized } from '@/plugins/sdk/experiences';
import { arrivalSeconds } from '@/plugins/sdk/deck/arrival';
import { createElevator } from '@/plugins/sdk/orbital/elevator';
import { duration } from '@/plugins/sdk/orbital/elevator-ride';
import { createQuarters } from '@/plugins/builtin/selene/quarters';
import { layout as gate } from '@/plugins/builtin/skypark/sky-gate-layout';
import { layout as corona } from '@/plugins/builtin/skypark/corona-layout';
import { layout as nadir } from '@/plugins/builtin/skypark/nadir-layout';
import { createSuite } from '@/plugins/builtin/skypark/suite';

const layouts = { 'sky-gate': gate, corona, nadir };
type Station = 'selene' | keyof typeof layouts;
const destinations = ['selene', 'sky-gate', 'corona', 'nadir'] as const;
const rideName = 'Selene · passenger car';
const axes = {
  pitchAxis: 1,
  rollAxis: 1,
  throttleAxis: 1,
  rudderAxis: 1,
  level: false,
  sprint: true,
};
const wind = { x: 0, z: 1 };
const carrier = new Vector3(28, 0, -92);

beforeAll(() => vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) }));
afterAll(() => {
  vi.unstubAllGlobals();
});

function context(id: Station): VehicleContext {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  return {
    id,
    bag,
    model: {
      scene: new Group(),
      animations: [],
      byName: new Map(),
      getNode: () => undefined,
      gltf: {} as Model['gltf'],
    },
    lighting: { sunElevation: 23, sunAzimuth: 118 },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
  };
}

function suite(id: Station, aspect = 1440 / 700) {
  const ship = new Group();
  ship.position.set(1082, id === 'selene' ? 380000 : 12000, -4760);
  ship.rotation.set(0.031, 1.684, -0.018, 'YXZ');
  const ctx = context(id);
  const room =
    id === 'selene'
      ? createQuarters(ctx, ship)
      : createSuite({ ...ctx, id, layout: layouts[id] }, ship);
  const label = localized('Quarters', '小屋', '小屋');
  const action = createExperiences(
    [{ id: 'quarters', title: label, category: label, description: label, create: () => room }],
    label,
  );
  const camera = new PerspectiveCamera(65, aspect);
  function step(dt: number) {
    const cut = action.step(dt, carrier, wind, camera);
    action.world.updateMatrixWorld(true);
    return cut;
  }
  return { ship, camera, action, room, step };
}

function objects(root: Object3D, name: string) {
  const result: Object3D[] = [];
  root.traverse((node) => {
    if (node.name === name) result.push(node);
  });
  return result;
}

function pose(car: Object3D, camera: PerspectiveCamera) {
  return {
    position: car.worldToLocal(camera.position.clone()),
    direction: car.getWorldQuaternion(new Quaternion()).invert().multiply(camera.quaternion),
  };
}

it.each(['selene', 'sky-gate'] as const)(
  'cuts from a sealed observation car to the entry doors in total darkness on transfer to %s',
  (id) => {
    const up = id === 'selene';
    const aspect = up ? 390 / 844 : 1440 / 700;
    const ship = new Group();
    ship.position.y = up ? 12000 : 380000;
    ship.rotation.y = 0.62;
    const lift = createElevator(
      context(up ? 'sky-gate' : 'selene'),
      ship,
      up ? 'sky-gate' : undefined,
    );
    const previous = new PerspectiveCamera(61, aspect);
    expect(lift.trigger(true)).toBe(true);
    expect(up || lift.chooseDestination!(id)).toBe(true);
    expect(lift.trigger(true)).toBe(true);
    if (!up) {
      lift.selectView!(3);
      lift.orbit(280, -215);
      lift.zoom(-480);
      lift.pilot!.control(axes);
      lift.step(duration - 2, carrier, wind, previous);
    }
    lift.step(up ? duration : 2, carrier, wind, previous);
    lift.world.updateMatrixWorld(true);
    expect(lift.status().transferReady).toBe(true);
    const oldCar = lift.world.getObjectByName(rideName)!;
    const last = pose(oldCar, previous);
    expect(lift.pilot?.blackout).toBe(1);
    expect(lift.status().transitioning).toBe(true);
    const { action, camera, step } = suite(id, aspect);
    expect(action.startExperience!('quarters', 'elevator')).toBe(true);
    expect(step(0)).toBe(true);
    const car = action.world.getObjectByName(rideName)!;
    const first = pose(car, camera);
    expect(action.pilot?.blackout).toBe(1);
    expect(action.status().transitioning).toBe(true);
    expect(last.position.distanceTo(first.position)).toBeGreaterThan(0.8);
    expect(last.direction.angleTo(first.direction)).toBeGreaterThan(0.4);
    const leaves = objects(car, 'Selene · sliding door');
    expect(leaves).toHaveLength(2);
    for (const leaf of leaves) expect(Math.abs(leaf.position.x)).toBe(0);
    step(0.24);
    expect(action.pilot?.blackout).toBeGreaterThan(0.3);
    expect(action.pilot?.blackout).toBeLessThan(0.7);
    step(0.24);
    expect(action.pilot?.blackout).toBe(0);
    for (const leaf of leaves) expect(Math.abs(leaf.position.x)).toBe(0);
    step(0.25);
    expect(leaves[0]!.position.x).not.toBe(0);
    const geometry = car.getObjectByProperty('isMesh', true) as Mesh;
    const disposed = vi.fn<() => void>();
    geometry.geometry.addEventListener('dispose', disposed);
    action.releaseView();
    expect(disposed).toHaveBeenCalledOnce();
    expect(car.parent).toBeNull();
    expect(action.startExperience!('quarters')).toBe(true);
    step(0);
    expect(action.world.getObjectByName(rideName)).toBeUndefined();
    expect(action.pilot?.blackout).toBe(0);
    step(0.25);
    expect(action.pilot?.blackout).toBe(0);
    expect(action.status().transitioning).toBeFalsy();
    expect(action.status()).toMatchObject({
      following: true,
      busy: false,
      activeView: 1,
      phase: 'quarters',
    });
  },
);

it.each(destinations)(
  'walks a clear, unbroken path into %s and releases the first room view',
  (id) => {
    const { ship, camera, step, action, room } = suite(id);
    expect(action.startExperience!('quarters', 'elevator')).toBe(true);
    expect(step(0)).toBe(true);
    const car = action.world.getObjectByName(rideName)!;
    const leaves = objects(car, 'Selene · sliding door');
    let panel: Object3D | undefined;
    room.world.traverse((node) => {
      if (node.name.endsWith('card · 1')) panel = node.parent!;
    });
    const door = panel!;
    const local = () => room.world.worldToLocal(camera.position.clone());
    let previous = local();
    expect(previous.z).toBeGreaterThan(10);
    expect(door.position.x).toBeCloseTo(0.392);
    const outer: number[] = [],
      inner: number[] = [],
      obstructions: string[] = [];
    const ray = new Raycaster();
    let frame = 0;
    const advance = (until: number) => {
      const dt = 0.05;
      for (; frame < until; frame++) {
        expect(step(dt)).toBe(false);
        const here = local();
        expect(action.following && room.world.visible).toBe(true);
        expect(here.distanceTo(previous)).toBeLessThan(1.75 * dt);
        expect(here.z).toBeLessThanOrEqual(previous.z + 1e-7);
        expect(Math.abs(here.x)).toBeLessThan(0.134);
        expect(here.y).toBeGreaterThan(1.55);
        expect(here.y).toBeLessThan(1.58);
        if (Math.abs(here.z - (car.position.z - 1.87)) < 0.48)
          outer.push(...leaves.map((leaf) => Math.abs(leaf.position.x)));
        if (Math.abs(here.z - door.position.z) < 0.48) inner.push(door.position.x);
        if (frame % 8 === 0) {
          const meshes: Object3D[] = [];
          room.world.traverseVisible((node) => {
            if (node instanceof Mesh) meshes.push(node);
          });
          ray.set(camera.position, camera.getWorldDirection(new Vector3()));
          ray.far = 0.24;
          obstructions.push(...ray.intersectObjects(meshes, false).map((hit) => hit.object.name));
        }
        previous = here;
      }
    };
    advance(24);
    expect(action.status()).toMatchObject({
      busy: true,
      following: true,
      activeExperience: 'quarters',
      perspective: 'first',
    });
    expect(action.status().prompt).toBeUndefined();
    expect(action.selectView!(2)).toBe(false);
    action.trigger(false);
    action.pilot!.control(axes);
    action.pilot!.button!('perspective', true);
    action.orbit(267, 207);
    action.zoom(-500);
    expect(step(0)).toBe(false);
    expect(local().distanceTo(previous)).toBeLessThan(1e-7);
    advance(54);
    ship.position.add(new Vector3(15340, 0, -12329));
    action.rebase((x, z) => ({ x: x + 15340, z: z - 12329 }));
    expect(step(0)).toBe(false);
    expect(local().distanceTo(previous)).toBeLessThan(1e-6);
    advance(130);
    expect(action.status().busy).toBe(true);
    expect(step(arrivalSeconds - frame * 0.05)).toBe(true);
    expect(outer.length).toBeGreaterThan(0);
    expect(inner.length).toBeGreaterThan(0);
    expect(Math.min(...outer)).toBeGreaterThan(0.79);
    expect(Math.min(...inner)).toBeGreaterThan(1.16);
    expect(obstructions).toEqual([]);
    expect(car.parent).toBeNull();
    expect(door.position.x).toBeCloseTo(0.392);
    expect(action.status()).toMatchObject({
      following: true,
      busy: false,
      phase: 'quarters',
      activeView: 1,
      perspective: 'third',
    });
    expect(action.pilot?.photoSubject?.()).toBeDefined();
    const end = camera.matrixWorld.clone(),
      fov = camera.fov;
    expect(action.selectView!(1)).toBe(true);
    step(0);
    expect(camera.matrixWorld.elements).toEqual(end.elements);
    expect(camera.fov).toBeCloseTo(fov);
    action.pilot!.control(axes);
    step(0.15);
    expect(local().distanceTo(previous)).toBeGreaterThan(0.1);
    action.reset();
    expect(action.following).toBe(false);
    expect(ship.visible).toBe(true);
  },
  15000,
);

it('arrives at the entrance on a long final step without replaying the approach', () => {
  const { action, camera, step } = suite('sky-gate');
  action.startExperience!('quarters', 'elevator');
  step(arrivalSeconds + 1.7);
  const at = camera.matrixWorld.clone();
  expect(action.status()).toMatchObject({ busy: false, activeView: 1 });
  expect(action.world.getObjectByName(rideName)).toBeUndefined();
  expect(action.trigger(false)).toBe(false);
  expect(action.following).toBe(true);
  action.releaseView();
  expect(action.following).toBe(false);
  action.trigger(false);
  step(0);
  expect(camera.matrixWorld.elements).toEqual(at.elements);
  expect(action.status()).toMatchObject({ busy: false, phase: 'quarters' });
});
