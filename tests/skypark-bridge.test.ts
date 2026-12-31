import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { DisposableBag } from '@engine/core/disposable';
import * as T from 'three/webgpu';
import { expect, it, onTestFinished, vi } from 'vitest';
import { director } from '@/plugins/builtin/skypark/bridge-command-director';
import { specialistGrips } from '@/plugins/builtin/skypark/bridge-command-grips';
import { bridgeComponents } from '@/plugins/builtin/skypark/bridge';
import { atlasWidth, unwrapBridge } from '@/plugins/builtin/skypark/bridge-atlas';
import { restoreBridge } from '@/plugins/builtin/skypark/bridge-transfer';
import { thrustGuide } from '@/plugins/builtin/skypark/bridge-quadrant';
import { gaiter } from '@/plugins/builtin/skypark/bridge-bellows';
import { facePlate, faceStock } from '@/plugins/builtin/skypark/bridge-contact';
import { displayGlass } from '@/plugins/builtin/skypark/bridge-finish';
import { handled, matchContactChannels } from '@/plugins/builtin/skypark/bridge-handling';
import {
  pedestal,
  pedestalShadow,
  pedestalUV,
  stationFloor,
} from '@/plugins/builtin/skypark/bridge-footings';
import { bake, box, finishes } from '@/plugins/builtin/skypark/cockpit-hardware';
import { layout as corona } from '@/plugins/builtin/skypark/corona-layout';
import { layout as nadir } from '@/plugins/builtin/skypark/nadir-layout';
import { layout as gate } from '@/plugins/builtin/skypark/sky-gate-layout';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import { stationDisplays } from '@/plugins/builtin/skypark/bridge-stations-screens';
import { instruments } from '@/plugins/builtin/skypark/cockpit-instruments';
import { shipMotion } from '@/plugins/builtin/skypark/motion';
import type { Model, VehiclePose } from '@/plugins/sdk';

function scope() {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  return bag;
}

function sample(map: T.Texture, u: number, v: number, channel = 0) {
  if (!(map instanceof T.DataTexture)) throw new Error('Expected baked contact mask');
  const { data, width, height } = map.image;
  if (!data) throw new Error('Empty contact mask');
  return data[4 * (Math.floor(v * height) * width + Math.floor(u * width)) + channel]!;
}

it('keeps a hand contact fixed to its grip through rotation and shared material batching', () => {
  const ctx = bridgeContext('nadir', scope());
  const mat = ctx.bag.track(new T.MeshStandardMaterial());
  const pivot = new T.Group();
  const base = new T.Group();
  box(pivot, mat, [0, 0, 0], [36, 12, 9]);
  bake(pivot, ctx);
  const grip = box(base, mat, [110, 420, -65], [64, 36, 18]);
  handled(grip, [9, 12, 9], [32, 21, 11]);
  grip.rotation.z = Math.PI / 2;
  const count = grip.geometry.getAttribute('position').count;
  box(base, mat, [0, 0, 0], [39, 31, 33]);
  bake(base, ctx);
  const geometry = (base.children[0] as T.Mesh).geometry;
  const position = geometry.getAttribute('position');
  const contact = geometry.getAttribute('handPressure');
  expect(contact.count).toEqual(position.count);
  expect(contact.array.byteLength).toEqual(4 * position.count);
  for (let i = 0; i < count; i++) {
    const localX = position.getY(i) * 1000 - 420;
    const expected = 128 + ((localX - 9) * 16) / 32;
    expect(Math.abs(contact.getX(i) * 255 - expected)).toBeLessThan(0.51);
    expect(contact.getW(i)).toBe(1);
  }
  expect(contact.getW(count)).toBe(0);
  const idle = (pivot.children[0] as T.Mesh).geometry;
  expect(matchContactChannels(mat, [idle])).toBe(true);
  expect(idle.getAttribute('handPressure').getW(0)).toBe(0);
});

it('retains the same positions and normals on indexed fillets and their mapped trim', () => {
  const bag = scope();
  const body = new T.Group();
  const bare = bag.track(new T.MeshStandardMaterial());
  const painted = bag.track(new T.MeshStandardMaterial({ map: bag.track(new T.Texture()) }));
  for (const radius of [6, 13]) {
    const stock = (material: T.Material) =>
      bag.track(box(body, material, [0, 0, 0], [88, 160, 17], radius).geometry);
    const plain = stock(bare);
    const trim = stock(painted);
    expect(plain.index?.count).toBeGreaterThan(plain.getAttribute('position').count);
    const points = bag.track(plain.toNonIndexed());
    for (const key of ['position', 'normal']) {
      expect(points.getAttribute(key).array).toEqual(trim.getAttribute(key).array);
    }
  }
});

