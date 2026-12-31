import { DisposableBag } from '@engine/core/disposable';
import {
  type Group,
  type InstancedMesh,
  type LOD,
  Matrix4,
  Mesh,
  MeshStandardNodeMaterial,
  PerspectiveCamera,
  Raycaster,
  Vector3,
} from 'three/webgpu';
import { afterEach, expect, it } from 'vitest';
import { loggias } from '@/plugins/builtin/skypark/sky-gate-loggias';
import { verandaSets } from '@/plugins/builtin/skypark/sky-gate-veranda-sets';
import { Works } from '@/plugins/builtin/skypark/sky-gate-works';
import type { Coatings } from '@/plugins/builtin/skypark/sky-gate-finish';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';

const bags: DisposableBag[] = [];
afterEach(() => {
  for (const bag of bags.splice(0)) bag.dispose();
});

const first = -209;
const building = 2048;
const level = 112;
function fixture() {
  const bag = new DisposableBag();
  bags.push(bag);
  const paint = { trim: bag.track(new MeshStandardNodeMaterial()) } as Coatings;
  const placements: Matrix4[] = [];
  loggias(
    new Works(),
    [
      [building, level, first],
      [building, level, first + 328],
    ],
    3,
    7,
    placements,
  );
  const saved = placements.map((p) => p.clone());
  const sets = verandaSets({ bag } as ShipContext, paint, placements);
  sets.updateMatrixWorld();
  expect(placements).toEqual(saved);
  return sets;
}

function instances(group: Group, layer = 0) {
  const all: Matrix4[] = [];
  for (const cell of group.children) {
    const mesh = cell.children[layer] as InstancedMesh;
    for (let i = 0; i < mesh.count; i++) {
      const local = new Matrix4();
      mesh.getMatrixAt(i, local);
      all.push(local.premultiply(mesh.matrixWorld));
    }
  }
  return all;
}

it('leaves the door, flare and glazed rail clear on both elevations, with the feet on the slab', () => {
  const sets = fixture();
  expect(sets.children).toHaveLength(2);
  const occupied: string[][] = [];
  for (const branch of [0, 1]) {
    const furniture = sets.children[branch] as Group;
    const chairs = instances(furniture);
    const contacts = instances(furniture, 1);
    expect(chairs.length).toBeGreaterThan(14);
    expect(chairs.length).toBeLessThan(48);
    expect(contacts.length).toBe(chairs.length);
    const mesh = furniture.children[0]!.children[0] as InstancedMesh;
    const positions = mesh.geometry.getAttribute('position');
    const rooms = new Set<string>();
    let closest = Infinity,
      widest = 0,
      shallow = Infinity,
      deepest = 0,
      gap = 0;
    const p = new Vector3();
    for (const [i, pose] of chairs.entries()) {
      const each = pose.elements;
      const column = Math.floor((each[14] - first) / 8.2);
      const front = first + (column + 0.5) * 8.2;
      const floor = level + Math.round((each[13] - level) / 5) * 5;
      rooms.add(column + ' / ' + floor);
      for (const [j, v] of contacts[i]!.elements.entries())
        gap = Math.max(gap, Math.abs(v - each[j]!));
      let bottom = Infinity;
      for (let j = 0; j < positions.count; j++) {
        p.fromBufferAttribute(positions, j).applyMatrix4(pose);
        const d = Math.abs(p.x) - building;
        closest = Math.min(closest, Math.abs(p.z - front));
        widest = Math.max(widest, Math.abs(p.z - front));
        shallow = Math.min(shallow, d);
        deepest = Math.max(deepest, d);
        bottom = Math.min(bottom, p.y - floor);
      }
      expect(bottom).toBeCloseTo(0, 4);
    }
    expect(gap).toBeLessThan(0.00001);
    expect(rooms.size).toBe(chairs.length);
    expect(closest).toBeGreaterThan(0.78);
    expect(widest).toBeLessThan(3.15);
    expect(shallow).toBeGreaterThan(0.19);
    expect(deepest).toBeLessThan(1.435);
    occupied.push([...rooms]);
  }
  expect(occupied[0]).not.toEqual(occupied[1]);
});

it('shares one set and footprint per side and hides both in distant views', () => {
  const sets = fixture();
  const camera = new PerspectiveCamera(50, 1.7, 0.1, 12000);
  const batches = sets.children.flatMap((group) => group.children) as LOD[];
  const physical = batches.flatMap((b) => b.children as InstancedMesh[]);
  for (const b of batches) {
    const [main, pad] = b.children as InstancedMesh[];
    expect(pad!.instanceMatrix).toBe(main!.instanceMatrix);
    expect(pad!.renderOrder).toBe(-2);
  }
  expect(new Set(physical.map((m) => m.geometry)).size).toBe(2);
  expect(new Set(physical.map((m) => m.material)).size).toBe(2);
  const count = (x: number, y: number, z: number) => {
    camera.position.set(x, y, z);
    camera.updateMatrixWorld();
    for (const b of batches) {
      b.update(camera);
      expect(b.children[0]!.visible).toBe(b.children[1]!.visible);
    }
    return physical.filter((m) => m.visible).length;
  };
  expect(count(0, 2310, 5900)).toBe(0);
  expect(count(building + 2, level + 2, -105)).toBeGreaterThan(1);
  expect(count(-building - 2, level + 2, -105)).toBeGreaterThan(1);
  expect(count(-building - 340, level, -105)).toBe(0);
});

it('keeps the upper crossbar entirely behind the loaded canvas and closes the table lip', () => {
  const sets = fixture();
  const instance = sets.children[0]!.children[0]!.children[0] as InstancedMesh;
  const test = new Mesh(instance.geometry, instance.material);
  const ray = new Raycaster();
  for (const x of [-0.205, 0.001, 0.228]) {
    for (const y of [0.93, 0.949, 0.962, 0.979, 0.988, 0.995, 1.003, 1.01]) {
      ray.set(new Vector3(x, y, 0.59), new Vector3(0, 0, -1));
      const face = ray.intersectObject(test, false)[0];
      expect(face).toBeDefined();
      expect(Math.abs(face!.uv!.x * 1248 - 8)).toBeLessThan(0.3);
    }
  }
  for (const r of [0.215, 0.222, 0.225, 0.227, 0.232, 0.239]) {
    ray.set(new Vector3(0.695 + r, 0.79, 0.055), new Vector3(0, -1, 0));
    const face = ray.intersectObject(test, false)[0];
    expect(face?.point.y).toBeGreaterThan(0.498);
  }
});
