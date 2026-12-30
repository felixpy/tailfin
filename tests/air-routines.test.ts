import { DisposableBag } from '@engine/core/disposable';
import {
  Group,
  Mesh,
  PerspectiveCamera,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from 'three/webgpu';
import { describe, expect, it, onTestFinished } from 'vitest';
import type { MotionControls, Model } from '@/plugins/sdk';
import { buttonOf, type Beat } from '@/plugins/sdk/rhythm';
import { createDescent } from '@/plugins/builtin/skypark/descent';
import { createJump } from '@/plugins/builtin/skypark/jump';
import { layout } from '@/plugins/builtin/skypark/sky-gate-layout';
import { loadTestModel } from './glb';

const idle: MotionControls = {
  rollAxis: 0,
  pitchAxis: 0,
  rudderAxis: 0,
  throttleAxis: 0,
  level: false,
};
const calm = { x: 0, z: 0 };
const launch = { x: 0, y: 12000.96, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0 };

function flight(wingsuit: boolean) {
  let terrain = 0;
  const air = createDescent({ ...launch, wingsuit }, () => terrain);
  const step = (dt: number, controls = idle) => air.step(dt, controls, calm);
  const advanceTo = (t: number) => step(t - air.state.time);
  function next() {
    for (let n = 0; n < 180 && !air.rhythm?.phrase; n++) step(1 / 30);
    if (!air.rhythm?.phrase) throw new Error('No upcoming air routine');
    return air.rhythm.phrase;
  }
  function play(note: Beat) {
    const side = buttonOf(note);
    if (side === 'both') throw new Error('A roll never needs simultaneous contacts');
    advanceTo(note.at);
    if (note.kind === 'double') {
      air.technique(true, side);
      air.technique(false, side);
      step(0.125);
    }
    air.technique(note.kind !== 'release', side);
    if (!note.kind || note.kind === 'double') air.technique(false, side);
  }
  function complete(count: number) {
    for (let i = 0; i < count; i++) {
      for (const note of next().notes) play(note);
      step(3);
    }
  }
  function setHeight(meters: number) {
    terrain = air.state.y - 0.96 - meters;
    step(1 / 120);
  }
  return { air, step, next, play, complete, setHeight };
}

describe('Freefall routines', () => {
  it.each([true, false])(
    'keeps the basic roll outside the beat and respects pauses, wing=%s',
    (wing) => {
      const { air, step } = flight(wing);
      expect(air.roll()).toBe(false);
      step(1.5, { ...idle, rollAxis: -1 });
      air.technique(true);
      step(0.4);
      expect(air.state.rollRad).toBeLessThan(0);
      const before = air.rhythm;
      step(0);
      expect(air.rhythm).toEqual(before);
      step(2.2);
      air.technique(true);
      expect(air.aerial).toMatchObject({ rolls: 1, rolling: false });
      expect(air.rhythm?.last).toBeUndefined();
    },
  );

  it.each([24, 60, 144])(
    'completes the signed turns before awarding each routine at %i fps',
    (fps) => {
      for (const wing of [true, false]) {
        const { air, next, play, step } = flight(wing);
        const tricks = wing
          ? ['barrel', 'barrel', 'barrel', 'reverseRoll', 'switchRoll', 'switchRoll']
          : ['barrel', 'barrel', 'reverseRoll', 'doubleRoll', 'doubleRoll', 'switchRoll'];
        let total = 0;
        for (const [i, trick] of tricks.entries()) {
          const { notes, level } = next();
          expect(level).toBe(1 + Math.floor(i / 2));
          for (const note of notes) play(note);
          expect(air.aerial).toMatchObject({ rolling: true, rolls: total });
          expect(air.rhythm?.last?.id ?? 0).toBe(i);
          let previous = 0,
            net = 0,
            travel = 0;
          for (let frame = 0; frame < 3 * fps && air.aerial.rolling; frame++) {
            step(1 / fps);
            const angle = air.state.rollRad!;
            const delta = Math.atan2(Math.sin(angle - previous), Math.cos(angle - previous));
            travel += Math.abs(delta);
            net += delta;
            previous = angle;
          }
          const count = trick === 'doubleRoll' || trick === 'switchRoll' ? 2 : 1;
          total += count;
          expect(travel / (2 * Math.PI)).toBeCloseTo(count, 2);
          const direction = i === 0 || trick === 'reverseRoll' ? 1 : -1;
          expect(net / (2 * Math.PI)).toBeCloseTo(trick === 'switchRoll' ? 0 : direction * count);
          expect(air.rhythm?.last).toMatchObject({ trick, grade: 'perfect', streak: i + 1 });
          expect(air.aerial.rolls).toBe(total);
        }
      }
    },
  );

  it('loads the selected wing, recovers pitch and unloads the bank before rolling out', () => {
    const { air, complete, next, play, step } = flight(true);
    complete(2);
    const { notes } = next();
    expect(notes.map((n) => n.kind ?? n.key)).toEqual(['X', 'A', 'W', 'hold', 'release']);
    const yaw = air.state.yaw;
    play(notes[0]!);
    play(notes[1]!);
    step(Math.min(0.55, notes[2]!.at - notes[1]!.at - 0.005));
    expect(air.state.bank).toBeLessThan(-0.65);
    expect(air.state.yaw).toBeGreaterThan(yaw + 0.09);
    expect(air.state.rollDrive).toBeLessThan(-0.6);
    play(notes[2]!);
    step(0.45);
    expect(air.state.brake).toBeGreaterThan(0.5);
    expect(Math.abs(air.state.bank)).toBeLessThan(0.3);
    play(notes[3]!);
    play(notes[4]!);
    step(0.6);
    expect(air.state.rollRad).toBeLessThan(-1.8);
  });

  it.each(['early', 'wrong', 'dropped', 'late'])(
    'lets the player recover from a %s beat without a free advanced roll',
    (reason) => {
      const { air, complete, next, play, step } = flight(false);
      complete(2);
      const { notes, window } = next();
      expect(air.roll()).toBe(false);
      play(reason === 'early' ? { ...notes[0]!, at: notes[0]!.at - 0.3 } : notes[0]!);
      if (reason === 'wrong') play({ key: 'A', at: notes[1]!.at });
      if (reason === 'dropped') {
        play(notes[1]!);
        play(notes[2]!);
        const held = buttonOf(notes[2]!);
        if (held === 'both') throw new Error('Expected a single hold');
        air.technique(false, held);
      }
      if (reason === 'late') step(notes[1]!.at + window + 0.01 - air.state.time);
      air.technique(false);
      expect(air.rhythm?.last).toMatchObject({ reason, grade: 'miss', points: 0, streak: 0 });
      expect(air.aerial).toMatchObject({ rolling: false, rolls: 2 });
      expect(next().level).toBe(1);
      complete(1);
      expect(air.rhythm?.last).toMatchObject({ grade: 'perfect', streak: 1 });
    },
  );

  it('keeps the opening corridor clear when there is no time for the next prompt or roll', () => {
    const { air, step, setHeight } = flight(false);
    step(2);
    setHeight(1600);
    step(0.5);
    expect(air.rhythm?.phrase).toBeUndefined();
    setHeight(1550);
    expect(air.roll()).toBe(false);
    expect(air.aerial.canRoll).toBe(false);
    expect(air.state.phase).toBe('flight');
  });

  it.each(['manual', 'terrain', 'auto'])(
    'cancels the entire double during the second revolution on %s',
    (mode) => {
      const { air, complete, next, play, step, setHeight } = flight(false);
      complete(3);
      const routine = next();
      expect(routine.trick).toBe('doubleRoll');
      for (const note of routine.notes) play(note);
      step(1.2);
      expect(Math.abs(air.state.rollRad!)).toBeGreaterThan(Math.PI * 2);
      expect(air.rhythm?.last?.id).toBe(3);
      if (mode === 'manual') air.deploy();
      else setHeight(mode === 'terrain' ? 1370 : 990);
      expect(air.state.phase).toBe(mode === 'terrain' ? 'flight' : 'opening');
      expect(air.rhythm).toBeUndefined();
      step(0.34);
      expect(air.state.rollRad).toBeCloseTo(0);
      expect(air.aerial).toMatchObject({ rolls: 3, rolling: false, canRoll: false });
    },
  );
});

async function jumper() {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const scene = await loadTestModel('sky-gate');
  const byName = new Map<string, Object3D>();
  scene.traverse((node) => byName.set(node.name, node));
  const ship = new Group();
  ship.position.set(-1125, 9000, -810);
  const jump = createJump(
    {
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
    },
    ship,
  );
  return { ...jump, ship, byName };
}

it('inherits a midair release without a deck kick, narrows the rig in a roll, and keeps F available', async () => {
  const { action, resumeFall, ship, byName } = await jumper();
  const position = new Vector3(-1234, 8800, -765);
  const velocity = new Vector3(18, -8, -242);
  resumeFall(position, velocity);
  expect(action.status().returnExperience).toBe('swing');
  const pilot = action.pilot!;
  expect(pilot.position).toEqual(position);
  expect(pilot.velocity).toEqual(velocity);
  expect(action.status()).toMatchObject({
    phase: 'flight',
    wingsuit: false,
    elapsedSeconds: 0,
    canDeploy: true,
  });
  const camera = new PerspectiveCamera();
  const step = (dt: number) => action.step(dt, velocity, calm, camera);
  step(0);
  expect(ship.children.every((child) => !child.visible)).toBe(true);
  step(2.5);
  expect(action.status().fellFromBar).toBeFalsy();
  expect(action.status().returnExperience).toBe('swing');
  const cue = action.status().rhythm!.phrase!.notes[0]!;
  step(cue.at - action.status().elapsedSeconds);
  const wrist = (side: string) => byName.get('Wrist' + side)!.getWorldPosition(new Vector3());
  const span = () => wrist('L').distanceTo(wrist('R'));
  const spread = span();
  expect(pilot.button!('technique', true)).toBe(true);
  step(0.58);
  expect(span()).toBeLessThan(spread - 0.24);
  expect(action.trigger(false)).toBe(true);
  step(0.34);
  expect(action.status()).toMatchObject({ phase: 'opening', aerial: { rolls: 0, rolling: false } });
  expect(action.status().rhythm).toBeUndefined();
  expect(action.status().returnExperience).toBe('swing');
  action.releaseView();
  action.trigger(false);
  expect(action.status().returnExperience).toBeUndefined();
  expect(action.status().phase).toBe('deck');
});

it('keeps loaded sleeves on their own flank while the wingsuit rolls and recovers', async () => {
  const { action } = await jumper();
  const camera = new PerspectiveCamera();
  const carrier = new Vector3();
  const step = (dt: number) => action.step(dt, carrier, calm, camera);
  action.trigger(false);
  action.trigger(false);
  step(4);
  const cue = action.status().rhythm!.phrase!.notes[0]!;
  step(cue.at - action.status().elapsedSeconds);
  action.pilot!.button!('technique', true);
  const sleeves = ['Left arm wing', 'Right arm wing'].map((name) => {
    const sleeve = action.world.getObjectByName(name);
    if (!(sleeve instanceof Mesh)) throw new Error('Missing arm wing');
    return (sleeve.geometry as BufferGeometry).getAttribute('position');
  });
  let clearance = Infinity;
  for (let frame = 0; frame < 48; frame++) {
    step(1 / 30);
    for (const [i, sleeve] of sleeves.entries()) {
      for (let j = 0; j < sleeve.count; j++)
        clearance = Math.min(clearance, (i * 2 - 1) * sleeve.getX(j));
    }
  }
  expect(clearance).toBeGreaterThan(0.075);
  expect(action.status().aerial?.rolls).toBe(1);
});
