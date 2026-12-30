import { DisposableBag } from '@engine/core/disposable';
import { Object3D, Quaternion, Vector3 } from 'three/webgpu';
import { expect, it, onTestFinished } from 'vitest';
import type { Model } from '@/plugins/sdk';
import { bungeeRider } from '@/plugins/builtin/skypark/bungee-rider';
import { createFall } from '@/plugins/builtin/skypark/bungee-motion';
import { stance, surface, target, wall } from '@/plugins/builtin/skypark/bungee-bed';
import { stepHeight, stepRise, footReach, padFace } from '@/plugins/builtin/skypark/bungee-wall';
import { layout } from '@/plugins/builtin/skypark/sky-gate-layout';
import { loadTestModel } from './glb';

import { insideGap, isSkin } from './crew-measurements';

async function setup(random?: () => number, scale?: { arm: number; leg: number }) {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const scene = await loadTestModel('sky-gate');
  if (scale) {
    scene.traverse((node) => {
      if (/^(Elbow|Wrist|Palm)[LR]$/.test(node.name)) node.position.multiplyScalar(scale.arm);
      if (/^(Knee|Ankle)[LR]$/.test(node.name)) node.position.multiplyScalar(scale.leg);
    });
    scene.updateMatrixWorld(true);
    scene.traverse((node) => {
      if (isSkin(node)) node.skeleton.calculateInverses();
    });
  }
  const byName = new Map<string, Object3D>();
  scene.traverse((n) => byName.set(n.name, n));
  const { root, pose } = bungeeRider({
    id: 'sky-gate',
    layout,
    bag,
    model: {
      scene,
      byName,
      getNode: (name) => byName.get(name),
      gltf: {} as Model['gltf'],
      animations: [],
    },
    lighting: { sunElevation: 21, sunAzimuth: 30 },
    sampleElevation: () => 150,
    reduceFlashes: () => false,
  });
  const fall = createFall(random);
  const { state } = fall;
  state.position.set(0, -6, padFace - footReach);
  state.airborne = 1;
  state.phase = 'rebound';
  state.velocity.y = 6;
  const step = (first = false, look = 0) => {
    pose(state, first, look);
    root.updateMatrixWorld(true);
  };
  const point = (name: string) => root.getObjectByName(name)!.getWorldPosition(new Vector3());
  return { root, step, point, state, fall };
}

function soleSurfaces(root: Object3D, groundY?: (x: number, z: number) => number) {
  const seal = root.getObjectByName('Gasket');
  if (!isSkin(seal)) throw new Error('No rubber soles on the suit');
  const vertex = new Vector3();
  const index = seal.geometry.getAttribute('skinIndex');
  const sides = seal.skeleton.bones.map((bone) =>
    bone.name === 'AnkleR' ? 1 : bone.name === 'AnkleL' ? -1 : 0,
  );
  const boots: number[] = [];
  for (let i = 0; i < index.count; i += 7) if (sides[index.getX(i)]) boots.push(i);
  return (side: number, ground = false) => {
    let outer = -Infinity;
    for (const i of boots) {
      if (sides[index.getX(i)] !== side) continue;
      seal.getVertexPosition(i, vertex).applyMatrix4(seal.matrixWorld);
      outer = Math.max(outer, ground ? (groundY?.(vertex.x, vertex.z) ?? 0) - vertex.y : vertex.z);
    }
    return outer;
  };
}

it('pins four alternating support feet to the padded wall without sliding or sinking the soles', async () => {
  const { root, step, point, state } = await setup();
  state.wallRun = 1;
  const outside = soleSurfaces(root);
  const toe = new Vector3();
  const sole = new Vector3();
  const rotation = new Quaternion();
  let swingGap = Infinity,
    drift = 0,
    penetration = -Infinity,
    gap = 0,
    minNormal = 1;
  for (let n = 0; n < 4; n++) {
    const sign = n % 2 ? -1 : 1;
    state.wallFoot = sign;
    state.wallY = -7 + n * stepHeight;
    const foot = sign === 1 ? 'FootR' : 'FootL';
    const other = sign === 1 ? 'FootL' : 'FootR';
    const anchor = new Vector3(-sign * 0.161, state.wallY + 0.083, padFace);
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      state.wallPhase = t;
      state.position.x = 0.026 * Math.sin(Math.PI * t);
      state.position.y = state.wallY - stepRise + stepHeight * t;
      step(i % 2 === 1, 0.21);
      const bone = root.getObjectByName(foot)!;
      toe.set(0, 0.083, 0.012).applyMatrix4(bone.matrixWorld);
      drift = Math.max(drift, Math.hypot(toe.x - anchor.x, toe.y - anchor.y));
      bone.getWorldQuaternion(rotation);
      sole.set(0, 0, -1).applyQuaternion(rotation);
      minNormal = Math.min(minNormal, sole.z);
      if (i === 6) swingGap = Math.min(swingGap, padFace - point(other).z);
      const pad = outside(sign);
      gap = Math.max(gap, anchor.z - pad);
      penetration = Math.max(penetration, Math.max(pad, outside(-sign)) - anchor.z);
    }
  }
  expect(minNormal).toBeGreaterThan(0.54);
  expect(minNormal).toBeLessThan(0.8);
  expect(gap).toBeLessThan(0.001);
  expect(drift).toBeLessThan(0.003);
  expect(swingGap).toBeGreaterThan(0.16);
  expect(Math.abs(penetration)).toBeLessThan(0.001);
});

