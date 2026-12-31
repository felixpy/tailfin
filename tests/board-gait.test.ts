import { readFile } from 'node:fs/promises';
import { DisposableBag } from '@engine/core/disposable';
import { loadCompressedGLB, type LoadedGLB } from '@engine/three/asset-loader';
import { disposeObject3D } from '@engine/three/dispose';
import { Group, SkinnedMesh, Vector3, type Object3D } from 'three/webgpu';
import { expect, it, onTestFinished, vi } from 'vitest';
import { createDiver } from '@/plugins/sdk/pool/diver';
import { characters, platformGoggles } from '@/gameplay/characters';
import { boardApproach } from '@/plugins/sdk/pool/board-route';
import { stepLength } from '@/plugins/sdk/deck/step-length';
import { platformHall } from '@/plugins/sdk/pool/platform-hall';
import { poolMotion } from '@/plugins/sdk/pool/swim-motion';
import { waterDatum } from '@/plugins/sdk/pool/pool-entry';
import { stance } from '@/plugins/sdk/pool/dive';
import { handClearance, limbAngles, compareRun, runningTrials } from './crew-measurements';
import { parseGlb } from '../scripts/parse-glb.mjs';

vi.mock('@engine/three/asset-loader', () => ({
  loadCompressedGLB: vi.fn<typeof loadCompressedGLB>(),
}));

function skinned(node: Object3D | undefined): node is SkinnedMesh {
  return node instanceof SkinnedMesh;
}

async function loadRig(path: string, bag: DisposableBag) {
  const scene: Group = await parseGlb(await readFile('public/assets/plugins/' + path));
  bag.add(() => disposeObject3D(scene));
  const byName = new Map<string, Object3D>();
  scene.traverse((node) => byName.set(node.name, node));
  const model: LoadedGLB = {
    scene,
    byName,
    getNode: (name) => byName.get(name),
    animations: [],
    gltf: {} as LoadedGLB['gltf'],
  };
  return model;
}

async function walker(pilot: (typeof characters)[number] = characters[0]) {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const model = await loadRig(pilot.swimmer, bag);
  const { byName } = model;
  vi.mocked(loadCompressedGLB)
    .mockResolvedValueOnce(model)
    .mockResolvedValueOnce(await loadRig(platformGoggles, bag));
  const actor = createDiver({
    id: 'selene',
    character: () => pilot.id,
    bag,
    model,
    lighting: { sunElevation: 30, sunAzimuth: 70 },
    reduceFlashes: () => false,
    sampleElevation: () => 0,
  });
  actor.onDeck(0, 0, 0, 0);
  await vi.waitFor(() => expect(actor.ready).toBe(true));
  const skin = byName.get('Streamline');
  if (!skinned(skin)) throw new Error('Missing diver skin');
  return { actor, skin, byName };
}

it.each(characters)(
  '$name walks through the real lift opening with a planted foot and stops short of the lip',
  async (pilot) => {
    const { actor, skin } = await walker(pilot);
    const eye = new Vector3(0, 1.562, 8.53);
    const hall = platformHall(eye);
    hall.reset('pool');
    hall.step(1);
    expect(hall.ride()).toBe(true);
    hall.step(6);
    eye.y = hall.floorY + 1.562;
    const motion = poolMotion(eye, waterDatum, false, hall);
    motion.reset();
    const index = skin.geometry.getAttribute('skinIndex');
    const sole: number[] = [];
    for (let i = 0; i < index.count; i++) {
      if (skin.skeleton.bones[index.getX(i)]?.name.startsWith('Ankle')) sole.push(i);
    }
    const point = new Vector3();
    let contact = 0,
      edge = Infinity,
      doorGap = Infinity,
      overhead = Infinity,
      height = 0;
    const dt = 1 / 15;
    for (let i = 0; i * dt < 3.5; i++) {
      hall.step(dt);
      motion.step(dt, { pitchAxis: 1, rollAxis: 0, throttleAxis: 0 }, 0);
      const approach = boardApproach(eye.z, motion.pace);
      actor.root.position.copy(eye);
      actor.root.position.y = motion.height - 1.562 + stance;
      actor.onDeck(motion.pace, motion.cycles, approach, i * dt);
      actor.root.updateMatrixWorld(true);
      let lowest = Infinity;
      for (const id of sole) {
        skin.getVertexPosition(id, point).applyMatrix4(skin.matrixWorld);
        lowest = Math.min(lowest, point.y - hall.floorY);
        if (approach > 0) edge = Math.min(edge, point.z - 3.9);
      }
      contact = Math.max(contact, Math.abs(lowest));
      if (Math.abs(eye.z - 7.73) < 0.6 || approach > 0) {
        for (let j = 0; j < index.count; j++) {
          skin.getVertexPosition(j, point).applyMatrix4(skin.matrixWorld);
          height = Math.max(height, point.y - hall.floorY);
          if (point.z < 7.62 || point.z > 7.83) continue;
          doorGap = Math.min(doorGap, 0.588 * hall.door - Math.abs(point.x));
          overhead = Math.min(overhead, 2.3 + hall.floorY - point.y);
        }
      }
    }
    expect(hall.action()).toBe('jump');
    expect(contact).toBeLessThan(0.0002);
    expect(edge).toBeGreaterThan(0.03);
    expect(edge).toBeLessThan(0.062);
    expect(doorGap).toBeGreaterThan(0.24);
    expect(doorGap).toBeLessThan(0.5);
    expect(overhead).toBeGreaterThan(0.45);
    expect(height).toBeGreaterThan(2.1);
  },
);

