import { DisposableBag } from '@engine/core/disposable';
import * as T from 'three/webgpu';
import { expect, it, onTestFinished, vi } from 'vitest';
import { bridgeDisplayPose, createBridgeDisplay } from '@/plugins/builtin/skypark/bridge-display';
import { bridgeCameras } from '@/plugins/builtin/skypark/bridge-cameras';
import { bridgeComponents } from '@/plugins/builtin/skypark/bridge';
import park from '@/plugins/builtin/skypark/manifest';
import { layout as corona } from '@/plugins/builtin/skypark/corona-layout';
import { layout as nadir } from '@/plugins/builtin/skypark/nadir-layout';
import { layout as gate } from '@/plugins/builtin/skypark/sky-gate-layout';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import type { Model } from '@/plugins/sdk';

function context(id: ShipContext['id']): ShipContext {
  const bag = new DisposableBag();
  const pen: object = new Proxy({}, { get: () => () => pen });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) });
  vi.stubGlobal('Path2D', Object);
  onTestFinished(() => {
    bag.dispose();
    vi.unstubAllGlobals();
  });
  return {
    id,
    layout: { 'sky-gate': gate, corona, nadir }[id],
    bag,
    model: {
      scene: new T.Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      getNode: () => undefined,
      byName: new Map(),
    },
    lighting: { sunElevation: 22, sunAzimuth: 68 },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
  };
}

it.each(['sky-gate', 'corona', 'nadir'] as const)(
  'suspends the %s monitor from the crossbeam and preserves sightlines from the helm',
  (id) => {
    const ctx = context(id);
    const { root, body } = bridgeComponents(ctx);
    body.scale.setScalar(0.001);
    root.add(body);
    const { panel, tune } = createBridgeDisplay(ctx, root);
    const channel = panel.children[0] as T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>;
    const feed = ctx.bag.track(new T.Texture());
    panel.material.map = feed;
    expect(channel.visible).toBe(false);
    const legend = channel.material.map!;
    for (const [i, view] of bridgeCameras[id].entries()) {
      const version = legend.version;
      tune(i, view.code);
      tune(i, view.code);
      expect(channel.visible).toBe(true);
      expect(legend.version).toBe(version + 1);
      expect(panel.material.map).toBe(feed);
    }
    root.updateMatrixWorld();
    const { width, height, center, normal } = bridgeDisplayPose(id);
    const s = Math.sign(center.x);
    const screen = root.getObjectByName('Observation monitor')!;
    const { min, max } = new T.Box3().setFromObject(screen, true);
    expect(min.y + 1.65).toBeGreaterThanOrEqual(1.98);
    const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 1, 0));
    for (const offset of [-0.07, 0.07]) {
      ray.ray.origin.set(s * 1.308 + offset, 1.64, -3.061);
      const roof = ray.intersectObject(body)[0]!.point.y;
      expect(max.y - roof).toBeGreaterThanOrEqual(0);
      expect(max.y - roof).toBeLessThan(0.004);
      expect(roof - ray.intersectObject(screen)[0]!.point.y).toBeLessThan(0.045);
    }

    const uv = panel.geometry.getAttribute('uv');
    expect(width / height).toBeCloseTo(16 / 9);
    expect(panel.position.toArray()).toEqual(center.toArray());
    expect(panel.getWorldDirection(new T.Vector3()).distanceTo(normal)).toBeLessThan(1e-6);
    expect([...uv.array]).toEqual([0, 1, 1, 1, 0, 0, 1, 0]);
    const { fov, pitchDeg, eyeOffsetM } = park.vehicles[id].camera.cockpit!;
    const seat = new T.Vector3(...eyeOffsetM);
    expect(normal.dot(seat.clone().sub(center).normalize())).toBeCloseTo(1, 6);
    for (const aspect of [1440 / 700, 16 / 9]) {
      const camera = new T.PerspectiveCamera(fov, aspect);
      camera.position.copy(seat);
      camera.rotation.x = T.MathUtils.degToRad(pitchDeg);
      camera.updateMatrixWorld();
      const bounds = new T.Box3();
      const face = panel.geometry.getAttribute('position');
      for (let i = 0; i < face.count; i++) {
        const p = new T.Vector3()
          .fromBufferAttribute(face, i)
          .applyMatrix4(panel.matrixWorld)
          .project(camera);
        bounds.expandByPoint(p);
        expect(p.x * s).toBeGreaterThan(0.24);
        expect(p.x * s).toBeLessThan(0.9);
        expect(p.y).toBeLessThan(0.96);
      }
      const viewWidth = (bounds.max.x - bounds.min.x) / 2;
      expect(viewWidth).toBeGreaterThan(0.195);
      expect(viewWidth).toBeLessThan(0.245);
    }
    body.traverse((part) => {
      if (!(
        part instanceof T.Mesh &&
        part.material instanceof T.MeshStandardMaterial &&
        part.material.emissiveMap &&
        part.geometry instanceof T.PlaneGeometry
      ))
        return;
      const corners = part.geometry.getAttribute('position');
      for (let i = 0; i < corners.count; i++) {
        const sight = new T.Vector3()
          .fromBufferAttribute(corners, i)
          .applyMatrix4(part.matrixWorld)
          .sub(seat);
        ray.set(seat, sight.clone().normalize());
        const hit = ray.intersectObjects([screen, panel])[0];
        expect(hit?.distance ?? Infinity).toBeGreaterThan(sight.length());
      }
    });
    for (const eye of [seat, new T.Vector3(s * 0.9, 0, 0.32)]) {
      for (const x of [-1, 0, 1]) {
        for (const y of [-1, 0, 1]) {
          const point = panel.localToWorld(
            new T.Vector3(x * (width / 2 - 0.0001), y * (height / 2 - 0.0001), 0),
          );
          ray.set(eye, point.sub(eye).normalize());
          expect(ray.intersectObject(root)[0]?.object.uuid).toBe(panel.uuid);
        }
      }
    }
  },
);
