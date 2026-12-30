import { DisposableBag } from '@engine/core/disposable';
import * as T from 'three/webgpu';
import { beforeAll, expect, it } from 'vitest';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { createBoardLift } from '@/plugins/sdk/pool/board-lift';
import { platformHall } from '@/plugins/sdk/pool/platform-hall';
import { poolMotion } from '@/plugins/sdk/pool/swim-motion';
import { springboard } from '@/plugins/sdk/pool/dive';
import { waterLevel } from '@/plugins/sdk/pool/surface';
import { createTower } from '@/plugins/sdk/pool/tower';
import { level } from '@/plugins/sdk/pool/tower-parts';

let lift: ReturnType<typeof createBoardLift>;
let car: T.Object3D, lower: T.Object3D, upper: T.Object3D, tower: T.Object3D;

function part(root: T.Object3D, name: string) {
  const node = root.getObjectByName(name);
  if (!node) throw new Error('Missing ' + name);
  return node;
}

beforeAll(() => {
  const bag = new DisposableBag();
  const ctx: VehicleContext = {
    id: 'selene',
    bag,
    lighting: { sunElevation: 36, sunAzimuth: 123 },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
    model: {
      scene: new T.Group(),
      animations: [],
      byName: new Map(),
      getNode: () => undefined,
      gltf: {} as Model['gltf'],
    },
  };
  lift = createBoardLift(ctx);
  tower = createTower(ctx);
  tower.updateMatrixWorld(true);
  car = part(lift.root, 'Pool · observation car');
  lower = part(lift.root, 'Pool landing');
  upper = part(lift.root, 'Platform landing');
  return () => bag.dispose();
});

function pose(y: number, opening: number) {
  lift.pose(y, opening);
  lift.root.updateMatrixWorld(true);
}

function aperture(frame: T.Object3D) {
  const edge = (name: string) => new T.Box3().setFromObject(part(frame, name));
  const left = edge('Port leaf'),
    right = edge('Starboard leaf');
  expect(left.max.x).toBeCloseTo(-right.min.x, 6);
  expect(left.max.z).toBeCloseTo(right.max.z, 6);
  return right.min.x - left.max.x;
}

function cast(target: T.Object3D, from: T.Vector3Tuple, direction: T.Vector3Tuple, range: number) {
  return new T.Raycaster(
    new T.Vector3(...from),
    new T.Vector3(...direction),
    0,
    range,
  ).intersectObject(target, true);
}

it('interlocks both sets of glass leaves with the actual car level, including a stale open request in transit', () => {
  for (const [floor, open, low, high] of [
    [0, 1, 1.176, 0],
    [0, 0.5, 0.588, 0],
    [0.012, 1, 0, 0],
    [level / 2, 1, 0, 0],
    [level - 0.012, 1, 0, 0],
    [level, 1, 0, 1.176],
    [level, 0, 0, 0],
  ] as const) {
    pose(floor, open);
    expect(aperture(lower)).toBeCloseTo(low, 5);
    expect(aperture(upper)).toBeCloseTo(high, 5);
    expect(aperture(car)).toBeCloseTo(low + high, 5);
    expect(car.position.y).toBeCloseTo(floor, 6);
  }
  for (const floor of [0, level]) {
    pose(floor, 0);
    const glass = cast(lift.root, [0.095, floor + 1.61, 7.5], [0, 0, 1], 0.49);
    expect(glass).toHaveLength(2);
    expect(glass[0]!.point.z).toBeCloseTo(7.673, 4);
    expect(glass[1]!.point.z).toBeCloseTo(7.759, 4);
  }
});

it('moves the grab rail with the car and leaves the takeoff end of the 10 m platform clear', () => {
  expect(level - waterLevel).toBeCloseTo(springboard, 6);
  for (const floor of [0, level / 2, level]) {
    pose(floor, 0);
    for (const direction of [-1, 1]) {
      const rail = cast(car, [0, floor + 0.935, 8.5], [direction, 0, 0], 1.3)[0]!;
      const window = cast(car, [0, floor + 1.63, 8.5], [direction, 0, 0], 1.3)[0]!;
      expect(rail.distance).toBeCloseTo(1.04, 2);
      expect(window.distance - rail.distance).toBeGreaterThan(0.11);
    }
    const aft = cast(car, [0, floor + 0.935, 8.5], [0, 0, 1], 1)[0]!;
    expect(aft.point.z).toBeCloseTo(9.28, 2);
  }
  for (const direction of [-1, 1]) {
    for (const h of [0.383, 0.727, 1.079]) {
      const y = level + h;
      for (const z of [5.36, 6.72]) {
        const guard = cast(tower, [0, y, z], [direction, 0, 0], 1.6)[0]!;
        expect(guard.distance).toBeGreaterThanOrEqual(1.5);
        expect(guard.distance).toBeLessThan(1.54);
      }
      expect(cast(tower, [0, y, 4.46], [direction, 0, 0], 1.61)).toHaveLength(0);
    }
  }
});

