import { type BufferGeometry, Group, Mesh, Raycaster, Vector3 } from 'three/webgpu';
import { expect, it, onTestFinished } from 'vitest';
import { bayStep } from '@/plugins/builtin/skypark/nadir-conservatory';
import { Frame, polar } from '@/plugins/builtin/skypark/nadir-frame';
import { layout } from '@/plugins/builtin/skypark/nadir-layout';
import { apron } from '@/plugins/builtin/skypark/nadir-quay';
import { at } from '@/plugins/builtin/skypark/nadir-apron-layout';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import { DisposableBag, type Model } from '@/plugins/sdk';

function port() {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const ctx: ShipContext = {
    id: 'nadir',
    layout,
    bag,
    lighting: { sunElevation: 33, sunAzimuth: 122 },
    model: {
      scene: new Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      getNode: () => undefined,
      byName: new Map(),
    },
    sampleElevation: () => 0,
    reduceFlashes: () => true,
  };
  const frame = new Frame(ctx);
  apron(frame, 0);
  const bay = frame.assemble();
  bay.updateMatrixWorld(true);
  return bay;
}

it('keeps the 70 m lane in the hangar open up to the terminal and the tender on the apron', () => {
  const bay = port();
  const facing = new Vector3(0, 0, 1);
  for (const x of [-35, 0, 35]) {
    for (const y of [793.22, 800, 810, 825]) {
      const ray = new Raycaster(polar(0, [915, y, x]), facing, 0, 165);
      expect(ray.intersectObject(bay).map((hit) => hit.object.name)).toEqual([]);
    }
  }
  const deck = bay.getObjectByName('Hangar deck')!;
  const tires = bay.getObjectByName('Recesses');
  if (!(tires instanceof Mesh)) throw new Error('Missing undercarriage');
  const positions = (tires.geometry as BufferGeometry).getAttribute('position');
  const point = new Vector3();
  const wheel = (u: number, y: number, x: number) => {
    const centre = polar(0, at(u, y, x));
    const ray = new Raycaster(centre, new Vector3(0, -1, 0), 0, 2);
    const [floor] = ray.intersectObject(deck);
    let bottom = Infinity;
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i);
      if (Math.hypot(point.x - centre.x, point.z - centre.z) < 0.31)
        bottom = Math.min(bottom, point.y);
    }
    expect(bottom).toBeCloseTo(floor!.point.y, 2);
  };
  for (const side of [-1, 1]) {
    for (const u of [-3.93, -1.89]) for (const x of [4.58, 5.42]) wheel(u, -5.73, side * x);
    wheel(19.18, -5.97, 0.37 * side);
  }
});

it('places the waiting seats on both levels inside the atrium and on the side terraces', () => {
  const bay = port();
  expect(bay.getObjectByName('Terraces · planted canopy')).toBeUndefined();
  const down = new Vector3(0, -1, 0);
  for (const side of [-1, 1]) {
    for (const [i, r, x, floor] of [
      [4, 736.04, 2.7, 822.2],
      [4, 729.59, 2.7, 829.16],
      [9, 739.15, 0, 822.2],
    ] as const) {
      const b = side * i * bayStep;
      const seat = new Raycaster(polar(b, [r, floor + 1.38, x]), down, 0, 1.6);
      const hits = seat.intersectObject(bay);
      expect(hits[0]?.object.name).toBe('White ceramic');
      expect(hits[0]?.point.y).toBeCloseTo(floor + 0.47, 3);
      expect(hits[1]?.point.y).toBeCloseTo(floor + 0.32, 3);
      expect(hits.at(-1)?.point.y).toBeCloseTo(floor, 3);
      const view = new Raycaster(polar(b, [748, floor + 2.1, x + 0.81]), polar(b, [-1, 0]), 0, 24);
      const pane = view.intersectObject(bay)[0]!;
      expect(pane.object.name).toBe('Nadir · laminated gallery glazing');
      const radius = Math.hypot(pane.point.x, pane.point.z);
      expect(i === 4 ? radius - r : r - radius).toBeGreaterThan(5);
    }
  }
});
