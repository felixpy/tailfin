import { MeshStandardNodeMaterial, UniformNode } from 'three/webgpu';
import { expect, it } from 'vitest';
import { rescueSuit } from '@/plugins/sdk/pool/rescue-suit';
import { lookAhead, swimmerEyes, turnGaze } from '@/plugins/sdk/pool/swim-gaze';
import { swimHair } from '@/plugins/sdk/pool/swim-hair';
import { swimmer } from './pool-swimmer';

it('settles the crown with the wet film while keeping the face and rig intact', async () => {
  const { skin, model } = await swimmer();
  const geo = skin.geometry;
  const original = { ...geo.attributes };
  const start = geo.getAttribute('position').count;
  const wet = rescueSuit(model, {});
  if (!(skin.material instanceof MeshStandardNodeMaterial)) throw Error('Missing swimmer material');
  let linked = false;
  skin.material.positionNode?.traverse((node) => {
    if (node === wet) linked = true;
  });
  expect(linked).toBe(true);
  for (const [key, before] of Object.entries(original)) {
    const after = geo.getAttribute(key);
    expect(before.array.every((value, i) => value === after.array[i])).toBe(true);
  }
  const position = geo.getAttribute('position');
  const shape = geo.getAttribute('wetHair');
  const joints = geo.getAttribute('skinIndex');
  const weights = geo.getAttribute('skinWeight');
  const head = skin.skeleton.bones.findIndex((bone) => bone.name === 'Helmet');
  let crown = 0;
  for (let i = 0; i < start; i++) {
    if (position.getY(i) > position.getY(crown)) crown = i;
    if (position.getY(i) < 1.69 && (shape.getX(i) || shape.getY(i) || shape.getZ(i)))
      throw Error('Wet hair moves a non-scalp vertex');
  }
  expect(shape.getY(crown)).toBeLessThan(0);
  let dry = 0;
  let soaked = 0;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    dry = Math.max(dry, y);
    soaked = Math.max(soaked, y + 0.032 * shape.getY(i));
  }
  expect(dry - soaked).toBeGreaterThan(0.017);
  expect(dry - soaked).toBeLessThan(0.025);
  expect(position.count).toBeGreaterThan(start);
  expect(geo.index?.array).toBeInstanceOf(Uint16Array);
  for (let i = start; i < position.count; i++) {
    if (joints.getX(i) !== head || weights.getX(i) !== 1 || shape.getW(i) <= 0)
      throw Error('Detached hair or a lock visible in first person');
  }
  swimHair(model, wet);
  expect(geo.getAttribute('position')).toBe(position);
});

it('leads a turn with a brief gaze shift independent of the frame rate', async () => {
  const { model } = await swimmer();
  const gaze = swimmerEyes(model);
  const turn = Math.PI / 2;
  const step = turnGaze(0, turn, 1 / 30);
  const half = turnGaze(0, turn, 1 / 60);
  expect(turnGaze(half, turn, 1 / 60)).toBeCloseTo(step, 6);
  expect(turnGaze(0, -turn, 1 / 30)).toBeCloseTo(-step, 6);
  expect(step).toBeLessThan(0);
  expect(step).toBeGreaterThan(-1.1);
  expect(Math.abs(turnGaze(step, 0, 0.25))).toBeLessThan(0.01);
  const offsets = new Set<number>();
  lookAhead(model, step);
  gaze.traverse((node) => {
    if (node instanceof UniformNode && typeof node.value === 'number') offsets.add(node.value);
  });
  expect(offsets.has(step)).toBe(true);
});
