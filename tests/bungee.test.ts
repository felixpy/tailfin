import { DisposableBag } from '@engine/core/disposable';
import {
  CustomBlending,
  Group,
  Mesh,
  MeshStandardNodeMaterial,
  Object3D,
  OneMinusSrcAlphaFactor,
  PerspectiveCamera,
  Raycaster,
  SrcAlphaFactor,
  Vector3,
  ZeroFactor,
} from 'three/webgpu';
import { describe, expect, it, onTestFinished } from 'vitest';
import type { Model, MotionControls } from '@/plugins/sdk';
import { buttonOf } from '@/plugins/sdk/rhythm';
import { createBungee } from '@/plugins/builtin/skypark/bungee';
import { bungeeCamera } from '@/plugins/builtin/skypark/bungee-camera';
import {
  backHeight,
  bed,
  center,
  channel,
  deckHalf,
  far,
  gravity,
  half,
  launchZ,
  liftDoor,
  netTop,
  padding,
  rim,
  stance,
  surface,
  target,
  wall,
} from '@/plugins/builtin/skypark/bungee-bed';
import { createFall, result } from '@/plugins/builtin/skypark/bungee-motion';
import { padFace } from '@/plugins/builtin/skypark/bungee-wall';
import { layout } from '@/plugins/builtin/skypark/sky-gate-layout';
import { layout as corona } from '@/plugins/builtin/skypark/corona-layout';
import { layout as nadir } from '@/plugins/builtin/skypark/nadir-layout';
import { createJumper } from '@/plugins/builtin/skypark/poses';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import { loadTestModel } from './glb';
import { indexStaticRaycasts } from './static-raycasts';

const idle: MotionControls = {
  rollAxis: 0,
  pitchAxis: 0,
  rudderAxis: 0,
  throttleAxis: 0,
  level: false,
};
const reverse = { ...idle, pitchAxis: -1 };
const calm = new Vector3();