it('keeps plinth contact centred under the scaled console, with a soft penumbra and no seam', () => {
  const map = pedestalShadow({ bag: scope() });
  const z = pedestal.eyeZ + (pedestal.z - pedestal.eyeZ) * pedestal.scale;
  const half = pedestal.width * pedestal.scale * 0.5;
  const read = (x: number) => sample(map, ...pedestalUV(x, z));
  expect(read(half - 20)).toBeLessThan(35);
  expect(read(half + 55)).toBeGreaterThan(read(half));
  expect(read(half + 100)).toBeLessThan(read(half + 320));
  expect(read(-half - 100)).toEqual(read(half + 100));
  expect(read(1200)).toBe(255);
  expect(sample(map, ...pedestalUV(163, 376), 3)).toBeGreaterThan(161);
  expect(sample(map, ...pedestalUV(-163, 408), 3)).toBeGreaterThan(138);
  expect(sample(map, ...pedestalUV(1054, 410), 3)).toBe(0);
  expect(sample(map, ...pedestalUV(0, z), 3)).toBe(0);
});

it('burnishes the raised face of the anti-slip studs independently of the chair shadows', () => {
  const ctx = bridgeContext('sky-gate', scope());
  const floor = stationFloor(ctx, finishes(ctx));
  const studs = floor.bumpMap!;
  expect(studs.channel).toBe(1);
  expect(floor.aoMap!.channel).toBe(0);
  expect(floor.roughnessMap).toBe(studs);
  const centre = 0.5 / 8;
  const shoulder = 0.94 / 8;
  expect(sample(studs, centre, centre)).toBeGreaterThan(sample(studs, shoulder, centre));
  expect(sample(studs, centre, centre, 1)).toBeLessThan(sample(studs, shoulder, centre, 1));
  expect(sample(studs, centre, centre, 2)).toBeGreaterThan(sample(studs, shoulder, centre, 2));
});

it.each(['sky-gate', 'corona', 'nadir'] as const)(
  'seals the %s sidestick at full deflection while retaining the fixed outer lip',
  (id) => {
    const ctx = bridgeContext(id, scope());
    const root = new T.Group();
    const pivot = new T.Group();
    pivot.position.set(-0.777, -0.648, -1.14);
    const update = gaiter(ctx, root, pivot);
    const boot = root.children[0] as T.Mesh<T.BufferGeometry>;
    expect(boot.position).toEqual(pivot.position);
    const p = boot.geometry.getAttribute('position');
    const rest = Array.from({ length: p.count }, (_, i) =>
      new T.Vector3().fromBufferAttribute(p, i),
    );
    const v = new T.Vector3();
    const normal = boot.geometry.getAttribute('normal');
    const target = new T.Vector3();
    const radius = boot.geometry.boundingSphere!.radius;
    for (const pitch of [-0.24, 0.24, 0])
      for (const bank of [0.28, -0.28, 0]) {
        pivot.rotation.set(pitch, 0, bank);
        update();
        let gap = 0;
        let extent = 0;
        let minimum = Infinity;
        let facing = Infinity;
        for (const [i, a] of rest.entries()) {
          v.fromBufferAttribute(p, i);
          extent = Math.max(extent, v.length());
          minimum = Math.min(minimum, v.y);
          if (a.y < 0.0431 || a.y > 0.0949) {
            target.copy(a);
            if (a.y > 0.0949) target.applyQuaternion(pivot.quaternion);
            gap = Math.max(gap, target.distanceTo(v));
          }
          facing = Math.min(facing, v.fromBufferAttribute(normal, i).length());
        }
        expect(extent).toBeLessThan(radius);
        expect(minimum).toBeCloseTo(0.042, 5);
        expect(gap).toBeLessThan(1e-7);
        expect(facing).toBeCloseTo(1, 5);
      }
  },
);