function journey(hz: number) {
  const eye = new T.Vector3(0, 1.562, 6.13);
  const hall = platformHall(eye);
  hall.reset('pool');
  const motion = poolMotion(eye, waterLevel, false, hall);
  motion.reset();
  let speed = 0,
    doorRate = 0,
    cabinDrift = 0;
  const crossings: { floor: number; opening: number; footHeight: number }[] = [];
  const path: number[] = [];
  function walk(seconds: number, pitchAxis: number) {
    const dt = 1 / hz;
    for (let i = 1; i <= seconds * hz; i++) {
      const z = eye.z,
        prevDoor = hall.door,
        prevFloor = hall.floorY;
      hall.step(dt);
      motion.step(dt, { pitchAxis, rollAxis: 0, throttleAxis: 0 }, 0);
      speed = Math.max(speed, Math.abs(hall.floorY - prevFloor) * hz);
      doorRate = Math.max(doorRate, Math.abs(hall.door - prevDoor) * hz);
      if (hall.floorY > 1e-6 && hall.floorY < level - 1e-6) {
        if (hall.door !== 0) throw Error('Open shaft at ' + hall.floorY);
        cabinDrift = Math.max(
          cabinDrift,
          Math.abs(motion.height - 1.562 - hall.floorY),
          1 - hall.inside,
        );
      }
      if (z < 7.71 !== eye.z < 7.71)
        crossings.push({
          floor: hall.floorY,
          opening: hall.door,
          footHeight: motion.height - 1.562,
        });
      if (i % (hz / 10) === 0 && hall.riding) path.push(hall.floorY, hall.door);
    }
  }
  walk(2, -1);
  walk(0.3, 0);
  expect(hall.ride()).toBe(true);
  walk(6.5, 0);
  expect(hall.storey).toBe('platform');
  walk(3.7, 1);
  expect(hall.action()).toBe('jump');
  expect(crossings.map((stop) => stop.floor)).toEqual([0, level]);
  for (const { floor, opening, footHeight } of crossings) {
    pose(floor, opening);
    const width = aperture(car);
    expect(width).toBeGreaterThan(1.17);
    expect(aperture(floor === 0 ? lower : upper)).toBeCloseTo(width, 5);
    for (const x of [-0.52, 0.52])
      for (const h of [0.2, 1.62, 2.15])
        expect(cast(lift.root, [x, floor + h, 7.5], [0, 0, 1], 0.53)).toHaveLength(0);
    for (const z of [7.666, 7.762, 7.95, 8.53]) {
      const surface = cast(lift.root, [0, floor + 0.13, z], [0, -1, 0], 0.18)[0]!;
      expect(Math.abs(surface.point.y - footHeight)).toBeLessThan(0.005);
    }
  }
  const mat = cast(tower, [0, level + 0.1, 7.59], [0, -1, 0], 0.14)[0]!;
  expect(mat.point.y).toBeCloseTo(crossings[1]!.footHeight, 5);
  expect(speed).toBeLessThan(4.01);
  expect(doorRate).toBeLessThan(2.35);
  expect(cabinDrift).toBeLessThan(0.001);
  expect([hall.floorY, hall.door, hall.inside]).toEqual([level, 0, 0]);
  return path;
}

it('boards and exits once on foot and follows the same lift profile at 10, 30 and 120 Hz', () => {
  const coarse = journey(10);
  for (const hz of [30, 120]) {
    const path = journey(hz);
    expect(path).toHaveLength(coarse.length);
    expect(Math.max(...path.map((v, i) => Math.abs(v - coarse[i]!)))).toBeLessThan(1e-8);
  }
});

