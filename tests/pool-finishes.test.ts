// @vitest-environment jsdom
import { DisposableBag } from '@engine/core/disposable';
import { float, positionLocal, texture, vec4 } from 'three/tsl';
import * as T from 'three/webgpu';
import { expect, it, onTestFinished, vi } from 'vitest';
import { createWaterVolume } from '@/camera/water-volume';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { basin } from '@/plugins/sdk/pool/shell-basin';
import { shellDimensions } from '@/plugins/sdk/pool/shell-dimensions';
import { Shell } from '@/plugins/sdk/pool/shell-parts';
import { cutMap, tilePitch } from '@/plugins/sdk/pool/shell-texture';
import { createSurface } from '@/plugins/sdk/pool/surface';

function context(id: string): VehicleContext {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  return {
    id,
    bag,
    lighting: { sunElevation: -18, sunAzimuth: 74 },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
    model: {
      scene: new T.Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      byName: new Map(),
      getNode: () => undefined,
    },
  };
}

function moisture(root: T.Node) {
  const graph = new Set([root]);
  for (const node of graph) {
    if (node instanceof T.TextureNode && node.value.name === 'Pool · limestone moisture')
      return node.value;
    for (const child of node.getChildren()) graph.add(child);
  }
  return undefined;
}

function canBuild(
  builder: T.WGSLNodeBuilder,
): builder is T.WGSLNodeBuilder & { build(): void; fragmentShader: string } {
  return 'build' in builder && typeof builder.build === 'function';
}

it('integrates underwater lamp scatter using only the existing depth read', () => {
  const { bag } = context('nadir');
  const renderer = new T.WebGPURenderer({ canvas: document.createElement('canvas') });
  onTestFinished(() => renderer.dispose());
  vi.spyOn(renderer, 'hasFeature').mockReturnValue(false);
  Reflect.deleteProperty(renderer, '_bindings');
  const camera = new T.PerspectiveCamera();
  const volume = createWaterVolume(camera);
  const depth = bag.track(new T.DataTexture(new Uint8Array(4), 1, 1));
  const material = bag.track(new T.MeshBasicNodeMaterial());
  material.colorNode = volume.apply(vec4(positionLocal, 1), texture(depth), float(0));
  const mesh = new T.Mesh(bag.track(new T.PlaneGeometry()), material);
  const builder = new T.WGSLNodeBuilder(mesh, renderer);
  builder.camera = camera;
  if (!canBuild(builder)) throw new Error('Missing shader builder');
  builder.build();
  const wgsl = builder.fragmentShader;
  expect(wgsl).not.toMatch(/NaN|undefined/);
  expect(wgsl.match(/texture_2d</g)).toHaveLength(1);
  expect(wgsl.match(/texture(?:Sample\w*|Load)\(/g)).toHaveLength(1);
});

it.each(['nadir', 'selene'])(
  'shares one moisture field between the film and honed stone in %s',
  (id) => {
    const ctx = context(id);
    const surface = createSurface(ctx);
    const b = new Shell();
    basin(b, shellDimensions(ctx).bottom, id !== 'selene');
    const stone = b.assemble(ctx).children.find((c) => c.name.includes('limestone'));
    const map = moisture(surface.mesh.material.colorNode!);
    expect(map).toBeInstanceOf(T.DataTexture);
    expect(stone).toBeInstanceOf(T.Mesh);
    const material = (stone as T.Mesh<T.BufferGeometry, T.MeshStandardNodeMaterial>).material;
    for (const input of [material.colorNode, material.normalNode, material.roughnessNode])
      expect(moisture(input!)).toBe(map);
  },
);

it('seats all ten lenses inside inward-facing sealed bezels with tile exposed outside', () => {
  const ctx = context('selene');
  const b = new Shell();
  basin(b, shellDimensions(ctx).bottom);
  const room = b.assemble(ctx);
  const ray = new T.Raycaster();
  for (const side of [true, false])
    for (const sign of [-1, 1]) {
      ray.ray.direction.set(side ? sign : 0, 0, side ? 0 : sign);
      const wall = side ? 3.8 * sign : sign < 0 ? -9 : 6;
      for (const u of side ? [-6.3, -1.5, 3.3] : [-1.8, 1.8]) {
        const cast = (dy: number) => {
          ray.ray.origin.set(side ? wall : u, -0.636 + dy, side ? u : wall);
          ray.ray.origin.addScaledVector(ray.ray.direction, -0.4);
          return ray.intersectObject(room)[0]!;
        };
        const lens = cast(0.012);
        expect(lens.object.name).toContain('lights');
        expect(0.4 - lens.distance).toBeCloseTo(0.027, 5);
        for (const dy of [-0.081, 0.081]) {
          const ring = cast(dy);
          expect(ring.object.name).toContain('bronze');
          expect(ring.distance).toBeGreaterThan(lens.distance);
          expect(ring.distance).toBeLessThan(0.4);
        }
        const tile = cast(0.103);
        expect(tile.object.name).toContain('ceramic');
        expect(tile.distance).toBeCloseTo(0.4, 5);
      }
    }
});

it('preserves 200 × 100 mm ceramic courses with recessed matte joints across the texture seam', () => {
  const map = cutMap(context('nadir'), 'tile');
  const { width, data } = map.image;
  const pixel = (x: number, y: number, channel: number) => data![4 * (y * width + x) + channel]!;
  for (const horizontal of [true, false]) {
    const at = (i: number, c: number) => (horizontal ? pixel(i, 32, c) : pixel(64, i, c));
    const span = Math.round((width * (horizontal ? 0.2 : 0.1)) / tilePitch);
    let joints = 0;
    for (let i = 0; i < span; i++) if (at(i, 1) > 220) joints++;
    const millimeters = (joints * 1000 * tilePitch) / width;
    expect(millimeters).toBeGreaterThan(2.5);
    expect(millimeters).toBeLessThan(3.5);
    expect(at(0, 0)).toBeLessThan(at(10, 0) * 0.75);
    expect(at(span, 1)).toBeGreaterThan(220);
    const normal = horizontal ? 2 : 3;
    expect(at(1, normal)).toBeLessThan(110);
    expect(at(width - 2, normal)).toBeGreaterThan(145);
  }
});
