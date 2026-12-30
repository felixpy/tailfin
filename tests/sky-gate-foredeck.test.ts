import { DisposableBag } from '@engine/core/disposable';
import {
  DoubleSide,
  type Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
} from 'three/webgpu';
import { beforeAll, expect, it } from 'vitest';
import { trimHullDraws } from '@/plugins/builtin/skypark/hull-ranges';
import { liner } from '@/plugins/builtin/skypark/sky-gate-liner';
import { prows } from '@/plugins/builtin/skypark/sky-gate-prows';
import { waterline } from '@/plugins/builtin/skypark/sky-gate-foredeck';
import { bayWidth, storey } from '@/plugins/builtin/skypark/sky-gate-cabins';
import { Works } from '@/plugins/builtin/skypark/sky-gate-works';
import type { Coatings } from '@/plugins/builtin/skypark/sky-gate-finish';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';

let front: Group;
const bow: Matrix4[] = [],
  side: Matrix4[] = [],
  gardens: Matrix4[] = [],
  doors: Matrix4[] = [];
beforeAll(() => {
  const bag = new DisposableBag();
  const works = new Works('hull');
  prows(works, bow, { gardens, doors });
  liner(works, side);
  const paint = bag.track(new MeshBasicMaterial({ side: DoubleSide }));
  front = works.finish({ bag } as ShipContext, new Proxy({} as Coatings, { get: () => paint }));
  front.updateMatrixWorld(true);
  trimHullDraws(front, false);
  return () => bag.dispose();
});

function at(pose: Matrix4, point: Vector3, direction: Vector3, reach: number) {
  const ray = new Raycaster(point.applyMatrix4(pose), direction.transformDirection(pose), 0, reach);
  return ray.intersectObject(front);
}

it('keeps installed units horizontal, watertight around the rolled bow and at human scale', () => {
  for (const y of [-150, -5, 165, 264, 365]) {
    for (const a of [-1.48, -0.76, 0, 0.61, 1.41]) expect(waterline(a, y)[1]).toBeCloseTo(y, 4);
  }
  for (const run of [side, bow]) {
    const axis = new Vector3();
    let lo = Infinity,
      hi = 0,
      tilt = 0,
      skew = 0;
    for (const matrix of run) {
      const e = matrix.elements;
      const width = axis.setFromMatrixColumn(matrix, 0).length() * bayWidth;
      lo = Math.min(width, lo);
      hi = Math.max(width, hi);
      tilt = Math.max(tilt, Math.abs(e[1]), Math.abs(e[9]), Math.abs(e[5] - 1));
      skew = Math.max(
        skew,
        Math.abs(e[0] * e[8] + e[2] * e[10]),
        Math.abs(Math.hypot(e[8], e[10]) - 1),
      );
    }
    expect(lo).toBeGreaterThan(8.08);
    expect(hi).toBeLessThan(8.33);
    expect(tilt).toBeLessThan(1e-6);
    expect(skew).toBeLessThan(1e-6);
  }
});

it('carries a full-width rail and an unobstructed tread past the sliding doors', () => {
  for (const run of [bow, side]) {
    const terrace = run[Math.floor(run.length * 0.41)]!;
    for (const x of [-2.48, -0.25, 0.25, 2.48]) {
      const cast = (y: number) => at(terrace, new Vector3(x, y, 2.1), new Vector3(0, 0, -1), 2.24);
      const door = cast(1.572).find((hit) => hit.object.name.endsWith('rooms'))!;
      expect(door.distance).toBeCloseTo(2.1, 2);
      expect(
        cast(0.62).find((hit) => hit.object.name.endsWith('galleryGlass'))?.distance,
      ).toBeCloseTo(0.52, 1);
      expect(cast(1.112).find((hit) => hit.object.name.endsWith('alloy'))?.distance).toBeCloseTo(
        0.483,
        1,
      );
      expect(cast(1.24).some((hit) => hit.object.name.endsWith('alloy'))).toBe(false);
      const floor = at(terrace, new Vector3(x, 0.45, 0.86), new Vector3(0, -1, 0), 0.7);
      expect(floor[0]?.object.name).toMatch(/teak$/);
      expect(floor[0]?.distance).toBeCloseTo(0.45, 3);
      expect(floor.find((hit) => hit.object.name.endsWith('plate'))).toBeUndefined();
    }
  }
});

it('keeps the visible decking above the hull returns on all three flank levels', () => {
  for (const level of [-51.4, 26.4, 106.4]) {
    const first = side.find((pose) => Math.abs(pose.elements[13] - level) < 0.01)!;
    for (const d of [0.24, 1.32]) {
      const floor = at(first, new Vector3(0, 0.6, d), new Vector3(0, -1, 0), 0.98);
      expect(floor[0]?.object.name).toMatch(/teak$/);
      expect(floor.some((hit) => hit.object.name.endsWith('plate'))).toBe(false);
    }
  }
});

it('aligns the repeated doorways, pressure seams and garden floors', () => {
  const screen = front.getObjectByName('Sky Gate • canopy');
  expect(screen).toBeInstanceOf(Mesh);
  const uv = (screen as Mesh).geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) expect(uv.getX(i)).toBeCloseTo(Math.round(uv.getX(i)), 4);
  const door = doors[Math.floor(doors.length * 0.28)]!;
  const hit = at(door, new Vector3(0.04, 1.42, -0.8), new Vector3(0, 0, 1), 1.1).find((h) =>
    h.object.name.endsWith('rooms'),
  )!;
  expect(hit.distance).toBeCloseTo(0.8, 1);
  expect(Math.abs(((hit.uv!.x * 1248) / bayWidth) % 3)).toBeCloseTo(1.5, 1);
  expect((hit.uv!.y * 912) / storey).toBeCloseTo(1.42 / 3.9, 2);
});

it('supports each garden on paving, with room to walk between the benches', () => {
  const paving = front.getObjectByName('Sky Gate • paving')!;
  expect(paving).toBeInstanceOf(Mesh);
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 0.63);
  const centres = gardens.map((pose) => new Vector3().setFromMatrixPosition(pose));
  let miss = 0,
    nearest = Infinity;
  for (const [i, point] of centres.entries()) {
    ray.ray.origin.copy(point);
    ray.ray.origin.y += 0.35;
    const floor = ray.intersectObject(paving, false)[0];
    miss = Math.max(miss, Math.abs((floor?.distance ?? Infinity) - 0.35));
    for (let j = 0; j < i; j++) nearest = Math.min(nearest, point.distanceToSquared(centres[j]!));
  }
  expect(gardens.length).toBeGreaterThan(300);
  expect(miss).toBeLessThan(0.001);
  expect(Math.sqrt(nearest)).toBeGreaterThanOrEqual(7.5);
});