it('turns continuously towards the wall and keeps both views aligned through the first plant', async () => {
  const { root, state, point, step } = await setup();
  const q = new Quaternion();
  for (let i = 0; i <= 30; i++) {
    state.wallRun = i / 30;
    step();
    expect(root.quaternion.angleTo(q)).toBeLessThan(0.2);
    q.copy(root.quaternion);
  }
  state.wallFoot = 1;
  state.wallY = state.position.y + stepRise;
  step();
  const boot = point('FootR');
  expect(point('Helmet').z).toBeLessThan(state.position.z - 0.18);
  step(true);
  expect(point('FootR').distanceTo(boot)).toBeLessThan(0.001);
  expect(root.getObjectByName('Visor')?.visible).toBe(false);
  expect(root.quaternion.angleTo(q)).toBeLessThan(0.01);
});

it('keeps the knees extended for a joined pike and opens both diagonals for a star', async () => {
  const { state, point, step } = await setup();
  state.pike = 1;
  state.position.z = target;
  step();
  expect(point('FootL').distanceTo(point('FootR'))).toBeLessThan(0.25);
  for (const s of ['L', 'R']) {
    const hip = point('Hip' + s),
      ankle = point('Ankle' + s);
    expect(ankle.distanceTo(hip)).toBeGreaterThan(0.818);
    expect(hip.z - ankle.z).toBeGreaterThan(0.788);
    expect(point('Palm' + s).distanceTo(ankle)).toBeLessThan(0.163);
  }
  state.star = 1;
  state.pike = 0;
  step();
  const spread = point('FootL').distanceTo(point('FootR'));
  expect(spread).toBeGreaterThan(0.77);
  expect(spread).toBeLessThan(1);
  expect(point('PalmL').distanceTo(point('PalmR'))).toBeGreaterThan(1.42);
  for (const s of ['L', 'R']) expect(point('Palm' + s).y).toBeGreaterThan(point('Helmet').y);
});

it('swings the arms opposite the stride and keeps the palms aligned with the forearms', async () => {
  const { state, step, point } = await setup();
  state.airwalk = 1;
  for (let i = 0; i <= 12; i++) {
    state.stepAngle = (i * Math.PI) / 6;
    step();
    const stride = point('FootR').z - point('FootL').z;
    const reach = point('PalmR').z - point('PalmL').z;
    expect(stride * reach).toBeLessThan(0.012);
    for (const s of ['L', 'R']) {
      const wrist = point('Wrist' + s);
      const arm = wrist.clone().sub(point('Elbow' + s));
      expect(arm.angleTo(point('Palm' + s).sub(wrist))).toBeLessThan(0.44);
    }
  }
});

it('prepares before impact and folds the hips over the locally loaded bed', async () => {
  const { state, point, step } = await setup();
  const level = surface(0, target);
  state.position.set(0, level + stance + 6, target);
  state.velocity.y = -14;
  state.phase = 'fall';
  step();
  const pelvis = () => point('Pelvis').y - state.position.y;
  const upright = pelvis();
  state.position.y -= 5.3;
  step();
  const ready = pelvis();
  expect(ready).toBeLessThan(upright - 0.057);
  state.position.y = level + stance - 4;
  state.airborne = 0;
  state.velocity.y = 0;
  state.phase = 'compression';
  state.load = 7;
  state.cloth.press(0, target, 4);
  step();
  expect(pelvis()).toBeLessThan(ready - 0.14);
  for (const side of ['L', 'R']) {
    const boot = point('Foot' + side);
    expect(Math.abs(boot.y - state.cloth.height(boot.x, boot.z))).toBeLessThan(0.016);
  }
});
const still = { rollAxis: 0, pitchAxis: 0, rudderAxis: 0, throttleAxis: 0, level: false };

