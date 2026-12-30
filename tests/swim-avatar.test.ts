import { characters, characterFor } from '@/gameplay/characters';
import { readFile } from 'node:fs/promises';
import type { LoadedGLB } from '@engine/three/asset-loader';
import { disposeObject3D } from '@engine/three/dispose';
import {
  Color,
  Group,
  MeshStandardMaterial,
  MeshStandardNodeMaterial,
  NodeFrame,
  SkinnedMesh,
  UniformNode,
  Vector3,
  Euler,
  PerspectiveCamera,
  Quaternion,
  type Object3D,
} from 'three/webgpu';
import { expect, it, onTestFinished } from 'vitest';
import { fitSleeves } from '@/plugins/sdk/fitted-rig';
import { defaultOutfit } from '@/plugins/sdk';
import { rescueSuit } from '@/plugins/sdk/pool/rescue-suit';
import { poseSwimmer } from '@/plugins/sdk/pool/swim-avatar';
import { SwimCycle } from '@/plugins/sdk/pool/swim-cycle';
import { swimStroke } from '@/plugins/sdk/pool/swim-stroke';
import { poolMotion } from '@/plugins/sdk/pool/swim-motion';
import { platformHall } from '@/plugins/sdk/pool/platform-hall';
import { terraceLevel } from '@/plugins/sdk/pool/orbit-terrace-plan';
import { swimCamera } from '@/plugins/sdk/pool/swim-camera';
import { waterDatum as water } from '@/plugins/sdk/pool/pool-entry';
import { parseGlb } from '../scripts/parse-glb.mjs';

function hasSkin(node: Object3D | undefined): node is SkinnedMesh {
  return node instanceof SkinnedMesh;
}

async function swimmer(path: string = characterFor().swimmer) {
  const scene: Group = await parseGlb(await readFile(`public/assets/plugins/${path}`));
  onTestFinished(() => disposeObject3D(scene));
  const byName = new Map<string, Object3D>();
  scene.traverse((node) => byName.set(node.name, node));
  const model: LoadedGLB = {
    scene,
    byName,
    getNode: (id) => byName.get(id),
    animations: [],
    gltf: {} as LoadedGLB['gltf'],
  };
  const root = new Group();
  root.add(scene);
  fitSleeves(model, true);
  const skin = byName.get('Streamline');
  if (!hasSkin(skin)) throw new Error('Missing swim skin');
  return { root, skin, pose: poseSwimmer(model, root), byName, model };
}

function strokeRig({ byName, model, root }: Awaited<ReturnType<typeof swimmer>>) {
  const stroke = swimStroke(model);
  const cycle = new SwimCycle();
  const frame = byName.get('Root')!;
  const point = (name: string) =>
    frame.worldToLocal(byName.get(name)!.getWorldPosition(new Vector3()));
  const direction = (name: string, axis: Vector3) =>
    axis
      .transformDirection(byName.get(name)!.matrixWorld)
      .applyQuaternion(frame.getWorldQuaternion(new Quaternion()).invert());
  function set(style: SwimCycle['style'], phase: number, dt = 0.4, pace = 1.53, deep = 0) {
    cycle.style = style;
    cycle.phase = phase;
    stroke(cycle, dt, phase, 1, deep, 1, 0, 0, pace);
    root.updateMatrixWorld(true);
  }
  return { point, direction, set, release: stroke.release };
}

it('matches the measured shoulder, hip and torso ranges and stroke rates across crawl paces', async () => {
  const { point, set } = strokeRig(await swimmer());
  const roll = (name: string) => {
    const span = point(name + 'R').sub(point(name + 'L'));
    return (180 / Math.PI) * Math.atan2(span.y, span.x);
  };
  for (const [pace, shoulder, hip, twist, hz] of [
    [1.53, 101.6, 49.9, 61.3, 0.7],
    [2.36, 97.7, 36.8, 78.1, 0.95],
  ] as const) {
    const samples = Array.from({ length: 120 }, (_, i) => {
      set('crawl', i / 120, 1 / 120, pace);
      const s = roll('Arm'),
        h = roll('Hip');
      return { s, h, t: s - h };
    });
    const range = (key: 's' | 'h' | 't') => {
      const angles = samples.map((x) => x[key]);
      return Math.max(...angles) - Math.min(...angles);
    };
    const cycle = new SwimCycle();
    const advance = () => cycle.advance(1 / 120, 1, pace > 2);
    for (let i = 0; i < 240; i++) advance();
    let count = 0;
    for (let i = 0; i < 1200; i++) {
      const start = cycle.phase;
      advance();
      count += (1 + cycle.phase - start) % 1;
    }
    expect(Math.abs(range('s') - shoulder)).toBeLessThan(1.5);
    expect(Math.abs(range('h') - hip)).toBeLessThan(1.5);
    expect(Math.abs(range('t') - twist)).toBeLessThan(2);
    expect(count / 10).toBeCloseTo(hz, 2);
  }
});

