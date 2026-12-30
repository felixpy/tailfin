import { characters } from '@/gameplay/characters';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import type { LoadedGLB } from '@engine/three/asset-loader';
import { DisposableBag } from '@engine/core/disposable';
import { Box3, Group, Ray, Vector3, PerspectiveCamera, type BufferAttribute } from 'three/webgpu';
import { expect, it, onTestFinished } from 'vitest';
import { decodeLuggage } from '@/plugins/sdk/pool/orbit-luggage-data';
import { decodeTowels } from '@/plugins/sdk/pool/towels-data';
import { sunTowel } from '@/plugins/sdk/pool/poolside-chaises';
import { createPool } from '@/plugins/sdk/pool/pavilion';
import { loungeCamera } from '@/plugins/sdk/pool/pool-lounge';
import {
  frontChaise,
  poolChaises,
  diveChaise,
  nearestLounger,
} from '@/plugins/sdk/pool/lounge-plan';
import { poolMotion } from '@/plugins/sdk/pool/swim-motion';
import { platformHall } from '@/plugins/sdk/pool/platform-hall';
import { waterDatum } from '@/plugins/sdk/pool/pool-entry';
import { nailBed } from '@/plugins/sdk/pool/nail-bed';
import { bindSwimSkin } from '@/plugins/sdk/pool/swim-skin';
import { swimmer } from './pool-swimmer';

it('keeps a distinct nail on each distal phalanx with the same bind coordinates after flexion', async () => {
  const { model, skin, pose, root } = await swimmer();
  nailBed(model);
  const field = skin.geometry.getAttribute('nailBed');
  const joints = skin.geometry.getAttribute('skinIndex');
  const patches = new Map<string, number>();
  for (let i = 0; i < field.count; i++) {
    if (field.getX(i) < 0.07) continue;
    const name = skin.skeleton.bones[joints.getX(i)]!.name;
    patches.set(name, (patches.get(name) ?? 0) + 1);
  }
  expect(patches.size).toBe(10);
  for (const [name, size] of patches) {
    expect(name).toMatch(/^(Thumb|Index|Middle|Ring|Little)3[LR]$/);
    expect(size).toBeGreaterThan(8);
  }
  pose(poolChaises[0]!, 1.08);
  root.updateMatrixWorld(true);
  nailBed(model);
  expect(skin.geometry.getAttribute('nailBed').array).toEqual(field.array);
});

it.each(characters)('seals $name at garment and finger seams', async ({ swimmer: path }) => {
  const { skin } = await swimmer(path);
  const points = skin.geometry.getAttribute('position');
  const faces = skin.geometry.index!;
  const ids = new Map<string, number>();
  const weld = Array.from({ length: points.count }, (_, i) => {
    const key = [points.getX(i), points.getY(i), points.getZ(i)].join(',');
    if (!ids.has(key)) ids.set(key, ids.size);
    return ids.get(key)!;
  });
  const edges = new Set<number>();
  for (let i = 0; i < faces.count; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = weld[faces.getX(i + k)]!;
      const b = weld[faces.getX(i + ((k + 1) % 3))]!;
      edges.add(a * ids.size + b);
    }
  }
  expect(edges.size).toBe(faces.count);
  for (const edge of edges) {
    const a = Math.floor(edge / ids.size),
      b = edge % ids.size;
    if (a === b || !edges.has(b * ids.size + a)) throw Error('Open or collapsed edge at ' + a);
  }
});

