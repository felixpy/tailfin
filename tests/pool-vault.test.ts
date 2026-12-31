import { DisposableBag } from '@engine/core/disposable';
import * as T from 'three/webgpu';
import { expect, it, onTestFinished } from 'vitest';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { poolBerths } from '@/plugins/builtin/skypark/pool-berths';
import { poolSocket } from '@/plugins/builtin/skypark/sky-gate-pavilion';
import { Works } from '@/plugins/builtin/skypark/sky-gate-works';
import type { Coatings } from '@/plugins/builtin/skypark/sky-gate-finish';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import { Shell } from '@/plugins/sdk/pool/shell-parts';
import { teaLamps } from '@/plugins/sdk/pool/club-lanterns';
import { clubVault } from '@/plugins/sdk/pool/club-vault';
import { portal } from '@/plugins/sdk/pool/shell-portal';
import { shellDimensions } from '@/plugins/sdk/pool/shell-dimensions';
import { headRail, jamb, roofAt } from '@/plugins/sdk/pool/vault-plan';
import {
  hallEnd,
  landing,
  run,
  stairCentre,
  clubFloor,
  loungeOffset,
} from '@/plugins/sdk/pool/gallery-plan';
import { mezzanine } from '@/plugins/sdk/pool/mezzanine';
import {
  mezzanineUpholstery,
  chairX,
  chairs,
  tableX,
  tables,
} from '@/plugins/sdk/pool/mezzanine-upholstery';
import { Parts, patch } from '@/plugins/sdk/pool/furniture-parts';
import { teaSetting } from '@/plugins/sdk/pool/poolside-tea';
import {
  contactLine,
  service,
  serviceRange,
  spoonCenter,
  teaLevel,
} from '@/plugins/sdk/pool/poolside-tea-form';
import { letteredSpines } from '@/plugins/sdk/pool/mezzanine-lounge-library';
import { journal } from '@/plugins/sdk/pool/mezzanine-lounge-objects';

function context(): VehicleContext {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  return {
    id: 'corona',
    bag,
    lighting: { sunElevation: 21, sunAzimuth: 82 },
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

it('joins the tea meniscus to the cup and keeps the cutlery in the porcelain batch', () => {
  const parts = new Parts();
  parts.place(9.516, -6.724, 0, (local) => teaSetting(local, [0, 0, 0]), 3.446);
  parts.box('ceramic', 0xffffff, [4, 0, 0], [0.1, 0.1, 0.1]);
  const meshes = parts.finish(context()).children as T.Mesh[];
  const ceramic = meshes.filter((m) => m.geometry.hasAttribute('serviceFrame'));
  expect(ceramic).toHaveLength(1);
  const g = ceramic[0]!.geometry;
  const pos = g.getAttribute('position');
  const frame = g.getAttribute('serviceFrame');
  expect(frame.count).toBe(pos.count);
  expect(frame.getW(frame.count - 1)).toBe(0);
  const wall: number[][] = [],
    liquid: number[][] = [];
  const bowl: number[] = [],
    heel: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const part = Math.round(frame.getW(i) * 8);
    const y = frame.getY(i) * serviceRange;
    if (Math.abs(y - contactLine[1]) < 0.01) {
      const vertex = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      if (part === service.cup) wall.push(vertex);
      if (part === service.tea) liquid.push(vertex);
    }
    if (part === service.spoon) {
      const z = frame.getZ(i) * serviceRange - spoonCenter[2];
      if (z > 0 || Math.abs(z) < 0.01) bowl.push(y);
      if (z < -95) heel.push(y);
    }
  }
  expect(wall.length).toBeGreaterThanOrEqual(48);
  expect(liquid).toEqual(wall);
  expect(Math.min(...bowl)).toBeCloseTo(0, 2);
  expect(Math.min(...heel)).toBeCloseTo(0, 2);
  expect(Math.max(...bowl)).toBeGreaterThan(8);
});

it('seats both ends of the handle inside the outer wall, clear of the inner glaze and tea', () => {
  const parts = new Parts();
  teaSetting(parts, [0, 0, 0]);
  const root = parts.finish(context());
  const mesh = root.getObjectByName('Pool · Celadon glaze') as T.Mesh;
  const frame = mesh.geometry.getAttribute('serviceFrame');
  const pos = mesh.geometry.getAttribute('position');
  const uv = mesh.geometry.getAttribute('uv');
  const ray = new T.Raycaster();
  const tag = (i: number) => Math.round(frame.getW(i) * 8);
  const upper: number[] = [],
    lower: number[] = [];
  let clearance = Infinity;
  for (let i = 0; i < pos.count; i++) {
    if (tag(i) !== service.handle) continue;
    const point = new T.Vector3().fromBufferAttribute(pos, i);
    if (point.y * 1000 >= teaLevel - 0.75)
      clearance = Math.min(clearance, Math.hypot(point.x, point.z) * 1000 - contactLine[0]);
    const v = uv.getY(i);
    if (v !== 0 && v !== 1) continue;
    const inward = new T.Vector3(-point.x, 0, -point.z).normalize();
    ray.set(point.addScaledVector(inward, -0.008), inward);
    const wall = ray.intersectObject(mesh).find((hit) => tag(hit.face!.a) === service.cup)!;
    (v === 0 ? upper : lower).push(8 - wall.distance * 1000);
  }
  expect(clearance).toBeLessThan(Infinity);
  expect(clearance).toBeGreaterThan(1);
  for (const depths of [upper, lower]) {
    expect(depths.length).toBeGreaterThanOrEqual(8);
    expect(Math.min(...depths)).toBeGreaterThan(0.4);
    expect(Math.max(...depths)).toBeLessThan(0.8);
  }
});

it('keeps every mullion in contact with the sloping arch on both sides of the stem', () => {
  const ctx = context();
  const shell = new Shell();
  clubVault(shell, ctx.id);
  const room = shell.assemble(ctx);
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 0, -1), 0, 0.995);
  for (const post of headRail) {
    if (post === jamb) continue;
    for (const dx of [-0.023, 0.023]) {
      const x = post + dx;
      const gradient = (roofAt(x + 0.005) - roofAt(x - 0.005)) / 0.01;
      for (const offset of [0.044, 0.114, 0.168, 0.204, 0.259, 0.335]) {
        ray.ray.origin.set(x, roofAt(x) - offset * Math.hypot(1, gradient), hallEnd + 1);
        expect(ray.intersectObject(room).length, JSON.stringify({ x, offset })).toBeGreaterThan(0);
      }
    }
  }
});