it('leads the hips with the shoulders, turns into the recovery and looks down before re-entry', async () => {
  const { point, direction, set } = strokeRig(await swimmer());
  function roll(name: string) {
    const span = point(name + 'R').sub(point(name + 'L'));
    return Math.atan2(span.y, span.x);
  }
  set('crawl', 0.12);
  const shoulders = roll('Arm'),
    hips = roll('Hip');
  expect(shoulders).toBeCloseTo(0.887, 2);
  expect(hips).toBeGreaterThan(0.36);
  expect(hips).toBeLessThan(0.44);
  set('crawl', 0.15);
  expect(roll('Arm')).toBeLessThan(shoulders);
  expect(roll('Hip')).toBeGreaterThan(hips);
  set('crawl', 0.12, 0.4, 2.36);
  expect(roll('Arm')).toBeCloseTo(0.853, 2);
  expect(roll('Hip')).toBeLessThan(hips * 0.85);
  const look = () => direction('Helmet', new Vector3(0, 1, 0));
  set('crawl', 0.56);
  expect(roll('Arm')).toBeLessThan(0);
  expect(look().x).toBeGreaterThan(0.85);
  set('crawl', 0.56, 0.4, 1.53, 1);
  expect(look().y).toBeGreaterThan(0.9);
  set('crawl', 0.87);
  expect(look().y).toBeGreaterThan(0.9);
});

it('presents a straight paddle to the water and relaxes the fingers on high-elbow recovery', async () => {
  const rig = await swimmer();
  const finger = rig.byName.get('Middle2R')!;
  const rest = finger.quaternion.clone();
  const { point, direction, set, release } = strokeRig(rig);
  const palm = () => direction('WristR', new Vector3(1, 0, 0));
  set('crawl', 0);
  expect(palm().y).toBeGreaterThan(0.9);
  set('crawl', 0.25);
  expect(palm().z).toBeLessThan(-0.88);
  expect(point('ElbowR').y).toBeLessThan(point('WristR').y - 0.16);
  const catchPose = finger.quaternion.clone();
  set('crawl', 0.75);
  expect(point('ElbowR').y).toBeLessThan(point('WristR').y - 0.1);
  expect(finger.quaternion.angleTo(catchPose)).toBeGreaterThan(0.1);
  set('breast', 0.8);
  expect(palm().y).toBeGreaterThan(0.93);
  release();
  expect(finger.quaternion.angleTo(rest)).toBeLessThan(1e-6);
});

it('scales the wrist path about the bind shoulder for a shorter or longer reach', async () => {
  const baseline = new Vector3();
  for (const factor of [1, 0.9, 1.1]) {
    const rig = await swimmer();
    for (const joint of ['ElbowR', 'WristR'])
      rig.byName.get(joint)!.position.multiplyScalar(factor);
    const { point, set } = strokeRig(rig);
    const shoulder = point('ArmR');
    set('crawl', 0.25);
    const offset = point('WristR').sub(shoulder).divideScalar(factor);
    if (factor === 1) baseline.copy(offset);
    expect(offset.distanceTo(baseline)).toBeLessThan(0.004);
  }
});

