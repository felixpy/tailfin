import { readFile } from 'node:fs/promises';
import { Group, Vector3, type Object3D } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { expect, it, onTestFinished } from 'vitest';
import { disposeObject3D } from '@engine/three/dispose';
import { characterFor } from '@/gameplay/characters';
import { buttonOf } from '@/gameplay/challenges/rhythm';
import { diveForms, divePreparation } from '@/gameplay/water-sports';
import type { Model } from '@/plugins/sdk';
import { fitSleeves } from '@/plugins/sdk/fitted-rig';
import { boardZ, createDive, recoverySeconds } from '@/plugins/sdk/pool/dive';
import { diveRig } from '@/plugins/sdk/pool/diver';
import { waterDatum } from '@/plugins/sdk/pool/pool-entry';
import { EntryTrack } from '@/plugins/sdk/pool/splash-track';
import { poseSwimmer } from '@/plugins/sdk/pool/swim-avatar';
import { poolMotion } from '@/plugins/sdk/pool/swim-motion';
import { parseGlb } from '../scripts/parse-glb.mjs';

const idle = { pitchAxis: 0, rollAxis: 0 };

async function rig() {
  const scene: Group = await parseGlb(
    await readFile('public/assets/plugins/' + characterFor().swimmer),
  );
  onTestFinished(() => disposeObject3D(scene));
  const byName = new Map<string, Object3D>();
  scene.traverse((node) => byName.set(node.name, node));
  const model: Model = {
    scene,
    byName,
    getNode: (id) => byName.get(id),
    animations: [],
    gltf: {} as Model['gltf'],
  };
  const root = new Group();
  root.add(scene);
  fitSleeves(model, true);
  const athlete = diveRig(model, uniform(0), 'platform');
  const swim = poseSwimmer(model, root, -5.3, athlete.deck);
  const point = (name: string) => byName.get(name)!.getWorldPosition(new Vector3());
  const gap = (joint: string) => point(joint + 'L').distanceTo(point(joint + 'R'));
  return { root, athlete, swim, point, gap };
}

function launch(count: number) {
  const dive = createDive(0.5);
  for (let i = 0; i < count; i++) dive.cycleForm();
  dive.start(0, boardZ, divePreparation);
  dive.step(divePreparation, idle);
  for (const note of dive.rhythm.phrase?.notes ?? []) {
    const button = buttonOf(note);
    if (button === 'both') throw Error('Expected a single diving input');
    dive.step(2 * (note.at - dive.pose.time), idle);
    if (note.kind !== 'release') dive.compress(true, button);
    if (note.kind !== 'hold') dive.compress(false, button);
  }
  dive.step(2 * (1.7 - dive.pose.time), idle);
  return dive;
}

it.each(diveForms)(
  'brakes, turns and drives two distinct kicks after the %s entry',
  async (form) => {
    const { root, athlete, swim, point, gap } = await rig();
    const dive = launch(diveForms.indexOf(form));
    expect(dive.form).toBe(form);
    expect(dive.entryPart).toBe('hands');
    expect(dive.score).toBeGreaterThanOrEqual(form === 'layout' ? 70 : 98);
    const { pose, position } = dive;
    function sample(t: number) {
      dive.step(t - pose.time, idle);
      root.position.copy(position);
      root.position.y += waterDatum;
      root.rotation.set(pose.pitch, pose.twist, pose.roll, 'ZXY');
      athlete.animate(pose);
      root.updateMatrixWorld(true);
      const hips = point('Pelvis');
      return {
        wrists: gap('Wrist'),
        feet: gap('Ankle'),
        leg: point('HipR').distanceTo(point('AnkleR')),
        reach: point('WristR').y - hips.y,
        head: point('Helmet').y - hips.y,
        z: hips.z,
      };
    }
    const entry = sample(0.1),
      spread = sample(0.58),
      turn = sample(1.12);
    expect(entry.wrists).toBeLessThan(0.12);
    expect(spread.wrists).toBeGreaterThan(1.2);
    expect(spread.head).toBeLessThan(-0.45);
    expect(Math.abs(turn.head)).toBeLessThan(0.25);
    const first = sample(1.54);
    expect(first.head).toBeGreaterThan(0.46);
    expect(first.z).toBeGreaterThan(turn.z + 0.07);
    const glide = sample(1.97),
      next = sample(2.38),
      surface = sample(2.78);
    for (const [kick, push] of [
      [first, glide],
      [next, surface],
    ] as const) {
      expect(kick.feet).toBeGreaterThan(0.5);
      expect(push.feet).toBeLessThan(0.27);
      expect(push.leg - kick.leg).toBeGreaterThan(0.23);
      expect(kick.reach - push.reach).toBeGreaterThan(0.34);
    }
    expect(surface.z).toBeLessThan(first.z - 0.18);
    sample(recoverySeconds + 1e-6);
    expect(pose.phase).toBe('finish');
    const joints = [
      'Pelvis',
      'Helmet',
      'ElbowR',
      'Middle3L',
      'Middle3R',
      'KneeL',
      'AnkleL',
      'AnkleR',
    ];
    const last = joints.map(point);
    const eye = new Vector3(position.x, waterDatum + 0.184, position.z - 0.41);
    const swimmer = poolMotion(eye, waterDatum);
    swimmer.reset();
    athlete.walk();
    swim(swimmer, eye, 0, 0, pose.clock);
    for (const [i, name] of joints.entries())
      expect(point(name).distanceTo(last[i]!), name).toBeLessThan(0.001);
  },
);

