import { DisposableBag } from '@engine/core/disposable';
import * as T from 'three/webgpu';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { addRescuePost } from '@/plugins/sdk/pool/rescue';
import { headwall } from '@/plugins/sdk/pool/shell-gallery';
import { Shell } from '@/plugins/sdk/pool/shell-parts';

function room(shaft: boolean) {
  const bag = new DisposableBag();
  const ctx: VehicleContext = {
    id: 'sky-gate',
    bag,
    lighting: { sunAzimuth: 261, sunElevation: 17 },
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
  const hall = new T.Group();
  const b = new Shell();
  headwall(b, 5.3);
  const wall = b.assemble(ctx);
  hall.add(wall);
  const post = addRescuePost(ctx, hall, shaft);
  hall.updateMatrixWorld(true);
  return { hall, wall, post, bag };
}

function isBatch(item: T.Object3D): item is T.Mesh<T.BufferGeometry, T.Material> {
  return item instanceof T.Mesh && !Array.isArray(item.material);
}

function hit(object: T.Object3D, x: number, y: number, z: number, direction: 1 | -1) {
  const ray = new T.Raycaster(new T.Vector3(x, y, z), new T.Vector3(0, 0, direction));
  return ray.intersectObject(object)[0];
}

describe.each([false, true])('fixed rescue station, shaft=%s', (shaft) => {
  let station: ReturnType<typeof room>;
  beforeAll(() => {
    station = room(shaft);
    return () => station.bag.dispose();
  });

  it('bears on the actual face of all nine mounting pads along the curved headwall', () => {
    const { wall, post } = station;
    for (const [x, heights] of [
      [-5.583, [1.116, 1.676]],
      [-4.89, [1.116, 1.676]],
      [-5.286, [1.959]],
      [-5.187, [1.959]],
      [-4.692, [1.183]],
      [-4.395, [0.729, 1.752]],
    ] as const) {
      for (const y of heights)
        for (const dx of [-0.016, 0.016])
          for (const dy of [-0.019, 0.019]) {
            const face = hit(wall, x + dx, y + dy, -9, -1);
            const shoe = hit(post, x + dx, y + dy, -9.98, 1);
            expect(face?.object.name).toContain('teak');
            expect(shoe?.object.name).toContain('equipment');
            expect(shoe?.point.z).toBeCloseTo(face!.point.z, 5);
          }
    }
  });

  it('leaves a clear opening in the rigid shell, four reflective seams and a hand-sized pole grip', () => {
    const { post } = station;
    const x = -5.2365,
      y = 1.395,
      z = -9.412;
    expect(hit(post, x, y, -9, -1)).toBeUndefined();
    for (const sign of [-1, 1]) {
      const ray = (dx: number, side: number) =>
        new T.Raycaster(
          new T.Vector3(x + sign * dx, y, z),
          new T.Vector3(sign * side, 0, 0),
        ).intersectObject(post)[0]!;
      expect(ray(0, 1).distance).toBeCloseTo(0.221, 3);
      expect(0.4 - ray(0.4, -1).distance).toBeCloseTo(0.3655, 3);
      expect(hit(post, x + sign * 0.292, y, -9, -1)?.point.z).toBeCloseTo(z + 0.051, 4);
      expect(hit(post, x + sign * 0.292, y, -9.9, 1)?.point.z).toBeCloseTo(z - 0.051, 4);
      for (const vertical of [-1, 1]) {
        const tape = hit(post, x + sign * 0.206, y + vertical * 0.206, -9, -1);
        expect(tape?.point.z).toBeCloseTo(z + 0.0533, 4);
      }
    }
    const width = (level: number) =>
      hit(post, -4.395, level, -9, -1)!.point.z - hit(post, -4.395, level, -9.86, 1)!.point.z;
    expect(width(0.49)).toBeCloseTo(0.0386, 4);
    expect(width(1.41)).toBeCloseTo(0.034, 4);
  });

  it('stays on the dry return, uses opaque shadow casters and keeps the room budget bounded', () => {
    const { hall, post } = station;
    expect(post.parent).toBe(hall);
    const bounds = new T.Box3().setFromObject(post, true);
    expect(bounds.min.x).toBeGreaterThanOrEqual(-5.83);
    expect(bounds.max.x).toBeLessThanOrEqual(-4.2);
    expect(bounds.min.y).toBeGreaterThan(0.16);
    expect(bounds.max.y).toBeLessThan(2.45);
    expect(bounds.max.z).toBeLessThan(-9.18);
    let triangles = 0,
      bytes = 0,
      casters = 0;
    expect(post.children).toHaveLength(3);
    for (const item of post.children) {
      if (!isBatch(item)) throw new Error('Expected one material per batch');
      const g: T.BufferGeometry = item.geometry;
      for (const attr of Object.values(g.attributes)) {
        expect(attr.array.every(Number.isFinite)).toBe(true);
        bytes += attr.array.byteLength;
      }
      triangles += g.index!.count / 3;
      bytes += g.index!.array.byteLength;
      if (!item.material.transparent) casters++;
      expect(item.material.depthWrite).toBe(item.castShadow);
      expect(item.castShadow).toBe(!item.material.transparent);
      expect(item.receiveShadow).toBe(item.castShadow);
    }
    expect(casters).toBe(2);
    expect(triangles).toBeLessThan(20000);
    expect(bytes).toBeLessThan(1000000);
  });
});