it.each(characters)(
  'keeps $name’s collar continuous and ring fingers rounded',
  async ({ swimmer: path }) => {
    const { skin } = await swimmer(path);
    const index = skin.geometry.index!;
    const joints = skin.geometry.getAttribute('skinIndex');
    const positions = skin.geometry.getAttribute('position');
    const throat = new Map<number, Vector3>();
    const fingers = { Ring2L: [] as Vector3[], Ring2R: [] as Vector3[] };
    for (let i = 0; i < positions.count; i++) {
      const bone = skin.skeleton.bones[joints.getX(i)]!.name;
      if (bone === 'Ring2L' || bone === 'Ring2R')
        fingers[bone].push(new Vector3().fromBufferAttribute(positions, i));
      if (bone !== 'Nape') continue;
      const p = new Vector3().fromBufferAttribute(positions, i);
      if (Math.abs(p.x) < 0.072 && p.y > 1.51 && p.y < 1.557 && Math.abs(p.z) < 0.083)
        throat.set(i, p);
    }
    let longest = 0;
    for (let i = 0; i < index.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const a = throat.get(index.getX(i + k));
        const b = throat.get(index.getX(i + ((k + 1) % 3)));
        if (a && b) longest = Math.max(longest, a.distanceTo(b));
      }
    }
    expect(longest).toBeGreaterThan(0);
    expect(longest).toBeLessThan(0.0075);
    for (const points of Object.values(fingers)) {
      const middle = new Box3().setFromPoints(points).getCenter(new Vector3()).x;
      for (const offset of [-0.004, 0, 0.004]) {
        const band = points.filter((p) => Math.abs(p.x - middle - offset) < 0.003);
        const size = new Box3().setFromPoints(band).getSize(new Vector3());
        expect(size.z).toBeGreaterThan(0.0105);
        expect(size.z).toBeGreaterThan(size.y * 0.74);
      }
    }
  },
);

it.each(['sky-gate', 'selene'])('walks to a lounger and returns to the same deck on %s', (id) => {
  const scene = new Group();
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const pool = createPool(
    {
      id,
      bag,
      model: {
        scene,
        animations: [],
        byName: new Map(),
        getNode: () => undefined,
        gltf: {} as LoadedGLB['gltf'],
      },
      lighting: { sunElevation: 36, sunAzimuth: 123 },
      reduceFlashes: () => false,
      sampleElevation: () => 0,
    },
    scene,
  );
  const camera = new PerspectiveCamera(60, 1440 / 700),
    velocity = new Vector3();
  function move(seconds: number, pitchAxis = 0, rollAxis = 0) {
    pool.pilot!.control({ pitchAxis, rollAxis, throttleAxis: 0, rudderAxis: 0, level: false });
    for (let i = 0; i < Math.round(seconds * 60); i++)
      pool.step(1 / 60, velocity, velocity, camera);
  }
  function approach() {
    expect(pool.trigger(true)).toBe(true);
    expect(pool.status().pool?.lounger).toBeUndefined();
    if (id === 'selene') {
      pool.selectView?.(3);
      move(2, 1, -1);
    } else move(0.33, 0, -1);
    move(0.75);
  }
  approach();
  const start = camera.position.clone();
  expect(pool.status().pool?.lounger).toBe(true);
  expect(pool.status().prompt?.label.en).toBe('Lie down');
  expect(pool.trigger(true)).toBe(true);
  expect(pool.status()).toMatchObject({
    resting: true,
    busy: false,
    following: true,
    prompt: { label: { en: 'Get up' } },
  });
  expect(pool.status().stroke).toBeUndefined();
  expect(pool.status().pool).toBeUndefined();
  move(1);
  const reclined = camera.position.clone(),
    heading = camera.quaternion.clone();
  expect(reclined.distanceTo(start)).toBeGreaterThan(0.65);
  pool.orbit(380, -95);
  move(1, 1, 1);
  expect(camera.position.distanceTo(reclined)).toBeLessThan(0.001);
  expect(heading.angleTo(camera.quaternion)).toBeGreaterThan(1);
  expect(pool.status().travelM).toBe(0);
  expect(pool.pilot?.button?.('technique', true)).toBe(false);
  const initial = id === 'selene' ? 'first' : 'third';
  expect(pool.status().perspective).toBe(initial);
  for (const perspective of [initial === 'third' ? 'first' : 'third', initial]) {
    expect(pool.pilot?.button?.('perspective', true)).toBe(true);
    expect(pool.pilot?.button?.('perspective', false)).toBe(true);
    move(0.1);
    expect(pool.status()).toMatchObject({ resting: true, perspective });
  }
  expect(camera.position.distanceTo(reclined)).toBeLessThan(0.001);
  expect(pool.trigger(true)).toBe(true);
  move(1);
  expect(pool.status().resting).toBeUndefined();
  expect(camera.position.distanceTo(start)).toBeLessThan(0.002);
  expect(pool.status().pool?.lounger).toBe(true);
  expect(pool.trigger(true)).toBe(true);
  pool.releaseView();
  expect(pool.following).toBe(false);
  expect(pool.status().resting).toBeUndefined();
  approach();
  expect(pool.trigger(true)).toBe(true);
  expect(pool.status().resting).toBe(true);
  expect(pool.selectView?.(1)).toBe(true);
  expect(pool.status().resting).toBeUndefined();
  expect(pool.status().pool?.lounger).toBeUndefined();
  pool.releaseView();
  expect(pool.following).toBe(false);
});
const chaises = [...poolChaises, diveChaise];