it('coasts between the two thrusts and decelerates before treading regardless of frame rate', () => {
  for (const fps of [24, 60, 144]) {
    const dive = launch(1);
    const velocity = (t: number) => {
      const dt = 1 / fps;
      dive.step(t - dt / 2 - dive.pose.time, idle);
      const from = dive.position.y;
      dive.step(dt, idle);
      return (dive.position.y - from) / dt;
    };
    expect(velocity(0.42)).toBeLessThan(-2);
    expect(Math.abs(velocity(1.1))).toBeLessThan(0.22);
    const drive = velocity(1.88),
      glide = velocity(2.26),
      kick = velocity(2.63);
    expect(drive).toBeGreaterThan(glide * 1.5);
    expect(glide).toBeGreaterThan(0.35);
    expect(kick).toBeGreaterThan(glide * 1.5);
    expect(velocity(3.15)).toBeLessThan(0.05);
  }
});

it('keeps feet-first misses upright and releases the submerged pose on a board restart', async () => {
  const { athlete, point, root } = await rig();
  const dive = createDive();
  function draw() {
    const { pitch, twist, roll } = dive.pose;
    root.rotation.set(pitch, twist, roll, 'ZXY');
    root.position.copy(dive.position);
    athlete.animate(dive.pose);
    root.updateMatrixWorld(true);
  }
  draw();
  const joints = ['Helmet', 'KneeL', 'AnkleR', 'Middle3R', 'Middle3L'];
  const ready = joints.map(point);
  for (const pitchAxis of [-1, 1]) {
    dive.start();
    dive.step(2, { ...idle, pitchAxis });
    expect(dive.entryPart).toBe('feet');
    expect(dive.score).toBe(0);
    dive.step(1.13 - dive.pose.time, idle);
    draw();
    expect(point('Helmet').y - point('Pelvis').y).toBeGreaterThan(0.48);
    expect(point('AnkleR').y).toBeLessThan(point('Pelvis').y);
    dive.step(1.94, idle);
    draw();
    dive.reset();
    draw();
    for (const [i, name] of joints.entries())
      expect(point(name).distanceTo(ready[i]!), name).toBeLessThan(0.001);
  }
});

it('closes the air cavity at the submerged toes, even with the rig hidden or still loading', async () => {
  const { root, athlete } = await rig();
  const pool = new Group();
  pool.position.set(2600000, 314000, -1400000);
  pool.rotation.y = 1.132;
  pool.add(root);
  const empty = new Group();
  for (const fps of [24, 60, 144]) {
    const dive = createDive(0.5);
    dive.cycleForm();
    dive.start();
    dive.step(0.16, idle);
    dive.compress(true);
    dive.step(0.2, idle);
    dive.compress(false);
    for (let i = 0; i < 4 * fps && dive.pose.phase === 'flight'; i++) dive.step(1 / fps, idle);
    expect(dive.pose.phase).toBe('water');
    root.visible = fps === 60;
    const live = new EntryTrack(),
      fallback = new EntryTrack();
    live.begin(dive, root);
    fallback.begin(dive, empty);
    const seals: Vector3[] = [];
    const toe = root.getObjectByName('AnkleR')!;
    const foot = new Vector3();
    do {
      const { pose, position } = dive;
      root.position.copy(position);
      root.position.y += waterDatum;
      root.rotation.set(pose.pitch, pose.twist, pose.roll, 'ZXY');
      athlete.animate(pose);
      live.observe(dive, root, (x, z) => seals.push(new Vector3(x, waterDatum, z)));
      fallback.observe(dive, empty, () => {});
      if (live.closedAt === Infinity) {
        foot.set(0, 0.199, -0.04);
        pool.worldToLocal(toe.localToWorld(foot));
      }
      dive.step(1 / fps, idle);
    } while (dive.pose.time < 0.48);
    expect(seals).toHaveLength(1);
    expect(Math.abs(foot.z - seals[0]!.z)).toBeLessThan(0.102);
    expect(Math.abs(seals[0]!.z - dive.contact.z)).toBeGreaterThan(1.55);
    expect(Math.abs(live.closedAt - fallback.closedAt)).toBeLessThan(0.021);
    expect(live.end.distanceTo(fallback.end)).toBeLessThan(0.055);
  }
});
