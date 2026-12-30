import { DisposableBag } from '@engine/core/disposable';
import { Group, Mesh, PerspectiveCamera, Raycaster, Vector3 } from 'three/webgpu';
import { expect, it, vi } from 'vitest';
import { layout as corona } from '@/plugins/builtin/skypark/corona-layout';
import { createJump } from '@/plugins/builtin/skypark/jump';
import { layout as nadir } from '@/plugins/builtin/skypark/nadir-layout';
import { layout as gate } from '@/plugins/builtin/skypark/sky-gate-layout';
import type { Model } from '@/plugins/sdk';

vi.mock('@/plugins/builtin/skypark/poses', () => ({
  createJumper: () => ({ root: new Group(), animate() {} }),
}));
vi.mock('@/plugins/builtin/skypark/canopy', () => ({
  createCanopy: () => ({ root: new Group(), animate() {} }),
}));

it.each([
  ['sky-gate', gate, 1700 / 3.6],
  ['corona', corona, 2000 / 3.6],
  ['nadir', nadir, 1350 / 3.6],
] as const)('%s keeps the launch visible through the moving deck handoff', (id, layout, speed) => {
  const bag = new DisposableBag();
  const ship = new Group();
  ship.position.y = 12000;
  const { action } = createJump(
    {
      id,
      layout,
      bag,
      model: {
        scene: new Group(),
        animations: [],
        gltf: {} as Model['gltf'],
        getNode: () => undefined,
        byName: new Map(),
      },
      lighting: { sunElevation: 27, sunAzimuth: 145 },
      sampleElevation: () => 0,
      reduceFlashes: () => false,
    },
    ship,
  );
  const camera = new PerspectiveCamera(50, 1440 / 700);
  const frame = 1 / 60;
  const velocity = new Vector3(0, 0, -speed);
  const step = () => action.step(frame, velocity, { x: 0, z: 0 }, camera);
  const previous = new Vector3();
  try {
    const pair = (name: string) => {
      const panel = (index: number) => {
        const part = ship.getObjectByName('Jump deck ' + index)?.getObjectByName(name);
        if (!(part instanceof Mesh)) throw new Error('Missing ' + name);
        return part;
      };
      return [panel(1), panel(2)] as const;
    };
    const [lane, other] = pair('Jump surface');
    expect(lane.material).not.toBe(other.material);
    for (const name of ['Brushed rail fittings', 'Powder-coated alloy', 'Baked enamel']) {
      const [upper, lower] = pair(name);
      expect(upper.geometry).toBe(lower.geometry);
      expect(upper.material).toBe(lower.material);
    }
    for (const z of [-11.51, -6.94, -4.3, -2.64]) {
      const origin = lane.localToWorld(new Vector3(0.156, 0.4, z));
      const ray = new Raycaster(origin, new Vector3(0, -1, 0), 0, 0.41);
      const face = ray.intersectObject(lane);
      expect(face).toHaveLength(1);
      expect(face[0]!.distance).toBeCloseTo(0.4, 5);
      expect(face[0]!.uv?.y).toBeCloseTo(-z / 12, 5);
    }
    for (const index of [0, 1] as const) {
      for (const view of [1, 3, 4, 5]) {
        action.trigger(false);
        action.choose!('roll', index);
        action.choose!('pitch', index);
        action.selectView!(view);
        step();
        ship.updateMatrixWorld(true);
        const pelvis = action.pilot!.position;
        for (const dx of [0, -62, 62]) {
          action.orbit(dx, 0);
          action.step(0, velocity, { x: 0, z: 0 }, camera);
          const direction = pelvis.clone().sub(camera.position);
          const far = direction.length();
          const ray = new Raycaster(camera.position, direction.normalize(), camera.near, far);
          expect(ray.intersectObject(ship.children[index]!, true)).toHaveLength(0);
        }

        previous.copy(camera.position).addScaledVector(velocity, frame);
        action.trigger(false);
        ship.position.addScaledVector(velocity, frame);
        step();
        expect(camera.position.distanceTo(previous)).toBeLessThan(0.25);

        previous.subVectors(camera.position, pelvis);
        let peak = 0;
        for (let i = 1; i < 170; i++) {
          ship.position.addScaledVector(velocity, frame);
          step();
          const offset = camera.position.clone().sub(pelvis);
          peak = Math.max(peak, previous.distanceTo(offset));
          previous.copy(offset);
        }
        expect(peak, 'view ' + view).toBeLessThan(0.6);
        expect(action.status().phase).toBe('flight');
        action.reset();
      }
    }
  } finally {
    bag.dispose();
  }
});