it('leaves clearance for the draped towel beneath the knees', async () => {
  const { root, skin, pose } = await swimmer();
  const bytes = await readFile('src/plugins/sdk/pool/towels.bin');
  const values = new Int16Array(
    decodeTowels(new Uint8Array(gunzipSync(bytes))).drape.values.buffer,
  );
  const c = frontChaise;
  const dx = sunTowel.x - c.x,
    dz = sunTowel.z - c.z;
  const x = dx * c.cos - dz * c.sin,
    z = dx * c.sin + dz * c.cos;
  const heights = new Map<number, number>();
  const bin = (u: number, v: number) => Math.round(u * 50) * 256 + Math.round(v * 50);
  for (let i = 0; i < values.length; i += 5) {
    const idx = bin(x + values[i]! / 32768, z - values[i + 1]! / 32768);
    heights.set(idx, Math.max(heights.get(idx) ?? 0, sunTowel.y + values[i + 2]! / 32768));
  }
  pose(c, 0);
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const p = new Vector3();
  let clearance = Infinity;
  for (let i = 0; i < skin.geometry.getAttribute('position').count; i++) {
    skin.getVertexPosition(i, p).applyMatrix4(skin.matrixWorld).applyMatrix4(inv);
    clearance = Math.min(clearance, p.y - (heights.get(bin(p.x, p.z)) ?? 0));
  }
  expect(clearance).toBeGreaterThan(0);
  expect(clearance).toBeLessThan(0.1);
});

it('keeps the orbital swim bag beneath the slats, between the rails and clear of the legs', async () => {
  const bytes = await readFile('src/plugins/sdk/pool/orbit-luggage.bin');
  const { positions, pad } = decodeLuggage(new Uint8Array(gunzipSync(bytes)));
  let bottom = Infinity,
    top = 0,
    across = 0,
    along = 0;
  for (let i = 0; i < positions.length; i += 3) {
    bottom = Math.min(bottom, positions[i + 1]!);
    top = Math.max(top, positions[i + 1]!);
    across = Math.max(across, Math.abs(positions[i]! - diveChaise.x));
    along = Math.max(along, Math.abs(positions[i + 2]! - diveChaise.z));
  }
  expect(bottom).toBe(0);
  expect(top).toBeLessThan(0.278);
  expect(across).toBeLessThan(0.392);
  expect(along).toBeLessThan(0.888);
  expect(pad.every((n, i) => i % 3 !== 1 || (n > 0 && n < 0.002))).toBe(true);
});