it.each(characters)(
  'rests both heels and forefeet of $name on the deck until the takeoff stance',
  async (pilot) => {
    const { actor, skin, byName } = await walker(pilot);
    const indices = skin.geometry.getAttribute('skinIndex');
    const p = new Vector3();
    for (const side of ['L', 'R']) {
      const ankle = byName.get('Ankle' + side)!;
      const id = skin.skeleton.bones.findIndex((bone) => bone === ankle);
      const sole: number[] = [];
      for (let i = 0; i < indices.count; i++) if (indices.getX(i) === id) sole.push(i);
      let previous = Infinity;
      for (let step = 0; step <= 40; step++) {
        actor.onDeck(0, 0.2, step / 40, 1.35 + step / 120);
        actor.root.updateMatrixWorld(true);
        const origin = ankle.getWorldPosition(p).z;
        let heel = Infinity,
          forefoot = Infinity;
        for (const v of sole) {
          skin.getVertexPosition(v, p).applyMatrix4(skin.matrixWorld);
          if (p.z >= origin - 0.027) heel = Math.min(heel, p.y + stance);
          if (p.z <= origin - 0.066) forefoot = Math.min(forefoot, p.y + stance);
        }
        expect(Math.abs(Math.min(heel, forefoot))).toBeLessThan(0.0002);
        const gap = step === 0 ? Math.max(heel, forefoot) : Math.abs(previous - heel);
        expect(gap).toBeLessThan(step === 0 ? 0.0005 : 0.001);
        previous = heel;
      }
    }
  },
);

it('keeps the rolling sole planted in world space and hands the exact ready pose to the dive', async () => {
  const { actor, skin, byName } = await walker();
  const wrist = byName.get('WristR')!,
    ankle = byName.get('AnkleR')!;
  const p = new Vector3();
  expect(wrist.getWorldPosition(p).y).toBeLessThan(0.05);
  const indices = skin.geometry.getAttribute('skinIndex');
  const support: number[] = [];
  const foot = skin.skeleton.bones.findIndex((bone) => bone === ankle);
  for (let i = 0; i < indices.count; i++) if (indices.getX(i) === foot) support.push(i);
  expect(support.length).toBeGreaterThan(0);
  const patch = (i: number) => skin.getVertexPosition(i, p).applyMatrix4(skin.matrixWorld);
  let slip = 0,
    contact = -1,
    prior = 0;
  for (let i = 0; i <= 144; i++) {
    const progress = i / 240;
    const d = 2 * stepLength(1.24) * progress;
    actor.root.position.z = -d;
    actor.onDeck(1.24, progress, 0, d / 1.24);
    actor.root.updateMatrixWorld(true);
    if (contact >= 0) slip += Math.abs(patch(contact).z - prior);
    let y = Infinity;
    for (const id of support) {
      const point = patch(id);
      if (point.y >= y) continue;
      y = point.y;
      contact = id;
      prior = point.z;
    }
    expect(y).toBeCloseTo(-0.955, 3);
  }
  expect(slip).toBeLessThan(0.002);
  const snapshot = () => skin.skeleton.bones.map((b) => b.matrixWorld.clone());
  const pose = { phase: 'ready', time: 0, entry: 0, pitch: 0, roll: 0 } as const;
  actor.animate(pose);
  actor.root.updateMatrixWorld(true);
  const baseline = snapshot();
  const previous = wrist.getWorldPosition(p.clone());
  for (let i = 0; i <= 90; i++) {
    actor.onDeck(0, 11.1, i / 90, 18.84 + i / 90);
    wrist.getWorldPosition(p);
    if (i !== 0 && p.distanceTo(previous) > 0.041) throw new Error('Discontinuous arm raise');
    previous.copy(p);
  }
  actor.root.updateMatrixWorld(true);
  expect(snapshot()).toEqual(baseline);
  actor.onDeck(0.61, 2.3, 0, 3.8);
  actor.animate(pose);
  actor.root.updateMatrixWorld(true);
  expect(snapshot()).toEqual(baseline);
});

