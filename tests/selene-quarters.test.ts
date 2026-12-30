// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as linen from '@/plugins/sdk/deck/linen';
import { DisposableBag } from '@engine/core/disposable';
import {
  Box3,
  CanvasTexture,
  DataTexture,
  Group,
  Mesh,
  MeshStandardNodeMaterial,
  type Node,
  PerspectiveCamera,
  Raycaster,
  TextureNode,
  Vector2,
  Vector3,
  WebGPURenderer,
  WGSLNodeBuilder,
} from 'three/webgpu';
import { afterAll, beforeAll, expect, it, onTestFinished, vi } from 'vitest';
import { createRoom } from '@/plugins/builtin/selene/room';
import { createFurniture } from '@/plugins/builtin/selene/furniture';
import { quartersWalk } from '@/plugins/builtin/selene/quarters';
import type { Model, VehicleContext } from '@/plugins/sdk';

const bag = new DisposableBag();
const set = new Group();

beforeAll(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const ctx: VehicleContext = {
    id: 'selene',
    bag,
    model: {
      scene: new Group(),
      animations: [],
      byName: new Map(),
      gltf: {} as Model['gltf'],
      getNode: () => undefined,
    },
    lighting: { sunElevation: 12, sunAzimuth: 294 },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
  };
  const raw = gunzipSync(readFileSync('src/plugins/sdk/deck/linen.bin'));
  const panels = linen.decodeLinen(new Int16Array(raw.buffer, raw.byteOffset, raw.length / 2));
  if (!panels) throw new Error('Invalid berth fabrics');
  const swap = vi.spyOn(linen, 'loadLinen').mockImplementation((_ctx, place) => place(panels));
  const furniture = createFurniture(ctx);
  swap.mockRestore();
  const quarters = createRoom(ctx, furniture.root);
  set.add(furniture.root, quarters.root);
  set.updateMatrixWorld(true);
});
afterAll(() => {
  bag.dispose();
  vi.restoreAllMocks();
});

it('keeps the entrance and close views clear up to the observation glass', () => {
  for (const z of [2.1, -2.55]) {
    const eye = new Vector3(0, 1.56, z);
    for (const x of [-1.95, 0, 1.95]) {
      const ray = new Raycaster(eye, new Vector3(x, 0, -3.49 - z).normalize());
      const hits = ray.intersectObject(set);
      expect(hits[0]?.object.name).toBe('Selene · berth pressure window');
      expect(hits[0]?.point.z).toBeCloseTo(-3.49, 3);
    }
  }
});

it('keeps the handholds outside the hatch opening and the scuff plate below the sliding seal', () => {
  const aft = new Vector3(0, 0, 1);
  for (const side of [-1, 1]) {
    const h = new Raycaster(new Vector3(side * 0.871, 1.295, 2.8), aft).intersectObject(set);
    expect(h[0]!.point.z).toBeCloseTo(3.156, 3);
    expect(h[1]!.point.z - h[0]!.point.z).toBeGreaterThan(0.1);
    const passage = new Raycaster(new Vector3(side * 0.732, 1.295, 2.8), aft, 0, 0.68);
    expect(passage.intersectObject(set)).toHaveLength(0);
    const step = new Raycaster(new Vector3(side * 0.218, 0.11, 3.245), new Vector3(0, -1, 0));
    expect(step.intersectObject(set)[0]!.point.y).toBeCloseTo(0.0067, 4);
  }
});

it('joins the worn deck faces to the rolled edges without a second skin at floor height', () => {
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 0.001);
  for (const side of [-1, 1]) {
    for (const z of [-2.8, -1.4, 0, 1.4, 2.8]) {
      for (const x of [0.016, 0.318]) {
        ray.ray.origin.set(side * x, 0.0005, z + 0.097);
        const hits = ray.intersectObject(set);
        expect(hits).toHaveLength(1);
        expect(hits[0]!.point.y).toBeCloseTo(0, 5);
      }
    }
  }
});