describe('Skybound trampoline', () => {
  it.each([-1, 1])(
    'runs from the lift-side window past grip post %s without sliding into the rail',
    (side) => {
      const { state, jump, step } = createFall();
      state.position.set(side * 2.46, stance, liftDoor - 1.04);
      expect(jump(2000)).toBe(true);
      step(2.07, idle, calm);
      expect(state.running).toBe(true);
      expect(state.position.z).toBeGreaterThan(-0.4);
      expect(state.position.z).toBeLessThan(0.91);
      expect(Math.abs(state.position.x)).toBeLessThan(1.5);
      expect(state.velocity.length()).toBeCloseTo(4.48, 1);
    },
  );

  it('allows a run-up across the deck and keeps the exit clear before the drop', () => {
    const { state, jump, step } = createFall();
    expect(jump(31)).toBe(false);
    step(1.2, { ...reverse, rollAxis: 1 }, calm);
    expect(state.position.x).toBeGreaterThan(1);
    expect(state.position.z).toBeGreaterThan(launchZ + 1);
    expect(jump(2000)).toBe(true);
    expect(jump(2000)).toBe(false);
    step(0.12, idle, calm);
    expect(state.position.y).toBe(stance);
    expect(state.running).toBe(true);
    step(1.25, idle, calm);
    expect(state.phase).toBe('fall');
    expect(state.position.z).toBeLessThan(wall - 1);
    expect(state.velocity.y).toBeLessThan(0);
    expect(state.load).toBe(0);
  });

  it.each([
    [false, 1.68, 1.48],
    [true, 4.48, 1.99],
  ] as const)(
    'walks at a normalized diagonal pace, brakes at the barrier and turns before accelerating (sprint %s)',
    (sprint, speed, stride) => {
      const { state, step } = createFall();
      const diagonal = { ...reverse, rollAxis: 1, sprint };
      step(0.1, diagonal, calm);
      expect(Math.abs(state.direction)).toBeLessThanOrEqual(0.621);
      expect(state.velocity.length()).toBeLessThan(0.1);
      step(0.71, diagonal, calm);
      expect(state.velocity.length()).toBeCloseTo(speed, 2);
      const before = state.stride;
      const start = state.position.clone();
      step(0.07, diagonal, calm);
      expect(state.stride - before).toBeCloseTo(
        (start.distanceTo(state.position) * 2 * Math.PI) / stride,
        4,
      );
      step((liftDoor - launchZ) / speed + 1.5, { ...reverse, sprint }, calm);
      expect(state.position.z).toBeCloseTo(liftDoor - 1.04);
      expect(state.velocity.length()).toBeLessThan(0.001);
      expect(state.walk).toBeLessThan(0.001);
      step(0.1, { ...idle, pitchAxis: 1, sprint }, calm);
      expect(state.velocity.length()).toBeLessThan(0.1);
    },
  );

  it('pins the whole perimeter and carries a damped wave away from the struck patch', () => {
    const web = bed();
    for (const x of [-9, 1, 8]) {
      const z = center + 0.4 * x;
      web.press(x, z, 3.41);
      expect(web.height(x, z)).toBeCloseTo(surface(x, z) - 3.41);
      expect(web.height(x - Math.sign(x) * 2, z)).toBeGreaterThan(web.height(x, z));
      expect(web.height(x, z + 9)).toBeCloseTo(surface(x, z + 9));
      for (const edge of [-half, half]) expect(web.height(edge, z)).toBeCloseTo(rim);
      for (const edge of [wall, far]) expect(web.height(x, edge)).toBeCloseTo(rim);
      web.release(16);
      web.advance(0.4);
      expect(web.height(x, z + 3.76)).toBeGreaterThan(surface(x, z + 3.76) + 0.07);
      web.advance(1);
      expect(web.height(x, z + 3.76)).toBeCloseTo(surface(x, z + 3.76));
    }
  });

  it('repeats a back drop and four alternating steps on the padded wall without steering', () => {
    const { state, jump, step } = createFall();
    jump(3000);
    const heights: number[] = [];
    const contacts: { foot: number; y: number; z: number; back: number }[] = [];
    const impacts: { z: number; back: number; offset: number }[] = [];
    let low = rim,
      peak = 0,
      error = 0;
    for (let i = 0; i < 15 * 120; i++) {
      const before = state.velocity.y;
      const phase = state.phase;
      const steps = state.wallSteps;
      step(1 / 120, idle, calm);
      const { x, y, z } = state.position;
      if (state.phase === 'compression') {
        if (phase !== 'compression') {
          impacts.push({ z, back: state.backDrop, offset: state.bedOffset });
        }
        error = Math.max(error, Math.abs(y - state.bedOffset - state.cloth.height(x, z)));
        low = Math.min(y - state.bedOffset, low);
        peak = Math.max(state.load, peak);
      }
      if (steps !== state.wallSteps) {
        contacts.push({ foot: state.wallFoot, y: state.wallY, z, back: state.backDrop });
      }
      if (before > 0 && state.velocity.y <= 0 && state.bounces) heights.push(y - stance);
    }
    expect(error).toBeLessThan(0.001);
    expect(peak).toBeGreaterThan(4);
    expect(peak).toBeLessThan(9);
    expect(low).toBeLessThan(rim - 3);
    expect(low).toBeGreaterThan(rim - 6);
    expect(heights).toHaveLength(3);
    expect(Math.min(...heights)).toBeGreaterThan(0.5);
    expect(Math.max(...heights)).toBeLessThan(2);
    expect(state.standing).toBe(false);
    expect(impacts).toHaveLength(4);
    for (const { z, back, offset } of impacts) {
      expect(back).toBe(1);
      expect(offset).toBe(backHeight);
      expect(Math.abs(z - target)).toBeLessThan(0.12);
    }
    expect(contacts.map((c) => c.foot)).toEqual([1, -1, 1, -1, 1, -1, 1, -1, 1, -1, 1, -1]);
    for (const { y, z, back } of contacts) {
      expect(back).toBe(0);
      expect(y).toBeGreaterThan(rim + 3);
      expect(y).toBeLessThan(0);
      expect(z).toBeLessThan(wall - 0.4);
    }
    expect(state.time).toBeCloseTo(15);
    expect(state.wallKicks).toBe(3);
    expect(result(state)).toMatchObject({ landed: false, flips: 0, twists: 0, poses: 0 });
  });

  it('spaces wall plants with unsupported strides on the same ballistic ascent', () => {
    const { state, jump, step } = createFall();
    const hz = 240;
    jump(3000);
    step(3, idle, calm);
    const plants: number[] = [];
    const releases: number[] = [];
    let minGravity = Infinity,
      maxGravity = 0,
      drift = 0;
    for (let i = 0; i < hz && !state.wallKicks; i++) {
      const vy = state.velocity.y;
      const foot = state.wallFoot;
      step(1 / hz, idle, calm);
      if (state.wallFoot && !foot) plants.push(state.time);
      if (!state.wallFoot && foot) releases.push(state.time);
      if (!plants.length) continue;
      const deceleration = hz * (vy - state.velocity.y);
      minGravity = Math.min(minGravity, deceleration);
      maxGravity = Math.max(maxGravity, deceleration);
      if (!state.wallFoot) drift = Math.max(drift, Math.abs(state.velocity.z));
    }
    expect(plants).toHaveLength(4);
    expect(releases).toHaveLength(4);
    for (let i = 0; i < 4; i++) {
      expect(releases[i]! - plants[i]!).toBeGreaterThan(0.055);
      if (!i) continue;
      const stride = plants[i]! - plants[i - 1]!;
      expect(stride).toBeGreaterThan(0.15);
      expect(stride).toBeLessThan(0.2);
      expect(plants[i]! - releases[i - 1]!).toBeGreaterThan(0.06);
    }
    expect(minGravity).toBeGreaterThanOrEqual(gravity);
    expect(maxGravity).toBeLessThan(gravity + 0.15);
    expect(drift).toBeLessThan(0.001);
    expect(state.wallKicks).toBe(1);
  });

  it('lets a missed return bounce again and lands only when descending over the platform', () => {
    const { state, jump, step } = createFall();
    jump(3000);
    step(2.73, idle, calm);
    step(2.6, reverse, calm);
    expect(state.phase).toBe('complete');
    expect(state.position.y).toBe(stance);
    expect(state.position.z).toBeGreaterThan(wall);
    expect(result(state)).toMatchObject({
      landed: true,
      bounces: 1,
      wallKicks: 1,
      wallSteps: 4,
      score: 785,
    });
    expect(jump(3000)).toBe(true);
    step(9.4, { ...idle, rollAxis: -1 }, calm);
    expect(state.bounces).toBeGreaterThan(1);
    expect(result(state).landed).toBe(false);
    const before = state.bounces;
    step(10, idle, calm);
    expect(state.bounces).toBeGreaterThan(before);
    expect(result(state).landed).toBe(false);
  });

  it('kicks off the padded wall without passing through it or crediting a deck return', () => {
    const { state, jump, step } = createFall();
    jump(2000);
    step(1, idle, calm);
    const contacts: { y: number; vy: number; foot: number }[] = [];
    for (let i = 0; i < 360 && !state.wallKicks; i++) {
      const before = state.wallSteps;
      step(1 / 120, state.wallSteps ? idle : reverse, calm);
      if (state.wallSteps > before) {
        contacts.push({ y: state.position.y, vy: state.velocity.y, foot: state.wallFoot });
      }
    }
    expect(contacts.map((c) => c.foot)).toEqual([1, -1, 1, -1]);
    expect(Math.max(...contacts.map((c) => c.y))).toBeLessThan(0);
    expect(Math.min(...contacts.map((c) => c.vy))).toBeGreaterThan(0);
    expect(state.position.y).toBeLessThan(stance);
    expect(state.position.z).toBeLessThan(wall);
    step(0.12, idle, calm);
    expect(state.velocity.z).toBeLessThan(-1.6);
    expect(result(state)).toMatchObject({ wallKicks: 1, landed: false });
  });

  it.each([24, 60, 120, 240])(
    'deflects a near miss at the lip without snapping to foot reach at %i Hz',
    (hz) => {
      const { state, jump, step } = createFall();
      jump(2000);
      step(4.6, idle, calm);
      expect(state.phase).toBe('fall');
      state.position.set(-0.31, stance + 0.002, wall - 0.16);
      state.velocity.set(-0.2, -5, 1.4);
      const previous = state.position.clone();
      const priorSteps = state.wallSteps;
      let speed = 0;
      for (let i = 0; i < Math.ceil(hz * 0.36); i++) {
        step(1 / hz, idle, calm);
        speed = Math.max(speed, hz * state.position.distanceTo(previous));
        previous.copy(state.position);
      }
      expect(speed).toBeLessThan(11);
      expect(state.position.z).toBeLessThan(wall - 0.6);
      expect(state.velocity.y).toBeLessThan(-5);
      expect(result(state)).toMatchObject({ landed: false, wallSteps: priorSteps });
    },
  );
  it('ignores held movement keys and only credits a complete rotation after a tap', () => {
    const { state, jump, step, trick } = createFall(() => 0.5);
    jump(2000);
    const spin = { ...idle, sprint: true, rudderAxis: 1 };
    step(0.22, spin, calm);
    expect(state.figure).toBeUndefined();
    expect(state.flip.angle).toBe(0);
    expect(state.twist.angle).toBe(0);
    trick();
    step(0.48, spin, calm);
    expect(state.figure).toBe('cork');
    expect(Math.abs(state.flip.angle)).toBeGreaterThan(2);
    expect(Math.abs(state.twist.angle)).toBeGreaterThan(2);
    expect(result(state)).toMatchObject({ flips: 0, twists: 0 });
    step(1.58, spin, calm);
    expect(state.phase).toBe('compression');
    expect(state.twist.angle).toBe(0);
    expect(state.flip.angle).toBe(0);
    expect(result(state)).toMatchObject({ flips: 1, twists: 1 });
  });

  it('fits seven gestures to available airtime and drops unsafe taps before bed or wall contact', () => {
    const seen = new Set();
    for (let i = 0; i < 7; i++) {
      const { jump, step, state, trick } = createFall(() => (i + 0.5) / 7);
      jump(2000);
      trick();
      step(0.41, idle, calm);
      expect(state.figure).toBeDefined();
      const figure = state.figure;
      seen.add(figure);
      step(1.45, idle, calm);
      expect(state.figure).toBeUndefined();
      expect(result(state).score).toBeGreaterThan(0);
      const score = result(state).score;
      trick();
      step(0.38, idle, calm);
      expect(state.phase).toBe('compression');
      expect(state.figure).toBeUndefined();
      expect(result(state).score).toBe(score);
      step(0.96, idle, calm);
      expect(state.figure).toBeUndefined();
      trick();
      step(0.38, idle, calm);
      expect(state.figure).toBeUndefined();
      expect(state.wallFoot).not.toBe(0);
      step(0.78, idle, calm);
      expect(state.figure).toBeUndefined();
      trick();
      step(0.18, idle, calm);
      expect(state.figure).toBeDefined();
      expect(state.figure).not.toBe(figure);
    }
    expect(seen).toEqual(new Set(['pike', 'star', 'twist', 'front', 'back', 'cork', 'stride']));
  });
  it('finishes each accepted tap without snapping a partial turn at a contact', () => {
    const { state, jump, step, trick } = createFall(() => 0.5);
    jump(2000);
    let maxSpeed = 0;
    let contactTurn = 0;
    const distance = (angle: number) => Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
    for (let i = 0; i < 14 * 60; i++) {
      if (i % 10 === 0) trick();
      const pitch = state.flip.angle;
      const yaw = state.twist.angle;
      step(1 / 60, idle, calm);
      maxSpeed = Math.max(
        maxSpeed,
        60 * distance(state.flip.angle - pitch),
        60 * distance(state.twist.angle - yaw),
      );
      if (state.wallFoot || state.load)
        contactTurn = Math.max(
          contactTurn,
          Math.abs(state.flip.angle),
          Math.abs(state.twist.angle),
        );
    }
    expect(maxSpeed).toBeLessThan(13);
    expect(contactTurn).toBe(0);
    expect(result(state)).toMatchObject({ flips: 2, twists: 2, poses: 2, wallKicks: 3 });
  });

  it.each([0.28, 2.43, 2.96, 3.56, 4.65, 6.18])(
    'reduces the next strokes on request at %ss and reaches the return doors on foot',
    (t) => {
      const { state, stop, jump, step } = createFall();
      jump(2400);
      step(t, idle, calm);
      expect(stop()).toBe(true);
      expect(stop()).toBe(false);
      expect(state.phase).toBe('settling');
      let jumpDistance = 0;
      const previous = state.position.clone();
      for (let i = 0; i < 660; i++) {
        step(1 / 60, idle, calm);
        jumpDistance = Math.max(jumpDistance, previous.distanceTo(state.position));
        previous.copy(state.position);
      }
      expect(jumpDistance).toBeLessThan(0.31);
      expect(state.backDrop).toBe(0);
      expect(state.phase).toBe('net');
      expect(state.velocity.length()).toBeLessThan(0.0001);
      expect(Math.cos(state.direction)).toBeCloseTo(-1);
      step(7, reverse, calm);
      expect(state.atExit).toBe(true);
      expect(state.position.y - stance).toBeCloseTo(
        state.cloth.height(state.position.x, state.position.z),
      );
    },
  );

  it.each([
    [24, -0.37],
    [60, 0.37],
    [144, -0.37],
    [240, 0.37],
  ])('keeps a neutral line through repeated rebounds at %i Hz in wind %f', (hz, drift) => {
    const { state, jump, step } = createFall();
    const wind = new Vector3(drift, 0, drift);
    jump(3600);
    let error = 0;
    let side = 0;
    let posture = 1;
    for (let i = 0; i < hz * 32; i++) {
      const phase = state.phase;
      step(1 / hz, idle, wind);
      if (state.phase === 'compression' && phase !== state.phase) {
        error = Math.max(error, Math.abs(state.position.z - target));
        posture = Math.min(posture, state.backDrop);
      }
      if (state.wallFoot) side = Math.max(side, Math.abs(state.position.x));
    }
    expect(posture).toBe(1);
    expect(error).toBeLessThan(1.05);
    expect(side).toBeLessThan(0.37);
    expect(state.wallKicks).toBe(7);
    expect(state.wallSteps).toBeGreaterThanOrEqual(state.wallKicks * 4);
    expect(result(state).landed).toBe(false);
  });

  it('keeps a diagonal free bounce clear of the lip in a tailwind', () => {
    const { state, jump, step } = createFall();
    jump(3600);
    const wind = new Vector3(-0.37, 0, 0.37);
    const diagonal = { ...idle, rollAxis: 0.46, pitchAxis: -0.46 };
    let gap = Infinity;
    for (let i = 0; i < 12 * 60; i++) {
      step(1 / 60, diagonal, wind);
      if (state.bounces && state.position.y < stance) gap = Math.min(gap, wall - state.position.z);
    }
    expect(gap).toBeGreaterThan(0.3);
    expect(state.bounces).toBeGreaterThan(2);
    expect(result(state).landed).toBe(false);
  });

  it('can leave the practice line on the bed and re-enter it after releasing the controls', () => {
    const { state, jump, step } = createFall();
    jump(3600);
    step(2.23, idle, calm);
    step(0.78, { ...idle, pitchAxis: 1 }, calm);
    step(3.25, idle, calm);
    expect(state.wallSteps).toBe(0);
    expect(state.position.z).toBeLessThan(target - 6);
    expect(state.backDrop).toBe(0);
    step(12, idle, calm);
    expect(state.wallKicks).toBeGreaterThan(0);
    expect(state.standing).toBe(false);
  });

  it('preserves the jump trajectory across low and high frame rates', () => {
    const run = (hz: number) => {
      const { state, jump, step } = createFall();
      jump(3600);
      for (let i = 0; i < hz * 3; i++)
        step(1 / hz, i < hz ? { ...idle, rollAxis: 0.8 } : idle, calm);
      return state;
    };
    const slow = run(24),
      fast = run(144);
    expect(slow.position.x).toBeGreaterThan(0.5);
    expect(slow.position.distanceTo(fast.position)).toBeLessThan(0.1);
    expect(slow.bounces).toBe(fast.bounces);
    expect(slow.drop).toBeCloseTo(fast.drop, 2);
  });

  it.each([
    [1, 0],
    [-1, 0],
    [1, 1],
    [-1, -1],
    [0, 1],
    [0, -1],
  ])(
    'keeps the rider inside the catch nets for directional input %i, %i',
    (rollAxis, pitchAxis) => {
      const { state, jump, step } = createFall();
      jump(4000);
      const last = state.position.clone();
      let closest = Infinity,
        furthest = 0,
        highest = 0;
      for (let i = 0; i < 660; i++) {
        step(1 / 60, { ...idle, rollAxis, pitchAxis }, calm);
        const { x, y, z } = state.position;
        highest = Math.max(highest, y + 0.89);
        closest = Math.min(
          closest,
          half - Math.abs(x),
          z - far,
          Math.abs(x) > channel ? wall - z : Infinity,
        );
        furthest = Math.max(furthest, last.distanceTo(state.position));
        last.copy(state.position);
      }
      expect(closest).toBeGreaterThanOrEqual(padding - 1e-6);
      expect(highest).toBeLessThan(netTop);
      expect(furthest).toBeLessThan(0.32);
      step(12, idle, calm);
      expect(state.phase === 'complete' || state.bounces > 4).toBe(true);
      expect(!!rollAxis && state.standing).toBe(false);
    },
  );

  it('lets a grounded player look above the trampoline handrails', () => {
    const lens = new PerspectiveCamera(68, 16 / 9);
    const root = new Group();
    const director = bungeeCamera();
    const { state } = createFall();
    director.set(2);
    director.orbit(0, -265);
    for (let i = 0; i < 45; i++) director.frame(lens, root, state, root.quaternion, 1 / 60);
    expect(lens.getWorldDirection(new Vector3()).y).toBeGreaterThan(0.3);
  });

  it('keeps the chase camera outside the player when walking alongside the handrail', () => {
    const lens = new PerspectiveCamera(68, 16 / 9);
    const root = new Group();
    const director = bungeeCamera();
    const { state } = createFall();
    director.orbit(-106, -105);
    let previous: Vector3 | undefined;
    for (let i = 0; i <= 100; i++) {
      state.position.set(1.51 + i * 0.01, stance, -2.11);
      director.frame(lens, root, state, root.quaternion, 1 / 60);
      expect(lens.position.distanceTo(state.position)).toBeGreaterThan(4.9);
      expect(lens.position.distanceTo(previous ?? lens.position)).toBeLessThan(0.17);
      previous = lens.position.clone();
    }
  });

  it('pulls back once per jump and allows manual framing for the rest of the run', () => {
    const motion = createFall();
    const lens = new PerspectiveCamera(68, 16 / 9);
    const root = new Group();
    const director = bungeeCamera();
    director.set(2);
    const update = () => director.frame(lens, root, motion.state, root.quaternion, 0);
    update();
    motion.jump(3000);
    for (let i = 0; i < 55; i++) motion.step(1 / 30, idle, calm);
    update();
    const wide = lens.focus;
    director.zoom(1200);
    update();
    expect(lens.focus).toBeCloseTo(wide);
    director.zoom(-820);
    update();
    const near = lens.focus;
    expect(near).toBeLessThan(wide);
    director.set(1);
    update();
    director.set(2);
    update();
    expect(lens.focus).toBeCloseTo(near);
  });

  it.each([2, 3])('frames the jumper above the changing net and remembers camera %i', (view) => {
    const motion = createFall();
    const lens = new PerspectiveCamera(68, 16 / 9);
    const root = new Group(),
      director = bungeeCamera();
    director.set(view);
    motion.jump(3000);
    let edge = 0,
      gap = Infinity;
    const q = new Vector3();
    for (let i = 0; i < 12 * 30; i++) {
      motion.step(1 / 30, { ...idle, rollAxis: 1, pitchAxis: 1 }, calm);
      const { state } = motion;
      director.frame(lens, root, state, root.quaternion, 1 / 30);
      lens.updateMatrixWorld();
      for (const h of [-stance, 0.85]) {
        q.copy(state.position).y += h;
        q.project(lens);
        edge = Math.max(edge, Math.abs(q.y), Math.abs(q.x));
      }
      for (let k = 0; k <= 17; k++) {
        q.copy(lens.position).lerp(state.position, k / 17);
        if (Math.abs(q.x) < half && q.z < wall && q.z > far)
          gap = Math.min(gap, q.y - state.cloth.height(q.x, q.z));
      }
    }
    expect(edge).toBeLessThan(0.9);
    expect(gap).toBeGreaterThan(0.14);
    const frame = () => director.frame(lens, root, motion.state, root.quaternion, 0);
    frame();
    const original = lens.position.clone();
    director.orbit(120, 46);
    director.zoom(-177);
    frame();
    const custom = lens.position.clone();
    expect(custom.distanceTo(original)).toBeGreaterThan(0.5);
    director.set(1);
    frame();
    director.set(view);
    frame();
    expect(lens.position.distanceTo(custom)).toBeLessThan(1e-5);
    director.set(view);
    frame();
    expect(lens.position.distanceTo(original)).toBeLessThan(1e-5);
  });
});