it('keeps both wrists aligned and avoids a hand or shoulder snap through every stroke pairing', async () => {
  const rig = await swimmer();
  const { point, direction, set } = strokeRig(rig);
  const styles = ['crawl', 'breast', 'butterfly'] as const;
  const sides = ['L', 'R'];
  const rotation = (joint: string) => rig.byName.get(joint)!.getWorldQuaternion(new Quaternion());
  function hand(side: string) {
    const wrist = point('Wrist' + side);
    const forearm = wrist.sub(point('Elbow' + side));
    const paddle = direction('Wrist' + side, new Vector3(0, 0, 1));
    return {
      bend: forearm.angleTo(paddle),
      tip: point('Middle3' + side),
      shoulder: rotation('Arm' + side),
      wrist: rotation('Wrist' + side),
    };
  }
  let bend = 0,
    step = 0,
    turn = 0;
  for (const from of styles) {
    for (const to of styles) {
      if (from === to) continue;
      for (let i = 0; i < 24; i++) {
        set(from, i / 24);
        const last = sides.map(hand);
        for (let j = 1; j <= 24; j++) {
          set(to, (i / 24 + j / 60) % 1, 1 / 60);
          for (const [index, side] of sides.entries()) {
            const current = hand(side);
            bend = Math.max(bend, current.bend);
            step = Math.max(step, current.tip.distanceTo(last[index]!.tip));
            turn = Math.max(
              turn,
              current.shoulder.angleTo(last[index]!.shoulder),
              current.wrist.angleTo(last[index]!.wrist),
            );
            last[index] = current;
          }
        }
      }
    }
  }
  expect(bend).toBeLessThan(0.26);
  expect(step).toBeLessThan(0.16);
  expect(turn).toBeLessThan(0.38);
});

it('updates the swim dye in place while preserving the original skin and garment atlas', async () => {
  const { skin, model } = await swimmer();
  if (!(skin.material instanceof MeshStandardMaterial)) throw Error('Missing atlas material');
  const atlas = skin.material.map;
  expect(atlas).toBeTruthy();
  const outfit = { ...defaultOutfit };
  const wet = rescueSuit(model, { outfit: () => outfit });
  const material = skin.material;
  if (!(material instanceof MeshStandardNodeMaterial)) throw Error('Missing suit material');
  const colors = () => {
    const set = new Set<string>();
    const frame = new NodeFrame();
    material.colorNode?.traverse((node) => {
      if (node instanceof UniformNode && node.value instanceof Color) {
        node.update(frame);
        set.add('#' + node.value.getHexString());
      }
    });
    return [...set];
  };
  expect(colors()).toEqual([defaultOutfit.swimsuit]);
  wet.value = 1;
  outfit.swimsuit = '#c84c35';
  expect(colors()).toEqual([outfit.swimsuit]);
  expect(skin.material).toBe(material);
  expect(material.map).toBe(atlas);
});

const march = { rollAxis: 0, pitchAxis: 1, throttleAxis: 0 };

it.each(characters)(
  'keeps $name feet on the stepped terrace while ascending and descending',
  async ({ swimmer: path }) => {
    const { root, skin, pose } = await swimmer(path);
    const indices = skin.geometry.getAttribute('skinIndex');
    const vertices: number[] = [];
    for (let i = 0; i < indices.count; i++)
      if (skin.skeleton.bones[indices.getX(i)]!.name.startsWith('Ankle')) vertices.push(i);
    expect(vertices.length).toBeGreaterThan(0);
    const eye = new Vector3(),
      p = new Vector3();
    const hall = platformHall(eye);
    hall.reset('pool');
    const s = poolMotion(eye, water, false, hall);
    for (const z of [-1.65, 1.72]) {
      for (const direction of [-1, 1]) {
        eye.set(direction < 0 ? -4.12 : -7.06, 0, z);
        eye.y = 1.562 + hall.floor(eye.x, z);
        s.reset();
        let deepest = 0,
          floating = 0;

        for (let i = 0; i < 191; i++) {
          const yaw = (-direction * Math.PI) / 2;
          s.step(1 / 48, { ...march, pitchAxis: i < 151 ? 1 : 0 }, yaw);
          pose(s, eye, yaw, 1 / 48, i / 48);
          root.updateMatrixWorld(true);
          let lower = Infinity;
          for (const v of vertices) {
            skin.getVertexPosition(v, p).applyMatrix4(skin.matrixWorld);
            const clearance = p.y - terraceLevel(p.x, p.z);
            lower = Math.min(lower, clearance);
            deepest = Math.min(deepest, clearance);
          }
          floating = Math.max(floating, lower);
        }
        expect(deepest).toBeGreaterThan(-0.002);
        expect(floating).toBeLessThan(0.003);
      }
    }
  },
);
it('allows a full turn without cutting through the changing-room ceiling or hiding the swimmer at the pool entrance', () => {
  const eye = new Vector3(),
    lens = new Vector3(),
    look = new Euler();
  const s = poolMotion(eye, water);
  const follow = swimCamera();
  for (const [x, y, z] of [
    [-4.12, 1.562, 6.99],
    [-2.45, 1.562, 9.304],
    [6.195, 4.452, 6.83],
    [0, -0.76, -2],
  ] as const) {
    eye.set(x, y, z);
    s.reset();
    for (let i = 0; i < 36; i++) {
      lens.copy(eye);
      follow(lens, look, s, (i * Math.PI) / 18, -0.38, 1 / 60, true);
      expect(lens.y).toBeLessThan(5.1);
      expect(lens.distanceTo(eye)).toBeGreaterThan(1.18);
      expect(lens.y < water).toBe(s.depth > 0);
    }
  }
});

