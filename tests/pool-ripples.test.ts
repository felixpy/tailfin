// @vitest-environment jsdom
import { DisposableBag } from '@engine/core/disposable';
import { float, texture, vec3 } from 'three/tsl';
import * as T from 'three/webgpu';
import { expect, it, onTestFinished, vi } from 'vitest';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { pulseWeights } from '@/plugins/sdk/pool/ripples';
import { createSurface } from '@/plugins/sdk/pool/surface';

it('shares a single entry impulse across adjacent feet while preserving distinct strokes', () => {
  const current = new T.Vector3(-0.057, 2.53, 0.08);
  const previous = new T.Vector3(0.057, 2.53, 0.08);
  const weights = new T.Vector2();
  const measure = () => pulseWeights(current, previous, weights);
  expect(measure().toArray()).toEqual([0.5, 0.5]);
  for (const age of [0.04, 0.15, 0.4, 0.7, 0.95]) {
    current.z = age;
    previous.z = age + 0.008;
    const { x, y } = measure();
    expect(x + y).toBeCloseTo(1, 7);
    expect(x).toBeGreaterThanOrEqual(y);
  }
  expect(measure().toArray()).toEqual([1, 0]);
  current.z = 0.08;
  previous.z = 0.158;
  expect(measure().toArray()).toEqual([1, 1]);
  previous.z = current.z;
  previous.y += 0.33;
  expect(measure().toArray()).toEqual([1, 1]);
  current.z = previous.z = 0.475;
  expect(measure().y).toBeCloseTo(0.5);
});

function canCompile(
  builder: T.WGSLNodeBuilder,
): builder is T.WGSLNodeBuilder & { build(): void; vertexShader: string; fragmentShader: string } {
  return 'build' in builder && typeof builder.build === 'function';
}

it.each([
  ['sky-gate', false, 12],
  ['selene', false, 0],
  ['nadir', true, 0],
] as const)(
  'fits the rippling %s water in one WebGPU texture budget (shaft %s)',
  (id, shaft, external) => {
    const bag = new DisposableBag();
    const renderer = new T.WebGPURenderer({ canvas: document.createElement('canvas') });
    onTestFinished(() => {
      bag.dispose();
      return renderer.dispose();
    });
    const maps = Array.from({ length: external }, () => bag.track(new T.Texture()));
    const scene = new T.Group();
    const ctx: VehicleContext = {
      id,
      bag,
      lighting: { sunElevation: 21, sunAzimuth: 25 },
      sampleElevation: () => 0,
      reduceFlashes: () => false,
      model: {
        scene,
        animations: [],
        gltf: {} as Model['gltf'],
        byName: new Map(),
        getNode: () => undefined,
      },
      reflectSky: (_at, ray) => {
        let total: T.Node<'vec3'> = vec3(0);
        for (const map of maps) total = total.add(texture(map, ray.xz).level(float(0)).rgb);
        return total;
      },
    };
    const surface = createSurface(ctx, shaft);
    scene.add(surface.mesh);
    surface.disturb(-2.04, 1.7);
    surface.animate(1 / 60, false);
    vi.spyOn(renderer, 'hasFeature').mockReturnValue(false);
    Reflect.deleteProperty(renderer, '_bindings');
    const builder = new T.WGSLNodeBuilder(surface.mesh, renderer);
    builder.camera = new T.PerspectiveCamera();
    if (!canCompile(builder)) throw new Error('Missing shader builder');
    builder.build();
    const { vertexShader, fragmentShader } = builder;
    expect(vertexShader).not.toMatch(/fwidth|dpdx|dpdy|NaN|undefined/);
    expect(fragmentShader).not.toMatch(/NaN|undefined/);
    expect(fragmentShader).toMatch(/fwidth/);
    const textures = fragmentShader.match(/texture_2d</g) ?? [];
    expect(textures.length).toBeLessThanOrEqual(16);
    expect(textures.length).toBeGreaterThanOrEqual(external + 2);
    const captures = fragmentShader.match(/textureLoad\(\s*(\w+)/g) ?? [];
    expect(new Set(captures).size).toBe(1);
  },
);