it('secures the Phillips driver at the bench and leaves its centre rack clip empty', () => {
  const rack = (z: number) =>
    new Raycaster(new Vector3(2.88, 1.512, z), new Vector3(1, 0, 0)).intersectObject(set)[0]!.point
      .x;
  expect(rack(1.294)).toBeGreaterThan(3.19);
  for (const z of [1.191, 1.397]) expect(rack(z)).toBeLessThan(3.09);
  const bench = (x: number, z = 0) => {
    const at = new Vector3(
      2.589 - x * Math.sin(0.096) - z * Math.cos(0.096),
      1.1,
      0.099 + x * Math.cos(0.096) - z * Math.sin(0.096),
    );
    return new Raycaster(at, new Vector3(0, -1, 0)).intersectObject(set);
  };
  const keeper = bench(0.067, 0.011);
  expect(keeper[0]!.object).toHaveProperty('material.name', 'Selene · woven upholstery');
  expect(keeper[1]!.object).toHaveProperty('material.name', 'Selene · work surfaces and fittings');
  expect(keeper[0]!.point.y - keeper[1]!.point.y).toBeCloseTo(0.0023, 3);
  for (const z of [-0.006, 0.004, 0.01]) {
    const cap = bench(0.109, z).filter((hit) => hit.point.y > 0.85);
    expect(cap).toHaveLength(1);
  }
  expect(bench(-0.068)[0]!.point.y).toBeCloseTo(0.8448, 4);
  expect(bench(-0.148)[0]!.point.y).toBeCloseTo(0.8497, 4);
  expect(bench(0.138, 0.024)[0]!.point.y).toBeCloseTo(0.818, 4);
});

it('tensions one adjustable shelf band against both the spines and the stacked manuals', () => {
  for (const across of [-0.161, 0.516]) {
    const from = new Vector3(-2.179, 1.158 - 0.013 * across, 2.04 - across);
    const hits = new Raycaster(from, new Vector3(-1, 0, 0)).intersectObject(set);
    expect(hits[0]!.object).toHaveProperty('material.name', 'Selene · woven upholstery');
    expect(hits[0]!.point.x).toBeCloseTo(-2.76, 2);
    const distance = hits[0]!.point.x - hits[1]!.point.x;
    expect(distance).toBeGreaterThan(0.0039);
    expect(distance).toBeLessThan(0.006);
  }
});

it('leaves a full single berth between the padded sides and stops short of both handholds', () => {
  const hit = (x: number, y: number, z: number, dx: number, dz: number) =>
    new Raycaster(new Vector3(x, y, z), new Vector3(dx, 0, dz)).intersectObject(set)[0]!.point;
  const front = hit(-2.1, 0.616, -0.739, -1, 0).x;
  const back = hit(-2.77, 0.718, -0.739, -1, 0).x;
  const head = hit(-2.77, 0.95, -0.739, 0, -1).z;
  const foot = hit(-2.77, 0.95, -0.739, 0, 1).z;
  expect(front - back).toBeGreaterThanOrEqual(0.9);
  expect(foot - head).toBeCloseTo(2.18, 3);
  const pillow = new Box3();
  for (const piece of set.getObjectsByProperty('name', 'Berth · ticking'))
    pillow.expandByObject(piece);
  expect(pillow.min.z - head).toBeGreaterThan(0.02);
  expect(pillow.min.z - head).toBeLessThan(0.06);
  expect(pillow.max.y - pillow.min.y).toBeLessThan(0.18);

  const walk = quartersWalk();
  for (const z of [-1.923, 0.445]) {
    const grip = hit(-1.6, 1.1, z, -1, 0);
    walk.place(-1.6, z);
    walk.advance(1, new Vector2(-1, 0), 0);
    const gap = walk.foot.x - grip.x;
    expect(gap).toBeGreaterThanOrEqual(0.238);
    expect(gap).toBeLessThan(0.242);
  }
});

it('keeps the walking capsule clear of the field case and its folding handle', () => {
  const walk = quartersWalk();
  const z = 1.242;
  walk.place(1.48, z);
  walk.advance(1, new Vector2(1, 0), 0);
  const ray = new Raycaster(new Vector3(1.48, 0.304, z), new Vector3(1, 0, 0));
  const handle = ray.intersectObject(set)[0]!.point.x;
  const gap = handle - walk.foot.x;
  expect(handle).toBeLessThan(2.1);
  expect(gap).toBeGreaterThanOrEqual(0.238);
  expect(gap).toBeLessThan(0.31);
});

it('rests the stowed kit on the berth with depressed straps and a separate soft headrest', () => {
  function at(x: number, z: number) {
    const ray = new Raycaster(new Vector3(x, 1.14, z), new Vector3(0, -1, 0));
    return ray.intersectObject(set).map((hit) => hit.point.y);
  }
  const [strap, cover, liner] = at(-2.9, -0.242);
  const [loft] = at(-2.9, -0.053);
  const [hollow] = at(-2.75, -1.47);
  const [rim] = at(-2.9, -1.47);
  const [sheet, base] = at(-2.87, -0.738);
  expect(cover! - liner!).toBeGreaterThan(0.07);
  expect(strap! - cover!).toBeCloseTo(0.003, 3);
  expect(loft! - strap!).toBeGreaterThan(0.012);
  expect(rim! - hollow!).toBeGreaterThan(0.02);
  expect(sheet! - base!).toBeGreaterThan(0.002);
  expect(sheet! - base!).toBeLessThan(0.025);
  expect(hollow! - sheet!).toBeGreaterThan(0.045);
});

