import { DisposableBag } from '@engine/core/disposable';
import {
  BufferGeometry,
  InstancedMesh,
  LOD,
  Matrix4,
  type Mesh,
  MeshStandardNodeMaterial,
  type Object3D,
  PerspectiveCamera,
  Vector3,
} from 'three/webgpu';
import { float, vec3 } from 'three/tsl';
import { afterAll, expect, it } from 'vitest';
import { hullOccluder } from '@/plugins/builtin/skypark/hull-exposure';
import { winterGarden } from '@/plugins/builtin/skypark/sky-gate-atrium';
import { leaves, spray } from '@/plugins/builtin/skypark/sky-gate-botany';
import type { Coatings } from '@/plugins/builtin/skypark/sky-gate-finish';
import { prows, winterScreens } from '@/plugins/builtin/skypark/sky-gate-prows';
import { spanX } from '@/plugins/builtin/skypark/sky-gate-span';
import { winterChart, winterLight } from '@/plugins/builtin/skypark/sky-gate-winter-light';
import { gardenDetails } from '@/plugins/builtin/skypark/sky-gate-winter-planting';
import { Works } from '@/plugins/builtin/skypark/sky-gate-works';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';

const bag = new DisposableBag();
const ctx = { bag } as ShipContext;
const ashlar = bag.track(new MeshStandardNodeMaterial());
ashlar.colorNode = vec3(1);
ashlar.emissiveNode = vec3(0.09);
const paint = {
  ashlar,
  foliage: leaves(ctx, bag.track(spray())),
  paving: { registerBeds: winterLight(ctx, float(0), vec3(0.5)).register },
} as Coatings;
const poses = Array.from({ length: 54 }, (_, i) =>
  new Matrix4()
    .makeRotationY(0.043 * i)
    .setPosition(1380 + (i % 18) * 16, -5 + 26 * Math.floor(i / 18), -5570 + 0.021 * (i % 18) ** 2),
);
const saved = poses.map((m) => m.clone());
const plants = gardenDetails(ctx, paint, poses);
plants.updateMatrixWorld(true);
afterAll(() => bag.dispose());

type Batch = InstancedMesh<BufferGeometry>;
const instance = (node: Object3D): node is Batch =>
  node instanceof InstancedMesh && node.geometry instanceof BufferGeometry;
const all: Batch[] = [];
plants.traverse((node) => {
  if (instance(node)) all.push(node);
});
const outer = all.filter((o) => !Array.isArray(o.material));
const inner = all.filter((o) => Array.isArray(o.material));
const stamp = (m: Matrix4) => m.elements.map((k) => Math.round(k * 1000)).join(',');
const rows = (layers: Batch[]) =>
  layers
    .flatMap((layer) => {
      return Array.from({ length: layer.count }, (_, i) => {
        const m = new Matrix4();
        layer.getMatrixAt(i, m);
        return stamp(m.premultiply(layer.matrixWorld));
      });
    })
    .toSorted();

it('seats the planters on both curved terraces without moving the supplied frames', () => {
  expect(poses).toEqual(saved);
  const mirror = new Matrix4().makeScale(-1, 1, 1);
  const required = poses
    .flatMap((m) => [stamp(m), stamp(m.clone().premultiply(mirror))])
    .toSorted();
  expect(rows(outer)).toEqual(required);
  expect(rows(inner)).toEqual(required);
  expect(all.some(hullOccluder)).toBe(false);
  expect(gardenDetails(ctx, paint, []).children).toHaveLength(0);
});

it('registers each floor independently and casts from both ends of the actual glazing bars', () => {
  const gardens: Matrix4[] = [];
  prows(new Works('hull'), [], { gardens, doors: [] });
  const chart = winterChart([0, 1, 2].map((n) => gardens.filter((_, i) => i % 3 === n)));
  const { data, width, height } = chart;
  expect(height).toBeGreaterThan(winterChart([]).height);
  expect(new Set(gardens.map((m) => Math.round(m.elements[13]))).size).toBe(6);
  for (const [row, { run, jamb }] of winterScreens().entries()) {
    for (const [i, u] of run.entries()) {
      const offset = (2 * width + row * 256 + 2 * i) * 4;
      for (const h of [0, 1]) {
        const [x, , z] = jamb(u, h);
        expect(data[offset]! + 79 * h * data[offset + 2]!).toBeCloseTo(spanX(x), 3);
        expect(data[offset + 1]! + 79 * h * data[offset + 3]!).toBeCloseTo(z, 3);
      }
    }
  }
  for (const [i, { elements: e }] of gardens.entries()) {
    const variant = 1 + (i % 3);
    const floor = [-150, -124, -98, -5, 21, 47].indexOf(Math.round(e[13]));
    const a = Math.floor((e[12] - 512) / 2);
    const b = Math.floor((e[14] + 6016) / 2);
    const record = 3 * width * 4 + (floor * 64 + Math.floor(b / 16)) * 64 + Math.floor(a / 16);
    const address = data[record]! + (b % 16) * 16 + (a % 16);
    const cell = data[address]! + 3 * width + (6 * 64 * 64) / 4;
    expect(data[4 * cell]).toBeCloseTo(e[12], 3);
    expect(data[4 * cell + 1]).toBeCloseTo(e[14], 3);
    expect(data[4 * cell + 2]).toBeCloseTo(e[0] * variant, 5);
    expect(data[4 * cell + 3]).toBeCloseTo(e[2] * variant, 5);
  }
});

