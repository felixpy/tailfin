import { characters } from '@/gameplay/characters';
import { readFile } from 'node:fs/promises';
import { Group, MathUtils, Vector3, type Object3D } from 'three/webgpu';
import { expect, it, onTestFinished } from 'vitest';
import { disposeObject3D } from '@engine/three/dispose';
import type { Model } from '@/plugins/sdk';
import { biped } from '@/plugins/sdk/articulation';
import { armCycle, freeArm } from '@/plugins/sdk/deck/arm-cycle';
import { parseGlb } from '../scripts/parse-glb.mjs';

it.each([
  'plugins/skypark/jumper',
  ...characters.map(({ swimmer }) => 'plugins/' + swimmer.slice(0, -4)),
  'riders/pilot/pilot',
  'plugins/astronaut/astronaut',
])('keeps the wrists aligned through a full cycle on %s', async (path) => {
  const scene: Group = await parseGlb(await readFile('public/assets/' + path + '.glb'));
  onTestFinished(() => disposeObject3D(scene));
  const byName = new Map<string, Object3D>();
  scene.traverse((node) => byName.set(node.name, node));
  const model: Model = {
    scene,
    byName,
    animations: [],
    gltf: {} as Model['gltf'],
    getNode: (name) => byName.get(name),
  };
  const parent = new Group();
  parent.add(scene);
  parent.position.set(47, 12000, -314);
  parent.rotation.set(0.11, -1.4, 0.17);
  parent.scale.setScalar(1.33);
  const scale = 1.065;
  const elbow = byName.get('ElbowL')!;
  const original = elbow.position.length();
  elbow.position.multiplyScalar(scale);
  const rig = biped(model);
  expect(rig.sides[0]!.measure.upperArm).toBeCloseTo(original * scale, 6);
  const arms = rig.sides.map((side) => freeArm(model, side));
  const point = (name: string) => byName.get(name)!.getWorldPosition(new Vector3());
  const fingertips = () =>
    rig.sides.flatMap(({ side }) =>
      ['Thumb3', 'Middle3', 'Index3'].map((finger) => point(finger + side)),
    );
  const pose = (phase: number) => {
    rig.sides.forEach(({ sign }, i) => arms[i]!(armCycle(phase, sign, 1.18), 1, 1));
    parent.updateMatrixWorld(true);
  };
  pose(0);
  const start = fingertips();
  let peak = 0;
  for (let i = 1; i <= 72; i++) {
    pose((2 * Math.PI * i) / 72);
    for (const { side, measure } of rig.sides) {
      const wrist = point('Wrist' + side);
      const forearm = wrist.clone().sub(point('Elbow' + side));
      const hand = point('Middle1' + side).sub(wrist);
      expect(forearm.length()).toBeCloseTo(measure.forearm * parent.scale.x, 5);
      peak = Math.max(peak, forearm.angleTo(hand));
    }
  }
  expect(MathUtils.radToDeg(peak)).toBeLessThan(12);
  fingertips().forEach((p, i) => expect(p.distanceTo(start[i]!)).toBeLessThan(0.00001));
});