async function setup(random = Math.random, id: ShipContext['id'] = 'sky-gate') {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const scene = await loadTestModel(id);
  const byName = new Map<string, Object3D>();
  scene.traverse((n) => byName.set(n.name, n));
  const ctx: ShipContext = {
    id,
    layout: { 'sky-gate': layout, corona, nadir }[id],
    bag,
    model: {
      scene,
      byName,
      getNode: (name) => byName.get(name),
      gltf: {} as Model['gltf'],
      animations: [],
    },
    lighting: { sunAzimuth: 30, sunElevation: 21 },
    sampleElevation: () => 150,
    reduceFlashes: () => false,
  };
  const jumper = createJumper(ctx);
  const ship = new Group();
  ship.position.set(1240, 4700, 8910);
  ship.rotation.set(0.038, 0.84, 0.061, 'YXZ');
  const action = createBungee(ctx, ship, random);
  const lens = new PerspectiveCamera(68, 16 / 9);
  const velocity = new Vector3(-65, 0, -69);
  const advance = (dt = 1 / 60) => action.step(dt, velocity, calm, lens);
  const local = (object: Object3D) =>
    action.world.worldToLocal(object.getWorldPosition(new Vector3()));
  expect(action.trigger(true)).toBe(true);
  expect(advance()).toBe(true);
  const actor = action.world.getObjectByName('Skybound · jumper')!;
  return { actor, byName, jumper, ship, action, lens, advance, local };
}

