import { DisposableBag } from '@engine/core/disposable';
import {
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
  type BufferGeometry,
  type Group,
} from 'three/webgpu';
import { beforeAll, expect, it } from 'vitest';
import type { Coatings } from '@/plugins/builtin/skypark/sky-gate-finish';
import { foremast } from '@/plugins/builtin/skypark/sky-gate-foremast';
import { bow, buildHull } from '@/plugins/builtin/skypark/sky-gate-hull';
import { spanX } from '@/plugins/builtin/skypark/sky-gate-span';
import { Works } from '@/plugins/builtin/skypark/sky-gate-works';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import { indexStaticRaycasts } from './static-raycasts';

let rig: Group;
let hull: Group;
beforeAll(() => {
  const bag = new DisposableBag();
  const material = bag.track(new MeshBasicMaterial({ side: DoubleSide }));
  const finish = (build: (w: Works) => void) => {
    const w = new Works('hull');
    build(w);
    const group = w.finish(
      { bag } as ShipContext,
      new Proxy({} as Coatings, { get: () => material }),
    );
    group.updateMatrixWorld();
    indexStaticRaycasts(group);
    return group;
  };
  rig = finish(foremast);
  hull = finish(buildHull);
  return () => bag.dispose();
});

it.each([-1, 1])('beds every chord of the %i fairing into the rendered nose plating', (side) => {
  const [x, y, z] = bow(side * 0.72, 471, -1);
  const yard = new Vector3(spanX(x), y + 50, z);
  const down = new Vector3(0, -1, 0);
  const rim = (i: number) => {
    const a = ((i - 0.5) * Math.PI) / 16;
    return new Vector3(17.76 * Math.sin(a) * (1 - 0.22 * Math.cos(a)), 0, 32 * Math.cos(a));
  };
  const heights = [];
  for (let i = 0; i < 32; i++) {
    for (const t of [0.1, 0.5, 0.9]) {
      const edge = rim(i).lerp(rim(i + 1), t);
      const from = yard.clone().add(edge);
      from.z += 8.8;
      const [surface] = new Raycaster(from, down, 0, 100).intersectObject(hull);
      expect(surface?.object.name).toMatch(/plate$/);
      heights.push(surface!.point.y);
      const axis = edge.normalize().negate();
      for (const offset of [-0.06, 0.08]) {
        const origin = surface!.point.clone().addScaledVector(axis, -0.3);
        origin.y += offset;
        const [seal] = new Raycaster(origin, axis, 0, 0.6).intersectObject(rig);
        expect(seal?.object.name).toMatch(/alloy$/);
        expect(seal!.distance).toBeCloseTo(0.3, 3);
      }
    }
  }
  expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(17);
});

it.each([-1, 1])(
  'encloses the %i pulse in a clear lens and caps the mast at its original height',
  (side) => {
    const [x, y, z] = bow(side * 0.72, 471, -1);
    const probe = (h: number) =>
      new Raycaster(
        new Vector3(spanX(x) + 9, y + h, z + 0.043),
        new Vector3(-1, 0, 0),
        0,
        18,
      ).intersectObject(rig);
    const lamp = probe(148);
    expect(lamp.map((hit) => hit.object.name.split(' • ')[1])).toEqual([
      'crystal',
      'pulse',
      'pulse',
      'crystal',
    ]);
    expect(lamp[1]!.distance - lamp[0]!.distance).toBeCloseTo(0.39, 2);
    const [cap] = new Raycaster(
      new Vector3(spanX(x) + 0.04, y + 155, z - 0.07),
      new Vector3(0, -1, 0),
      0,
      12,
    ).intersectObject(rig);
    expect(cap?.object.name).toMatch(/alloy$/);
    expect(cap!.point.y).toBeCloseTo(y + 151, 2);
    expect(probe(31)[0]!.distance + 2).toBeLessThan(probe(118)[0]!.distance);
  },
);

it('seats every stay inside the metal lips and outside the optical glass', () => {
  const [x, y, z] = bow(0.72, 471, -1);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4;
    const outward = new Vector3(Math.sin(a), 0, Math.cos(a));
    const probe = (h: number) => {
      const from = new Vector3(spanX(x), y + h, z).addScaledVector(outward, 3);
      return new Raycaster(from, outward.clone().negate(), 0, 1.2).intersectObject(rig);
    };
    const [outer, inner, lens] = probe(148.24);
    expect(outer?.object.name).toMatch(/alloy$/);
    expect(inner?.object.name).toMatch(/alloy$/);
    expect(lens?.object.name).toMatch(/crystal$/);
    expect(lens!.distance - inner!.distance).toBeGreaterThan(0.004);
    for (const h of [145.86, 150.31]) {
      const [lip, stay] = probe(h);
      expect(stay?.distance).toBeCloseTo(outer!.distance, 3);
      expect(lip!.distance + 0.007).toBeLessThan(stay!.distance);
    }
  }
});

it('fits the four assemblies into the existing flank finishes and triangle budget', () => {
  let count = 0;
  for (const child of rig.children) {
    expect(child.name).toMatch(/^Sky Gate • (alloy|plate|pulse|crystal)$/);
    if (child instanceof Mesh) count += (child.geometry as BufferGeometry).index!.count / 3;
  }
  expect(count * 2).toBeLessThan(20000);
});