it('slides the camera over the coping before diving beside a corner', async () => {
  const { pose } = await swimmer();
  const follow = swimCamera();
  const eye = new Vector3(-3.59, 0.11, -8.79),
    lens = new Vector3(),
    prior = new Vector3();
  const look = new Euler(0, 0, 0, 'YXZ');
  const s = poolMotion(eye, water);
  const yaw = -2.4,
    dt = 1 / 60;
  s.reset();
  let jump = 0,
    clearance = Infinity;
  for (let i = 0; i < 110; i++) {
    s.step(dt, { pitchAxis: 0, rollAxis: 0, throttleAxis: -1 }, yaw, 0);
    pose(s, eye, yaw, dt, i * dt);
    lens.copy(eye);
    follow(lens, look, s, yaw, -0.27, dt, i === 0);
    if (i) jump = Math.max(jump, lens.distanceTo(prior));
    if (lens.y < 0) clearance = Math.min(clearance, 3.8 - Math.abs(lens.x), lens.z + 9, 6 - lens.z);
    prior.copy(lens);
  }
  expect(lens.y).toBeLessThan(water);
  expect(clearance).toBeGreaterThan(0.1);
  expect(jump).toBeLessThan(0.24);
});

it('keeps the posed swimmer inside the basin at the surface and at full depth', async () => {
  const { root, skin, pose } = await swimmer();
  const eye = new Vector3(),
    p = new Vector3();
  const s = poolMotion(eye, water);
  const n = skin.geometry.getAttribute('position').count;
  for (const [x, y, z, heading, walk] of [
    [0, 0.1, 0, 0, false],
    [0, -1.21, 0, 0, false],
    [0, -1.21, 0, 0, true],
    [-3.59, -0.921, 0, 0, true],
    [3.59, 0.1, -8.79, 0.73, true],
    [3.59, -1.21, -8.79, -0.38, false],
    [0, 0.1, -8.79, 0, false],
    [0, -0.34, 0, 0, false],
    [3.59, -0.68, 5.79, -2.44, true],
  ] as const) {
    let minY = 100,
      maxY = -100,
      clearance = 100;
    eye.set(x, y, z);
    s.reset();
    if (walk) s.step(0.56, march, heading, 0);
    eye.set(x, y, z);
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 12; i++) {
        s.cycle.phase = i / 12;
        pose(s, eye, heading, 0.12, i / 8);
        root.updateMatrixWorld(true);
        for (let k = 0; k < n; k += 5) {
          skin.getVertexPosition(k, p).applyMatrix4(skin.matrixWorld);
          minY = Math.min(minY, p.y);
          maxY = Math.max(maxY, p.y);
          clearance = Math.min(clearance, 3.8 - Math.abs(p.x), p.z + 9, 6 - p.z);
        }
      }
      s.cycle.change();
    }
    expect(maxY).toBeLessThan(0.6);
    expect.soft(minY).toBeGreaterThan(-1.45);
    expect.soft(clearance).toBeGreaterThan(0);
  }
});

