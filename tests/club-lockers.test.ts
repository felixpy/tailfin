import { DisposableBag } from '@engine/core/disposable';
import { Box3, Group, Mesh, type Object3D, Raycaster, Vector3 } from 'three/webgpu';
import { describe, expect, it, onTestFinished } from 'vitest';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { addClubLockers } from '@/plugins/sdk/pool/club-lockers';

function changingRoom(id: string) {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const ctx: VehicleContext = {
    id,
    bag,
    lighting: { sunElevation: 32, sunAzimuth: 120 },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
    model: {
      scene: new Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      byName: new Map(),
      getNode: () => undefined,
    },
  };
  const room = new Group();
  addClubLockers(ctx, room);
  room.updateMatrixWorld();
  return room;
}

function hit(room: Group, y: number, z: number) {
  const ray = new Raycaster(new Vector3(4.9, y, z), new Vector3(1, 0, 0));
  return ray.intersectObject(room)[0]?.point.x ?? Infinity;
}

describe('Club changing lockers', () => {
  it('fits the wall recess above the bench and below the cove with valid batched meshes', () => {
    const room = changingRoom('sky-gate');
    const bounds = new Box3().setFromObject(room);
    expect(bounds.min.x).toBeGreaterThanOrEqual(6.56);
    expect(bounds.max.x).toBeLessThanOrEqual(7.04);
    expect(bounds.min.y).toBeGreaterThanOrEqual(1.43);
    expect(bounds.max.y).toBeLessThan(2.68);
    expect(Math.max(-bounds.min.z, bounds.max.z)).toBeLessThan(3.025);
    let meshes = 0;
    const isMesh = (m: Object3D): m is Mesh => m instanceof Mesh;
    room.traverse((m) => {
      if (!isMesh(m)) return;
      meshes++;
      const g = m.geometry;
      for (const name of ['position', 'normal', 'uv', 'color']) {
        const attr = g.getAttribute(name);
        expect(attr.count).toBe(g.getAttribute('position').count);
        expect(attr.array.every(Number.isFinite)).toBe(true);
      }
      const normals = g.getAttribute('normal');
      const n = new Vector3();
      let min = 1;
      for (let i = 0; i < normals.count; i++)
        min = Math.min(min, n.fromBufferAttribute(normals, i).length());
      expect(min).toBeGreaterThan(0.99);
    });
    expect(meshes).toBeGreaterThan(0);
    expect(meshes).toBeLessThanOrEqual(5);
  });
  it.each(['sky-gate', 'corona', 'nadir', 'selene'])(
    'keeps nine doors closed and the folded bay accessible on %s',
    (id) => {
      const room = changingRoom(id);
      const bays = Array.from({ length: 10 }, (_, i) => (i - 4.5) * 0.58);
      const open = bays.filter((z) => hit(room, 1.875, z + 0.12) > 6.9);
      expect(open).toHaveLength(1);
      const center = open[0]!;
      expect(hit(room, 1.63, center + 0.166)).toBeCloseTo(6.925, 2);
      expect(hit(room, 1.971, center + 0.166)).toBeCloseTo(6.934, 2);
      expect(hit(room, 1.875, center + 0.12)).toBeCloseTo(7.014, 2);
      const eye = new Vector3(4.79, 1.554, center + 0.16);
      for (const [x, y] of [
        [6.934, 1.971],
        [6.925, 1.63],
      ] as const) {
        const aim = new Vector3(x, y, center + 0.166);
        const ray = new Raycaster(eye, aim.clone().sub(eye).normalize());
        const first = ray.intersectObject(room)[0];
        expect(first?.point.distanceTo(aim)).toBeLessThan(0.004);
      }
      for (const z of bays.filter((bay) => bay !== center)) {
        expect(hit(room, 1.875, z + 0.12)).toBeCloseTo(6.632, 2);
        expect(hit(room, 1.7, z + 0.152)).toBeLessThan(6.59);
      }
      for (const z of bays) {
        expect(hit(room, 2.462, z)).toBeLessThan(6.66);
        expect(hit(room, 2.441, z)).toBeGreaterThan(6.9);
      }
    },
  );
});
