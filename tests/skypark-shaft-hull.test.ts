import { DisposableBag } from '@engine/core/disposable';
import { Box3, Group, Mesh, Raycaster, Vector3 } from 'three/webgpu';
import { expect, it } from 'vitest';
import { attachShaftHull } from '@/plugins/builtin/skypark/shaft-hull';
import { depthBerths } from '@/plugins/builtin/skypark/pool-berths';
import {
  axis,
  bed,
  ledge,
  pitch,
  shoulder,
  thickness,
  wetFace,
} from '@/plugins/sdk/pool/shaft-parts';
import type { Model, VehicleContext } from '@/plugins/sdk';

it.each(['sky-gate', 'corona', 'nadir'] as const)(
  'aligns the five pressure windows with the %s well',
  (id) => {
    const bag = new DisposableBag();
    const ctx: VehicleContext = {
      bag,
      id,
      exteriorOnly: true,
      lighting: { sunAzimuth: 215, sunElevation: 42 },
      reduceFlashes: () => false,
      sampleElevation: () => 0,
      model: {
        scene: new Group(),
        animations: [],
        gltf: {} as Model['gltf'],
        getNode: () => undefined,
        byName: new Map(),
      },
    };
    try {
      const root = new Group();
      const room = new Group();
      const berth = depthBerths[id];
      room.name = 'Dive shaft shell';
      room.position.fromArray(berth.origin);
      room.rotation.y = berth.yaw;
      root.add(room);
      attachShaftHull(ctx, root);
      attachShaftHull(ctx, root);
      root.updateMatrixWorld();
      expect(room.children).toHaveLength(1);
      const [mesh] = room.children[0]!.children;
      if (!(mesh instanceof Mesh)) throw new Error('Missing well');
      expect(mesh.parent!.children).toHaveLength(1);
      const box = new Box3().setFromObject(mesh);
      const centre = box.getCenter(new Vector3());
      const mount =
        id === 'sky-gate' ? new Vector3(-2005, -1058, 3860) : new Vector3(...berth.origin);
      expect(centre.x).toBeCloseTo(mount.x + axis * Math.sin(berth.yaw), 3);
      expect(centre.z).toBeCloseTo(mount.z + axis * Math.cos(berth.yaw), 3);
      expect(box.max.y).toBeCloseTo(mount.y + ledge, 3);
      box.applyMatrix4(room.matrixWorld.clone().invert());
      expect(box.max.x - box.min.x).toBeCloseTo(18.6, 4);
      expect(box.max.y).toBeCloseTo(ledge);
      expect(box.min.y).toBeLessThan(bed);
      const sight = (x: number, y: number, z = axis) => {
        const eye = room.localToWorld(new Vector3(x, y, z));
        const target = room.localToWorld(new Vector3(0, y, z));
        const hit = new Raycaster(eye, target.sub(eye).normalize(), 0, 12).intersectObject(
          root,
        )[0]!;
        return room.worldToLocal(hit.point).x;
      };
      for (let i = 0; i < 5; i++) {
        const y = shoulder - (i + 0.5) * pitch;
        expect(sight(-16, y)).toBeCloseTo(-wetFace - thickness, 3);
        expect(sight(-16, y + 2.1)).toBeGreaterThan(-wetFace - thickness);
        expect(sight(16, y)).toBeLessThan(wetFace + thickness);
        expect(sight(-16, y, axis + 2.09)).toBeGreaterThan(-9);
      }
    } finally {
      bag.dispose();
    }
  },
);
