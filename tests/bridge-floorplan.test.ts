import { DisposableBag } from '@engine/core/disposable';
import {
  Box3,
  type BufferGeometry,
  DataTexture,
  Group,
  Mesh,
  Raycaster,
  Vector3,
} from 'three/webgpu';
import { float, vec3 } from 'three/tsl';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { bridgeComponents } from '@/plugins/builtin/skypark/bridge';
import { bridgeDisplayPose, createBridgeDisplay } from '@/plugins/builtin/skypark/bridge-display';
import { bridgeFloorplan } from '@/plugins/builtin/skypark/bridge-floorplan';
import { desk, pedestal } from '@/plugins/builtin/skypark/bridge-footings';
import { pressureWindows } from '@/plugins/builtin/skypark/bridge-glass';
import { layout as corona } from '@/plugins/builtin/skypark/corona-layout';
import { layout as nadir } from '@/plugins/builtin/skypark/nadir-layout';
import { layout as gate } from '@/plugins/builtin/skypark/sky-gate-layout';
import type { ShipContext, ShipId } from '@/plugins/builtin/skypark/spec';
import type { Model } from '@/plugins/sdk';

function cabin(id: ShipId) {
  const bag = new DisposableBag();
  const pen: object = new Proxy({}, { get: () => () => pen });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) });
  vi.stubGlobal('Path2D', Object);
  onTestFinished(() => {
    vi.unstubAllGlobals();
    bag.dispose();
  });
  const ctx: ShipContext = {
    id,
    bag,
    layout: { 'sky-gate': gate, corona, nadir }[id],
    lighting: { sunElevation: 25, sunAzimuth: 82 },
    model: {
      scene: new Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      getNode: () => undefined,
      byName: new Map(),
    },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
  };
  const { root, body } = bridgeComponents(ctx);
  const display = new Group();
  const { panel } = createBridgeDisplay(ctx, display);
  root.add(display);
  pressureWindows(ctx, root, {
    map: bag.track(new DataTexture()),
    power: vec3(0),
    angle: float(0),
  });
  body.scale.setScalar(0.001);
  root.add(body);
  root.updateMatrixWorld(true);
  return { room: root, display, panel };
}

