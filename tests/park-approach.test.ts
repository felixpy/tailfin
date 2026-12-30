import { DisposableBag } from '@engine/core/disposable';
import { Group, Raycaster, Vector3 } from 'three/webgpu';
import { expect, it } from 'vitest';
import manifest from '@/plugins/builtin/skypark/manifest';
import { berths } from '@/plugins/builtin/selene/capsule-deck';
import type { Model, VehicleContext } from '@/plugins/sdk';

it.each(['sky-gate', 'corona', 'nadir'] as const)(
  'seats the recovery foundation on %s without breaching the pad',
  async (id) => {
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
      const { createVehicle } = await manifest.vehicles[id].load();
      const { exterior } = createVehicle(ctx);
      exterior.updateMatrixWorld(true);
      const ray = new Raycaster(new Vector3(0, 5000, 0), new Vector3(0, -1, 0));
      const [x, y, z] = berths[id];
      for (const [dx, dz] of [
        [0, 0],
        [34, 0],
        [-34, 0],
        [0, 34],
        [0, -34],
      ] as const) {
        ray.ray.origin.set(x + dx, 5000, z + dz);
        const hit = ray.intersectObject(exterior, true)[0]!;
        expect(y - hit.point.y).toBeGreaterThan(6);
        expect(y - hit.point.y).toBeLessThan(16);
      }
    } finally {
      bag.dispose();
    }
  },
  18000,
);