it.each(['sky-gate', 'corona', 'nadir'] as const)(
  'connects the upper deck lift on %s, separate from the net return and the run-up',
  async (id) => {
    const { actor, action, advance, lens, local } = await setup(Math.random, id);
    const visit = (input: MotionControls, frames: number) => {
      action.pilot!.control(input);
      for (let i = 0; i < frames; i++) advance(1 / 60);
    };
    expect(action.world.getObjectByName('Cabin lift call station')).toBeDefined();
    expect(action.atReturnDoor).toBe(false);
    expect(local(actor).z).toBeCloseTo(launchZ);
    visit({ ...reverse, sprint: true }, 264);
    expect(local(actor).z).toBeCloseTo(liftDoor - 1.04);
    expect(action.atReturnDoor).toBe(true);
    expect(local(lens).z).toBeLessThan(liftDoor - 0.5);
    action.selectView!(3);
    advance(0);
    lens.updateMatrixWorld();
    const subject = action.pilot!.position.clone().project(lens);
    expect(Math.max(Math.abs(subject.x), Math.abs(subject.y))).toBeLessThan(0.8);
    action.selectView!(2);
    visit({ ...idle, rollAxis: 1 }, 102);
    expect(action.atReturnDoor).toBe(false);
    action.releaseView();
    expect(action.atReturnDoor).toBe(false);
    expect(action.trigger(true, 'lift')).toBe(true);
    advance(0);
    expect(local(actor).z).toBeCloseTo(liftDoor - 2.92);
    expect(action.atReturnDoor).toBe(false);
    expect(action.trigger(true)).toBe(true);
    expect(action.atReturnDoor).toBe(false);
    visit(idle, 198);
    expect(action.status().phase).toBe('fall');
    expect(action.atReturnDoor).toBe(false);
    action.trigger(false);
    expect(action.status().phase).toBe('complete');
    expect(action.atReturnDoor).toBe(false);
    visit({ ...reverse, sprint: true }, 262);
    expect(action.atReturnDoor).toBe(true);
    action.reset();
    action.trigger(false);
    advance(0);
    expect(local(actor).z).toBeCloseTo(launchZ);
  },
);