describe.each(['sky-gate', 'corona', 'nadir'] as const)('%s bridge floor', (id) => {
  const { clear, move, floor, spawn } = bridgeFloorplan(id);
  const side = id === 'sky-gate' ? -1 : 1;
  const { center } = bridgeDisplayPose(id);
  const approach = new Vector3(side * 1.05, 0, -1.38);

  it('fits the physical cabinets, tracks, handholds and tread under the walking route', () => {
    const { room, display, panel } = cabin(id);
    const vertex = new Vector3();
    let fittings = 0,
      exposed = 0;
    room.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const p = (node.geometry as BufferGeometry).getAttribute('position');
      for (let i = 0; i < p.count; ++i) {
        vertex.fromBufferAttribute(p, i).applyMatrix4(node.matrixWorld);
        if (vertex.y <= -1.648 || vertex.y > 0.245) continue;
        ++fittings;
        if (clear(vertex.x, vertex.z, 0.0001)) ++exposed;
      }
    });
    expect(fittings).toBeGreaterThan(1000);
    expect(exposed).toBe(0);
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 2);
    const down = (x: number, z: number) => {
      ray.ray.origin.set(x, 0.2, z);
      return ray.intersectObject(room)[0]!.point.y;
    };
    for (const [x, z] of [
      spawn,
      [0, 0.43],
      [0, 1.53],
      [approach.x, approach.z],
      [center.x, center.z],
      [side * 0.86, -2.82],
      [side * 1.055, -3.77],
      [0, -4.89],
      [-4.82, -4.88],
      [4.82, -4.88],
      [-4.92, -2.05],
      [4.92, -2.05],
      [-2.75, 1.32],
      [2.75, 1.32],
    ] as const) {
      expect(clear(x, z)).toBe(true);
      expect(Math.abs(down(x, z) - floor(x, z))).toBeLessThan(0.02);
    }
    for (const [x, z] of [
      [0, -0.5],
      [-2.6, -3.73],
      [2.6, -3.73],
      [-2.71, -2.94],
      [2.71, -2.94],
    ] as const) {
      expect(clear(x, z, 0)).toBe(false);
      expect(down(x, z)).toBeGreaterThan(floor(x, z) + 0.3);
    }
    const low = new Box3().setFromObject(display, true).min.y;
    expect(low - down(center.x, center.z)).toBeGreaterThan(1.97);
    ray.set(new Vector3(center.x, 0, center.z), new Vector3(0, 1, 0));
    const above = ray.intersectObject(room)[0];
    expect(above?.object === panel, above?.object.name).toBe(true);
    expect(above?.distance).toBeCloseTo(center.y, 5);

    const eye = new Vector3();
    for (const wing of [-1, 0, 1]) {
      const direction = new Vector3(wing, 0, wing === 0 ? -1 : 0);
      eye.set(wing * 4.6, 0, wing === 0 ? -2.35 : -1.32);
      move(eye, direction.x * 6, direction.z * 6);
      ray.set(eye, direction);
      const glass = ray.intersectObject(room)[0]!;
      expect(glass.object.name).toBe('Bridge · windscreen and side glazing');
      expect(glass.distance).toBeGreaterThan(0.45);
      expect(glass.distance).toBeLessThan(0.68);
    }

    const { width, height } = panel.geometry.parameters;
    const helm = new Vector3(0, 0, pedestal.eyeZ * 0.001);
    const towardHelm = helm.clone().sub(center).normalize();
    expect(panel.getWorldDirection(new Vector3()).dot(towardHelm)).toBeGreaterThan(0.99);
    expect(approach.distanceTo(center)).toBeLessThan(1.3);
    ray.far = 5;
    for (const from of [helm, approach]) {
      for (const [u, v] of [
        [0, 0],
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ] as const) {
        const target = panel.localToWorld(new Vector3(u * width * 0.48, v * height * 0.48, 0));
        ray.set(from, target.clone().sub(from).normalize());
        const hit = ray.intersectObject(room)[0];
        expect(hit?.object === panel, hit?.object.name).toBe(true);
        expect(hit?.distance).toBeCloseTo(from.distanceTo(target), 5);
      }
    }
  });

  it('rounds a glancing contact without cutting through the director corner', () => {
    const point = new Vector3(0.68, 0, 0.5);
    move(point, 0, -0.43);
    expect(point.x).toBeGreaterThan(0.747);
    expect(point.z).toBeGreaterThan(0.1);
    expect(clear(point.x, point.z)).toBe(true);
    for (let i = 0; i < 25; i++) move(point, 0, -0.03);
    expect(point.x).toBeGreaterThan(0.7779);
    expect(point.z).toBeLessThan(-0.56);
    expect(clear(point.x, point.z)).toBe(true);
  });

  it('walks under the monitor, crosses the forward glass and returns by either outer aisle', () => {
    const foot = new Vector3(spawn[0], 0.36, spawn[1]);
    expect(clear(side * 1.06, -3.32)).toBe(true);
    expect(clear(-side * 1.06, -3.32)).toBe(false);
    const walk = (x: number, z: number) => {
      move(foot, x - foot.x, z - foot.z);
      expect(Math.hypot(x - foot.x, z - foot.z)).toBeLessThan(0.00001);
      expect(foot.y).toBe(0.36);
      expect(clear(foot.x, foot.z)).toBe(true);
    };
    for (const wing of [-1, 1]) {
      walk(approach.x, approach.z);
      walk(center.x, center.z);
      walk(side * 0.86, -2.82);
      walk(side * 1.055, -3.77);
      walk(0, -4.87);
      walk(wing * 4.82, -4.87);
      walk(wing * 4.82, -2.05);
      walk(wing * 2.75, -2.05);
      walk(wing * 2.75, 1.32);
      walk(0, 1.32);
      walk(0, 0.43);
      walk(...spawn);
    }
  });

  it('connects every free 10 cm sample by actual strides, including the passage behind each desk', () => {
    const width = 111;
    const open = new Set<number>();
    const x = (i: number) => ((i % width) - 55) / 10,
      z = (i: number) => (Math.floor(i / width) - 52) / 10;
    for (let i = 0; i < width * 72; ++i) if (clear(x(i), z(i))) open.add(i);
    expect(open.size).toBeGreaterThan(5400);
    const start = Math.round(spawn[0] * 10) + 55 + (Math.round(spawn[1] * 10) + 52) * width;
    const queue = [start],
      point = new Vector3();
    expect(open.delete(start)).toBe(true);
    for (const i of queue) {
      for (const j of [i + 1, i - 1, i + width, i - width]) {
        if (!open.has(j)) continue;
        point.set(x(i), 0, z(i));
        move(point, x(j) - point.x, z(j) - point.z);
        if (Math.hypot(point.x - x(j), point.z - z(j)) > 0.00001) continue;
        open.delete(j);
        queue.push(j);
      }
    }
    expect(open.size).toBe(0);
  });

  it('sweeps long frames, preserves travel along a rotated bank and never creeps into the window corner', () => {
    const point = new Vector3(0, 0, 0.43);
    move(point, 0, -60);
    expect(point.z).toBeCloseTo(0.263, 4);
    move(point, 0, 60);
    expect(point.z).toBeCloseTo(1.602, 4);
    point.set(spawn[0], 0, spawn[1]);
    move(point, 0, -60);
    expect(point.x).toBeCloseTo(spawn[0], 5);
    expect(point.z).toBeCloseTo(-4.997, 4);
    const c = Math.cos(desk.yaw),
      s = Math.sin(desk.yaw);
    point.set(2.6 + c * 1.9, 0, -3.73 - s * 1.9);
    move(point, -c * 12 + s * 0.27, s * 12 + c * 0.27);
    const u = point.x - 2.6,
      v = point.z + 3.73;
    expect(c * u - s * v).toBeCloseTo(1.338, 4);
    expect(s * u + c * v).toBeCloseTo(0.27, 4);
    point.set(0, 0, -2.3);
    move(point, 0, -60);
    expect(point.z).toBeCloseTo(-4.997, 4);
    for (let i = 0; i < 100; i++) move(point, 0.04, -0.08);
    expect(point.x).toBeCloseTo(4, 5);
    move(point, 2, -1);
    const corner = point.clone();
    for (let i = 0; i < 120; i++) move(point, 0.05, -0.08);
    expect(point.distanceTo(corner)).toBeLessThan(0.000002);
    expect(clear(point.x, point.z)).toBe(true);
    expect(clear(point.x, point.z, 0.25)).toBe(false);
    move(point, -0.15, 0.31);
    expect(point.x).toBeCloseTo(corner.x - 0.15, 6);
    expect(point.z).toBeCloseTo(corner.z + 0.31, 6);
  });
});