it.each(characters)(
  'reproduces the walking reference excursions in $name’s fitted pool rig',
  async (pilot) => {
    const { actor, byName } = await walker(pilot);
    const point = (name: string) => byName.get(name)!.getWorldPosition(new Vector3());
    for (const [pace, travel, bend, yaw] of [
      [1.127611, 206, 18, 8.8],
      [1.24256, 227, 16.7, 10.9],
    ] as const) {
      const path = Array.from({ length: 120 }, (_, i) => {
        const phase = i / 120;
        actor.onDeck(pace, phase, 0, (phase * 2 * stepLength(pace)) / pace);
        actor.root.updateMatrixWorld(true);
        const r = point('ArmR'),
          l = point('ArmL'),
          e = point('ElbowR'),
          w = point('WristR');
        return {
          phase,
          knee: limbAngles(point).knee,
          right: (r.z - w.z) * 1000,
          left: (l.z - point('WristL').z) * 1000,
          flexion: (e.clone().sub(r).angleTo(w.clone().sub(e)) * 180) / Math.PI,
          shoulder: (Math.atan2(l.z - r.z, r.x - l.x) * 180) / Math.PI,
        };
      });
      const peak = (k: 'left' | 'right' | 'shoulder') =>
        path.reduce((a, b) => (a[k] > b[k] ? a : b)).phase;
      expect(peak('right')).toBeGreaterThan(0.35);
      expect(peak('right')).toBeLessThan(0.51);
      expect(peak('left') - peak('right')).toBeCloseTo(0.5, 1);
      expect(peak('shoulder')).toBeLessThan(peak('right'));
      for (const [index, target] of [
        [12, 19],
        [60, 9],
        [78, 55],
        [90, 70],
      ] as const) {
        expect(Math.abs(path[index]!.knee - target)).toBeLessThan(7);
      }
      const cadence = (60 * pace) / stepLength(pace);
      expect(cadence).toBeCloseTo(120 / (pace < 1.2 ? 1.2334 : 1.1445), 0);
      for (const [k, ref, tol] of [
        ['right', travel, 24],
        ['left', travel, 24],
        ['flexion', bend, 3],
        ['shoulder', yaw, 2.35],
      ] as const) {
        const values = path.map((sample) => sample[k]);
        expect(Math.abs(Math.max(...values) - Math.min(...values) - ref), k).toBeLessThan(tol);
      }
    }
  },
);

it.each(characters)(
  'keeps $name’s running hands clear and follows the measured loading and swing phases',
  async (pilot) => {
    const { actor, byName } = await walker(pilot);
    const point = (name: string) => byName.get(name)!.getWorldPosition(new Vector3());
    const check = handClearance(actor.root);
    for (const trial of runningTrials) {
      let gap = Infinity;
      const samples = Array.from({ length: 120 }, (_, i) => {
        const phase = i / 120;
        actor.onDeck(trial.speed, phase, 0, (phase * 2 * stepLength(trial.speed)) / trial.speed);
        actor.root.updateMatrixWorld(true);
        if (i % 6 === 0) gap = Math.min(gap, check());
        return { phase, ...limbAngles(point) };
      });
      expect(gap).toBeGreaterThan(0.04);
      compareRun(trial, samples);
    }
  },
);