it('supports the pillow across its underside and closes both hems against the fitted sheet', () => {
  const pillow = set.getObjectsByProperty('name', 'Berth · ticking');
  const quilt = set.getObjectByName('Berth · restrained down');
  expect(pillow).toHaveLength(3);
  if (!(quilt instanceof Mesh)) throw new Error('Missing quilt');
  for (const x of [-2.94, -2.77, -2.61]) {
    for (const z of [-1.53, -1.42, -1.35]) {
      const support = new Raycaster(new Vector3(x, 0.63, z), new Vector3(0, 1, 0));
      const y = support.intersectObjects(pillow, false)[0]!.point.y;
      expect(y).toBeGreaterThanOrEqual(0.6849);
      expect(y).toBeLessThan(0.692);
    }
    for (const z of [-0.6289, 0.2589]) {
      const probe = new Raycaster(new Vector3(x, 1, z), new Vector3(0, -1, 0));
      const [edge, sheet] = probe.intersectObject(set);
      expect(edge?.object === quilt).toBe(true);
      expect(edge!.point.y - sheet!.point.y).toBeLessThan(0.001);
    }
  }
});

it('shades the fitted sheet from the linen footprint and reading light, leaving the middle exposed', () => {
  const quilt = set.getObjectByName('Berth · restrained down');
  if (!(quilt instanceof Mesh) || !(quilt.material instanceof MeshStandardNodeMaterial))
    throw new Error('Missing quilt material');
  const graph = new Set<Node>([quilt.material.colorNode!]);
  for (const node of graph) for (const child of node.getChildren()) graph.add(child);
  const shadow = [...graph].find(
    (n) => n instanceof TextureNode && n.value.name === 'Selene · reading light occlusion',
  );
  if (!(shadow instanceof TextureNode) || !(shadow.value instanceof DataTexture))
    throw new Error('Missing light mask');
  const { data, width } = shadow.value.image;
  if (!data) throw new Error('Missing baked occlusion data');
  const at = (x: number, z: number) =>
    data[Math.floor(184 * (x + 3.34)) * width + Math.floor(184 * (z + 0.739) + width * 0.5)]!;
  expect(at(-2.77, -1.45)).toBeGreaterThan(170);
  expect(at(-2.77, -0.91)).toBeLessThan(8);
  expect(at(-2.77, -0.19)).toBeGreaterThan(110);
  expect(at(-2.35, -1.49)).toBeGreaterThan(8);
});

it('keeps a depressed seat and a ceramic lip above the meniscus on the worktop', () => {
  const y = (x: number, z: number, start: number) =>
    new Raycaster(new Vector3(x, start, z), new Vector3(0, -1, 0)).intersectObject(set)[0]!.point.y;
  const seat = y(2.237, -1.453, 0.6);
  expect(seat).toBeGreaterThan(0.485);
  expect(y(2.257, -1.633, 0.6) - seat).toBeGreaterThan(0.007);
  const coffee = y(2.507, -0.591, 1.04);
  expect(coffee).toBeCloseTo(0.903, 4);
  expect(y(2.507, -0.635, 1.04)).toBeGreaterThan(coffee + 0.0003);
  expect(y(2.507, -0.64, 1.04)).toBeCloseTo(0.926, 3);
});

function compilable(
  builder: WGSLNodeBuilder,
): builder is WGSLNodeBuilder & { build(): void; fragmentShader: string } {
  return 'build' in builder && typeof builder.build === 'function';
}

it('keeps the upper handle joint outside the glazed drinking surface', () => {
  for (const y of [0.907, 0.91, 0.913]) {
    for (const angle of [0.23, 0.34, 0.39, 0.46, 0.55]) {
      const ray = new Raycaster(
        new Vector3(2.507, y, -0.591),
        new Vector3(Math.sin(angle), 0, Math.cos(angle)),
      );
      const wall = ray.intersectObject(set)[0]!.distance;
      expect(wall).toBeGreaterThan(0.0448);
      expect(wall).toBeLessThan(0.046);
    }
  }
});

