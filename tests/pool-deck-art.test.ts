import { DisposableBag } from '@engine/core/disposable';
import {
  Box3,
  Group,
  Mesh,
  MeshBasicMaterial,
  NodeFrame,
  PerspectiveCamera,
  Raycaster,
  Triangle,
  Vector3,
  Vector4,
  WebGPUCoordinateSystem,
  type FramebufferTexture,
  ZeroFactor,
  OneMinusSrcAlphaFactor,
} from 'three/webgpu';
import { expect, it, onTestFinished, vi } from 'vitest';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { wristwatch } from '@/plugins/sdk/pool/club-deck-watch';
import { writingSet } from '@/plugins/sdk/pool/mezzanine-postcard';
import { Parts } from '@/plugins/sdk/pool/furniture-parts';
import { coldWater } from '@/plugins/sdk/pool/club-deck-water';
import { bore, bottom, level, flaskCentre, capCentre } from '@/plugins/sdk/pool/club-deck-layout';
import { flaskCapture } from '@/plugins/sdk/pool/club-deck-capture';
import { Kit } from '@/plugins/sdk/pool/club-kit-parts';
import { mug } from '@/plugins/sdk/pool/club-kit-vessels';
import { distanceSq, frontChaise, windowTables } from '@/plugins/sdk/pool/lounge-plan';
import { drinks } from '@/plugins/sdk/pool/poolside-table';
import { createSurface } from '@/plugins/sdk/pool/surface';

function context(): VehicleContext {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  return {
    id: 'corona',
    bag,
    lighting: { sunElevation: 42, sunAzimuth: 82 },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
    model: {
      scene: new Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      byName: new Map(),
      getNode: () => undefined,
    },
  };
}

function assemble(make: (b: Parts) => void, ctx = context()) {
  const b = new Parts();
  make(b);
  return b.finish(ctx).children as Mesh[];
}

it('rests the open flask and its separate lid on the table and keeps the water inside the bore', () => {
  const [x, z] = windowTables[0];
  const top = 0.494;
  const set = assemble((b) => coldWater(b, [x, top, z + 0.042]));
  const flask = new Box3(),
    lid = new Box3(),
    water = new Box3();
  const vertex = new Vector3();
  let cost = 0,
    reach = 0;
  const triangle = new Triangle();
  for (const mesh of set) {
    const g = mesh.geometry;
    const p = g.getAttribute('position'),
      uv = g.getAttribute('uv');
    const index = g.getIndex()!;
    cost += index.count / 3;
    for (let i = 0; i < index.count; i += 3) {
      triangle.a.fromBufferAttribute(p, index.getX(i));
      triangle.b.fromBufferAttribute(p, index.getX(i + 1));
      triangle.c.fromBufferAttribute(p, index.getX(i + 2));
      if (!(triangle.getArea() > 1e-13)) throw Error('Collapsed face in ' + mesh.name);
    }
    for (let i = 0; i < p.count; i++) {
      vertex.fromBufferAttribute(p, i);
      reach = Math.max(reach, Math.hypot(vertex.x - x, vertex.z - z));
      if (mesh.name === 'Pool · contacts') continue;
      if (mesh.name === 'Pool · soda glass' && uv.getX(i) < -0.5) {
        water.expandByPoint(vertex);
        if (Math.hypot(uv.getX(i) + 2, uv.getY(i)) > 1.00001)
          throw Error('Water UV escaped the bore');
      }
      if (vertex.x < x - 0.045) lid.expandByPoint(vertex);
      else flask.expandByPoint(vertex);
    }
  }
  expect(reach).toBeLessThan(0.21);
  expect(cost).toBeLessThan(7500);
  expect(flask.min.y).toBeCloseTo(top, 5);
  expect(lid.min.y).toBeCloseTo(top, 5);
  expect(lid.max.y - top).toBeGreaterThan(0.02);
  expect(lid.max.x).toBeLessThan(flask.min.x - 0.02);
  expect(flask.max.y - top).toBeGreaterThan(0.21);
  expect(water.min.y).toBeCloseTo(top + bottom, 5);
  expect(water.max.y - top).toBeCloseTo(level, 2);
  expect(water.max.x - water.min.x).toBeCloseTo(2 * bore, 5);
  expect(water.max.z - water.min.z).toBeCloseTo(2 * bore, 5);
  const centre = water.getCenter(new Vector3());
  expect(centre.x).toBeCloseTo(flaskCentre[0], 5);
  expect(centre.z).toBeCloseTo(flaskCentre[2], 5);
  expect(water.max.y).toBeCloseTo(flaskCentre[1], 2);
  const cap = lid.getCenter(new Vector3());
  expect(cap.x).toBeCloseTo(capCentre[0], 4);
  expect(cap.z).toBeCloseTo(capCentre[1], 4);
  expect(set.find((m) => m.name === 'Pool · soda glass')?.material).toMatchObject({
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
  });
  const ray = new Raycaster(new Vector3(centre.x, 1, centre.z), new Vector3(0, -1, 0));
  expect(ray.intersectObjects(set)[0]!.point.y).toBeCloseTo(top + level, 5);
});

