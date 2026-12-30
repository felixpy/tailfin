import { DisposableBag } from '@engine/core/disposable';
import * as T from 'three/webgpu';
import { beforeAll, expect, it } from 'vitest';
import type { Model } from '@/plugins/sdk';
import { observationSeat } from '@/plugins/sdk/pool/observation-seat';
import { orbitTerrace } from '@/plugins/sdk/pool/orbit-terrace';
import { deck } from '@/plugins/sdk/pool/orbit-terrace-profile';
import { Shell } from '@/plugins/sdk/pool/shell-parts';

type Seat = ReturnType<typeof observationSeat>;
const idle = { rollAxis: 0, pitchAxis: 0 };
const forward = { rollAxis: 0, pitchAxis: 1 };
let terrace: T.Group;

beforeAll(() => {
  const bag = new DisposableBag();
  const shell = new Shell();
  orbitTerrace(shell);
  terrace = shell.assemble({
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
  });
  terrace.updateMatrixWorld(true);
  return () => bag.dispose();
});

function hit(from: T.Vector3, to: T.Vector3) {
  const ray = new T.Raycaster(from, to.clone().sub(from).normalize(), 0, from.distanceTo(to));
  const surface = ray.intersectObject(terrace, true)[0];
  if (!surface)
    throw new Error(
      'Missing terrace surface along ' +
        from.toArray().join(', ') +
        ' to ' +
        to.toArray().join(', '),
    );
  return surface;
}

function clearance(seat: Seat, x: number, y: number, z: number) {
  return hit(seat.eye.clone().setY(y), new T.Vector3(x, y, z)).distance;
}

function stand() {
  const seat = observationSeat();
  seat.advance(1.06, 0, forward);
  return seat;
}

function aim(seat: Seat, x: number, z: number, seconds = 3) {
  for (let i = 0; i < seconds * 30; i++) {
    const dx = x - seat.eye.x,
      dz = z - seat.eye.z;
    const gain = 1 / Math.max(0.25, Math.abs(dx), Math.abs(dz));
    seat.advance(1 / 30, 0, { rollAxis: dx * gain, pitchAxis: -dz * gain });
  }
}

it('ignores stick drift, completes a single stand after a tap and walks relative to gaze', () => {
  const seat = observationSeat(),
    start = seat.eye.clone();
  expect(start.y - deck).toBeCloseTo(1.176, 4);
  seat.advance(0, 0, forward);
  seat.advance(0.2, 0, { rollAxis: 0.08, pitchAxis: 0.08 });
  expect(seat.eye).toEqual(start);
  seat.advance(0.05, 0, forward);
  seat.advance(0.48, 0, idle);
  expect(seat.eye.y).toBeGreaterThan(start.y + 0.12);
  expect(seat.eye.z).toBeLessThan(start.z - 0.32);
  seat.reset();
  seat.advance(0.1, 0, idle);
  expect(seat.eye).toEqual(start);
  seat.advance(0.53, 0, forward);
  seat.advance(0.53, 0, idle);
  const standing = seat.eye.clone();
  expect(standing.y - deck).toBeCloseTo(1.641, 5);
  expect(standing.z - start.z).toBeCloseTo(-0.735, 5);
  seat.advance(0.1, 0, idle);
  expect(seat.eye).toEqual(standing);
  for (let i = 0; i < 10; i++) seat.advance(0.1, Math.PI / 2, forward);
  expect(seat.eye.x).toBeLessThan(start.x - 1.1);
  expect(seat.eye.z).toBeCloseTo(standing.z, 6);
});

it.each([10, 30, 120])(
  'keeps shoulder clearance from both the reading chair and its side table at %i Hz',
  (hz) => {
    const seat = stand();
    let chair = Infinity,
      table = Infinity;
    for (let i = 0; i < 2 * hz; i++) {
      seat.advance(1 / hz, 0, { rollAxis: 1, pitchAxis: -1 });
      const { x, z } = seat.eye;
      chair = Math.min(chair, Math.hypot(x + 9.42, z + 5.84));
      table = Math.min(table, Math.hypot(x + 8.45, z + 6.02));
    }
    expect(chair).toBeCloseTo(0.683, 5);
    expect(table).toBeCloseTo(0.627, 5);
    expect(clearance(seat, -9.42, 1.39, -5.84)).toBeGreaterThan(0.23);
    expect(clearance(seat, -8.45, 1.58, -6.02)).toBeGreaterThan(0.2);
  },
);