it('stops at the frame of every lounger and offers the closest one', () => {
  for (const c of chaises) {
    const space = c === diveChaise;
    const foot = c.z < -9 || c.floor > 0;
    const side = space || c === poolChaises[0] ? -1 : 1;
    const x = foot ? c.x - 1.54 * c.sin : c.x + side * 1.3 * c.cos;
    const z = foot ? c.z - 1.54 * c.cos : c.z - side * 1.3 * c.sin;
    const eye = new Vector3(x, c.floor + 1.562, z);
    const hall = space ? platformHall(eye) : undefined;
    hall?.reset('pool');
    const motion = poolMotion(eye, waterDatum, false, hall);
    motion.reset();
    const approach = { rollAxis: foot ? 0 : -side, pitchAxis: foot ? -1 : 0, throttleAxis: 0 };
    for (let i = 0; i < 60; i++) motion.step(1 / 60, approach, c.yaw);
    expect(motion.place).toBe('deck');
    expect(eye.y).toBeCloseTo(1.562 + c.floor, 1);
    expect(nearestLounger(eye.x, eye.z, space)).toBe(c);
    const dx = eye.x - c.x,
      dz = eye.z - c.z;
    const across = Math.abs(dx * c.cos - dz * c.sin) - c.halfWidth;
    const along = Math.abs(dx * c.sin + dz * c.cos) - c.halfLength;
    expect(Math.max(across, along)).toBeGreaterThanOrEqual(0.21 - 1e-6);
    expect(Math.max(across, along), c.x + ',' + c.z).toBeLessThan(0.25);
  }
});

it.each(characters)(
  'keeps the longest fingertips aligned in the fitted $name mesh',
  async ({ swimmer: path }) => {
    const { skin } = await swimmer(path);
    const joints = skin.geometry.getAttribute('skinIndex');
    const positions = skin.geometry.getAttribute('position');
    const { bones, boneInverses } = skin.skeleton;
    for (const side of ['L', 'R']) {
      const wrist = bones.findIndex((bone) => bone.name === 'Wrist' + side);
      const local = boneInverses[wrist]!.clone().multiply(skin.bindMatrix);
      for (const digit of ['Index3', 'Middle3', 'Ring3']) {
        const points: Vector3[] = [];
        for (let i = 0; i < joints.count; i++) {
          if (bones[joints.getX(i)]!.name === digit + side)
            points.push(new Vector3().fromBufferAttribute(positions, i).applyMatrix4(local));
        }
        const end = Math.max(...points.map((p) => p.z));
        const centre = (start: number, finish: number) => {
          const slice = points.filter((p) => end - p.z >= start && end - p.z < finish);
          expect(slice.length).toBeGreaterThan(0);
          return slice.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(slice.length);
        };
        const delta = centre(0, 0.006).sub(centre(0.015, 0.024));
        expect(Math.hypot(delta.x, delta.y), digit + side).toBeLessThan(0.006);
      }
    }
  },
);

function checkHand(index: BufferAttribute, torso: Vector3[], hand: Map<string, Vector3[]>) {
  type Face = { a: Vector3; b: Vector3; c: Vector3 } & Record<
    'left' | 'right' | 'top' | 'bottom',
    number
  >;
  const triangles: Face[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = torso[index.getX(i)],
      b = torso[index.getX(i + 1)],
      c = torso[index.getX(i + 2)];
    if (!a || !b || !c) continue;
    triangles.push({
      a,
      b,
      c,
      left: Math.min(a.x, b.x, c.x),
      right: Math.max(a.x, b.x, c.x),
      bottom: Math.min(a.z, b.z, c.z),
      top: Math.max(a.z, b.z, c.z),
    });
  }
  const hit = new Vector3();
  const strips = new Map<number, typeof triangles>();
  const strip = (i: number) => triangles.filter((t) => t.top * 50 >= i && t.bottom * 50 <= i + 1);
  const ray = new Ray(new Vector3(), new Vector3(0, -1, 0));
  expect(hand.size).toBe(16);
  for (const [name, points] of hand) {
    let closest = Infinity;
    for (const p of points) {
      ray.origin.set(p.x, 1, p.z);
      const i = Math.floor(50 * p.z);
      if (!strips.has(i)) strips.set(i, strip(i));
      for (const t of strips.get(i)!) {
        if (p.x < t.left || p.x > t.right || p.z < t.bottom || p.z > t.top) continue;
        if (ray.intersectTriangle(t.a, t.b, t.c, false, hit))
          closest = Math.min(closest, p.y - hit.y);
      }
    }
    expect(closest, name).toBeGreaterThan(-0.00015);
    const knuckle = /^(Index|Middle|Ring|Little)1L$/.test(name);
    expect(closest, name).toBeLessThan(knuckle ? 0.0036 : 0.0023);
  }
}