it('plants both hands on the coping and clears the tile lip while climbing', async () => {
  const { root, skin, pose, byName } = await swimmer();
  const eye = new Vector3(0, 0.11, -8.79),
    p = new Vector3();
  const s = poolMotion(eye, water);
  const n = skin.geometry.getAttribute('position').count;
  s.reset();
  const dt = 1 / 30;
  let drift = 0,
    contact = 0;
  for (let i = 0; i < 35; i++) {
    s.step(dt, { pitchAxis: 0, rollAxis: 0, throttleAxis: 1 }, 0, 0);
    pose(s, eye, 0, dt, i / 30);
    root.updateMatrixWorld(true);
    if (s.place !== 'climb' && !s.brace) continue;
    let inside = 0,
      left = Infinity,
      right = Infinity;
    for (let k = 0; k < n; k++) {
      skin.getVertexPosition(k, p).applyMatrix4(skin.matrixWorld);
      const d = Math.min(-9 - p.z, -p.y);
      inside = Math.max(inside, d);
      if (p.z < -9.075) {
        if (p.x < 0) left = Math.min(left, p.y);
        else right = Math.min(right, p.y);
      }
    }
    expect(inside).toBeLessThan(0.001);
    if (s.exit.t > 0.14 && s.exit.t < 0.45) contact = Math.max(contact, left, right);
    for (const name of ['WristL', 'WristR']) {
      const a = byName.get(name)!.getWorldPosition(p);
      if (s.exit.t > 0.14 && s.exit.t < 0.45)
        drift = Math.max(
          drift,
          Math.abs(a.y - (name === 'WristL' ? 0.035 : 0.034)),
          Math.abs(a.z + 9.275),
        );
    }
  }
  expect(s.place).toBe('deck');
  expect(drift).toBeLessThan(0.002);
  expect(contact).toBeLessThan(0.002);
});

it('raises both hands before the climb and withdraws them smoothly on cancellation and reversal', async () => {
  const { root, byName, pose } = await swimmer();
  const dt = 1 / 60;
  const joints = ['Middle3L', 'Middle3R', 'Helmet', 'Pelvis'].map((name) => byName.get(name)!);
  for (const [heading, cancel] of [
    [0, 0],
    [0, 8],
    [Math.PI, 6],
  ] as const) {
    const eye = new Vector3(0, 0.11, -8.79);
    const s = poolMotion(eye, water);
    s.reset();
    pose(s, eye, heading, 1, 0);
    const prior = joints.map((bone) => bone.getWorldPosition(new Vector3()));
    const current = new Vector3();
    let crossing = 0,
      hand = 0,
      body = 0;
    for (let i = 0; i < (cancel ? 38 : 12); i++) {
      const retreat = cancel > 0 && i >= cancel;
      s.step(
        dt,
        { pitchAxis: retreat ? -1 : 0, rollAxis: 0, throttleAxis: retreat ? 0 : 1 },
        heading,
        0,
      );
      const yaw = heading + (retreat ? Math.min(Math.PI, (i + 1 - cancel) * 6.32 * dt) : 0);
      pose(s, eye, yaw, dt, i * dt);
      root.updateMatrixWorld(true);
      expect(s.place).toBe(!cancel && i >= 9 ? 'climb' : 'swim');
      expect(s.brace).toBeCloseTo(i < (cancel || 9) ? ((i + 1) * dt) / 0.16 : 0);
      for (const [index, joint] of joints.entries()) {
        joint.getWorldPosition(current);
        const step = prior[index]!.distanceTo(current);
        if (index < 2) hand = Math.max(hand, step);
        else body = Math.max(body, step);
        if (s.place === 'climb' && i === 9) crossing = Math.max(crossing, step);
        prior[index]!.copy(current);
      }
    }
    expect(s.place).toBe(cancel ? 'swim' : 'climb');
    expect(s.brace).toBe(0);
    expect(crossing).toBeLessThan(0.025);
    expect(hand).toBeLessThan(heading ? 0.36 : 0.17);
    expect(body).toBeLessThan(heading ? 0.12 : 0.08);
  }
});