it('keeps the cloned suit and both cameras attached during rebound and origin shifts', async () => {
  const { actor, byName, jumper, ship, action, lens, advance, local } = await setup();
  const initial = local(lens);
  expect(action.status()).toMatchObject({
    phase: 'deck',
    activeView: 2,
    perspective: 'third',
    following: true,
  });
  expect(action.status().views?.map((v) => v.id)).toEqual([1, 2, 3]);
  expect(action.selectView?.(9)).toBe(false);
  function cloth(model: Object3D) {
    const suit = model.getObjectByName('Suit');
    if (!(suit instanceof Mesh) || !(suit.material instanceof MeshStandardNodeMaterial))
      throw new Error('Missing suit');
    return suit.material;
  }
  const original = cloth(jumper.root),
    replica = cloth(actor);
  expect(replica).not.toBe(original);
  expect(replica.colorNode).not.toBe(original.colorNode);
  expect(replica.aoNode).toBe(original.aoNode);
  expect(replica.setupLightingModel).toBe(original.setupLightingModel);
  expect(replica.normalScale.equals(original.normalScale)).toBe(true);
  expect(jumper.root.getObjectByName('PalmR')).toBe(byName.get('PalmR'));
  expect(actor.getObjectByName('PalmR')).not.toBe(byName.get('PalmR'));
  expect(action.trigger(false)).toBe(true);
  advance(2.53);
  const before = action.pilot!.position.clone();
  const relative = action.world.worldToLocal(before.clone());
  expect(relative.y).toBeLessThan(rim - 2.7);
  for (const view of [1, 3, 2]) {
    expect(action.selectView?.(view)).toBe(true);
    expect(advance(0)).toBe(true);
    expect(advance(0)).toBe(false);
    expect(action.pilot!.position.distanceTo(before)).toBeLessThan(1e-5);
    expect(action.status().activeView).toBe(view);
    expect(lens.quaternion.length()).toBeCloseTo(1);
  }
  const shift = new Vector3(-2338, 0, 1329);
  ship.position.add(shift);
  action.rebase((x, z) => ({ x: x + shift.x, z: z + shift.z }));
  advance(0);
  expect(
    action.world.worldToLocal(action.pilot!.position.clone()).distanceTo(relative),
  ).toBeLessThan(1e-5);
  expect(action.pilot!.button!('absorb', true)).toBe(true);
  expect(action.pilot!.button!('absorb', false)).toBe(true);
  advance(11);
  expect(action.status()).toMatchObject({ phase: 'net', busy: false, following: true });
  expect(action.trigger(false)).toBe(true);
  advance(0);
  expect(local(lens).distanceTo(initial)).toBeLessThan(1e-5);
  expect(action.status().phase).toBe('deck');
  action.releaseView();
  expect(action.pilot).toBeUndefined();
  expect(action.world.visible).toBe(false);
  expect(advance()).toBe(true);
});