it.each(characters)('supports $name on all seat and backrest angles', async ({ swimmer: path }) => {
  const { root, skin, pose, byName } = await swimmer(path);
  bindSwimSkin(skin);
  const neutral = skin.geometry;
  const p = new Vector3();
  const camera = new PerspectiveCamera(55, 1440 / 900, 0.062, 100);
  camera.rotation.order = 'YXZ';
  const joints = skin.geometry.getAttribute('skinIndex');
  for (const c of chaises) {
    let planted: typeof neutral | undefined;
    for (const time of [1.06, 3.18]) {
      pose(c, time);
      planted ??= skin.geometry;
      expect(skin.geometry).toBe(planted);
      expect(planted).not.toBe(neutral);
      root.updateMatrixWorld(true);
      skin.skeleton.update();
      const inv = root.matrixWorld.clone().invert();
      const eye = byName.get('Helmet')!.localToWorld(new Vector3(0, 0.075, 0.05));
      loungeCamera(c, camera.position, camera.rotation, false, 0, 0);
      expect(camera.position.distanceTo(eye)).toBeLessThan(0.013);
      camera.fov = loungeCamera(c, camera.position, camera.rotation, true, 0, 0);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      let pelvis = Infinity,
        back = Infinity,
        head = Infinity,
        left = Infinity,
        right = Infinity,
        extent = 0,
        leftElbow = Infinity,
        rightElbow = Infinity,
        palm = Infinity,
        little = Infinity;
      const torso: Vector3[] = [];
      const hand = new Map<string, Vector3[]>();
      const patches = new Map<string, Box3>();
      const orbitSamples: Vector3[] = [];
      const reach = new Vector3();
      for (let i = 0; i < joints.count; i++) {
        const id = skin.skeleton.bones[joints.getX(i)]!.name;
        skin.getVertexPosition(i, p).applyMatrix4(skin.matrixWorld);
        if (i % 113 === 0) orbitSamples.push(p.clone());
        reach.copy(p).project(camera);
        extent = Math.max(extent, Math.abs(reach.x), Math.abs(reach.y));
        p.applyMatrix4(inv);
        if (Math.abs(p.y - c.top) < 0.002) {
          const patch = /^(Wrist|Little\d)R$/.test(id) ? 'palm' : id;
          if (!patches.has(patch)) patches.set(patch, new Box3());
          patches.get(patch)!.expandByPoint(p);
        }
        const normal =
          (p.y - c.rail) * Math.cos(c.slope) - (p.z - c.hinge) * Math.sin(c.slope) - c.back;
        const distance = (p.y - c.rail) * Math.sin(c.slope) + (p.z - c.hinge) * Math.cos(c.slope);
        if (id.startsWith('SeatFold')) pelvis = Math.min(pelvis, p.y - c.top);
        if (id === 'AnkleL') left = Math.min(left, p.y - c.top);
        if (id === 'AnkleR') right = Math.min(right, p.y - c.top);
        if (distance > 0.28 && distance < 0.55 && Math.abs(p.x) < 0.16)
          back = Math.min(normal, back);
        if (id.startsWith('Elbow')) {
          if (id.endsWith('L')) leftElbow = Math.min(leftElbow, normal);
          else rightElbow = Math.min(rightElbow, normal);
        }
        if (id === 'WristR') palm = Math.min(palm, p.y - c.top);
        if (id === 'Little3R') little = Math.min(little, p.y - c.top);
        if (/^(Pelvis|Hip|Spine|Chest)/.test(id) && normal > 0.13 && distance < 0.39)
          torso[i] = new Vector3(p.x, normal, distance);
        if (/^(Wrist|(Thumb|Index|Middle|Ring|Little)[123])L$/.test(id)) {
          const points = hand.get(id) ?? [];
          points.push(new Vector3(p.x, normal, distance));
          hand.set(id, points);
        }
        if (distance > 0.69 && distance < 0.824 && Math.abs(p.x) < 0.13) {
          const pillow = c.surface === 'teak' ? 0 : c.surface === 'linen' ? 0.098 : 0.1015;
          head = Math.min(head, normal - pillow);
        }
      }
      expect(extent).toBeLessThan(0.83);
      expect(Math.max(Math.abs(left), Math.abs(right), Math.abs(pelvis))).toBeLessThan(0.002);
      expect(Math.abs(back)).toBeLessThan(0.006);
      expect(Math.abs(head)).toBeLessThan(0.006);
      expect(Math.abs(leftElbow)).toBeLessThan(0.004);
      expect(Math.abs(rightElbow)).toBeLessThan(0.004);
      expect(Math.abs(palm)).toBeLessThan(0.002);
      expect(Math.abs(little)).toBeLessThan(0.002);
      expect(patches.get('palm')!.getSize(p).z).toBeGreaterThan(0.11);
      checkHand(skin.geometry.index!, torso, hand);
      for (const side of ['L', 'R']) {
        const seat = patches.get('SeatFold' + side)!.getSize(p);
        expect(Math.min(seat.x, seat.z)).toBeGreaterThan(0.067);
        const heel = patches.get('Ankle' + side)!.getSize(p);
        expect(heel.x).toBeGreaterThan(0.02);
        expect(heel.z).toBeGreaterThan(0.01);
        const upper = byName.get('Arm' + side)!;
        const front = new Vector3(0, 1, 0)
          .transformDirection(upper.matrixWorld)
          .transformDirection(inv);
        expect(front.angleTo(new Vector3(0, Math.cos(c.slope), -Math.sin(c.slope)))).toBeLessThan(
          0.88,
        );
        const elbow = byName
          .get('Elbow' + side)!
          .getWorldPosition(p)
          .applyMatrix4(inv);
        expect(Math.abs(elbow.x)).toBeLessThan(0.29);
        const wrist = byName.get('Wrist' + side)!;
        const axis = wrist.position.clone().normalize();
        const { x, y, z, w } = wrist.quaternion;
        const twist = 2 * Math.atan2(Math.abs(axis.dot(new Vector3(x, y, z))), Math.abs(w));
        expect(twist).toBeLessThan(0.35);
        const fingers = new Vector3(0, 0, 1).applyQuaternion(wrist.quaternion);
        expect(fingers.angleTo(axis)).toBeLessThan(0.8);
      }
      let extremes = 0;
      for (const pitch of [-1, 0, 1]) {
        for (let i = 0; i < 24; i++) {
          camera.fov = loungeCamera(
            c,
            camera.position,
            camera.rotation,
            true,
            (i * Math.PI) / 12,
            pitch,
          );
          camera.updateProjectionMatrix();
          camera.updateMatrixWorld(true);
          for (const sample of orbitSamples) {
            p.copy(sample).project(camera);
            extremes = Math.max(extremes, Math.abs(p.x), Math.abs(p.y));
          }
        }
      }
      expect(extremes).toBeLessThan(0.97);
    }
    pose.restore();
    expect(skin.geometry).toBe(neutral);
  }
});