it.each(['corona', 'nadir'] as const)(
  'leaves at least 20 mm of finger clearance under the %s handwheel throughout travel',
  (id) => {
    const ctx = bridgeContext(id, scope());
    const stick = new T.Group();
    const root = new T.Group();
    specialistGrips(id, finishes(ctx), stick, new T.Group());
    stick.updateMatrixWorld();
    const rim = new T.Box3();
    stick.traverse((part) => {
      if (part instanceof T.Mesh && part.geometry instanceof T.TorusGeometry)
        rim.expandByObject(part, true);
    });
    expect(rim.isEmpty()).toBe(false);
    const bend = gaiter(ctx, root, stick);
    const seal = (root.children[0] as T.Mesh<T.BufferGeometry>).geometry.getAttribute('position');
    const axis = new T.Vector3();
    const point = new T.Vector3();
    for (const pitch of [-0.24, 0, 0.24]) {
      for (const bank of [-0.28, 0, 0.28]) {
        stick.rotation.set(pitch, 0, bank);
        bend();
        axis.set(0, 1, 0).applyQuaternion(stick.quaternion);
        let top = 0;
        for (let i = 0; i < seal.count; i++)
          top = Math.max(top, point.fromBufferAttribute(seal, i).dot(axis));
        expect((rim.min.y - top * 1000) * pedestal.scale).toBeGreaterThan(20);
      }
    }
  },
);

it('bakes contact into plate space at the controls, leaving unoccupied stock clear', () => {
  const bag = scope();
  const mat = faceStock({ bag });
  const points = [
    [81, 180],
    [0, -180],
    [0, -18],
    [0, 203],
    [140, 226],
    [6, -253],
  ] as const;
  const plate = bag.track(
    new T.BufferGeometry().setFromPoints(points.map(([x, y]) => new T.Vector3(x, y, 0))),
  );
  plate.setAttribute('uv', new T.BufferAttribute(new Float32Array(points.length * 2), 2));
  for (const mount of ['sidestick', 'thrust'] as const) {
    facePlate(plate, mount, new T.Color(0x334455));
    const tex = plate.getAttribute('uv');
    const level = points.map((_, i) => sample(mat.map!, tex.getX(i), tex.getY(i)));
    expect(Math.max(...level.slice(0, 3))).toBeLessThan(140);
    expect(Math.min(...level.slice(3))).toBeGreaterThan(243);
    const hand = points.map((_, i) => sample(mat.map!, tex.getX(i), tex.getY(i), 3));
    expect(hand[4]).toBe(0);
    expect(hand[5]).toBeGreaterThan(130);
  }
});

function bridgeContext(id: ShipContext['id'], bag: DisposableBag): ShipContext {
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
    lighting: { sunElevation: 19, sunAzimuth: 87 },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
  };
}

it.each([
  ['sky-gate', [-39, 39], 19, 39],
  ['corona', [0], 64, 48],
  ['nadir', [0], 40, 49],
] as const)(
  'lets the %s shafts pass through their travelling bearings from idle to full',
  (id, lanes, width, depth) => {
    const ctx = bridgeContext(id, scope());
    const root = new T.Group();
    const lever = new T.Group();
    const locate = thrustGuide(root, lever, finishes(ctx), ctx, 229);
    const housing = root.getObjectByName('Throttle channels')!;
    const runner = root.getObjectByName('Throttle slide')!;
    const ray = new T.Raycaster();
    for (let i = 0; i <= 12; i++) {
      const angle = T.MathUtils.lerp(0.34, -0.38, i / 12);
      lever.rotation.x = angle;
      locate();
      root.updateMatrixWorld();
      const slide = runner.position.z;
      expect(slide - 0.033).toBeGreaterThan(-0.134);
      expect(slide + 0.033).toBeLessThan(0.119);
      for (const lane of lanes) {
        for (const sign of [-1, 1]) {
          const edges = [
            [lane, (sign * depth) / 2],
            [lane + (sign * width) / 2, 0],
            [lane + sign * (width / 2 - 2), depth / 2 - 2],
            [lane + sign * (width / 2 - 2), 2 - depth / 2],
          ] as const;
          for (const [x, z] of edges) {
            ray.ray.origin.set(x / 1000, 0.32, z / 1000).applyQuaternion(lever.quaternion);
            ray.ray.direction.set(0, -1, 0).applyQuaternion(lever.quaternion);
            expect(ray.intersectObject(root)).toHaveLength(0);
          }
          ray.ray.direction.set(0, -1, 0);
          ray.ray.origin.set((lane + sign * (width / 2 + 3)) / 1000, 0.28, slide);
          expect(ray.intersectObject(runner).length).toBeGreaterThan(0);
          ray.ray.origin.x = (lane + sign * (width / 2 + 16)) / 1000;
          expect(ray.intersectObject(housing).length).toBeGreaterThan(0);
        }
      }
    }
  },
);