it('keeps the tread flush with the landing plane and sleeves over the exposed ferrules', async () => {
  const { action } = await setup();
  const world = action.world;
  world.updateMatrixWorld(true);
  const part = (name: string) => {
    const mesh = world.getObjectByName('Skybound · ' + name);
    if (!(mesh instanceof Mesh) || !(mesh.material instanceof MeshStandardNodeMaterial))
      throw new Error('Missing surface ' + name);
    expect(mesh.material.normalNode).toBeTruthy();
    expect(mesh.material.roughnessNode).toBeTruthy();
    expect(mesh.receiveShadow).toBe(true);
    return { mesh, material: mesh.material };
  };
  const backing = part('frame').mesh;
  const tread = part('launch lane').mesh,
    { mesh: pad, material: foam } = part('padding'),
    { mesh: steel, material: metal } = part('steel');
  expect(foam.metalness).toBeLessThan(0.05);
  expect(foam.roughness).toBeGreaterThan(metal.roughness);
  const above = netTop + 1;
  const down = new Vector3(0, -1, 0).transformDirection(world.matrixWorld);
  const cast = (x: number, z: number) =>
    new Raycaster(world.localToWorld(new Vector3(x, above, z)), down);
  for (const x of [-2.62, -1.6, -0.47, 0.47, 1.6, 2.62]) {
    for (const inset of [0.256, 0.38, 0.506]) {
      const ray = cast(x, wall + inset);
      const sole = ray.intersectObject(tread)[0]!;
      const support = ray.intersectObject(backing)[0]!;
      expect(support.distance - sole.distance).toBeGreaterThan(0.05);
    }
  }
  for (const s of [-1, 1]) {
    for (const x of [s * 0.194, s * 1.634]) {
      const hit = cast(x, launchZ).intersectObject(tread)[0]!;
      expect(hit.distance).toBeCloseTo(above, 4);
    }
    const cap = cast(s * deckHalf + 0.085, wall).intersectObjects([pad, steel]);
    expect(cap[0]?.object).toBe(pad);
    expect(cap.some((hit) => hit.object === steel)).toBe(true);
    expect(above - cap[0]!.distance).toBeGreaterThan(netTop);
    const cover = cast(s * (half + 0.28), center + 1.41).intersectObjects([pad, steel]);
    expect(cover[0]?.object).toBe(pad);
    expect(above - cover[0]!.distance).toBeGreaterThan(rim);
  }
});

