import { DisposableBag } from '@engine/core/disposable';
import {
  Box3,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Object3D,
  Raycaster,
  SkinnedMesh,
  Vector3,
} from 'three/webgpu';
import { describe, expect, it, onTestFinished } from 'vitest';
import { createCanopy } from '@/plugins/builtin/skypark/canopy';
import { createDescent } from '@/plugins/builtin/skypark/descent';
import { deckWalk, type DeckGait } from '@/plugins/builtin/skypark/jump-walk';
import { createJumper } from '@/plugins/builtin/skypark/poses';
import { layout } from '@/plugins/builtin/skypark/sky-gate-layout';
import type { JumpPose, ShipContext } from '@/plugins/builtin/skypark/spec';
import type { Model } from '@/plugins/sdk';
import { loadTestModel } from './glb';

function meshPart(o?: Object3D): o is Mesh {
  return o instanceof Mesh;
}

async function athlete(armScale = 1) {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const scene = await loadTestModel('sky-gate');
  const byName = new Map<string, Object3D>();
  scene.traverse((n) => byName.set(n.name, n));
  if (armScale !== 1) {
    for (const side of ['L', 'R']) {
      byName.get('Elbow' + side)!.position.multiplyScalar(armScale);
      byName.get('Wrist' + side)!.position.multiplyScalar(armScale);
    }
  }
  const ctx: ShipContext = {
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
    lighting: { sunAzimuth: 30, sunElevation: 21 },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
  };
  const jumper = createJumper(ctx);
  const canopy = createCanopy(ctx);
  const body = new Group();
  body.add(jumper.root, canopy.root);
  function pose(state: Partial<JumpPose>, gait?: DeckGait) {
    const frame = {
      phase: 'canopy',
      wingsuit: true,
      time: 4,
      deployment: 1,
      pitch: -0.3,
      turn: 0,
      brake: 0,
      dt: 0.5,
      ...state,
    } satisfies JumpPose;
    jumper.animate(frame, gait);
    canopy.animate(frame, jumper.risers, jumper.toggles);
    body.updateMatrixWorld(true);
  }
  function part(name: string): Mesh {
    const o = body.getObjectByName(name);
    if (!meshPart(o)) throw new Error('Missing rig mesh ' + name);
    return o;
  }
  const point = (name: string) => byName.get(name)!.getWorldPosition(new Vector3());
  return { pose, part, body, point, jumper };
}

const neutral = { pitchAxis: 0, rollAxis: 0, rudderAxis: 0, throttleAxis: 0, level: false };

function launchGait() {
  const walk = deckWalk();
  walk.prepare();
  for (let i = 0; i < 360; i++) {
    if (walk.step(1 / 120, neutral) !== undefined) return walk.gait;
  }
  throw new Error('Run did not reach the lip');
}