it('trims the entry screen below the glazing and keeps the transom clear of the ship collar', () => {
  const ctx = context();
  const lining = new Shell();
  portal(lining, shellDimensions(ctx).height, true);
  let clearance = Infinity;
  for (const mesh of lining.assemble(ctx).children as T.Mesh[]) {
    const p = mesh.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i);
      if (x < -4.8 && y > 0.2) clearance = Math.min(clearance, roofAt(x) - y);
    }
  }
  expect(clearance).toBeGreaterThan(0.02);
  expect(clearance).toBeLessThan(0.2);
  const frame = new Shell();
  clubVault(frame, ctx.id, true);
  const y = shellDimensions(ctx).height + 0.12;
  const ray = new T.Raycaster(new T.Vector3(0.155, y, 9), new T.Vector3(0, 0, 1), 0, 1.01);
  expect(ray.intersectObject(frame.assemble(ctx)).length).toBeGreaterThan(0);
});

it('closes the exposed end grain between the stair soffit and the thinner landing', () => {
  const shell = new Shell();
  mezzanine(shell);
  const room = shell.assemble(context());
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 0, 1), 0, 0.17);
  for (const fraction of [-0.87, -0.24, 0.33, 0.92]) {
    ray.ray.origin.set(
      stairCentre(landing) + run.half * fraction,
      clubFloor - 0.235,
      landing - 0.15,
    );
    expect(ray.intersectObject(room)[0]?.distance).toBeCloseTo(0.15, 4);
  }
});

it('cuts continuous grain over bevels before rotating a chaise board', () => {
  const k = new Parts();
  k.place(-5.3, 2.41, 1.17, (local) =>
    local.box('teak', 0xb48051, [0.7, 0.46, -0.4], [0.81, 0.031, 0.075], 0.004, -0.56),
  );
  const item = k.finish(context()).children[0] as T.Mesh;
  const g = item.geometry;
  const pos = g.getAttribute('position'),
    uv = g.getAttribute('uv');
  const idx = g.index!.array;
  let largest = 0;
  for (let i = 0; i < idx.length; i++) {
    const a = idx[i]!,
      b = idx[i % 3 === 2 ? i - 2 : i + 1]!;
    const length = new T.Vector3()
      .fromBufferAttribute(pos, a)
      .distanceTo(new T.Vector3().fromBufferAttribute(pos, b));
    const cut = Math.hypot(0.46 * (uv.getX(a) - uv.getX(b)), 2.12 * (uv.getY(a) - uv.getY(b)));
    if (length > 1e-5) largest = Math.max(largest, cut / length);
  }
  expect(largest).toBeGreaterThan(0.99);
  expect(largest).toBeLessThan(1.16);
});

it('keeps the Sky Gate pressure trunk behind the curved entrance rib', () => {
  const { bag } = context();
  const works = new Works('hull');
  poolSocket(works);
  const grey = bag.track(new T.MeshBasicMaterial());
  const hull = works.finish({ bag } as ShipContext, new Proxy({} as Coatings, { get: () => grey }));
  const [x, y, z] = poolBerths['sky-gate'].origin;
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 0, -1), 0, 9);
  for (const u of [-6.96, -6.61, -6.17, -5.72, -5.22, -4.915]) {
    ray.ray.origin.set(x - u, y + roofAt(u), z - 10);
    expect(ray.intersectObject(hull)).toHaveLength(0);
    ray.ray.origin.y = y + 0.52;
    expect(ray.intersectObject(hull)[0]?.distance).toBeCloseTo(0.14, 3);
  }
});