it('joins all four catch-net runs to the bed and leaves the launch channel open', async () => {
  const { action } = await setup();
  const perimeter = action.world.getObjectByName('Skybound · perimeter')!;
  action.world.updateMatrixWorld(true);
  function distance(x: number, y: number, z: number, dx: number, dz: number) {
    const origin = action.world.localToWorld(new Vector3(x, y, z));
    const normal = new Vector3(dx, 0, dz).transformDirection(action.world.matrixWorld);
    return new Raycaster(origin, normal).intersectObject(perimeter)[0]?.distance;
  }
  for (const y of [rim + 0.05, rim + 4, netTop - 0.21]) {
    for (const s of [-1, 1]) {
      expect(distance(0, y, center, s, 0)).toBeCloseTo(half, 1);
      expect(distance(s * 6, y, center, 0, 1)).toBeCloseTo(wall - center, 1);
      expect(distance(s * 6, y, center, 0, -1)).toBeCloseTo(center - far, 1);
      expect(distance(s * channel, y, center, 0, 1)).toBeUndefined();
    }
  }
});

it('keeps clouds behind the bed and perimeter fibres while leaving the holes open', async () => {
  const { action } = await setup();
  for (const name of ['Skybound · elastic bed', 'Skybound · perimeter']) {
    const net = action.world.getObjectByName(name);
    if (!(net instanceof Mesh) || !(net.material instanceof MeshStandardNodeMaterial))
      throw new Error(`Missing net: ${name}`);
    expect(net.material).toMatchObject({
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
      blending: CustomBlending,
      blendSrc: SrcAlphaFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneMinusSrcAlphaFactor,
    });
    expect(net.material.opacityNode ?? net.material.map).toBeTruthy();
  }
});

it('deforms the rendered membrane under a lateral impact and restores the unloaded surface', async () => {
  const { actor, action, advance, local } = await setup();
  const net = action.world.getObjectByName('Skybound · elastic bed')!;
  const below = (x: number, z: number) => {
    const direction = new Vector3(0, -1, 0).transformDirection(action.world.matrixWorld);
    const eye = action.world.localToWorld(new Vector3(x, 0, z));
    return -new Raycaster(eye, direction).intersectObject(net)[0]!.distance;
  };
  action.pilot!.control({ ...idle, rollAxis: 1 });
  advance(0.72);
  action.trigger(false);
  action.pilot!.control({ ...idle, rollAxis: 0.73 });
  advance(1.21);
  action.pilot!.control(idle);
  advance(1.31);
  action.world.updateMatrixWorld(true);
  const p = local(actor);
  expect(p.x).toBeGreaterThan(5);
  expect(below(p.x, p.z)).toBeCloseTo(p.y - stance, 1);
  expect(below(-p.x, p.z)).toBeCloseTo(surface(-p.x, p.z), 2);
  for (const side of ['L', 'R']) {
    const foot = local(actor.getObjectByName('Foot' + side)!);
    expect(Math.abs(below(foot.x, foot.z) - foot.y)).toBeLessThan(0.038);
  }
  advance(2.08);
  expect(below(p.x, p.z)).toBeCloseTo(surface(p.x, p.z), 2);
});

it('ends on F without awarding a landing bonus and starts again on the same deck', async () => {
  const { actor, action, advance, local } = await setup();
  expect(action.trigger(false)).toBe(true);
  advance(2.55);
  expect(action.status().phase).toBe('compression');
  advance(0.56);
  expect(action.status().phase).toBe('rebound');
  expect(action.trigger(false)).toBe(true);
  advance(0);
  expect(action.status()).toMatchObject({
    phase: 'complete',
    busy: false,
    trampoline: { landed: false, bounces: 1, score: 25 },
  });
  for (const side of ['L', 'R']) {
    const foot = local(actor.getObjectByName('Foot' + side)!);
    expect(foot.z).toBeGreaterThan(wall);
    expect(Math.abs(foot.y)).toBeLessThan(0.024);
  }
  const landing = local(actor);
  expect(action.trigger(false)).toBe(true);
  expect(action.status().trampoline?.score).toBe(0);
  advance(0.016);
  expect(local(actor).distanceTo(landing)).toBeLessThan(0.143);
  advance(0.32);
  expect(action.status().phase).toBe('fall');
});

it('keeps both boot lanes on the physical pad across welds and printed marks', async () => {
  const { action } = await setup();
  const world = action.world;
  world.updateMatrixWorld(true);
  indexStaticRaycasts(world);
  const wallMesh = world.getObjectByName('Skybound · rebound pad');
  expect(wallMesh).toBeInstanceOf(Mesh);
  const direction = new Vector3(0, 0, 1).transformDirection(world.matrixWorld);
  const hits = new Raycaster(new Vector3(), direction, 0, 0.85);
  for (const x of [-2.4, -1.24, -0.16, 0, 0.16, 1.24, 2.4]) {
    for (const y of [-0.47, -0.79, -1.475, -2.29, -4.07, -5.16, -6.19, -8.27]) {
      hits.ray.origin.copy(world.localToWorld(new Vector3(x, y, padFace - 0.75)));
      const first = hits.intersectObject(world)[0]!;
      expect(first.object === wallMesh).toBe(true);
      expect(first.distance).toBeCloseTo(0.75, 5);
    }
  }
});

it('plants a boot against the panel, then kicks away on letting go', async () => {
  const { actor, action, advance, local } = await setup();
  action.trigger(false);
  advance(1);
  action.pilot!.control(reverse);
  advance(1);
  for (let i = 0; i < 240 && !action.status().trampoline!.wallSteps; i++) advance(1 / 120);
  expect(action.status().trampoline!.wallSteps).toBe(1);
  const planted = Math.max(
    ...['FootL', 'FootR'].map((name) => local(actor.getObjectByName(name)!).z),
  );
  expect(Math.abs(planted - padFace)).toBeLessThan(0.055);
  expect(local(actor).z).toBeLessThan(wall - 0.5);
  action.pilot!.control(idle);
  for (let i = 0; i < 90 && !action.status().trampoline!.wallKicks; i++) advance(1 / 120);
  advance(0.28);
  expect(action.status().trampoline!.wallKicks).toBe(1);
  expect(local(actor).z).toBeLessThan(wall - 0.84);
});