it('closes each garden window sill and head on the sloping end rails', () => {
  for (const { run, jamb } of winterScreens()) {
    const works = new Works();
    const stations = run.slice(3, -3);
    winterGarden(works, stations, jamb);
    const group = works.finish(ctx, new Proxy({} as Coatings, { get: () => ashlar }));
    const rooms = group.getObjectByName('Sky Gate • rooms') as Mesh;
    const p = rooms.geometry.getAttribute('position');
    for (const u of [stations[0]!, stations.at(-1)!]) {
      const [x, y, z] = jamb(u, 0);
      const [topX, topY, topZ] = jamb(u, 1);
      const levels = new Set<number>();
      for (let i = 0; i < p.count; i++) {
        const t = (p.getY(i) - y) / (topY - y);
        const dx = p.getX(i) - spanX(x) - t * (spanX(topX) - spanX(x));
        const dz = p.getZ(i) - z - t * (topZ - z);
        if (Math.hypot(dx, dz) < 0.001) levels.add(Math.round(p.getY(i) * 1000));
      }
      expect(levels.size).toBe(2 * 9);
    }
  }
});

it('preserves the walking envelope, 458 mm seats and registered contact plane on each shared design', () => {
  const trees = new Set(outer.map((o) => o.geometry));
  const close = new Set(inner.map((o) => o.geometry));
  expect(trees.size).toBe(3);
  expect(close.size).toBe(3);
  const heights = new Set<number>();
  let chairs = 0;
  for (const geometry of [...trees, ...close]) {
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    expect(min.y).toBeCloseTo(0, 5);
    expect(max.y).toBeLessThanOrEqual(7.8);
    expect(Math.max(Math.abs(min.x), Math.abs(max.x))).toBeLessThanOrEqual(4);
    expect(Math.max(Math.abs(min.z), Math.abs(max.z))).toBeLessThanOrEqual(2);
  }
  for (const geometry of trees) {
    heights.add(Math.round(geometry.boundingBox!.max.y * 10));
    expect(geometry.index!.count / 3).toBeLessThan(185);
  }
  for (const geometry of close) {
    const count = geometry.index!.count;
    expect(count / 3).toBeLessThan(1650);
    expect(geometry.groups.map((g) => [g.start, g.count, g.materialIndex])).toEqual([
      [0, count - 6, 0],
      [count - 6, 6, 1],
    ]);
    const p = geometry.getAttribute('position');
    for (let j = count - 6; j < count; j++)
      expect(p.getY(geometry.index!.getX(j))).toBeCloseTo(0.005);
    const front = Array.from({ length: p.count }, (_, i) =>
      new Vector3().fromBufferAttribute(p, i),
    ).filter((v) => v.z < -1.38 && v.z > -1.9);
    if (front.length === 0) continue;
    chairs++;
    expect(front.some((v) => Math.abs(v.y - 0.458) < 0.001)).toBe(true);
  }
  expect(heights.size).toBe(3);
  expect(chairs).toBe(2);
});

it('switches the entire close kit per lens and keeps the atlas silhouettes in the middle distance', () => {
  const camera = new PerspectiveCamera(50, 1.6, 0.1, 50000);
  const visible = (d: number, fov = 50) => {
    camera.position.set(1515, -5, -5570 - d);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    const seen: Batch[] = [];
    plants.traverseVisible((node) => {
      if (node instanceof LOD) node.update(camera);
      if (instance(node)) seen.push(node);
    });
    return seen;
  };
  const near = visible(6);
  expect(near.some((o) => inner.includes(o))).toBe(true);
  const middle = visible(220);
  expect(middle.length).toBeGreaterThan(0);
  expect(middle.every((o) => outer.includes(o))).toBe(true);
  expect(visible(220, 7).some((o) => inner.includes(o))).toBe(true);
  expect(visible(4000)).toEqual([]);
  expect(visible(6).map((o) => o.id)).toEqual(near.map((o) => o.id));
});
