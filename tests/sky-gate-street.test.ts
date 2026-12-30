import { DisposableBag } from '@engine/core/disposable';
import {
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  type Matrix4,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
} from 'three/webgpu';
import { expect, it } from 'vitest';
import { CellPlacement } from '@/plugins/builtin/skypark/proximity';
import { bayWidth, cabins, foldMarker, storey } from '@/plugins/builtin/skypark/sky-gate-cabins';
import type { Coatings } from '@/plugins/builtin/skypark/sky-gate-finish';
import { galleries } from '@/plugins/builtin/skypark/sky-gate-gallery';
import { terraceDetails } from '@/plugins/builtin/skypark/sky-gate-loggias';
import { hullShift } from '@/plugins/builtin/skypark/sky-gate-span';
import { Works } from '@/plugins/builtin/skypark/sky-gate-works';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import { indexStaticRaycasts } from './static-raycasts';

function fixture(bag: DisposableBag) {
  const material = bag.track(new MeshBasicMaterial({ side: DoubleSide }));
  const paint = new Proxy({} as Coatings, { get: () => material });
  return { ctx: { bag } as ShipContext, paint };
}

it.each([-1, 1])('sets out the guard in metres around the bends of street %i', (side) => {
  const bag = new DisposableBag();
  try {
    const w = new Works();
    const { ctx, paint } = fixture(bag);
    const hall = storey * 2;
    const wall = [
      [-17.8, 0],
      [-3.3, 18.1],
      [2.25, 32.3],
      [18.6, 42.4],
      [38.2, 44.7],
    ].map(([x, z]) => new Vector3(x! * side, hall + 0.68, z));
    cabins(
      w,
      wall.map((_, i) => i),
      (i, y, d) => [wall[i]!.x - side * d, y, wall[i]!.z],
      {
        height: 60,
        lobby: true,
        flip: side < 0,
        offset: 0,
      },
    );
    const group = w.finish(ctx, paint);
    group.updateMatrixWorld();
    const guard = group.getObjectByName('Sky Gate • crystal')!;
    for (let i = 1; i < wall.length; i++) {
      const a = wall[i - 1]!,
        b = wall[i]!;
      const normal = new Vector3(a.z - b.z, 0, b.x - a.x).normalize().multiplyScalar(side);
      for (const t of [0.34, 0.68]) {
        const door = a.clone().lerp(b, t);
        const origin = door.clone().addScaledVector(normal, 3);
        const ray = new Raycaster(origin, normal.clone().negate(), 0, 4);
        const hit = ray.intersectObject(guard)[0]!;
        expect(3 - hit.distance).toBeCloseTo(1.78, 4);
        const uv = hit.uv!;
        const tucked = hit.point.clone().add(new Vector3((uv.x - foldMarker) * 16, 0, uv.y));
        expect(tucked.sub(door).dot(normal)).toBeCloseTo(-0.153, 3);
      }
    }
  } finally {
    bag.dispose();
  }
});

it('keeps one unbroken riser between the suites and a clear guard below each transom', () => {
  const bag = new DisposableBag();
  try {
    const w = new Works();
    const { ctx, paint } = fixture(bag);
    const centres: number[] = [];
    const hall = storey * 2;
    cabins(w, [0, 2.55 * bayWidth, 24 * bayWidth], (z, y, d) => [-d, y, z], {
      height: 60,
      lobby: true,
      flip: false,
      offset: 0,
      joinery(a, b, rise, floors) {
        expect(a[1]).toBeCloseTo(hall);
        expect(rise).toBeCloseTo(5);
        expect(floors).toBe(9);
        centres.push((a[2] + b[2]) / 2);
      },
    });
    const group = w.finish(ctx, paint);
    group.updateMatrixWorld();
    const front = (y: number, z: number) =>
      new Raycaster(new Vector3(-5, y, z), new Vector3(1, 0, 0), 0, 10).intersectObject(group)[0]!;
    const pier = 12.5 * bayWidth;
    expect(centres).toHaveLength(23);
    expect(centres.every((z) => Math.abs(z - pier) > bayWidth / 2)).toBe(true);
    for (const side of [-1, 1]) {
      const bay = pier + side * bayWidth;
      const wall = front(hall + 2.1, pier + side * 0.03);
      const shoulder = front(hall + 2.1, pier + side * 2.3);
      expect(wall.object.name).toMatch(/ceramic$/);
      expect(shoulder.distance).toBeLessThan(wall.distance);
      expect(front(hall + 2.1, bay).object.name).toMatch(/rooms$/);
      const glass = front(hall + 0.68, bay);
      expect(glass.object.name).toMatch(/crystal$/);
      expect(glass.point.x).toBeCloseTo(-1.78, 3);
      const beam = front(hall + 15 - 0.49, bay);
      const sill = front(hall + 5 - 0.23, bay);
      expect(beam.object.name).toMatch(/ceramic$/);
      expect(sill.object.name).toMatch(/ceramic$/);
      expect(beam.distance).toBeLessThan(sill.distance - 0.6);
      expect(sill.distance).toBeLessThan(glass.distance);
    }
  } finally {
    bag.dispose();
  }
});

