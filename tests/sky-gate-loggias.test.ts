import { DisposableBag } from '@engine/core/disposable';
import {
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
} from 'three/webgpu';
import { expect, it, onTestFinished } from 'vitest';
import type { Coatings } from '@/plugins/builtin/skypark/sky-gate-finish';
import { CellPlacement } from '@/plugins/builtin/skypark/proximity';
import { bayWidth, storey } from '@/plugins/builtin/skypark/sky-gate-cabins';
import { Works } from '@/plugins/builtin/skypark/sky-gate-works';
import { loggias, terraceDetails } from '@/plugins/builtin/skypark/sky-gate-loggias';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';

function sample(guards: boolean) {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const material = bag.track(new MeshBasicMaterial({ side: DoubleSide }));
  const paint = { trim: material, terraceTrim: material } as unknown as Coatings;
  const group = terraceDetails({ bag } as ShipContext, paint, [new Matrix4()], guards);
  const kit = group.getObjectByProperty('isInstancedMesh', true);
  if (!(kit instanceof InstancedMesh)) throw new Error('Missing terrace hardware');
  const mesh = new Mesh(kit.geometry, material);
  return (p: Vector3, d: Vector3, stop: number) =>
    new Raycaster(p, d, 0, stop).intersectObject(mesh).map((h) => h.point);
}

it('carries the room behind each curved sunshade into both mirrored kit buffers and their clones', () => {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const ctx = { bag } as ShipContext;
  const material = bag.track(new MeshBasicMaterial({ side: DoubleSide }));
  const paint = new Proxy({} as Coatings, { get: () => material });
  const w = new Works();
  const poses: CellPlacement[] = [];
  loggias(
    w,
    [
      [0, 0, -24.6],
      [1.1, 0, 0],
      [3, 0, 24.6],
    ],
    3,
    37,
    poses,
  );
  const glass = w.finish(ctx, paint).getObjectByName('Sky Gate • rooms')!;
  const trim = terraceDetails(ctx, paint, poses);
  expect(poses).toHaveLength(18);
  const addresses = poses.map((pose) => {
    const start = new Vector3(0, 2, 0.9).applyMatrix4(pose);
    const direction = new Vector3(0, 0, -1).transformDirection(pose);
    const uv = new Raycaster(start, direction, 0, 1.2).intersectObject(glass)[0]!.uv!;
    return [Math.floor((uv.x * 1248) / bayWidth), Math.floor((uv.y * 912) / storey)];
  });
  for (const hull of [trim, trim.clone()]) {
    for (const side of hull.children) {
      const kit = side.getObjectByProperty('isInstancedMesh', true)!;
      if (!('instanceCell' in kit && kit.instanceCell instanceof InstancedBufferAttribute))
        throw new Error('Missing suite light addresses');
      expect(Array.from(kit.instanceCell.array)).toEqual(addresses.flat());
    }
  }
});

it.each([true, false])('keeps sunshade mounts under a closed face (deck rail: %s)', (guards) => {
  const trace = sample(guards);
  for (const x of [-3.747, -2.05, 0, 2.05, 3.747]) {
    for (const z of [0.14, 0.31, 0.53]) {
      const top = 3.477 - (z - 0.07) * (0.374 / 0.57);
      const bottom = 3.407 - (z - 0.07) * (0.354 / 0.57);
      const hits = trace(new Vector3(x, 3.84, z), new Vector3(0, -1, 0), 0.92);
      expect(hits[0]!.y).toBeCloseTo(top, 4);
      const last = hits.at(-1)!.y;
      expect(last).toBeLessThan(bottom - 0.025);
      expect(last).toBeGreaterThan(bottom - 0.16);
      const hinge = trace(new Vector3(x, 3.28, 0.13), new Vector3(0, 0, -1), 0.14);
      expect(hinge.some((p) => p.z > 0.09)).toBe(true);
      expect(hinge.some((p) => p.z < 0.06)).toBe(true);
    }
  }
});

it('encloses the continuous rail inside the bronze cap away from the supports', () => {
  const trace = sample(true);
  for (const x of [-3.55, -1.83, 0, 1.79, 3.32]) {
    for (const y of [1.083, 1.11, 1.144]) {
      const cap = trace(new Vector3(x, y, 1.71), new Vector3(0, 0, -1), 0.2);
      expect(cap[0]!.z).toBeGreaterThan(1.594 + 0.016);
      expect(cap.at(-1)!.z).toBeLessThan(1.594 - 0.02);
    }
  }
});