it('unwraps a rolled binding without a normal seam or UV fold', () => {
  const g = patch(8, 2, (u, v) => [Math.cos(u * 2 * Math.PI), v, Math.sin(u * 2 * Math.PI)], true);
  onTestFinished(() => g.dispose());
  const normal = g.getAttribute('normal'),
    uv = g.getAttribute('uv');
  for (let j = 0; j < 3; j++) {
    const i = j * 9;
    expect(uv.getX(i)).toBe(0);
    expect(uv.getX(i + 8)).toBe(1);
    expect(new T.Vector3().fromBufferAttribute(normal, i)).toEqual(
      new T.Vector3().fromBufferAttribute(normal, i + 8),
    );
  }
});

it('stamps upright and stacked books in one batch without mirroring the lettering', () => {
  const k = new Parts();
  letteredSpines(k);
  const meshes = k.finish(context()).children as T.Mesh[];
  expect(meshes).toHaveLength(1);
  const geometry = meshes[0]!.geometry;
  const shelf = geometry.getAttribute('shelfLight');
  expect(shelf.count).toBe(geometry.getAttribute('position').count);
  expect(Math.max(...shelf.array)).toBeLessThan(0.25);
  expect(Math.min(...shelf.array)).toBeGreaterThan(0);
  const uv = geometry.getAttribute('uv'),
    normal = geometry.getAttribute('normal');
  const index = geometry.index!.array;
  let smallest = Infinity,
    margin = Infinity;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i]!,
      b = index[i + 1]!,
      c = index[i + 2]!;
    const area =
      (uv.getX(b) - uv.getX(a)) * (uv.getY(c) - uv.getY(a)) -
      (uv.getY(b) - uv.getY(a)) * (uv.getX(c) - uv.getX(a));
    smallest = Math.min(smallest, area);
    for (const v of [a, b, c]) {
      const u = uv.getX(v),
        w = uv.getY(v);
      margin = Math.min(margin, u, w, 1 - u, 1 - w, -normal.getX(v));
    }
  }
  expect(margin).toBeGreaterThan(0);
  expect(smallest).toBeGreaterThan(0);
});

it('prints both open volumes upright across their folds in the bookcloth batch', () => {
  const books = new Parts();
  journal(books, 0, 0, -1, 0);
  journal(books, 0, 0, 1, 0, true);
  const root = books.finish(context());
  expect(root.children).toHaveLength(1);
  const mesh = root.children[0] as T.Mesh;
  const ink = mesh.geometry.getAttribute('shelfLight');
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0), 0, 1);
  for (const spine of [-1, 1]) {
    for (const u of [0.13, 0.49, 0.51, 0.87]) {
      for (const v of [0.09, 0.75]) {
        ray.ray.origin.set((v - 0.5) * 0.192, clubFloor + 0.1, spine + (u - 0.5) * 0.256);
        const sheet = ray.intersectObject(mesh)[0]!;
        expect(sheet.uv!.x).toBeCloseTo(u, 5);
        expect(sheet.uv!.y).toBeCloseTo(0.125 + v * 0.75, 5);
        expect(Math.trunc(ink.getX(sheet.face!.a))).toBe(spine < 0 ? -1 : -2);
      }
    }
  }
});

it('fits the woven inserts and place settings onto the mezzanine joinery in room coordinates', () => {
  const ctx = context();
  const wood = new Shell();
  mezzanine(wood);
  const fitted = wood.assemble(ctx);
  const k = new Parts();
  mezzanineUpholstery(k);
  const objects = k.finish(ctx);
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0), 0, 1);
  for (const [z, yaw] of chairs) {
    const x = loungeOffset + chairX;
    ray.ray.origin.set(x, clubFloor + 0.85, z);
    const cushion = ray.intersectObject(objects)[0]!;
    const base = ray.intersectObject(fitted)[0]!;
    expect(base.point.y - clubFloor).toBeCloseTo(0.309, 3);
    expect(cushion.point.y - base.point.y).toBeCloseTo(0.127, 3);
    ray.ray.origin.set(x + Math.cos(yaw) * 0.332, clubFloor + 1, z + Math.sin(yaw) * 0.332);
    expect(ray.intersectObject(objects)[0]!.point.y - clubFloor).toBeCloseTo(0.9, 2);
  }
  for (const [z, setting] of tables) {
    ray.ray.origin.set(loungeOffset + teaLamps.x, clubFloor + 1.16, z);
    ray.ray.direction.set(0, 1, 0);
    const diffuser = ray.intersectObject(fitted)[0]!;
    expect(diffuser.point.y).toBeCloseTo(teaLamps.y - 0.001, 4);
    expect(diffuser.point.x - (loungeOffset + tableX)).toBeLessThan(0.216);
    ray.ray.direction.set(0, -1, 0);
    if (setting === 'folio') continue;
    ray.ray.origin.set(
      loungeOffset + tableX - 0.043,
      clubFloor + 0.94,
      z + (setting === 'tea' ? 0.023 : 0.143),
    );
    const liquid = ray.intersectObject(objects)[0]!;
    const board = ray.intersectObject(fitted)[0]!;
    expect(liquid.point.y - board.point.y).toBeCloseTo(0.0667, 4);
  }
});