function flexion(start: Vector3, hinge: Vector3, end: Vector3) {
  return hinge.clone().sub(start).angleTo(end.clone().sub(hinge));
}

it('cushions the back drop with raised arms, then counter-swings into each wall plant', async () => {
  const { state, point, step, fall } = await setup();
  const wind = new Vector3();
  const up = new Vector3(0, 1, 0);
  fall.home();
  fall.jump(8600);
  fall.step(2, still, wind);
  let entryKnee = 0,
    entryElbow = 0,
    loadedKnee = 0,
    loadedElbow = 0,
    deviation = 0,
    wrist = 0,
    lastBoot = 0,
    approach = Infinity,
    armLift = Infinity,
    armLead = Infinity,
    plants = 0;
  for (let i = 0; i < 240; i++) {
    fall.step(1 / 120, still, wind);
    step();
    if (state.phase === 'compression') {
      for (const side of ['L', 'R']) {
        const arm = point('Arm' + side),
          elbow = point('Elbow' + side),
          hand = point('Palm' + side),
          cuff = point('Wrist' + side);
        deviation = Math.max(deviation, up.angleTo(hand.clone().sub(arm)));
        wrist = Math.max(wrist, flexion(elbow, cuff, hand));
        const bend = flexion(arm, elbow, cuff);
        const knee = flexion(point('Hip' + side), point('Knee' + side), point('Ankle' + side));
        if (!entryKnee) {
          entryKnee = knee;
          entryElbow = bend;
        }
        if (state.load > 7) {
          loadedKnee = knee;
          loadedElbow = bend;
        }
      }
    }
    const boot = point('FootR').y;
    if (state.wallSteps > plants) {
      if (!plants) approach = Math.abs(boot - lastBoot) * 120;
      const reach = point(state.wallFoot > 0 ? 'PalmL' : 'PalmR');
      const trail = point(state.wallFoot > 0 ? 'PalmR' : 'PalmL');
      armLift = Math.min(armLift, reach.y - trail.y);
      armLead = Math.min(armLead, reach.z - trail.z);
      plants++;
    }
    lastBoot = boot;
  }
  expect(entryKnee).toBeGreaterThan(1.2);
  expect(loadedKnee - entryKnee).toBeGreaterThan(0.18);
  expect(loadedElbow - entryElbow).toBeGreaterThan(0.18);
  expect(deviation).toBeLessThan(0.25);
  expect(wrist).toBeLessThan(0.2);
  expect(plants).toBe(4);
  expect(armLift).toBeGreaterThan(0.32);
  expect(armLead).toBeGreaterThan(0.1);
  expect(approach).toBeLessThan(3.5);
});

it('adapts back-drop reach and launch height to the bind lengths without moving the supports', async () => {
  const wind = new Vector3();
  const cases = [];
  for (const sign of [-1, 1]) {
    const scale = { arm: 1 + sign * 0.08, leg: 1 + sign * 0.03 };
    const { root, state, point, step, fall } = await setup(undefined, scale);
    fall.home();
    step();
    const pelvis = point('Pelvis').y;
    expect(point('FootR').y).toBeCloseTo(0.004, 3);
    fall.jump(8600);
    fall.step(2.5, still, wind);
    step();
    const reach = point('ArmR').distanceTo(point('PalmR'));
    cases.push({ pelvis, reach });
    for (let n = 0; n < 114 && !state.wallFoot; n++) {
      fall.step(1 / 120, still, wind);
      step();
    }
    expect(state.wallFoot).toBe(1);
    const foot = root.getObjectByName('FootR')!.matrixWorld;
    const tread = new Vector3(0, 0.033, 0).applyMatrix4(foot);
    const toe = new Vector3(0, 0.083, 0.012).applyMatrix4(foot);
    expect(tread.z).toBeCloseTo(padFace, 3);
    expect(toe.y).toBeCloseTo(state.wallY + 0.083, 3);
  }
  expect(cases[1]!.pelvis - cases[0]!.pelvis).toBeGreaterThan(0.045);
  expect(cases[1]!.reach / cases[0]!.reach).toBeCloseTo(1.08 / 0.92, 2);
});

it('commits to one half-turn when the helmet yaw crosses zero during departure', async () => {
  const { state, root, step } = await setup();
  state.time = state.clock = 0.655;
  step(true, 0.001);
  const before = root.quaternion.clone();
  step(true, -0.001);
  expect(root.quaternion.angleTo(before)).toBeLessThan(0.002);
  let jump = 0;
  for (let i = 1; i <= 68; i++) {
    before.copy(root.quaternion);
    state.time = state.clock = 0.655 + i / 120;
    step(true, Math.sin(i) * 0.003);
    jump = Math.max(jump, root.quaternion.angleTo(before));
  }
  expect(jump).toBeLessThan(0.06);
  expect(new Vector3(0, 0, -1).applyQuaternion(root.quaternion).z).toBeGreaterThan(0.999);
});