function bridgeBody(id: ShipContext['id']) {
  const pen: object = new Proxy({}, { get: () => () => pen });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) });
  vi.stubGlobal('Path2D', Object);
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  return bridgeComponents(bridgeContext(id, scope())).body;
}

function pilotBounds(node: T.Object3D) {
  const bounds = new T.Box2();
  const point = new T.Vector2();
  const { min, max } = new T.Box3().setFromObject(node, true);
  for (const x of [min.x, max.x]) {
    for (const y of [min.y, max.y]) {
      for (const z of [min.z, max.z]) {
        if (z < pedestal.eyeZ)
          bounds.expandByPoint(point.set(x, y).divideScalar(pedestal.eyeZ - z));
      }
    }
  }
  return bounds;
}

it.each(['sky-gate', 'corona', 'nadir'] as const)(
  'docks one %s headset on the rail, clear of the central and side displays',
  (id) => {
    const body = bridgeBody(id);
    body.updateMatrixWorld();
    const sets = body.getObjectsByProperty('name', 'Watch headset');
    expect(sets).toHaveLength(1);
    const set = sets[0]!;
    const dock = set.parent!;
    const down = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0));
    const below = (p: T.Object3D) => p.children.filter((child) => child !== set && child !== dock);
    dock.getWorldPosition(down.ray.origin).y += 40;
    expect(down.intersectObjects(below(dock.parent!))[0]!.distance).toBeCloseTo(40);

    const crown = set.getWorldPosition(new T.Vector3());
    const up = new T.Raycaster(crown.clone().add(new T.Vector3(0, -40, 1)), new T.Vector3(0, 1, 0));
    down.ray.origin.copy(up.ray.origin).y += 80;
    const grip =
      down.intersectObjects(below(dock))[0]!.point.y - up.intersectObject(set)[0]!.point.y;
    expect(grip).toBeGreaterThanOrEqual(0);
    expect(grip).toBeLessThan(1.1);
    const headset = pilotBounds(set);
    expect(headset.max.y).toBeLessThan(0);
    const screens: T.Box2[] = [];
    body.traverse((object) => {
      if (
        object instanceof T.Mesh &&
        object.material instanceof T.MeshStandardMaterial &&
        object.material.emissiveMap
      )
        screens.push(pilotBounds(object));
    });
    expect(screens.length).toBeGreaterThan(0);
    expect(screens.some((screen) => screen.intersectsBox(headset))).toBe(false);
  },
);

it.each(['sky-gate', 'corona', 'nadir'] as const)(
  'matches the %s transfer map to the live bridge and refuses stale lighting',
  async (id) => {
    const raw = gunzipSync(await readFile('src/plugins/builtin/skypark/bridge-' + id + '.bin'));
    const body = bridgeBody(id);
    const exposed: number[] = [];
    const shaded: number[] = [];
    const deck: number[] = [];
    let right = 0;
    let bottom = 0;
    const atlas = unwrapBridge(body, (chart) => {
      if (
        chart.normal.y > 0.99 &&
        Math.abs(chart.start.y + 1.65) < 0.0001 &&
        chart.width > 10 &&
        chart.height > 10
      ) {
        for (let j = 0; j < chart.height; j++) {
          for (let i = 0; i < chart.width; i++) {
            deck.push(chart.x + i + atlasWidth * (chart.y + j));
          }
        }
      }
      if (chart.width === 1 && chart.height === 1 && chart.normal.z > 0) {
        const index = chart.x + atlasWidth * chart.y;
        if (chart.start.y > -0.475) exposed.push(index);
        if (chart.start.y < -0.92) shaded.push(index);
      }
      right = Math.max(right, chart.x + chart.width);
      bottom = Math.max(bottom, chart.y + chart.height);
    });
    expect(right).toBeLessThanOrEqual(atlas.width);
    expect(bottom).toBeLessThanOrEqual(atlas.height);
    expect(Math.max(right, bottom)).toBeLessThanOrEqual(4096);
    const out = new Uint8Array(atlas.width * atlas.height * 4);
    expect(restoreBridge(raw.subarray(0, -1), atlas, out)).toBe(false);
    expect(restoreBridge(raw, { ...atlas, stamp: atlas.stamp + 1 }, out)).toBe(false);
    expect(restoreBridge(raw, atlas, out)).toBe(true);
    expect(out[0]).toBe(0);
    expect(deck.length).toBeGreaterThan(10000);
    expect(deck.filter((index) => out[index * 4] === 0).length).toBe(0);
    const energy = (points: number[]) =>
      points.reduce((sum, index) => sum + (out[index * 4 + 2]! / 255) ** 2, 0) / points.length;
    expect(energy(shaded)).toBeGreaterThan(0);
    expect(energy(exposed)).toBeGreaterThan(energy(shaded) * 2);
    const peak = [0, 0, 0, 0];
    for (let i = 0; i < out.length; i++) peak[i % 4] = Math.max(peak[i % 4]!, out[i]!);
    expect(peak.every((value) => value > 120)).toBe(true);
  },
);