describe('Skydiver rig', () => {
  it('continues the arm swing through push-off even when the last step clips at the lip', async () => {
    const { pose, point } = await athlete();
    const walk = deckWalk();
    const dt = 1 / 120;
    const gap = () => point('WristL').z - point('WristR').z;
    const gaps: number[] = [];
    walk.prepare();
    for (let i = 0; i < 360; i++) {
      const exit = walk.step(dt, neutral);
      pose({ phase: 'deck', deployment: 0, time: -1, dt }, walk.gait);
      gaps.push(gap());
      if (exit !== undefined) break;
    }
    const running = gaps.at(-2)! - gaps.at(-3)!;
    pose({ phase: 'flight', deployment: 0, time: dt, dt }, walk.gait);
    const leaving = gap() - gaps.at(-1)!;
    expect(running).toBeGreaterThan(0.035);
    expect(leaving / running).toBeGreaterThan(0.75);
    expect(leaving / running).toBeLessThan(1.15);
  });

  it('clears the launch deck on either heel when the last walking step ends near the edge', async () => {
    const { part, body, jumper } = await athlete();
    const sole = part('Gasket');
    const p = new Vector3();
    const dt = 1 / 120;
    for (const gap of [0.515, 1.155, 1.219, 1.795]) {
      const walk = deckWalk();
      walk.position.y = -11.52 + gap;
      expect(walk.prepare()).toBe(false);
      for (let i = 0; i < 240; i++) if (walk.step(dt, neutral) !== undefined) break;
      expect(walk.ready).toBe(true);
      const air = createDescent(
        { x: 0, y: 5000.96, z: walk.position.y, vx: 0, vy: 0, vz: 0, yaw: 0, wingsuit: true },
        () => 0,
        walk.gait.push,
      );
      let lowest = Infinity;
      for (let i = 0; i <= 22; i++) {
        if (i) air.step(dt, neutral, { x: 0, z: 0 });
        const state = air.state;
        body.position.set(state.x, state.y - 5000, state.z);
        body.rotation.set(0, state.yaw, -state.bank, 'YXZ');
        jumper.animate(state, walk.gait);
        body.updateMatrixWorld(true);
        for (let k = 0; k < sole.geometry.getAttribute('position').count; k++) {
          sole.getVertexPosition(k, p).applyMatrix4(sole.matrixWorld);
          if (p.z >= -12) lowest = Math.min(lowest, p.y);
        }
      }
      expect(lowest).toBeLessThan(0.004);
      expect(lowest).toBeGreaterThan(-0.003);
    }
  });

  it('rolls off the last supporting tread even when steering into either boot', async () => {
    const { part, body, jumper, point } = await athlete();
    const gait = launchGait();
    const sole = part('Gasket');
    const p = new Vector3();
    for (const side of [1, -1]) {
      const run = { ...gait, phase: gait.phase + (side < 0 ? Math.PI : 0) };
      const air = createDescent(
        { x: 0, y: 5000.96, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, wingsuit: true },
        () => 0,
      );
      const clearance: number[] = [];
      const knee = body.getObjectByName(side > 0 ? 'KneeR' : 'KneeL')!;
      const last = knee.quaternion.clone();
      let peak = 0;
      for (let i = 0; i <= 14; i++) {
        if (i) air.step(1 / 120, { ...neutral, rollAxis: side }, { x: 0, z: 0 });
        const state = air.state;
        body.rotation.set(0, state.yaw, -state.bank, 'YXZ');
        body.position.set(state.x, state.y - 5000, state.z);
        jumper.animate(state, run);
        body.updateMatrixWorld(true);
        if (i) peak = Math.max(peak, last.angleTo(knee.quaternion));
        last.copy(knee.quaternion);
        let low = Infinity;
        for (let k = 0; k < sole.geometry.getAttribute('position').count; k++) {
          sole.getVertexPosition(k, p).applyMatrix4(sole.matrixWorld);
          low = Math.min(low, p.y);
        }
        clearance.push(low);
      }
      expect(Math.min(...clearance)).toBeGreaterThan(-0.003);
      expect(Math.max(...clearance.slice(0, 6))).toBeLessThan(0.003);
      expect(clearance.at(-1)).toBeGreaterThan(0.042);
      expect(peak).toBeLessThan(0.17);
      expect(side * (point('AnkleR').z - point('AnkleL').z)).toBeGreaterThan(0.39);
    }
  });

  it.each([true, false])(
    'leads with one knee and counter-swings the arms before extending, wingsuit=%s',
    async (wingsuit) => {
      const { part, body, point, jumper } = await athlete();
      const gait = launchGait();
      const eye = new Vector3();
      const previous = new Vector3();
      const helmet = body.getObjectByName('Helmet')!;
      const left = body.getObjectByName('KneeL')!;
      const right = body.getObjectByName('KneeR')!;
      const tail = part('Leg wing');
      let peak = 0,
        i = 0;
      function advanceTo(frame: number) {
        for (; i <= frame; i++) {
          jumper.animate(
            {
              phase: 'flight',
              deployment: 0,
              time: i / 120,
              dt: 1 / 120,
              wingsuit,
              pitch: wingsuit ? -0.3 : -0.2,
              turn: 0,
              brake: 0,
            },
            gait,
          );
          body.updateMatrixWorld(true);
          eye.set(0, 0.076, 0.111).applyMatrix4(helmet.matrixWorld);
          if (i) peak = Math.max(peak, previous.distanceTo(eye) * 120);
          previous.copy(eye);
        }
      }
      advanceTo(24);
      expect(eye.y).toBeGreaterThan(0.6);
      expect(left.rotation.x).toBeLessThan(-1.25);
      expect(right.rotation.x).toBeGreaterThan(-0.38);
      expect(point('AnkleR').z - point('AnkleL').z).toBeGreaterThan(0.5);
      expect(point('WristL').z - point('WristR').z).toBeGreaterThan(0.45);
      advanceTo(60);
      expect(point('WristR').x - point('WristL').x).toBeGreaterThan(1.1);
      expect(eye.y).toBeGreaterThan(0.3);
      advanceTo(138);
      expect(peak).toBeLessThan(1.8);
      expect(eye.z).toBeLessThan(-0.7);
      expect(tail.visible).toBe(wingsuit);
      expect(point('WristR').x - point('WristL').x).toBeGreaterThan(wingsuit ? 1.48 : 1.06);
      for (const knee of [left, right])
        expect(knee.rotation.x).toBeCloseTo(wingsuit ? -0.071 : -1.065, 1);
    },
  );

  it('keeps the folded cells on their own flank and the leg wing untwisted during an immediate pull', async () => {
    const { part, jumper } = await athlete();
    const run = launchGait();
    const air = createDescent(
      { x: 0, y: 5000.96, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, wingsuit: true },
      () => 0,
    );
    const left = part('Left arm wing').geometry.getAttribute('position');
    const right = part('Right arm wing').geometry.getAttribute('position');
    const tail = part('Leg wing').geometry;
    const pos = tail.getAttribute('position');
    const pattern = tail.getAttribute('uv1');
    let gap = Infinity,
      spacing = Infinity;
    air.deploy();
    for (let i = 0; i <= 75; i++) {
      if (i) air.step(1 / 30, neutral, { x: 0, z: 0 });
      jumper.animate(air.state, run);
      for (let j = 0; j < left.count; j++) gap = Math.min(gap, -left.getX(j), right.getX(j));
      for (let j = 1; j < pos.count; j++) {
        if (pattern.getX(j) > pattern.getX(j - 1))
          spacing = Math.min(spacing, pos.getX(j) - pos.getX(j - 1));
      }
    }
    expect(air.state.phase).toBe('canopy');
    expect(gap).toBeGreaterThan(0.08);
    expect(spacing).toBeGreaterThan(0);
  });

  it.each([
    ['walk and restart', 1.13 / 1.68, 0, false, 0],
    ['brisk walk and restart', 1, 0, false, 0],
    ['shuffle left', 0, -1, false, 0],
    ['shuffle right', 0, 1, false, 0],
    ['quick shuffle', 0, 1, true, 0],
    ['diagonal walk', 1, -1, false, 0],
    ['diagonal run', -1, 1, true, 0],
    ['reversing a sidestep', 0, -1, false, 56],
    ['backpedal', -1, 0, false, 0],
    ['short sprint', 1, 0, true, 0],
    ['turn from walking into a shuffle', 0, 1, false, 38],
    ['reversal during a stride', -1, 0, false, 66],
  ] as const)(
    'holds the loaded tread in world space through a %s',
    async (_name, pitchAxis, rollAxis, sprint, approachFrames) => {
      const { pose, part, body, point } = await athlete();
      const walk = deckWalk();
      const walking = pitchAxis > 0 && !rollAxis && !sprint;
      const state = {
        phase: 'deck',
        wingsuit: pitchAxis === 1,
        deployment: 0,
        time: -1,
        dt: 1 / 120,
      } as const;
      const controls = { ...neutral, pitchAxis, rollAxis, sprint };
      const approach = rollAxis < 0 ? { ...neutral, rollAxis: 1 } : { ...neutral, pitchAxis: 1 };
      const sole = part('Gasket');
      const v = new Vector3();
      const vertex = (i: number) => sole.getVertexPosition(i, v).applyMatrix4(sole.matrixWorld);
      body.position.set(0, 0.96, walk.position.y);
      pose(state, walk.gait);
      const feet = (['L', 'R'] as const).map((side) => {
        const indices: number[] = [];
        const sign = side === 'L' ? -1 : 1;
        for (let i = 0; i < sole.geometry.getAttribute('position').count; i++) {
          const p = vertex(i);
          if (p.y < 0.04 && sign * p.x > 0) indices.push(i);
        }
        return { side, indices, last: -1, contact: new Vector3(), ankle: point('Ankle' + side) };
      });
      const strideFrames = walking ? Math.round(1.36 / (1.68 * pitchAxis) / state.dt) : 0;
      const stop = walking ? 60 + strideFrames : approachFrames ? approachFrames + 44 : 93;
      const pelvis = new Box3();
      let slip = 0,
        supported = 0,
        early = 0,
        mid = 180,
        swing = 0,
        peakPhase = 0,
        speedPeak = 0;
      for (let i = 0; i <= stop + 105; i++) {
        const moving = i <= stop || (walking && i > stop + 52);
        if (i) walk.step(state.dt, i <= approachFrames ? approach : moving ? controls : neutral);
        body.position.set(walk.position.x, 0.96, walk.position.y);
        pose(state, walk.gait);
        let low = Infinity;
        for (const foot of feet) {
          let index = -1,
            height = Infinity;
          for (const k of foot.indices) {
            const p = vertex(k);
            if (p.y < height) {
              height = p.y;
              index = k;
            }
          }
          low = Math.min(low, height);
          if (height < 0.003 && foot.last !== -1) {
            const p = vertex(foot.last);
            slip += Math.hypot(p.x - foot.contact.x, p.z - foot.contact.z);
          }
          foot.last = height < 0.003 ? index : -1;
          foot.contact.copy(vertex(index));
          const ankle = point('Ankle' + foot.side);
          speedPeak = Math.max(speedPeak, foot.ankle.distanceTo(ankle) / state.dt);
          foot.ankle.copy(ankle);
          if (!walking || i < 60 || i >= stop) continue;
          if (height < 0.003) supported++;
          pelvis.expandByPoint(point('Pelvis'));
          const knee = point('Knee' + foot.side);
          const hip = point('Hip' + foot.side);
          const bend = (ankle.sub(knee).angleTo(knee.sub(hip)) * 180) / Math.PI;
          const phase = (walk.gait.phase / (2 * Math.PI) + (foot.side === 'R' ? 0 : 0.5)) % 1;
          if (phase < 0.2) early = Math.max(early, bend);
          if (phase > 0.25 && phase < 0.45) mid = Math.min(mid, bend);
          if (phase > 0.55 && bend > swing) {
            swing = bend;
            peakPhase = phase;
          }
        }
        expect(Math.abs(low)).toBeLessThan(sprint ? 0.025 : 0.002);
        expect(feet[1]!.ankle.x - feet[0]!.ankle.x).toBeGreaterThan(0.15);
      }
      expect(slip).toBeLessThan(0.006);
      expect(speedPeak).toBeLessThan(sprint ? 14 : approachFrames ? 11 : 9);
      if (!walking) return;
      expect(supported / (2 * strideFrames)).toBeGreaterThan(0.58);
      expect(supported / (2 * strideFrames)).toBeLessThan(0.66);
      expect(early).toBeGreaterThan(19);
      expect(early).toBeLessThan(32);
      expect(mid).toBeGreaterThan(5);
      expect(mid).toBeLessThan(16);
      expect(swing).toBeGreaterThan(63);
      expect(swing).toBeLessThan(78);
      expect(peakPhase).toBeGreaterThan(0.69);
      expect(peakPhase).toBeLessThan(0.78);
      expect(pelvis.max.y - pelvis.min.y).toBeGreaterThan(0.035);
      expect(pelvis.max.y - pelvis.min.y).toBeLessThan(0.05);
    },
  );

  it('leads the forward wrist with the shoulder and carries the swing through a direction change', async () => {
    const { pose, point } = await athlete();
    const walk = deckWalk();
    const deck = { phase: 'deck', wingsuit: false, deployment: 0, time: -1, dt: 1 / 120 } as const;
    const step = (pitchAxis: number, rollAxis = 0) => {
      walk.step(deck.dt, { ...neutral, pitchAxis, rollAxis });
      pose(deck, walk.gait);
    };
    const wrists: number[] = [],
      bends: number[] = [];
    let opposition = 0;
    for (let i = 0; i < 205; i++) {
      step(1.13 / 1.68);
      if (i < 60) continue;
      const shoulder = point('ArmR'),
        elbow = point('ElbowR'),
        wrist = point('WristR');
      wrists.push(wrist.z - shoulder.z);
      opposition += (wrist.z - point('WristL').z) * (shoulder.z - point('ArmL').z);
      bends.push(wrist.sub(elbow).angleTo(elbow.sub(shoulder)));
    }
    const excursion = Math.max(...wrists) - Math.min(...wrists);
    expect(excursion).toBeGreaterThan(0.18);
    expect(excursion).toBeLessThan(0.26);
    expect(Math.max(...bends) - Math.min(...bends)).toBeGreaterThan(0.23);
    expect(opposition).toBeGreaterThan(0);
    for (const [from, to, n] of [
      [[1, 0], [-1, 0], 79],
      [[1, 0], [0, 1], 54],
      [[0, -1], [0, 1], 54],
    ] as const) {
      walk.reset();
      for (let i = 0; i < n; i++) step(from[0], from[1]);
      const palms = ['PalmL', 'PalmR'].map((name) => ({ name, prev: point(name) }));
      let peak = 0;
      for (let i = 0; i < 48; i++) {
        step(to[0], to[1]);
        for (const palm of palms) {
          const cur = point(palm.name);
          peak = Math.max(peak, palm.prev.distanceTo(cur) / deck.dt);
          palm.prev.copy(cur);
        }
      }
      expect(peak).toBeLessThan(6);
    }
  });

  it('keeps both knees over the boots without pinching the trouser legs', async () => {
    const { pose, part, point, body } = await athlete();
    const state = { phase: 'deck', deployment: 0, time: -1, dt: 1 / 30 } as const;
    const walk = deckWalk();
    pose(state, walk.gait);
    const v = new Vector3();
    const heel = (side: string) =>
      body.getObjectByName('Ankle' + side)!.localToWorld(v.set(0, -0.06356, -0.107)).x;
    const panels = ['Boots', 'Suit', 'Harness'].map((name) => {
      const mesh = part(name);
      const joints = mesh.geometry.getAttribute('skinIndex');
      if (!(mesh instanceof SkinnedMesh)) throw new Error('Unskinned jumper panel');
      const vertices: [number, number][] = [];
      for (let k = 0; k < joints.count; k++) {
        const bone = mesh.skeleton.bones[joints.getX(k)]!.name;
        if (/^(Hip|SeatFold|Knee|Kneecap|Ankle|Foot)[LR]$/.test(bone))
          vertices.push([k, Number(bone.endsWith('R'))]);
      }
      expect(vertices.length).toBeGreaterThan(0);
      return { mesh, vertices };
    });
    for (let frame = 0; frame <= 45; frame++) {
      if (frame) walk.step(state.dt, { ...neutral, pitchAxis: 1 });
      pose(state, walk.gait);
      const width = point('AnkleR').x - point('AnkleL').x;
      expect(width).toBeGreaterThan(0.16);
      expect(width).toBeLessThan(0.24);
      const heels = heel('R') - heel('L');
      expect(heels).toBeGreaterThan(0.15);
      expect(heels).toBeLessThan(0.22);
      expect(point('KneeR').x - point('KneeL').x).toBeLessThan(0.28);
      for (const { mesh, vertices } of panels) {
        const edges = [new Float32Array(40).fill(1), new Float32Array(40).fill(1)] as const;
        for (const [k, side] of vertices) {
          mesh.getVertexPosition(k, v).applyMatrix4(mesh.matrixWorld);
          const band = Math.floor((v.y + 0.96) / 0.02);
          if (band < 0 || band >= edges[0].length) continue;
          const edge = edges[side]!;
          edge[band] = Math.min(edge[band]!, side ? v.x : -v.x);
        }
        const gap = Math.min(...edges[0].map((x, j) => x + edges[1][j]!));
        expect(gap).toBeGreaterThan(mesh.name === 'Boots' ? 0.05 : 0.003);
      }
    }
  });

  it('plants the supporting boot and moves both legs and arms through a walk, run and sidestep', async () => {
    const { pose, part, point } = await athlete();
    const sole = part('Gasket');
    const location = new Vector3();
    const state = { phase: 'deck', deployment: 0, time: -1, dt: 1 / 60 } as const;
    pose(state);
    const soles: [number[], number[]] = [[], []];
    for (let k = 0; k < sole.geometry.getAttribute('position').count; k++) {
      sole.getVertexPosition(k, location).applyMatrix4(sole.matrixWorld);
      if (location.y < -0.953) soles[Number(location.x > 0)]!.push(k);
    }
    for (const [sprint, sideways] of [
      [false, false],
      [true, false],
      [false, true],
    ] as const) {
      const walk = deckWalk();
      const lifts = [0, 0];
      const hand = new Box3();
      let clearance = 0,
        depth = 0;
      for (let i = 0; i < 60; i++) {
        walk.step(state.dt, {
          pitchAxis: sideways ? 0 : 1,
          rollAxis: sideways ? 1 : 0,
          sprint,
          rudderAxis: 0,
          throttleAxis: 0,
          level: false,
        });
        pose(state, walk.gait);
        const heights = soles.map((indices, index) => {
          let h = Infinity;
          for (const k of indices) {
            sole.getVertexPosition(k, location).applyMatrix4(sole.matrixWorld);
            h = Math.min(h, location.y + 0.96);
          }
          lifts[index] = Math.max(h, lifts[index]!);
          return h;
        });
        const lower = Math.min(...heights);
        depth = Math.min(depth, lower);
        clearance = Math.max(clearance, lower);
        hand.expandByPoint(point('PalmL'));
        expect(point('AnkleR').x - point('AnkleL').x).toBeGreaterThan(0.14);
      }
      expect(depth).toBeGreaterThan(-0.005);
      expect(clearance).toBeLessThan(sprint ? 0.04 : 0.01);
      expect(Math.min(...lifts)).toBeGreaterThan(sprint ? 0.22 : 0.085);
      expect(hand.max.z - hand.min.z).toBeGreaterThan(0.22);
    }
  });

  it('keeps both soles planted during a staggered weight shift and gathers the leg wing above the boots', async () => {
    const { pose, part, point } = await athlete();
    const sole = part('Gasket');
    const location = new Vector3();
    const hand = new Box3();
    for (let i = 0; i < 12; i++) {
      pose({ phase: 'deck', deployment: 0, time: -1, dt: 0.37 });
      const left = new Box3(),
        right = new Box3();
      for (let k = 0; k < sole.geometry.getAttribute('position').count; k++) {
        sole.getVertexPosition(k, location).applyMatrix4(sole.matrixWorld);
        if (location.y < -0.953) (location.x < 0 ? left : right).expandByPoint(location);
      }
      for (const patch of [left, right]) {
        expect(patch.min.y).toBeCloseTo(-0.96, 4);
        expect(patch.max.z - patch.min.z).toBeGreaterThan(0.22);
      }
      expect(left.min.z).toBeLessThan(right.min.z - 0.2);
      for (const side of ['L', 'R']) {
        const hip = point('Hip' + side);
        const knee = point('Knee' + side);
        const ankle = point('Ankle' + side);
        const u = (hip.y - knee.y) / (hip.y - ankle.y);
        const line = hip.x + (ankle.x - hip.x) * u;
        expect(Math.abs(knee.x - line)).toBeLessThan(0.005);
        const bend = (ankle.sub(knee).angleTo(knee.sub(hip)) * 180) / Math.PI;
        expect(bend).toBeGreaterThan(8);
        expect(bend).toBeLessThan(12);
      }
      expect(point('Pelvis').x).toBeLessThan(-0.024);
      expect(point('PalmL').z).toBeLessThan(point('PalmR').z - 0.35);
      hand.expandByPoint(point('PalmL'));
    }
    expect(hand.max.y - hand.min.y).toBeGreaterThan(0.08);
    const panel = part('Leg wing');
    const p = panel.geometry.getAttribute('position');
    let hem = Infinity;
    for (let i = 0; i < p.count; i++) {
      location.fromBufferAttribute(p, i).applyMatrix4(panel.matrixWorld);
      if (Math.abs(location.x) < 0.03) hem = Math.min(hem, location.y);
    }
    expect(hem).toBeGreaterThan(-0.73);
    expect(hem).toBeLessThan(-0.56);
  });

  it('folds both wings together and keeps a balance arm in a belly deployment', async () => {
    const { pose, body, point, part } = await athlete();
    const chest = body.getObjectByName('Chest')!;
    pose({ phase: 'opening', deployment: 0.16, wingsuit: true });
    const left = chest.worldToLocal(point('PalmL')),
      right = chest.worldToLocal(point('PalmR'));
    left.x *= -1;
    expect(left.distanceTo(right)).toBeLessThan(0.005);
    const port = part('Left arm wing').geometry.getAttribute('position');
    const starboard = part('Right arm wing').geometry.getAttribute('position');
    let mismatch = 0;
    for (let i = 0; i < port.count; i++) {
      mismatch = Math.max(
        mismatch,
        Math.hypot(
          port.getX(i) + starboard.getX(i),
          port.getY(i) - starboard.getY(i),
          port.getZ(i) - starboard.getZ(i),
        ),
      );
    }
    expect(mismatch).toBeLessThan(0.025);
    pose({ phase: 'opening', deployment: 0.16, wingsuit: false });
    expect(chest.worldToLocal(point('PalmL')).z).toBeGreaterThan(0.4);
  });

  it.each([true, false])(
    'extracts from the glove without crossing the pack, wingsuit=%s',
    async (wingsuit) => {
      const { pose, part, body, point } = await athlete();
      body.position.set(-2047, 4600, 513);
      body.rotation.set(0.04, 0.57, -0.24, 'YXZ');
      const bridle = part('Extraction bridle');
      const rig = part('Harness');
      if (Array.isArray(rig.material)) throw new Error('Missing harness');
      rig.material.side = DoubleSide;
      pose({ wingsuit, deployment: 0.16, phase: 'opening' });
      const chest = body.getObjectByName('Chest')!;
      const right = chest.worldToLocal(point('PalmR'));
      expect(right.distanceTo(new Vector3(0.144, -0.26, -0.232))).toBeLessThan(0.025);
      expect(bridle.localToWorld(new Vector3(0, 0.5, 0)).distanceTo(point('PalmR'))).toBeLessThan(
        0.002,
      );
      let minimum = Infinity;
      for (const deployment of [0.16, 0.19, 0.21, 0.24, 0.31, 0.54, 1]) {
        pose({ wingsuit, deployment, phase: 'opening' });
        const a = bridle.localToWorld(new Vector3(0, -0.5, 0));
        const b = bridle.localToWorld(new Vector3(0, 0.5, 0));
        const axis = b.clone().sub(a);
        const length = axis.length();
        if (deployment > 0.28) minimum = Math.min(minimum, length);
        const ray = new Raycaster(a, axis.normalize(), 0.004, length);
        expect(ray.intersectObject(rig, false)).toHaveLength(0);
      }
      expect(minimum).toBeGreaterThan(1.4);
    },
  );

  it.each([1, 0.92, 1.08])(
    'takes both brake loops off their guides with arm scale %f',
    async (scale) => {
      const { pose, part, point, body } = await athlete(scale);
      body.position.set(-2047, 4600, 513);
      body.rotation.set(0.04, 0.57, -0.24, 'YXZ');
      const lines = part('Suspension lines and webbing');
      if (!(lines instanceof InstancedMesh)) throw new Error('Missing brake loops');
      const matrix = new Matrix4();
      const grip = new Vector3();
      let error = 0,
        bend = 0;
      for (let i = 204; i <= 284; i += 2) {
        pose({
          phase: 'opening',
          deployment: i / 300,
          dt: 1 / 60,
          time: 4 + i / 120,
          brake: 0.5,
          turn: -0.7,
        });
        for (const [index, side] of ['L', 'R'].entries()) {
          lines.getMatrixAt(((index + 1) * lines.count) / 2 - 3, matrix);
          grip.set(0, 0.5, 0).applyMatrix4(matrix).applyMatrix4(lines.matrixWorld);
          error = Math.max(error, grip.distanceTo(point('Palm' + side)));
          const wrist = point('Wrist' + side);
          const knuckles = point('Middle1' + side).lerp(point('Ring1' + side), 0.5);
          bend = Math.max(bend, knuckles.sub(wrist).angleTo(wrist.sub(point('Elbow' + side))));
        }
      }
      expect(error).toBeLessThan(0.012);
      expect(bend).toBeLessThan(0.31);
    },
  );

  it('draws down the trailing edge without stretching the eight steering paths', async () => {
    const { pose, part, jumper } = await athlete();
    const mesh = part('Cascaded suspension and steering lines');
    const dye = mesh.geometry.getAttribute('color');
    const points = mesh.geometry.getAttribute('position');
    const p = new Vector3(),
      q = new Vector3();
    function steeringPaths(brake: number, turn = 0) {
      pose({ brake, turn, dt: 1 / 60 });
      const lengths: number[] = [];
      for (let i = 0; i < points.count; i += 4) {
        if (dye.getX(i) > dye.getZ(i)) {
          lengths.push(
            p.fromBufferAttribute(points, i).distanceTo(q.fromBufferAttribute(points, i + 2)),
          );
        }
      }
      expect(lengths).toHaveLength(14);
      return [0, 7].flatMap((i) => {
        const stem = lengths[i]! + lengths[i + 1]! + lengths[i + 2]!;
        return lengths.slice(i + 3, i + 7).map((v) => v + stem);
      });
    }
    const trim = steeringPaths(0);
    const hand = jumper.toggles[0].y;
    for (const brake of [0.25, 0.5, 0.75, 1]) {
      for (const [i, length] of steeringPaths(brake).entries())
        expect(Math.abs(length - trim[i]!)).toBeLessThan(0.08);
    }
    expect(hand - jumper.toggles[0].y).toBeGreaterThan(0.47);
    let steer = -1,
      error = 0;
    for (let i = 0; i < 42; i++) {
      steer += (1 - steer) * (1 - Math.exp(-4.2 / 60));
      for (const [index, size] of steeringPaths(0, steer).entries()) {
        error = Math.max(error, Math.abs(size - trim[index]!));
      }
    }
    expect(error).toBeLessThan(0.09);
  });
});