it('keeps the knees tracking forward through all seven airborne figures', async () => {
  let choice = 0;
  const { root, point, state, step, fall } = await setup(() => choice);
  const wind = new Vector3();
  const identity = new Quaternion();
  const thigh = new Vector3();
  const shin = new Vector3();
  const legs = ['L', 'R'].map((side) => ({
    hip: root.getObjectByName('Hip' + side)!,
    knee: root.getObjectByName('Knee' + side)!,
    ankle: root.getObjectByName('Ankle' + side)!,
  }));
  const arms = ['L', 'R'].flatMap((s) =>
    ['Arm', 'Elbow', 'Wrist'].map((joint) => root.getObjectByName(joint + s)!),
  );
  const previous = arms.map(() => new Quaternion());
  const opened = new Set<string>();
  const seen = new Set<string>();
  let armSpeed = 0,
    openKnee = 0,
    openHip = 0,
    feet = 0,
    knees = 0,
    ankleAngle = 0,
    hipSpread = 0,
    hinge = -1,
    behind = 0;
  for (let i = 0; i < 7; ++i) {
    choice = (i + 0.5) / 7;
    fall.home();
    fall.jump(8600);
    fall.trick();
    for (let n = 0; n < 178; n++) {
      fall.step(1 / 120, still, wind);
      step();
      for (const [index, arm] of arms.entries()) {
        const before = previous[index]!;
        if (n > 0) armSpeed = Math.max(armSpeed, before.angleTo(arm.quaternion) * 120);
        before.copy(arm.quaternion);
      }
      if (!state.figure) continue;
      seen.add(state.figure);
      const turn = Math.abs(state.flip.angle) / (Math.PI * 2);
      if (turn > 0.89 && turn < 0.925) {
        opened.add(state.figure);
        for (const side of ['L', 'R']) {
          const hip = point('Hip' + side),
            knee = point('Knee' + side),
            ankle = point('Ankle' + side);
          openKnee = Math.max(openKnee, flexion(hip, knee, ankle));
          openHip = Math.max(openHip, flexion(point('Chest'), hip, knee));
        }
      }
      feet = Math.max(feet, point('FootL').distanceTo(point('FootR')));
      knees = Math.max(knees, point('KneeL').distanceTo(point('KneeR')));
      for (const { hip, knee, ankle } of legs) {
        thigh.copy(knee.position).applyQuaternion(hip.quaternion).normalize();
        hipSpread = Math.max(hipSpread, Math.abs(thigh.x));
        behind = Math.max(behind, -Math.atan2(thigh.y, -thigh.z));
        ankleAngle = Math.max(ankleAngle, ankle.quaternion.angleTo(identity));
        shin.copy(ankle.position).applyQuaternion(knee.quaternion);
        hinge = Math.max(hinge, thigh.copy(knee.position).cross(shin).normalize().x);
      }
    }
  }
  expect(seen).toEqual(new Set(['front', 'back', 'cork', 'twist', 'pike', 'star', 'stride']));
  expect(opened).toEqual(new Set(['front', 'back', 'cork']));
  expect(openKnee).toBeLessThan(0.45);
  expect(openHip).toBeLessThan(0.5);
  expect(armSpeed).toBeLessThan(19);
  expect(feet).toBeLessThan(1.04);
  expect(knees).toBeLessThan(0.62);
  expect(hipSpread).toBeLessThan(0.45);
  expect(behind).toBeLessThan(0.24);
  expect(ankleAngle).toBeLessThan(0.62);
  expect(hinge).toBeLessThan(-0.65);
});