it('lowers the legs progressively on the final stroke into the wall', async () => {
  const { byName, pose } = await swimmer();
  const dt = 1 / 60;
  const pelvis = byName.get('Pelvis')!;
  const prior = new Vector3(),
    current = new Vector3();
  for (const style of ['crawl', 'breast', 'butterfly'] as const) {
    const eye = new Vector3(0, 0.1, -7.2);
    const s = poolMotion(eye, water);
    s.reset();
    s.cycle.style = style;
    let step = 0;
    for (let i = 0; i < 120 && s.place === 'swim'; i++) {
      s.step(dt, { ...march, throttleAxis: eye.z < -8.71 ? 1 : 0 }, 0, 0);
      pose(s, eye, 0, dt, i * dt);
      pelvis.getWorldPosition(current);
      if (eye.z < -8.0) step = Math.max(step, current.distanceTo(prior));
      prior.copy(current);
    }
    expect(s.place).toBe('climb');
    expect(step).toBeLessThan(0.09);
  }
});

it('keeps the feet and hands clear on entry and the leading knee inside the adjacent wall on exit', async () => {
  const { root, skin, pose } = await swimmer();
  const eye = new Vector3(),
    p = new Vector3();
  const s = poolMotion(eye, water);
  const n = skin.geometry.getAttribute('position').count;
  for (const [x, y, z, heading, stage] of [
    [0, 1.562, 6.32, 0, 'entry'],
    [3.53, 1.562, -9.32, Math.PI, 'entry'],
    [-3.59, 0.11, -8.79, Math.PI / 2, 'climb'],
  ] as const) {
    eye.set(x, y, z);
    s.reset();
    let inside = -Infinity;
    const input = stage === 'entry' ? march : { ...march, pitchAxis: 0, throttleAxis: 1 };
    for (let i = 0; i < 36; i++) {
      s.step(1 / 30, input, heading, 0);
      pose(s, eye, heading, 1 / 30, i / 30);
      if (s.place !== stage) continue;
      root.updateMatrixWorld(true);
      for (let k = 0; k < n; k++) {
        skin.getVertexPosition(k, p).applyMatrix4(skin.matrixWorld);
        const outside = Math.max(Math.abs(p.x) - 3.8, -9 - p.z, p.z - 6);
        inside = Math.max(inside, Math.min(-p.y, outside), -1.45 - p.y);
      }
    }
    expect(Number.isFinite(inside)).toBe(true);
    expect(inside).toBeLessThan(0.001);
    expect(s.place).toBe(stage === 'entry' ? 'swim' : 'deck');
  }
});

it('keeps both sleeves attached through the recovery and catch of each stroke', async () => {
  const { root, skin, pose } = await swimmer();
  const eye = new Vector3(0, 0.1, 0);
  const s = poolMotion(eye, water);
  s.reset();
  s.step(0.65, march, 0, 0);
  const position = skin.geometry.getAttribute('position');
  const indices = skin.geometry.getIndex()!;
  const a = new Vector3(),
    b = new Vector3();
  const edges: [number, number, number][] = [];
  for (let i = 0; i < indices.count; i++) {
    const j = indices.getX(i),
      k = indices.getX(i % 3 === 2 ? i - 2 : i + 1);
    a.fromBufferAttribute(position, j);
    if (j >= k || a.y < 1.32 || Math.abs(a.x) < 0.12 || Math.abs(a.x) > 0.35) continue;
    edges.push([j, k, a.distanceTo(b.fromBufferAttribute(position, k))]);
  }
  expect(edges.length).toBeGreaterThan(0);
  let elongation = 0;
  for (let stroke = 0; stroke < 3; stroke++) {
    for (let i = 0; i < 12; i++) {
      s.cycle.phase = i / 12;
      pose(s, eye, 0, i === 0 ? 0.4 : 1 / 12, i / 12);
      root.updateMatrixWorld(true);
      for (const [j, k, length] of edges) {
        skin.getVertexPosition(j, a);
        skin.getVertexPosition(k, b);
        elongation = Math.max(elongation, a.distanceTo(b) - length);
      }
    }
    s.cycle.change();
  }
  expect(elongation).toBeLessThan(0.045);
});