it('seats the lime across both sides of the highball rim and composites the glass over water', () => {
  const ctx = context();
  const meshes = assemble(drinks, ctx);
  const glass = meshes.find((m) => m.name === 'Pool · soda glass')!;
  const fruit = meshes.find((m) => m.name === 'Pool · Celadon glaze')!;
  expect(glass.renderOrder).toBeGreaterThan(createSurface(ctx).mesh.renderOrder);

  const cup = new Vector3(0.053, 0, -0.024)
    .applyAxisAngle(new Vector3(0, 1, 0), 0.156)
    .add(new Vector3(1.828, 0.681, 6.769));
  const outward = new Vector3(Math.sin(-0.244), 0, Math.cos(-0.244));
  const mid = cup.addScaledVector(outward, 0.037);
  for (const side of [-1, 1]) {
    const ray = new Raycaster(mid, outward.clone().multiplyScalar(side));
    const wall = ray.intersectObject(glass)[0]!.distance;
    const cut = ray.intersectObject(fruit)[0]!.distance;
    expect(cut - wall).toBeGreaterThanOrEqual(0);
    expect(cut - wall).toBeLessThan(0.0005);
  }
});

it('keeps both wet slides grounded and inside the existing chaise clearance', () => {
  const meshes = assemble(drinks);
  const c = frontChaise;
  const left = new Box3(),
    right = new Box3();
  const local = new Vector3();
  let gap = 0,
    beads = 0;
  for (const mesh of meshes) {
    if (mesh.name === 'Pool · contacts') continue;
    const p = mesh.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        y = p.getY(i);
      if (x > 1.4 || y > 0.11) continue;
      gap = Math.max(gap, Math.sqrt(distanceSq(c, x, z)));
      const across = (x - c.x) * c.cos - (z - c.z) * c.sin;
      const along = (x - c.x) * c.sin + (z - c.z) * c.cos;
      local.set(across, y, along + 0.42 * across);
      (local.z < -0.775 ? left : right).expandByPoint(local);
      if (mesh.name === 'Pool · soda glass') beads++;
    }
  }
  expect(gap).toBeLessThan(0.21);
  expect(beads).toBeGreaterThan(0);
  expect(right.min.z - left.max.z).toBeGreaterThan(0.005);
  for (const shoe of [left, right]) {
    expect(shoe.min.y).toBeCloseTo(0, 5);
    expect(shoe.max.y).toBeGreaterThan(0.07);
    expect(shoe.max.y).toBeLessThan(0.081);
    expect(shoe.max.x).toBeGreaterThan(-c.halfWidth);
    expect(shoe.min.x).toBeLessThan(-c.halfWidth);
  }
});

it('leaves the used cup open with liquid below the rolled lip and its foot on the coaster', () => {
  const k = new Kit();
  mug(k.item([0, 0, 0]));
  const g = k.geometry();
  const mesh = new Mesh(g, new MeshBasicMaterial());
  onTestFinished(() => {
    g.dispose();
    mesh.material.dispose();
  });
  const height = (x: number) =>
    new Raycaster(new Vector3(x, 0.2, 0.002), new Vector3(0, -1, 0)).intersectObject(mesh)[0]!.point
      .y;
  expect(height(0.043) - height(0)).toBeGreaterThan(0.024);
  expect(height(0) - height(-0.048)).toBeGreaterThan(0.045);
  expect(height(-0.048)).toBeCloseTo(0.005, 5);
});

it('bounds the flask copy to the visible main eye and releases its private tile', () => {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const { image, crop, texel } = flaskCapture(bag);
  const release = vi.fn<() => void>();
  image.addEventListener('dispose', release);
  const frame = new NodeFrame();
  const room = new Group();
  const camera = new PerspectiveCamera(51, 16 / 9, 0.04, 360000);
  const target = { width: 1600, height: 900 };
  const copies: Vector4[] = [];
  frame.renderer = {
    coordinateSystem: WebGPUCoordinateSystem,
    getRenderTarget: () => target,
    copyFramebufferToTexture: (dest: FramebufferTexture, bounds: Vector4) => {
      expect(dest).toBe(image);
      copies.push(bounds.clone());
    },
  } as unknown as NodeFrame['renderer'];
  frame.camera = camera;
  frame.object = room;
  room.add(camera);
  room.position.set(-332, 9481, -2109);
  room.rotation.set(0.014, 1.16, -0.008);
  const [x, y, z] = flaskCentre;
  function view(range: number, pan = 0) {
    camera.position.set(x + pan, y, z + range);
    room.updateMatrixWorld(true);
    crop.update(frame);
    return crop.value.w;
  }
  expect(view(11)).toBe(0);
  expect(view(-1)).toBe(0);
  expect(view(0.73, 1.4)).toBe(0);
  camera.projectionMatrix.elements[6] = 0.19;
  expect(view(0.73)).toBe(0);
  expect(copies).toHaveLength(0);
  camera.updateProjectionMatrix();
  expect(view(0.45)).toBe(1);
  expect(view(2.17)).toBeGreaterThan(0);
  expect(crop.value.w).toBeLessThan(1);
  expect(copies[1]!.z).toBeLessThan(copies[0]!.z);
  expect(image.image.width).toBeLessThanOrEqual(512);
  expect(image.image.height).toBeLessThanOrEqual(512);
  expect(texel.value).toBe(1 / image.image.width);
  target.width = 390;
  target.height = 285;
  expect(view(0.24)).toBe(1);
  expect(copies).toHaveLength(3);
  const last = copies.at(-1)!;
  expect(last.x + last.z).toBeLessThanOrEqual(target.width);
  expect(last.y + last.w).toBeLessThanOrEqual(target.height);
  expect(view(5)).toBe(0);
  expect(copies).toHaveLength(3);
  bag.dispose();
  expect(view(0.51)).toBe(0);
  expect(copies).toHaveLength(3);
  expect(release).toHaveBeenCalledOnce();
});