it('rolls off the pad without driving a shoe through the panel during rebound', async () => {
  const { root, state, step, fall } = await setup();
  const outside = soleSurfaces(root);
  const wind = new Vector3(0.37, 0, -0.37);
  const clearance = [0, 0, 0];
  const ankle = root.getObjectByName('AnkleR')!;
  const hip = root.getObjectByName('HipR')!;
  const knee = root.getObjectByName('KneeR')!;
  const thigh = new Vector3();
  const neutral = new Quaternion();
  let flex = 0,
    rotation = 0,
    penetration = 0,
    gap = 0;
  fall.home();
  fall.jump(8600);
  fall.step(3.1, still, wind);
  for (let n = 0; n < 150; n++) {
    fall.step(1 / 120, still, wind);
    step();
    const right = outside(1),
      left = outside(-1);
    penetration = Math.max(penetration, Math.max(left, right) - padFace);
    if (state.wallFoot) gap = Math.max(gap, padFace - (state.wallFoot > 0 ? right : left));
    if (state.wallTrail) {
      const stride = state.wallSteps - 1;
      clearance[stride] = Math.max(clearance[stride]!, padFace - Math.max(left, right));
    }
    thigh.copy(knee.position).applyQuaternion(hip.quaternion);
    flex = Math.max(flex, Math.abs(Math.atan2(thigh.y, -thigh.z)));
    rotation = Math.max(rotation, ankle.quaternion.angleTo(neutral));
  }
  expect(state.wallSteps).toBe(4);
  expect(Math.min(...clearance)).toBeGreaterThan(0.035);
  expect(state.wallKicks).toBe(1);
  expect(penetration).toBeLessThan(0.001);
  expect(gap).toBeLessThan(0.001);
  expect(flex).toBeLessThan(2.6);
  expect(rotation).toBeLessThan(1);
});

it.each(['return', 'absorb'])('keeps the torso and limbs continuous on %s', async (mode) => {
  const { root, step, fall, state } = await setup();
  const wind = new Vector3();
  const controls = mode === 'return' ? { ...still, pitchAxis: -1 } : still;
  const bones = [
    root,
    ...['ArmR', 'ElbowR', 'HipL', 'KneeL', 'AnkleL'].map((name) => root.getObjectByName(name)!),
  ];
  const previous = bones.map(() => new Quaternion());
  let jump = 0;
  fall.home();
  fall.jump(8600);
  for (let n = 0; n < 11 * 120; n++) {
    if (mode === 'absorb' && n === 420) fall.stop();
    fall.step(1 / 120, controls, wind);
    step();
    for (const [index, bone] of bones.entries()) {
      const before = previous[index]!;
      if (n > 0) jump = Math.max(jump, bone.quaternion.angleTo(before));
      before.copy(bone.quaternion);
    }
  }
  expect(state.phase).toBe(mode === 'return' ? 'complete' : 'net');
  expect(jump).toBeLessThan(0.45);
});

it.each([30, 60, 120])('clears the bumper with both boots at %i Hz', async (hz) => {
  const { fall, state, step, root } = await setup();
  const wind = new Vector3();
  const reverse = { ...still, pitchAxis: -1 };
  const seal = root.getObjectByName('Gasket');
  if (!isSkin(seal)) throw new Error('No rubber soles on the suit');
  const skin = seal.geometry.getAttribute('skinIndex');
  const boots = ['AnkleL', 'AnkleR'].map((name) => {
    const ankle = seal.skeleton.bones.findIndex((b) => b.name === name);
    const points: number[] = [];
    for (let i = 0; i < skin.count; i++) if (skin.getX(i) === ankle) points.push(i);
    return { points, joint: seal.skeleton.bones[ankle]!, gap: Infinity, turn: 0 };
  });
  const neutral = new Quaternion();
  const vertex = new Vector3();
  fall.home();
  fall.jump(8600);
  for (let n = 0; n < hz * 6 && !state.standing; n++) {
    fall.step(1 / hz, state.time < 2.735 ? still : reverse, wind);
    step();
    if (state.wallSteps < 3 || state.position.y < -1 || state.position.y > 1.4) continue;
    for (const boot of boots) {
      boot.turn = Math.max(boot.turn, boot.joint.quaternion.angleTo(neutral));
      for (const i of boot.points) {
        seal.getVertexPosition(i, vertex).applyMatrix4(seal.matrixWorld);
        const dz = Math.max(0, wall - 0.06 - vertex.z, vertex.z - wall - 0.209);
        const dy = Math.max(0, -0.294 - vertex.y, vertex.y - 0.013);
        boot.gap = Math.min(boot.gap, Math.hypot(dy, dz));
      }
    }
  }
  expect(state.phase).toBe('complete');
  for (const boot of boots) {
    expect(Number.isFinite(boot.gap)).toBe(true);
    expect(boot.gap).toBeGreaterThan(0.06);
    expect(boot.turn).toBeLessThan(0.9);
  }
});