it.each([
  ['sky-gate', 1200, 1700],
  ['corona', 1500, 2000],
  ['nadir', 900, 1350],
] as const)(
  'keeps %s primary and navigation displays in sync at both reference speeds',
  (id, cruise, maximum) => {
    const printed: [string, number, number][] = [];
    const pen = {
      fillText(text: string, x: number, y: number) {
        printed.push([text, x, y]);
      },
      createLinearGradient: () => ({ addColorStop() {} }),
      arc() {},
      beginPath() {},
      clip() {},
      closePath() {},
      fill() {},
      fillRect() {},
      lineTo() {},
      moveTo() {},
      rect() {},
      restore() {},
      rotate() {},
      roundRect() {},
      save() {},
      scale() {},
      setLineDash() {},
      stroke() {},
      translate() {},
    };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) });
    vi.stubGlobal('Path2D', vi.fn());
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    const ctx = bridgeContext(id, scope());
    const main = instruments(ctx);
    const side = stationDisplays(ctx);
    for (const { panel } of [main, side]) {
      expect(panel.emissiveMap?.generateMipmaps).toBe(true);
      expect(panel.emissiveMap?.minFilter).toBe(T.LinearMipmapLinearFilter);
    }
    const { cruiseM } = shipMotion(id).envelope;
    for (const kmh of [cruise, maximum]) {
      const pose: VehiclePose = {
        dt: 1 / 60,
        elapsed: kmh / 60,
        weather: 'sky-clear',
        cameraMode: 'cockpit',
        speedMps: kmh / 3.6,
        verticalSpeedMps: 0,
        pitchRad: 0,
        bankRightRad: 0,
        throttle: kmh / maximum,
        roll: 0,
        pitch: 0,
        yaw: 0,
        cycle: undefined,
      };
      printed.length = 0;
      main.update(pose, cruiseM, 0);
      side.update(pose, cruiseM, 0, new T.Vector3());
      expect(printed).toContainEqual([String(kmh), 63, 164]);
      expect(printed).toContainEqual([String(kmh), 528, 416]);
      expect(printed).toContainEqual([String(kmh), 36, 157]);
      expect(printed).toContainEqual([(kmh / 60).toFixed(1) + ' KM', 277, 157]);
      const range = printed.find(([, x, y]) => x === 39 && y === 29);
      expect(Number.parseFloat(range?.[0] ?? '')).toBeGreaterThanOrEqual(kmh / 60 / 0.7);
    }
  },
);

it.for(['sky-gate', 'corona', 'nadir'] as const)(
  'keeps %s display corners visible through the bezel after batching',
  (id) => {
    const bag = scope();
    const root = new T.Group();
    const ctx = bridgeContext(id, bag);
    const m = finishes(ctx);
    const texture = bag.track(
      new T.CanvasTexture({ width: 1536, height: 496 } as HTMLCanvasElement),
    );
    const glass = displayGlass(ctx, texture);
    const legends = bag.track(new T.MeshStandardMaterial({ emissiveMap: texture }));
    const assembly = new T.Group();
    director(assembly, m, glass, legends, id);
    root.add(bake(assembly, ctx));
    root.updateMatrixWorld();
    const axis = new T.Vector3(1, 0, 0);
    for (const offset of [-0.12, 0.12]) {
      const eye = new T.Vector3(
        offset / pedestal.scale,
        0.03 / pedestal.scale,
        pedestal.eyeZ / 1000,
      );
      for (const x of [-0.316, 0.316])
        for (const y of [-0.217, 0.217]) {
          const point = new T.Vector3(x, y, 0.054)
            .applyAxisAngle(axis, -0.8)
            .add(new T.Vector3(0, -0.615, -1.35));
          const hit = new T.Raycaster(eye, point.clone().sub(eye).normalize()).intersectObject(
            root,
          )[0];
          if (!(hit?.object instanceof T.Mesh)) throw new Error('Missing display corner');
          expect(hit.object.material).toBe(glass);
          expect(hit.point.distanceTo(point)).toBeLessThan(0.0001);
        }
    }
  },
);