it('keeps the fingertips apart on the insweep and through the glide', async () => {
  const { root, skin, pose } = await swimmer();
  const eye = new Vector3(),
    p = new Vector3();
  const s = poolMotion(eye, water);
  const weights = skin.geometry.getAttribute('skinIndex');
  const fingers: [number, number][] = [];
  for (let k = 0; k < weights.count; k++) {
    const bone = skin.skeleton.bones[weights.getX(k)]!;
    if (/^(Thumb|Index|Middle|Ring|Little)/.test(bone.name))
      fingers.push([k, bone.name.endsWith('R') ? 1 : -1]);
  }
  expect(fingers.length).toBeGreaterThan(0);
  let gap = Infinity;
  for (const y of [0.1, -1.21]) {
    for (const style of ['breast', 'butterfly'] as const) {
      eye.set(0, y, 0);
      s.reset();
      s.cycle.style = style;
      s.step(0.55, march, 0, 0);
      eye.set(0, y, 0);
      for (let i = 0; i < 24; i++) {
        s.cycle.phase = i / 24;
        pose(s, eye, 0, i ? 1 / 24 : 0.4, i / 24);
        root.updateMatrixWorld(true);
        for (const [k, side] of fingers) {
          skin.getVertexPosition(k, p).applyMatrix4(skin.matrixWorld);
          gap = Math.min(gap, side * (p.x - root.position.x));
        }
      }
    }
  }
  expect(gap).toBeGreaterThan(0);
});

it('eases the kick and breathing motion into a new stroke even during repeated switches', async () => {
  const { root, byName, pose } = await swimmer();
  const eye = new Vector3(0, 0.1, 0);
  const s = poolMotion(eye, water);
  s.reset();
  s.step(0.6, march, 0, 0);
  s.cycle.phase = 0.5;
  pose(s, eye, 0, 0.4, 0);
  root.updateMatrixWorld(true);
  const points = ['AnkleL', 'AnkleR', 'Helmet'].map((name) => {
    const bone = byName.get(name)!;
    return { bone, last: bone.getWorldPosition(new Vector3()) };
  });
  const current = new Vector3();
  let jump = 0;
  for (let i = 0; i < 9; i++) {
    s.cycle.change();
    s.cycle.phase += 1 / 60;
    pose(s, eye, 0, 1 / 60, (i + 1) / 60);
    root.updateMatrixWorld(true);
    for (const { bone, last } of points) {
      bone.getWorldPosition(current);
      jump = Math.max(jump, current.distanceTo(last));
      last.copy(current);
    }
  }
  expect(jump).toBeLessThan(0.08);
});

it('frames the full stroke at the surface and while orbiting a swimmer against two walls', async () => {
  const { root, skin, pose } = await swimmer();
  const eye = new Vector3(),
    p = new Vector3();
  const s = poolMotion(eye, water);
  const camera = new PerspectiveCamera(60, 1440 / 840, 0.035, 200);
  camera.rotation.order = 'YXZ';
  const follow = swimCamera();
  const n = skin.geometry.getAttribute('position').count;
  for (const [x, y, z, heading] of [
    [0, 0.1, 0, 0],
    [3.59, -1.21, 5.79, 0.8],
  ] as const) {
    eye.set(x, y, z);
    s.reset();
    s.step(0.45, march, heading, 0);
    eye.set(x, y, z);
    let extent = 0;
    for (let i = 0; i < 12; i++) {
      s.cycle.phase = i / 12;
      pose(s, eye, heading, 1 / 12, i / 12);
      root.updateMatrixWorld(true);
      camera.position.copy(eye);
      follow(camera.position, camera.rotation, s, heading + (i * Math.PI) / 6, -0.27, 1 / 60, true);
      camera.updateMatrixWorld(true);
      for (let k = 0; k < n; k++) {
        skin.getVertexPosition(k, p).applyMatrix4(skin.matrixWorld).project(camera);
        extent = Math.max(extent, Math.abs(p.x), Math.abs(p.y), Math.abs(p.z));
      }
    }
    expect(extent).toBeLessThan(1);
  }
});