it('loads both soles without turning or sliding on a successful wall return', async () => {
  const { fall, state, point, root, step } = await setup();
  const wind = new Vector3();
  const reverse = { ...still, pitchAxis: -1 };
  fall.home();
  fall.jump(8600);
  const facing = new Quaternion();
  for (let frame = 0; frame < 350 && !state.standing; frame++) {
    facing.copy(root.quaternion);
    fall.step(1 / 60, state.time < 2.73 ? still : reverse, wind);
    step();
  }
  expect(state.phase).toBe('complete');
  const left = point('FootL');
  const right = point('FootR');
  const arrival = point('Pelvis').y;
  let low = arrival;
  for (let i = 0; i < 32; i++) {
    fall.step(1 / 60, still, wind);
    step();
    expect(root.quaternion.angleTo(facing)).toBeLessThan(0.01);
    expect(point('FootL').distanceTo(left)).toBeLessThan(0.002);
    expect(point('FootR').distanceTo(right)).toBeLessThan(0.002);
    low = Math.min(low, point('Pelvis').y);
  }
  expect(arrival - low).toBeGreaterThan(0.12);
  expect(point('Pelvis').y).toBeGreaterThan(arrival + 0.05);
});

it('carries the last running stride across takeoff without resetting the limbs', async () => {
  const { fall, state, point, step } = await setup();
  const wind = new Vector3();
  const walk = { ...still, pitchAxis: -1 };
  const names = ['FootR', 'FootL', 'PalmR', 'PalmL'];
  const before = names.map(() => new Vector3());
  let largest = 0;
  fall.home();
  for (let i = 0; i < 216; i++) {
    fall.step(1 / 120, walk, wind);
    step();
  }
  for (const [index, name] of names.entries()) before[index]!.copy(point(name));
  const { direction, stride } = state;
  expect(fall.jump(8600)).toBe(true);
  expect(state.direction).toBe(direction);
  expect(state.stride).toBe(stride);
  for (let i = 0; i < 156; i++) {
    fall.step(1 / 120, still, wind);
    step();
    for (const [index, name] of names.entries()) {
      const p = point(name);
      const previous = before[index]!;
      largest = Math.max(largest, p.distanceTo(previous));
      previous.copy(p);
    }
  }
  expect(state.phase).toBe('fall');
  expect(largest).toBeLessThan(0.115);
});

it('holds each planted boot still while walking and lifts the trailing foot for its return', async () => {
  const { state, point, step, fall, root } = await setup();
  fall.home();
  const outside = soleSurfaces(root);
  let gap = 0;
  const wind = new Vector3();
  const walk = { ...still, pitchAxis: -1 };
  const planted = new Vector3();
  let samples = 0,
    height = 0,
    contacts = 0;
  for (let n = 0; n < 240; n++) {
    fall.step(1 / 120, walk, wind);
    step();
    if (n < 116) continue;
    gap = Math.max(gap, -Math.max(outside(1, true), outside(-1, true)));
    const cycle = state.stride / (2 * Math.PI);
    const phase = (cycle + 0.5) % 0.5;
    const boot = point(cycle % 1 < 0.5 ? 'FootR' : 'FootL');
    height = Math.max(height, point('FootR').y, point('FootL').y);
    if (phase < 0.13 || phase > 0.35) {
      samples = 0;
      continue;
    }
    if (!samples++) {
      planted.copy(boot);
      contacts++;
    }
    expect(boot.distanceTo(planted)).toBeLessThan(0.002);
    expect(boot.y).toBeCloseTo(0.004, 3);
  }
  expect(gap).toBeLessThan(0.006);
  expect(contacts).toBeGreaterThanOrEqual(2);
  expect(height).toBeGreaterThan(0.081);
  expect(height).toBeLessThan(0.148);
});