it('holds the helmet facing into the platform on return and walks in its view direction', async () => {
  const { actor, action, lens, advance, local } = await setup();
  action.selectView!(1);
  action.trigger(false);
  advance(2.73);
  action.pilot!.control(reverse);
  const before = new Vector3();
  for (let i = 0; i < 170 && action.status().phase !== 'complete'; i++) {
    lens.getWorldDirection(before);
    advance();
  }
  expect(action.status().trampoline?.landed).toBe(true);
  action.pilot!.control(idle);
  for (let i = 0; i < 36; i++) advance();
  const forward = lens.getWorldDirection(new Vector3());
  expect(new Vector3(before.x, 0, before.z).angleTo(forward.setY(0))).toBeLessThan(0.02);
  const start = local(actor);
  action.pilot!.control({ ...idle, pitchAxis: 1 });
  advance(0.55);
  expect(local(actor).z - start.z).toBeGreaterThan(0.5);
});

it('switches perspective, queues just one trick per press and accepts an immediate new round', async () => {
  const { action, advance } = await setup();
  const key = action.pilot!.button!;
  expect(key('perspective', true)).toBe(true);
  expect(action.status().perspective).toBe('first');
  expect(key('perspective', false)).toBe(true);
  expect(key('perspective', true)).toBe(true);
  action.trigger(false);
  advance(4.32);
  key('technique', true);
  advance(0.12);
  expect(action.status().trampoline!.figure).toBeDefined();
  key('technique', true);
  advance(1.38);
  expect(action.status().trampoline!.figure).toBeUndefined();
  key('technique', false);
  expect(action.status().trampoline!.score).toBeGreaterThan(25);
  action.trigger(false);
  expect(action.status().phase).toBe('complete');
  expect(action.status().trampoline!.landed).toBe(false);
  expect(action.trigger(false)).toBe(true);
  key('technique', true);
  key('technique', false);
  advance(0.22);
  expect(action.status().trampoline!.figure).toBeDefined();
});

it.each([-1, 1])(
  'shows both inversions, the shin grab and the opening on a full-in towards %i',
  async (side) => {
    const { actor, action, lens, advance } = await setup(() => (side < 0 ? 0.25 : 0.75));
    const pilot = action.pilot!;
    action.trigger(false);
    action.orbit(68, 0);
    const joints = ['L', 'R'].flatMap((s) =>
      ['Arm', 'Elbow', 'Wrist', 'Hip', 'Knee', 'Ankle'].map((name) =>
        actor.getObjectByName(name + s)!,
      ),
    );
    const before = joints.map((joint) => joint.quaternion.clone());
    const point = (name: string) => actor.getObjectByName(name)!.getWorldPosition(new Vector3());
    let inverted = false,
      inversions = 0,
      frames = 0,
      edge = 0,
      speed = 0;
    let armSpan = Infinity,
      outward = 0,
      first = 0,
      last = 0,
      grip = Infinity;
    for (let i = 0; i < 1200; i++) {
      const { phrase, index, clock, last: verdict } = action.status().rhythm!;
      if (verdict?.trick === 'fullIn') break;
      const note = phrase?.notes[index];
      if (phrase?.trick === 'fullIn' && note?.kind === 'release' && clock >= note.at) {
        armSpan = point('PalmR').distanceTo(point('PalmL'));
      }
      if (note && clock >= note.at) {
        const command = buttonOf(note) === 'left' ? 'trickLeft' : 'technique';
        const partial = action.status().rhythm!.partial;
        if (!partial || clock - partial.at >= 0.1) {
          pilot.button!(command, note.kind !== 'release');
          if (note.kind !== 'hold') pilot.button!(command, false);
        }
      }
      pilot.control(idle);
      advance(clock > 24 ? 1 / 120 : 1 / 30);
      if (action.status().trampoline?.figure !== 'fullIn') continue;
      if (frames < 30)
        outward = Math.max(outward, point('PalmR').distanceTo(point('PalmL')) - armSpan);
      const up = new Vector3(0, 1, 0).applyQuaternion(actor.quaternion);
      if (!inverted && up.y < -0.9) {
        inverted = true;
        inversions++;
      } else if (inverted && up.y > 0.9) inverted = false;
      const thigh = point('KneeR').sub(point('HipR'));
      const shin = point('AnkleR').sub(point('KneeR'));
      const flex = thigh.angleTo(shin);
      if (inversions === 1 && !inverted) {
        first = Math.max(first, flex);
        const shinGrip = point('KneeR').addScaledVector(shin, 0.34);
        grip = Math.min(grip, point('PalmR').distanceTo(shinGrip));
      }
      if (inversions === 2 && !inverted)
        last = Math.max(last, point('HipR').distanceTo(point('AnkleR')));
      lens.updateMatrixWorld();
      for (const name of ['Helmet', 'FootR', 'FootL', 'PalmL', 'PalmR']) {
        const projected = point(name).project(lens);
        edge = Math.max(edge, Math.abs(projected.x), Math.abs(projected.y));
      }
      joints.forEach((joint, j) => {
        if (frames) speed = Math.max(speed, 120 * before[j]!.angleTo(joint.quaternion));
        before[j]!.copy(joint.quaternion);
      });
      frames++;
    }
    expect(action.status().rhythm?.last).toMatchObject({ trick: 'fullIn', grade: 'perfect' });
    expect(inversions).toBe(2);
    expect(armSpan).toBeLessThan(1.1);
    expect(outward).toBeLessThan(0.04);
    expect(first).toBeGreaterThan(2);
    expect(grip).toBeLessThan(0.17);
    expect(last).toBeGreaterThan(0.8);
    expect(speed).toBeLessThan(19);
    expect(edge).toBeLessThan(0.88);
  },
);