it.each([12, 30, 120])(
  'walks from the ten metre board to the separate quarters doors at %i Hz',
  (hz) => {
    const eye = new T.Vector3(0, level + 1.562, 6.06);
    const hall = platformHall(eye);
    const motion = poolMotion(eye, waterLevel, false, hall);
    motion.reset();
    function walk(seconds: number, pitchAxis = 0, rollAxis = 0) {
      const n = Math.ceil(hz * seconds),
        dt = seconds / n;
      for (let i = 0; i < n; i++) {
        hall.step(dt);
        motion.step(dt, { pitchAxis, rollAxis, throttleAxis: 0 }, 0);
      }
      expect(motion.place).toBe('deck');
    }
    expect(hall.atReturnDoor).toBe(false);
    walk(2, -1);
    expect(hall.action()).toBe('down');
    expect(hall.ride()).toBe(true);
    walk(2.9);
    expect(hall.atReturnDoor).toBe(false);
    walk(3.4);
    expect(hall.action()).toBe('up');
    walk(1.33, 1);
    walk(0.3);
    walk(2.28, 0, -1);
    walk(0.3);
    expect(hall.atReturnDoor).toBe(false);
    walk(1.42, -1);
    expect(hall.atReturnDoor).toBe(true);
    expect(hall.action()).toBe('walk');
    expect(hall.ride()).toBe(false);
    walk(1.1, 1);
    expect(hall.atReturnDoor).toBe(false);
  },
);

it('lands facing the dry walkway and can retrace it without entering the pool', () => {
  const eye = new T.Vector3(-3.76, 1.562, 7.97);
  const hall = platformHall(eye);
  hall.reset('pool');
  const motion = poolMotion(eye, waterLevel, false, hall);
  motion.reset();
  function walk(frames: number, pitchAxis: number) {
    for (let i = 0; i < frames; i++) {
      hall.step(1 / 30);
      motion.step(1 / 30, { pitchAxis, rollAxis: 0, throttleAxis: 0 }, 0.064);
      expect(motion.place).toBe('deck');
    }
  }
  walk(78, 1);
  expect(eye.z).toBeLessThan(4);
  expect(hall.atReturnDoor).toBe(false);
  walk(117, -1);
  expect(hall.atReturnDoor).toBe(true);
});

it('gates the residential transfer to the actual open apron and its call station', () => {
  const eye = new T.Vector3(-3.76, 1.562, 9.163);
  const hall = platformHall(eye);
  for (const storey of ['platform', 'balcony'] as const) {
    hall.reset(storey);
    expect(hall.atReturnDoor).toBe(false);
  }
  hall.reset('pool');
  for (const [x, z] of [
    [-3.76, 7.97],
    [-4.62, 9.1],
    [-2.61, 9.2],
    [-3.76, 9.9],
    [0, 8.4],
  ] as const) {
    eye.set(x, 1.562, z);
    expect(hall.atReturnDoor).toBe(false);
  }
  for (const x of [-3.76, -2.91]) {
    eye.set(x, 1.562, 9.1);
    expect(hall.atReturnDoor).toBe(true);
    expect(hall.clear(x, eye.z)).toBe(true);
    expect(hall.floor(x, eye.z)).toBe(0);
    for (const y of [0, level / 2, level]) {
      pose(y, 1);
      const pad = cast(lift.root, [x + 0.009, 1.193, 8.731], [0, 0, 1], 1.21)[0]!;
      expect(pad.point.z).toBeGreaterThan(9.78);
      expect(pad.point.z).toBeLessThan(9.91);
    }
  }
});

it.each([0.15, 2.8, 5.65])(
  'resets the car and the doors after leaving mid-ride at %i s',
  (time) => {
    const eye = new T.Vector3(0, level + 1.562, 8.53);
    const hall = platformHall(eye);
    for (const place of ['platform', 'pool'] as const) {
      hall.reset(place);
      hall.step(1);
      expect(hall.ride()).toBe(true);
      hall.step(time);
      expect(hall.ride()).toBe(false);
      hall.reset('platform');
      eye.z = 6.06;
      hall.step(0.1);
      pose(hall.floorY, hall.door);
      expect(car.position.y).toBeCloseTo(level, 6);
      expect([aperture(lower), aperture(car), aperture(upper)]).toEqual([0, 0, 0]);
      expect(hall.riding).toBe(false);
      expect(hall.action()).toBe('approach');
      expect(hall.clear(0, 5.7)).toBe(true);
      eye.z = 8.53;
    }
  },
);