it('loads and extends the support knee before the heel swings up under the rider', async () => {
  const { fall, state, root, point, step } = await setup();
  fall.home();
  state.position.z = 0;
  const floor = soleSurfaces(root);
  const wind = new Vector3();
  const walk = { ...still, pitchAxis: 1 };
  const boot = root.getObjectByName('FootR')!;
  const heel = new Vector3(),
    toe = new Vector3();
  let strike = Infinity,
    loaded = 0,
    extended = Infinity,
    swing = 0;
  let lowest = Infinity,
    highest = 0,
    heelPeak = 0,
    toeLift = 0,
    contact = 0;
  let arm = 0,
    lead = 0,
    wristBend = 0;
  const frames = 160;
  for (let i = 0; i < frames * 2; i++) {
    fall.step(1 / 180, walk, wind);
    step();
    if (i < frames) continue;
    const phase = (state.stride / (2 * Math.PI)) % 1;
    const knee = point('KneeR');
    const upper = knee.clone().sub(point('HipR'));
    const lower = point('AnkleR').sub(knee);
    const bend = (upper.angleTo(lower) * 180) / Math.PI;
    const wrist = point('WristR');
    const sleeve = wrist.clone().sub(point('ElbowR'));
    wristBend = Math.max(wristBend, sleeve.angleTo(point('PalmR').sub(wrist)));
    const pelvis = point('Pelvis');
    lowest = Math.min(lowest, pelvis.y);
    highest = Math.max(highest, pelvis.y);
    if (phase < 0.03) {
      strike = Math.min(strike, bend);
      lead = Math.max(lead, point('HipL').z - point('HipR').z);
      arm = Math.max(arm, wrist.z - point('WristL').z);
    }
    if (phase > 0.08 && phase < 0.2) loaded = Math.max(loaded, bend);
    if (phase > 0.32 && phase < 0.49) extended = Math.min(extended, bend);
    if (-floor(1, true) < 0.006) contact++;
    if (phase < 0.62 || phase > 0.84) continue;
    swing = Math.max(swing, bend);
    heel.set(0, -0.178, 0).applyMatrix4(boot.matrixWorld);
    toe.set(0, 0.083, 0.012).applyMatrix4(boot.matrixWorld);
    if (heel.y > heelPeak) {
      heelPeak = heel.y;
      toeLift = toe.y;
    }
  }
  expect(contact / frames).toBeGreaterThan(0.56);
  expect(contact / frames).toBeLessThan(0.66);
  expect(loaded).toBeGreaterThan(strike + 6);
  expect(loaded).toBeLessThan(32);
  expect(extended).toBeLessThan(loaded - 9);
  expect(extended).toBeGreaterThan(5);
  expect(swing).toBeGreaterThan(56);
  expect(swing).toBeLessThan(80);
  expect(heelPeak).toBeGreaterThan(0.21);
  expect(toeLift).toBeLessThan(0.09);
  expect(highest - lowest).toBeGreaterThan(0.025);
  expect(highest - lowest).toBeLessThan(0.05);
  expect(lead).toBeGreaterThan(0.01);
  expect(arm).toBeGreaterThan(0.18);
  expect(wristBend).toBeLessThan(0.24);
});

it('stands tall with a soft knee tracking the same hip and ankle on the launch board', async () => {
  const { fall, state, step, point, root } = await setup();
  fall.home();
  state.phase = 'deck';
  const boot = soleSurfaces(root);
  const straps = insideGap(root, 'Harness', /^Hip/);
  const trousers = insideGap(root, 'Suit', /^Hip/);
  const wind = new Vector3();
  for (const z of [state.position.z, state.position.z + 0.65, -2]) {
    state.position.z = z;
    fall.step(0.25, still, wind);
    step();
    expect(straps()).toBeGreaterThan(0);
    expect(trousers()).toBeGreaterThan(0);
    for (const side of ['R', 'L']) {
      const hip = point('Hip' + side),
        knee = point('Knee' + side),
        ankle = point('Ankle' + side);
      const t = (knee.y - hip.y) / (ankle.y - hip.y);
      const deviation = knee.x - (hip.x + t * (ankle.x - hip.x));
      const bend = (knee.clone().sub(hip).angleTo(ankle.clone().sub(knee)) * 180) / Math.PI;
      expect(Math.abs(deviation)).toBeLessThan(0.004);
      expect(bend).toBeGreaterThan(6);
      expect(bend).toBeLessThan(15);
      expect(-boot(side === 'R' ? 1 : -1, true)).toBeCloseTo(0.004, 3);
      const elbow = point('Elbow' + side);
      const arm = elbow.clone().sub(point('Arm' + side));
      expect(arm.angleTo(point('Wrist' + side).sub(elbow))).toBeLessThan(0.7);
    }
  }
});

it('keeps the toe and heel above the curved net on a sprint back through the threshold', async () => {
  const { fall, state, step, root } = await setup();
  fall.home();
  const wind = new Vector3();
  fall.jump(4600);
  fall.step(3.72, still, wind);
  fall.stop();
  fall.step(12, still, wind);
  fall.step(6.3, { ...still, pitchAxis: -1 }, wind);
  expect(state.atExit).toBe(true);
  const sole = soleSurfaces(root, state.cloth.height);
  const sprint = { ...still, pitchAxis: 1, sprint: true };
  let low = Infinity,
    contacts = 0;
  for (let i = 0; i < 150; i++) {
    fall.step(1 / 120, sprint, wind);
    step();
    const clearance = -Math.max(sole(-1, true), sole(1, true));
    low = Math.min(low, clearance);
    if (i > 66 && clearance < 0.009) contacts++;
  }
  expect(state.atExit).toBe(false);
  expect(low).toBeGreaterThanOrEqual(0);
  expect(contacts).toBeGreaterThan(30);
});

