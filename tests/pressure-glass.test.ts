import { expect, it, onTestFinished, vi } from 'vitest';
import * as T from 'three/webgpu';
import { positionLocal, vec3 } from 'three/tsl';
import { DisposableBag } from '@engine/core/disposable';
import { pressureGlass, type GlassRoom } from '@/plugins/sdk/pressure-glass';
import { bakePressureProbe } from '@/plugins/sdk/pressure-glass-probe';
import { observationGlass } from '@/plugins/builtin/selene/room-port';
import { capsuleGlass } from '@/plugins/builtin/selene/capsule-model-cabin';
import { createCapsuleModel } from '@/plugins/builtin/selene/capsule-model';
import type { VehicleContext, Model } from '@/plugins/sdk';

function context(): VehicleContext {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  return {
    id: 'selene',
    bag,
    lighting: { sunElevation: 10, sunAzimuth: 110 },
    sampleElevation: () => 0,
    model: {
      scene: new T.Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      byName: new Map(),
      getNode: () => undefined,
    },
    reduceFlashes: () => false,
  };
}

it('retains the cloud mask and HDR illuminants on a single two-sided pass', () => {
  const ctx = context();
  const glass = pressureGlass(ctx, {
    edge: positionLocal.y,
    thickness: 0.059,
    lights: [
      {
        center: [0, 1.5, 3],
        u: [0.15, 0.2, 0],
        v: [0, 0, 1.7],
        color: vec3(3.9, 1.7, 0.53),
      },
    ],
  });
  expect(glass).toMatchObject({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    forceSinglePass: true,
    side: T.DoubleSide,
    blending: T.CustomBlending,
    blendSrc: T.SrcAlphaFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
  });
  const vectors = new Set<string>();
  glass.colorNode!.traverse((node) => {
    if ('value' in node && node.value instanceof T.Vector3)
      vectors.add(node.value.toArray().join(','));
  });
  expect(vectors).toContain('0.6,0.8,0');
  expect(vectors).toContain('0.8,-0.6,0');
  expect(vectors).toContain('3.9,1.7,0.53');
  const dispose = vi.fn<() => void>();
  glass.addEventListener('dispose', dispose);
  ctx.bag.dispose();
  expect(dispose).toHaveBeenCalledTimes(1);
});

it('keeps underwater reflections local and samples the live sky for outside views', () => {
  const ctx = context();
  const room: GlassRoom = { min: [-2, -2, -2], max: [2, 2, 2] };
  const reflectSky = vi.fn<() => T.Node<'vec3'>>(() => vec3(0.31, 0.27, 0.17));
  const reflection = vi.fn<() => T.Node<'vec3'>>(() => vec3(0.22, 0.18, 0.1));
  pressureGlass({ ...ctx, reflectSky }, { room, reflection, medium: 1.333, exterior: false });
  expect(reflectSky).not.toHaveBeenCalled();
  expect(reflection).toHaveBeenCalledTimes(1);
  pressureGlass({ ...ctx, reflectSky }, { room });
  expect(reflectSky).toHaveBeenCalledTimes(1);
});

it('bakes occlusion into the cabin frame without transparent surfaces, hidden objects or world drift', () => {
  const ctx = context();
  const room: GlassRoom = { min: [-2, -2, -2], max: [2, 2, 2] };
  const root = new T.Group();
  function surface(distance: number, red: number, green: number, blue: number) {
    const geometry = ctx.bag.track(new T.PlaneGeometry(1.9, 1.9));
    const tint = Array.from({ length: 4 }, () => [red, green, blue]).flat();
    geometry.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
    const mat = ctx.bag.track(new T.MeshBasicMaterial({ vertexColors: true }));
    const mesh = new T.Mesh(geometry, mat);
    mesh.position.z = distance;
    root.add(mesh);
    return mesh;
  }
  surface(1.2, 0, 1, 0);
  surface(1.9, 1, 0, 0);
  surface(0.9, 1, 1, 0).material.transparent = true;
  surface(0.8, 1, 0, 0).visible = false;
  surface(-1.5, 0, 0, 1);
  const atlas = bakePressureProbe(ctx, room, [root]);
  const { width, height, data } = atlas.image;
  const pixels = new Uint8Array(data!.buffer);
  const size = height / 2;
  const center = (2.5 * size + (size / 2) * width) * 4;
  const opposite = center + size * width * 4;
  expect(pixels[center + 2]).toBeGreaterThan(0);
  expect(pixels[opposite + 1]).toBeGreaterThan(0);
  expect(pixels[opposite]).toBe(0);
  root.position.set(300, 6371000, -100);
  root.rotation.set(-0.8, 0.4, 0.32);
  const moved = bakePressureProbe(ctx, room, [root]);
  expect(new Uint8Array(moved.image.data!.buffer).every((v, i) => v === pixels[i])).toBe(true);
  expect(atlas.generateMipmaps).toBe(true);
});

it('seats the berth pane in its octagonal seal and shares the capsule display', () => {
  const ctx = context();
  const pane = observationGlass(ctx, [new T.Group()]);
  const geometry = pane.geometry;
  geometry.computeBoundingBox();
  expect(geometry.boundingBox!.min.z).toBeCloseTo(-3.49);
  expect(geometry.boundingBox!.max.z).toBeCloseTo(-3.49);
  expect(geometry.index!.count).toBe(18);
  expect(geometry.getAttribute('position').count).toBe(8);
  const display = ctx.bag.track(new T.CanvasTexture());
  const capsule = capsuleGlass(ctx, new T.Group(), display);
  let shared = false;
  capsule.colorNode!.traverse((node) => {
    if ('value' in node && node.value === display) shared = true;
  });
  expect(shared).toBe(true);
});

it('keeps interior structure behind the capsule glass in exterior views', () => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  const { root, animate } = createCapsuleModel(context());
  animate(
    {
      elapsed: 1,
      heat: 0,
      chute: 0,
      thrust: 0,
      landed: false,
      altitude: 380000,
      speed: 7650,
      range: 380000,
      offsetX: 0,
      offsetZ: 0,
    },
    false,
  );
  root.updateMatrixWorld(true);
  const seen: T.Object3D[] = [];
  root.traverseVisible((node) => {
    if (node instanceof T.Mesh) seen.push(node);
  });
  const ray = new T.Raycaster(new T.Vector3(0.11, 0.13, -4), new T.Vector3(0, 0, 1));
  const hits = ray.intersectObjects(seen, false);
  expect(hits[0]?.object.name).toBe('Selene · fused silica');
  expect(hits[1]?.object.name).toBe('Selene · descent module lining');
  expect(hits[1]!.distance - hits[0]!.distance).toBeGreaterThan(0.5);
});
