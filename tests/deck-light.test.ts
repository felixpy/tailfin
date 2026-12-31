// @vitest-environment jsdom
import * as T from 'three/webgpu';
import { expect, it, onTestFinished, vi } from 'vitest';
import { DisposableBag } from '@engine/core/disposable';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { gallery } from '@/plugins/sdk/deck/gallery';

function compilable(
  builder: T.WGSLNodeBuilder,
): builder is T.WGSLNodeBuilder & { build(): void; fragmentShader: string } {
  return 'build' in builder && typeof builder.build === 'function';
}

it.each([
  ['nadir', 1],
  ['corona', 2],
  ['sky-gate', 2],
] as const)(
  '%s keeps the leaves and joinery in one light field without extra wear samples',
  (id, samples) => {
    const bag = new DisposableBag();
    const renderer = new T.WebGPURenderer({ canvas: document.createElement('canvas') });
    onTestFinished(() => {
      vi.restoreAllMocks();
      bag.dispose();
      return renderer.dispose();
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const ctx: VehicleContext = {
      bag,
      id,
      lighting: { sunElevation: 9, sunAzimuth: 200 },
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
    const diagnostics = vi.spyOn(console, 'error');
    const lobby = new T.Group();
    const move = gallery(ctx, lobby);
    move({ card: 0.28, lift: 0.48 });
    const panels: T.Mesh<T.BufferGeometry, T.Material>[] = [];
    lobby.traverse((o) => {
      if (o instanceof T.Mesh && /^(Exchange|lift|card) ·/.test(o.name))
        panels.push(o as T.Mesh<T.BufferGeometry, T.Material>);
    });
    expect(panels).toHaveLength(5);
    expect(new Set(panels.map((m) => m.material)).size).toBe(1);
    const down = new T.Vector3(0, -1, 0);
    const fixed = panels.find((panel) => panel.name.startsWith('Exchange'))!;
    const ray = (x: number, y: number, z: number, dir: T.Vector3) =>
      new T.Raycaster(new T.Vector3(x, y, z), dir).intersectObject(fixed, false)[0]!.point;
    const right = new T.Vector3(1, 0, 0);
    const forward = new T.Vector3(0, 0, 1);
    expect(ray(0, 0.4, 3.86, down).y).toBeCloseTo(0.009, 4);
    expect(ray(5.756, 0.4, 12.293, down).y).toBeCloseTo(0, 4);
    expect(ray(0, 0.115, 6.218, right).x).toBeCloseTo(1.7005, 4);
    expect(ray(0, 0.746, 6.279, right).x).toBeCloseTo(1.6415, 4);
    expect(ray(0, 1.013, 4.669, right).x).toBeCloseTo(1.7755, 4);
    expect(ray(3.81, 0.139, 12.3, forward).z).toBeCloseTo(12.824, 4);
    for (const x of [-8.7, 8.7]) {
      const cushion = new T.Raycaster(new T.Vector3(x, 1.48, 10.25), down).intersectObject(
        lobby,
      )[0]!;
      expect(cushion.point.y).toBeGreaterThan(0.44);
      expect(cushion.point.y).toBeLessThan(0.5);
    }
    const leaf = panels.find((m) => m.name === 'lift · 1')!;
    const start = leaf.getWorldPosition(new T.Vector3());
    const plate = new T.Raycaster(
      start.clone().add(new T.Vector3(0.125, 0.128, -0.28)),
      forward,
    ).intersectObject(leaf, false)[0]!;
    expect(plate.point.z - start.z).toBeCloseTo(-0.0755, 4);
    move({ card: 0.75, lift: 0.79 });
    expect(leaf.getWorldPosition(new T.Vector3()).x - start.x).toBeCloseTo(1.236 * 0.31, 5);

    vi.spyOn(renderer, 'hasFeature').mockReturnValue(false);
    Reflect.deleteProperty(renderer, '_bindings');
    const builder = new T.WGSLNodeBuilder(leaf, renderer);
    builder.camera = new T.PerspectiveCamera();
    if (!compilable(builder)) throw new Error('Missing shader builder');
    builder.build();
    const shader = builder.fragmentShader;
    expect(diagnostics).not.toHaveBeenCalled();
    expect(shader).not.toMatch(/NaN|undefined/);
    expect(shader.match(/\bexp\(/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
    expect(shader.match(/texture_2d_array</g)).toHaveLength(1);
    expect(shader.match(/textureSample\(/g)).toHaveLength(samples);
    expect(shader).toMatch(/fwidth\(\s*positionLocal\s*\)/);
  },
);