it('keeps the boot and knee tracks narrow without crossing under the equipment', async () => {
  const { fall, state, root, point, step } = await setup();
  fall.home();
  const wind = new Vector3();
  const boots = insideGap(root, 'Boots', /^Ankle/);
  const knees = insideGap(root, 'Suit', /^Knee/);
  const straps = insideGap(root, 'Harness', /^Hip/);
  const width = (name: string) => point(name + 'R').x - point(name + 'L').x;
  const heel = (side: string) =>
    new Vector3(0, -0.172, 0).applyMatrix4(root.getObjectByName('Foot' + side)!.matrixWorld).x;
  for (const z of [state.position.z, 0]) {
    state.position.z = z;
    for (let i = 0; i < 36; i++) {
      fall.step(1 / 120, still, wind);
      step();
    }
    expect(straps()).toBeGreaterThan(0);
    expect(Math.abs(width('Knee') - width('Hip'))).toBeLessThan(0.04);
    expect(heel('R') - heel('L')).toBeGreaterThan(0.17);
    expect(heel('R') - heel('L')).toBeLessThan(0.23);
  }
  const walk = { ...still, pitchAxis: 1 };
  let narrow = Infinity,
    wide = 0,
    clearance = Infinity,
    splay = 0,
    contacts = 0;
  for (let i = 0; i < 216; i++) {
    fall.step(1 / 120, walk, wind);
    step();
    if (i < 96) continue;
    if (i % 6 === 0) clearance = Math.min(clearance, boots(), knees());
    splay = Math.max(splay, Math.abs(width('Knee') - width('Hip')));
    const spacing = heel('R') - heel('L');
    narrow = Math.min(narrow, spacing);
    if ((state.stride / (2 * Math.PI)) % 0.5 <= 0.1) {
      wide = Math.max(wide, spacing);
      contacts++;
    }
  }
  expect(contacts).toBeGreaterThan(15);
  expect(clearance).toBeGreaterThan(0.012);
  expect(splay).toBeLessThan(0.035);
  expect(narrow).toBeGreaterThan(0.13);
  expect(wide).toBeLessThan(0.17);
});

it.each([
  ['retreat', { ...still, pitchAxis: -1 }],
  ['strafe', { ...still, rollAxis: 1 }],
  ['sprint', { ...still, pitchAxis: -1, sprint: true }],
] as const)(
  'keeps planted feet fixed in first-person %s and eases out at the rail',
  async (move, controls) => {
    const { fall, state, root, point, step } = await setup();
    fall.home();
    state.position.z = -3.8;
    const wind = new Vector3();
    const boots = ['FootL', 'FootR'];
    const last = boots.map(() => new Vector3());
    const forward = new Quaternion();
    let samples = 0,
      slide = 0,
      jump = 0;
    const frames = move === 'retreat' ? 1200 : 480;
    for (let i = 0; i < frames; i++) {
      fall.step(1 / 120, controls, wind);
      step(true);
      for (const [j, name] of boots.entries()) {
        const boot = point(name);
        const before = last[j]!;
        const distance = boot.distanceTo(before);
        if (i) jump = Math.max(jump, distance);
        if (i > 95 && state.velocity.length() > 1.65 && boot.y < 0.0041 && before.y < 0.0041) {
          samples++;
          slide = Math.max(slide, distance);
        }
        before.copy(boot);
      }
    }
    expect(root.quaternion.angleTo(forward)).toBeLessThan(0.01);
    expect(samples).toBeGreaterThan(3);
    expect(slide).toBeLessThan(0.001);
    expect(jump).toBeLessThan(0.12);
    expect(state.velocity.length()).toBeLessThan(0.001);
  },
);

it('keeps an orbiting chase camera independent of takeoff and grounds the pack on impact', async () => {
  const { state, point, root, step, fall } = await setup();
  fall.home();
  const wind = new Vector3();
  expect(fall.jump(8600)).toBe(true);
  for (let n = 0; n < 60; n++) fall.step(1 / 120, still, wind);
  step();
  const q = root.quaternion.clone();
  step(false, Math.PI * 1.5);
  expect(q.angleTo(root.quaternion)).toBeLessThan(0.001);
  for (let n = 60; n < 300; n++) fall.step(1 / 120, still, wind);
  step();
  expect(state.backDrop).toBeCloseTo(1);
  expect(point('FootR').z - point('Helmet').z).toBeGreaterThan(0.88);
  const pack = root.getObjectByName('Harness');
  if (!isSkin(pack)) throw new Error('No skin on the pack');
  let low = Infinity;
  const p = new Vector3();
  for (let i = 0; i < pack.geometry.getAttribute('position').count; i++) {
    pack.getVertexPosition(i, p).applyMatrix4(pack.matrixWorld);
    low = Math.min(low, p.y - state.cloth.height(p.x, p.z));
  }
  expect(low).toBeGreaterThanOrEqual(0);
  expect(low).toBeLessThan(0.012);
});
