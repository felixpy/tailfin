import { DisposableBag } from '@engine/core/disposable';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { createInflatable } from '@/plugins/sdk/pool/inflatables';
import { poolDrift } from '@/plugins/sdk/pool/pool-drift';
import { createSurface } from '@/plugins/sdk/pool/surface';
import * as T from 'three/webgpu';
import { afterAll, describe, expect, it } from 'vitest';

const bag = new DisposableBag();
const ctx: VehicleContext = {
  id: 'corona',
  lighting: { sunAzimuth: 82, sunElevation: 25 },
  bag,
  sampleElevation: () => 0,
  reduceFlashes: () => false,
  model: {
    scene: new T.Group(),
    byName: new Map(),
    getNode: () => undefined,
    animations: [],
    gltf: {} as Model['gltf'],
  },
};
afterAll(() => bag.dispose());

function equipment(kind: 'ring' | 'ball' | 'board', variant = 0) {
  const root = createInflatable(ctx, kind, variant);
  root.updateMatrixWorld(true);
  const mesh = root.children[0];
  if (!(mesh instanceof T.Mesh) || !(mesh.material instanceof T.MeshStandardNodeMaterial))
    throw Error('Expected a single lit mesh');
  const bounds = new T.Box3().setFromObject(root, true);
  const size = bounds.getSize(new T.Vector3());
  function probe(x: number, z: number, side = 1) {
    return new T.Raycaster(new T.Vector3(x, side, z), new T.Vector3(0, -side, 0)).intersectObject(
      root,
    )[0]?.point.y;
  }
  return {
    root,
    mesh,
    geometry: mesh.geometry as T.BufferGeometry,
    material: mesh.material,
    size,
    bounds,
    probe,
  };
}

describe('Pool inflatables', () => {
  it('keeps the inner opening clear and gathers the vinyl between welded gores', () => {
    const { size, bounds, probe } = equipment('ring');
    expect(size.x).toBeCloseTo(0.94, 2);
    expect(size.z).toBeCloseTo(0.94, 2);
    expect(bounds.min.y).toBeCloseTo(-0.009, 2);
    expect(probe(0, 0)).toBeUndefined();
    expect(probe(-0.194, 0)).toBeUndefined();
    expect(probe(0.225, 0)).toBeDefined();
    const at = (angle: number) => probe(0.338 * Math.sin(angle), 0.338 * Math.cos(angle))!;
    const weld = at(0),
      crown = at(-Math.PI / 12);
    expect(crown - weld).toBeGreaterThan(0.003);
    expect(crown - weld).toBeLessThan(0.01);
    expect(at(Math.PI / 12)).toBeGreaterThan(crown + 0.003);
  });

  it('leaves space for a hand under both grab loops on the sea-green ring', () => {
    const sport = equipment('ring'),
      classic = equipment('ring', 1);
    expect(classic.geometry).toBe(equipment('ring', 2).geometry);
    expect(sport.geometry).not.toBe(classic.geometry);
    expect(sport.material).toBe(classic.material);
    for (const sign of [-1, 1]) {
      const across = (y: number) =>
        new T.Raycaster(new T.Vector3(0, y, 0), new T.Vector3(sign, 0, 0)).intersectObject(
          sport.root,
        );
      expect(across(0.214)).toHaveLength(0);
      expect(across(0.238)[0]?.distance).toBeCloseTo(0.326, 2);
      expect(sport.probe(sign * 0.338, 0)).toBeGreaterThan(0.24);
      expect(classic.probe(sign * 0.338, 0)).toBeLessThan(0.21);
    }
  });

  it('rolls about the ball centre while maintaining shallow displacement', () => {
    const { root, mesh } = equipment('ball');
    expect(mesh.position.y).toBeCloseTo(0.18, 5);
    for (let i = 0; i < 8; i++) {
      mesh.rotation.set(i * 1.5, i * 0.68, i * 0.46);
      const box = new T.Box3().setFromObject(root, true);
      expect(box.min.y).toBeGreaterThan(-0.025);
      expect(box.min.y).toBeLessThan(-0.008);
      expect(Math.abs(box.max.y - 0.375)).toBeLessThan(0.009);
    }
  });

  it('cuts two real handholds through the laminated board, leaving room for the wrists', () => {
    const { size, bounds, probe } = equipment('board');
    expect(size.x).toBeCloseTo(0.306, 5);
    expect(size.z).toBeCloseTo(0.48, 5);
    expect(size.y).toBeCloseTo(0.038, 5);
    expect(bounds.min.y).toBeCloseTo(-0.004, 5);
    for (const side of [1, -1]) {
      for (const sign of [1, -1]) {
        for (const z of [-0.15, -0.11, -0.07]) expect(probe(sign * 0.083, z, side)).toBeUndefined();
        expect(probe(sign * 0.129, -0.11, side)).toBeDefined();
      }
      expect(probe(0, -0.11, side)).toBeDefined();
      expect(probe(0, 0.219, side)).toBeUndefined();
      expect(probe(0.106, 0.219, side)).toBeDefined();
    }
  });

  it.each(['corona', 'sky-gate', 'nadir'])(
    'shares the pool capture and mirror with every floating item on %s',
    (id) => {
      const { rafts } = poolDrift(id);
      expect(rafts.length).toBeGreaterThan(0);
      const surface = createSurface({ ...ctx, id }, false, rafts);
      const { colorNode, opacityNode } = surface.mesh.material;
      const nodes = new Set<T.Node>([colorNode!, opacityNode!]);
      for (const node of nodes) for (const child of node.getChildren()) nodes.add(child);
      const frames = new Set(
        [...nodes].flatMap((n) =>
          'value' in n && n.value instanceof T.FramebufferTexture ? [n.value] : [],
        ),
      );
      expect(frames.size).toBe(1);
      expect([...nodes].filter((n) => n instanceof T.ReflectorNode)).toHaveLength(1);
    },
  );

  it('uses one opaque shadow caster per item and keeps all stock geometry within the pool budget', () => {
    let triangles = 0,
      bytes = 0;
    for (const [kind, variant] of [
      ['ring', 0],
      ['ring', 1],
      ['ball', 2],
      ['board', 1],
    ] as const) {
      const { geometry: g, material, root, mesh } = equipment(kind, variant);
      expect(root.children).toHaveLength(1);
      expect(mesh.castShadow && mesh.receiveShadow).toBe(true);
      expect(material.outputNode).toBeTruthy();
      expect(material.normalNode).toBeTruthy();
      expect(material.roughnessNode).toBeTruthy();
      expect(material.transparent).toBe(false);
      expect(material.depthWrite).toBe(true);
      const other = equipment(kind, variant + 3);
      expect(other.geometry).toBe(g);
      expect(other.material).toBe(material);
      expect(other.mesh).not.toBe(mesh);
      const normal = g.getAttribute('normal'),
        n = new T.Vector3();
      let shortest = 1;
      for (let i = 0; i < normal.count; i++)
        shortest = Math.min(shortest, n.fromBufferAttribute(normal, i).lengthSq());
      expect(shortest).toBeGreaterThan(0.99);
      for (const a of Object.values(g.attributes)) {
        expect(a.array.every(Number.isFinite)).toBe(true);
        bytes += a.array.byteLength;
      }
      bytes += g.index!.array.byteLength;
      triangles += g.index!.count / 3;
    }
    expect(triangles).toBeLessThan(57000);
    expect(bytes).toBeLessThan(1500000);
  });
});