it('seats the detail kit on the actual curved glazing and keeps each range local to one street', () => {
  const bag = new DisposableBag();
  try {
    const { ctx, paint } = fixture(bag);
    const w = new Works('hull');
    const placements: Matrix4[] = [];
    w.cantilever(hullShift, (stage) => galleries(stage, placements));
    const front = w.finish(ctx, paint);
    front.updateMatrixWorld();
    const glass = front.getObjectByName('Sky Gate • rooms')!;
    const soffits = front.getObjectByName('Sky Gate • ceramic')!;
    indexStaticRaycasts(glass);
    indexStaticRaycasts(soffits);
    const trim = terraceDetails(ctx, paint, placements, false);
    const banks = trim.children.flatMap((g) => g.children);
    expect(placements.length).toBeGreaterThan(14000);
    expect(placements.length).toBeLessThan(21000);
    expect(banks.length).toBeLessThan(1200);
    let installed = 0;
    for (const bank of banks) {
      const kit = bank.children[0];
      if (!(kit instanceof InstancedMesh)) throw new Error('Expected an instanced window kit');
      if (!('instanceCell' in kit && kit.instanceCell instanceof InstancedBufferAttribute))
        throw new Error('Missing suite light addresses');
      for (const i of [0, kit.count - 1]) {
        const suite = placements[(installed + i) % placements.length]!;
        if (!(suite instanceof CellPlacement)) throw new Error('Missing suite');
        expect(kit.instanceCell.getX(i)).toBe(suite.column);
        expect(kit.instanceCell.getY(i)).toBe(suite.row);
      }
      installed += kit.count;
      expect(kit.boundingSphere!.radius).toBeLessThan(100);
    }
    expect(installed).toBe(2 * placements.length);
    for (let i = 0; i < placements.length; i += 163) {
      const transform = placements[i]!;
      if (!(transform instanceof CellPlacement)) throw new Error('Missing suite');
      const ray = new Vector3(0, 0, -1).transformDirection(transform);
      const top = new Vector3(3.63, 4.543, 0.63).applyMatrix4(transform);
      const cap = new Raycaster(
        top.clone().add(new Vector3(0, -0.1, 0)),
        new Vector3(0, 1, 0),
        0,
        0.2,
      ).intersectObject(soffits)[0]!;
      expect(top.y - cap.point.y).toBeGreaterThanOrEqual(0);
      expect(top.y - cap.point.y).toBeLessThan(0.01);
      for (const x of [-3.2, 0, 3.2]) {
        const origin = new Vector3(x, 2.1, 1).applyMatrix4(transform);
        const hit = new Raycaster(origin, ray, 0, 2).intersectObject(glass)[0];
        expect(hit?.distance).toBeCloseTo(1, 1);
        expect(Math.floor((hit!.uv!.x * 1248) / bayWidth)).toBe(transform.column);
        expect(Math.floor((hit!.uv!.y * 912) / storey)).toBe(transform.row);
      }
    }
  } finally {
    bag.dispose();
  }
});
