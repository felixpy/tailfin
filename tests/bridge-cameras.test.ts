import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { bridgeCameras, type MonitorView } from '@/plugins/builtin/skypark/bridge-cameras';
import { buildShip as corona } from '@/plugins/builtin/skypark/corona';
import { layout as rim } from '@/plugins/builtin/skypark/corona-layout';
import { buildShip as nadir } from '@/plugins/builtin/skypark/nadir';
import { layout as tower } from '@/plugins/builtin/skypark/nadir-layout';
import { buildShip as skyGate } from '@/plugins/builtin/skypark/sky-gate';
import { layout as gate } from '@/plugins/builtin/skypark/sky-gate-layout';
import { projectedHull, useStaticShip } from './skypark-chase';

function lens({ eye, target, fov }: MonitorView) {
  const camera = new PerspectiveCamera(fov, 16 / 9, 1, 360000);
  camera.position.fromArray(eye);
  camera.lookAt(...target);
  camera.updateMatrixWorld();
  return camera;
}

describe.each([
  { id: 'sky-gate', layout: gate, build: skyGate },
  { id: 'corona', layout: rim, build: corona },
  { id: 'nadir', layout: tower, build: nadir },
] as const)('$id bridge cameras', (source) => {
  const { id, layout } = source;
  const fixture = useStaticShip(source, { sunElevation: 12, sunAzimuth: 318 });
  it(`frames ${id} at 16:9, identifies the bridge and keeps a clear ground reference`, () => {
    const views = bridgeCameras[id];
    expect(views).toHaveLength(4);
    expect(new Set(views.map((view) => view.code)).size).toBe(4);
    for (const { code, fov } of views) {
      expect(code).toMatch(/^[A-Z]{3,5}$/);
      expect(fov).toBeGreaterThan(0);
      expect(fov).toBeLessThan(90);
    }

    const { exterior } = fixture();
    const frame = projectedHull(exterior, lens(views[0]!));
    for (const axis of ['x', 'y'] as const) {
      expect(frame.min[axis]).toBeGreaterThan(-0.9);
      expect(frame.max[axis]).toBeLessThan(0.9);
      expect(frame.max[axis] - frame.min[axis]).toBeGreaterThan(1);
    }
    expect(frame.min.z).toBeGreaterThan(-1);
    expect(frame.max.z).toBeLessThan(1);

    const bridge = new Vector3(...layout.eye).project(lens(views[1]!));
    expect(Math.max(Math.abs(bridge.x), Math.abs(bridge.y))).toBeLessThan(0.5);
    const ray = new Raycaster();
    function hit(index: number, x = 0, y = 0) {
      ray.setFromCamera(new Vector2(x, y), lens(views[index]!));
      return ray.intersectObject(exterior)[0]?.distance;
    }
    for (const index of [1, 2]) {
      const distance = hit(index);
      expect(distance).toBeGreaterThan(50);
      expect(distance).toBeLessThan(2500);
    }
    expect(hit(3)).toBeUndefined();
    expect(ray.ray.direction.y).toBeLessThan(-0.5);
    expect(hit(3, 0.75, 0.75)).toBeGreaterThan(50);
  });
});