it('seats the journal and radio on the worktop and leaves the wall above them clear', () => {
  const support = (x: number, z: number, height: number, dy: number) =>
    new Raycaster(new Vector3(x, height, z), new Vector3(0, dy, 0)).intersectObject(set)[0]!.point
      .y;
  for (const [x, z] of [
    [2.56, -1.24],
    [3.014, -0.633],
  ] as const)
    expect(support(x, z, 0.813, 1)).toBeCloseTo(0.814, 4);
  expect(support(2.56, -1.24, 1.2, -1)).toBeCloseTo(0.859, 4);
  expect(support(2.991, -0.849, 1.2, -1)).toBeCloseTo(1.111, 4);
  expect(support(2.54, -0.96, 1.2, -1)).toBeCloseTo(0.814, 4);
  for (const z of [-2.235, -1.42, -0.57]) {
    const ray = new Raycaster(new Vector3(1.75, 1.28, z), new Vector3(1, 0, 0));
    expect(ray.intersectObject(set)[0]!.point.x).toBeCloseTo(3.262, 3);
  }
});

it('grounds the remaining objects in a single ceramic and laminate shader without projected images', () => {
  const batches: Mesh[] = [];
  set.traverse((obj) => {
    if (
      obj instanceof Mesh &&
      obj.material instanceof MeshStandardNodeMaterial &&
      obj.material.name === 'Selene · ceramic and counter laminate'
    )
      batches.push(obj as Mesh);
  });
  expect(batches).toHaveLength(1);
  const renderer = new WebGPURenderer({ canvas: document.createElement('canvas') });
  onTestFinished(() => renderer.dispose());
  vi.spyOn(renderer, 'hasFeature').mockReturnValue(false);
  Reflect.deleteProperty(renderer, '_bindings');
  const builder = new WGSLNodeBuilder(batches[0]!, renderer);
  builder.camera = new PerspectiveCamera();
  if (!compilable(builder)) throw new Error('Missing shader builder');
  builder.build();
  expect(builder.fragmentShader).not.toMatch(/NaN|undefined/);
  const mat = batches[0]!.material;
  if (!(mat instanceof MeshStandardNodeMaterial)) throw new Error('Missing work surface material');
  const graph = new Set<Node>([mat.emissiveNode!, mat.colorNode!]);
  for (const node of graph) for (const child of node.getChildren()) graph.add(child);
  const textures = [...graph].flatMap((node) => (node instanceof TextureNode ? [node.value] : []));
  expect(textures.some((map) => map instanceof CanvasTexture)).toBe(false);
  const mask = textures.find((map) => map.name === 'Selene · work light occlusion');
  if (!(mask instanceof DataTexture) || !mask.image.data)
    throw new Error('Missing work light mask');
  const { data, width } = mask.image;
  const shade = (x: number, z: number) =>
    data[Math.floor(184 * (3.369 - x)) * width + Math.floor(184 * (z + 0.965) + width * 0.5)]!;
  expect(shade(2.56, -1.35)).toBeGreaterThan(120);
  expect(shade(2.507, -0.591)).toBeGreaterThan(120);
  expect(shade(2.54, -0.96)).toBeLessThan(30);
});

it('retains the restraint ends behind the buckle when they turn down the side of the mattress', () => {
  for (const z of [-0.242, 0.119]) {
    const ray = new Raycaster(new Vector3(-2, 0.623, z), new Vector3(-1, 0, 0));
    const hits = ray.intersectObject(set);
    const feed = hits.find((h) => h.object.name === 'Berth · restraint webbing');
    if (!feed) throw new Error('Webbing misses the keeper');
    expect(feed.distance - hits[0]!.distance).toBeGreaterThan(0.008);
    expect(feed.distance - hits[0]!.distance).toBeLessThan(0.023);
  }
});

it('encloses both pressure needles behind curved glass in one non-shadowing draw', () => {
  const glass = new Set<Mesh>();
  for (const tank of [0.493, 0.936]) {
    const z = 1.78 + tank - 0.087;
    const ray = (y: number) =>
      new Raycaster(new Vector3(2.5, 1.562 + y, z), new Vector3(1, 0, 0)).intersectObject(set);
    const [front, pin] = ray(0);
    const rim = ray(0.039)[0]!;
    if (!(front?.object instanceof Mesh)) throw new Error('Gauge lacks a crystal');
    const cover = front.object as Mesh;
    if (Array.isArray(cover.material)) throw new Error('Unexpected cover material group');
    expect(cover.material.name).toBe('Selene · instrument covers');
    expect(cover.material.depthWrite).toBe(false);
    expect(cover.castShadow).toBe(false);
    expect(pin!.distance - front.distance).toBeGreaterThan(0.005);
    expect(rim.object).toBe(front.object);
    expect(rim.distance - front.distance).toBeGreaterThan(0.002);
    glass.add(cover);
  }
  expect(glass.size).toBe(1);
});