it('keeps the full window aisle, but stops short of the actual stair drop and returning handrail', () => {
  const seat = stand();
  for (let i = 0; i < 30; i++) seat.advance(0.1, 0, { rollAxis: 1, pitchAxis: 1 });
  expect(seat.eye.x).toBeGreaterThan(-6.75);
  for (let i = 0; i < 90; i++) seat.advance(0.1, 0, { rollAxis: 0, pitchAxis: -1 });
  expect(seat.eye.z).toBeLessThan(0.85);
  aim(seat, -7.14, 1.45);
  aim(seat, -6.7, 1.45);
  const floor = hit(seat.eye.clone().setY(deck + 0.15), seat.eye.clone().setY(0));
  expect(floor.point.y).toBeCloseTo(deck, 4);
  expect(floor.point.x).toBeLessThan(-6.9);
  aim(seat, -7.14, 2.605);
  const rail = hit(
    new T.Vector3(seat.eye.x, seat.eye.y, 2.605),
    new T.Vector3(seat.eye.x, deck, 2.605),
  );
  expect(rail.point.y).toBeGreaterThan(deck + 0.82);
  expect(clearance(seat, rail.point.x, rail.point.y - 0.02, rail.point.z)).toBeGreaterThan(0.24);
  aim(seat, -8.72, 2.2);
  aim(seat, -8.85, 3.4);
  expect(seat.eye.z).toBeGreaterThan(3.37);
});

it('walks between the angled struts and stops at the chess table or chairs when pushed against them', () => {
  const seat = stand();
  for (let i = 0; i < 30; i++) seat.advance(0.1, 0, { rollAxis: 1, pitchAxis: 1 });
  for (const z of [-2.63, 3.105]) {
    if (z > 0) {
      aim(seat, -9.1, -3.7);
      aim(seat, -9.1, 2.9, 6);
    }
    aim(seat, -7.756, z, 5);
    expect(Math.hypot(seat.eye.x + 7.756, seat.eye.z - z)).toBeCloseTo(0.603, 5);
    expect(clearance(seat, -7.5, seat.eye.y, z)).toBeGreaterThan(0.15);
    expect(clearance(seat, -7.92, deck + 0.135, z)).toBeGreaterThan(0.15);
  }
  aim(seat, -9.51, 4.433);
  expect(clearance(seat, -9.51, 1.39, 4.433)).toBeCloseTo(0.27, 2);
  aim(seat, -8.86, 4.91);
  aim(seat, -9.51, 5.703);
  expect(clearance(seat, -9.51, 1.784, 5.703)).toBeCloseTo(0.24, 2);
  aim(seat, -8.24, 5.703);
  expect(clearance(seat, -8.24, 1.39, 5.703)).toBeCloseTo(0.26, 2);
});

function traverse(hz: number) {
  const seat = observationSeat(),
    start = seat.eye.clone(),
    previous = start.clone();
  const bounds = new T.Box3(),
    trace: T.Vector3[] = [];
  let peak = 0,
    frames = 0;
  for (const [seconds, rollAxis, pitchAxis, yaw] of [
    [5, 1, 1, 0],
    [9, 0, -1, 0],
    [5, -1, -1, 0],
    [5, 0, -1, 0],
    [5, 1, 1, 0],
    [3, 1, -1, 0],
    [5, 1, 0, 0],
    [3, -1, 0, 0],
    [2, -1, 1, 0],
    [1, 1, 0, 0],
    [12, 0, 1, 0],
    [2, 1, 1, 1.2],
    [2, -1, -1, 2.1],
  ] as const) {
    for (let i = 0; i < seconds * hz; i++) {
      seat.advance(1 / hz, yaw, { rollAxis, pitchAxis });
      frames++;
      if (frames / hz > 1.2) peak = Math.max(peak, seat.eye.distanceTo(previous) * hz);
      bounds.expandByPoint(seat.eye);
      if (frames % (hz / 10) === 0) trace.push(seat.eye.clone());
      previous.copy(seat.eye);
    }
  }
  expect(peak).toBeCloseTo(1.345, 5);
  expect(bounds.min.x).toBeCloseTo(-11.755, 4);
  expect(bounds.max.x).toBeCloseTo(-6.708, 4);
  expect(bounds.min.z).toBeCloseTo(-6.816, 4);
  expect(bounds.max.z).toBeCloseTo(8.57, 4);
  seat.reset();
  expect(seat.eye).toEqual(start);
  seat.advance(0.1, 0, idle);
  expect(seat.eye).toEqual(start);
  seat.advance(1.06, 0, forward);
  seat.advance(0.1, 0, idle);
  expect(seat.eye).toEqual(stand().eye);
  return trace;
}

it('takes the same route at 10, 30 and 120 Hz and forgets momentum on re-entry', () => {
  const coarse = traverse(10);
  for (const hz of [30, 120]) {
    const trace = traverse(hz);
    expect(trace).toHaveLength(coarse.length);
    expect(Math.max(...trace.map((pt, i) => pt.distanceTo(coarse[i]!)))).toBeLessThan(0.001);
  }
});