function placedObjects(meshes: Mesh[], budget: number, maxBytes: number) {
  let triangles = 0,
    bytes = 0;
  const face = new Triangle();
  for (const { geometry: g, name } of meshes) {
    const p = g.getAttribute('position'),
      index = g.getIndex()!;
    triangles += index.count / 3;
    bytes += Object.values(g.attributes).reduce(
      (n, a) => n + a.array.byteLength,
      index.array.byteLength,
    );
    for (let i = 0; i < index.count; i += 3) {
      face.a.fromBufferAttribute(p, index.getX(i));
      face.b.fromBufferAttribute(p, index.getX(i + 1));
      face.c.fromBufferAttribute(p, index.getX(i + 2));
      if (!(face.getArea() > 1e-13)) throw Error('Collapsed triangle in ' + name + ' ' + i / 3);
    }
  }
  expect(meshes).toHaveLength(4);
  expect(bytes).toBeLessThan(maxBytes);
  expect(triangles).toBeLessThan(budget);
  return meshes.filter((m) => m.name !== 'Pool · contacts');
}

it('rests the buckle and case inside the tray inlay, away from the damp coaster', () => {
  const objects = placedObjects(
    assemble((k) => wristwatch(k, 0)),
    4600,
    210000,
  );
  const point = new Vector3();
  const clasp = new Box3(),
    dial = new Box3(),
    tail = new Box3();
  let extent = 0,
    clearance = Infinity;
  for (const mesh of objects) {
    const p = mesh.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i);
      extent = Math.max(extent, Math.hypot(point.x, point.z));
      clearance = Math.min(clearance, Math.hypot(point.x - 0.044, point.z + 0.017) - 0.065);
      (point.z < -0.067 ? clasp : point.z > 0.087 ? tail : dial).expandByPoint(point);
    }
  }
  expect(extent).toBeLessThan(0.175);
  expect(clearance).toBeGreaterThan(0.016);
  for (const part of [clasp, dial, tail]) expect(part.min.y).toBeCloseTo(0, 6);
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
  for (let i = 0; i < 7; i++) {
    const z = 0.072 + i * 0.0065;
    ray.ray.origin.set(-0.073 + Math.sin(0.252) * z, 0.1, 0.009 + Math.cos(0.252) * z);
    expect(ray.intersectObjects(objects)).toHaveLength(0);
    ray.ray.origin.x += 0.004;
    expect(ray.intersectObjects(objects)[0]!.point.y).toBeCloseTo(0.00328, 5);
  }
});

it('leaves the pen uncapped beside the postcard and rests all three pieces between the foil rules', () => {
  const objects = placedObjects(assemble(writingSet), 1800, 72000);
  const pen = new Box3(),
    card = new Box3(),
    cap = new Box3();
  const point = new Vector3();
  for (const mesh of objects) {
    const g = mesh.geometry,
      p = g.getAttribute('position'),
      ink = g.getAttribute('shelfLight');
    expect(ink?.count).toBe(mesh.name === 'Pool · Bookcloth' ? p.count : undefined);
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i);
      (ink ? card : point.x > 0 ? cap : pen).expandByPoint(point);
    }
  }
  for (const part of [pen, card, cap]) {
    expect(part.min.y).toBeCloseTo(0, 6);
    expect(part.min.x).toBeGreaterThan(-0.097);
    expect(part.max.x).toBeLessThan(0.103);
    expect(Math.max(Math.abs(part.min.z), Math.abs(part.max.z))).toBeLessThan(0.105);
  }
  expect(cap.min.x - card.max.x).toBeGreaterThan(0.003);
  expect(card.min.x - pen.max.x).toBeGreaterThan(0.0001);
  expect(card.max.y).toBeLessThan(0.001);
  expect(pen.max.z - pen.min.z).toBeGreaterThan(0.11);
});
