import { readFile } from 'node:fs/promises';
import { DisposableBag } from '@engine/core/disposable';
import { loadCompressedGLB, type LoadedGLB } from '@engine/three/asset-loader';
import { disposeObject3D } from '@engine/three/dispose';
import { Group, Mesh, Vector3, type Object3D } from 'three/webgpu';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { createDive, springboard, stance } from '@/plugins/sdk/pool/dive';
import { createDiver } from '@/plugins/sdk/pool/diver';
import { characters, platformGoggles } from '@/gameplay/characters';
import { buttonOf, type TrickButton } from '@/gameplay/challenges/rhythm';
import { ParkRun } from '@/gameplay/challenges/run';
import { surfacePoint } from '@/plugins/sdk/pool/dive-contact';
import { parseGlb } from '../scripts/parse-glb.mjs';

vi.mock('@engine/three/asset-loader', () => ({
  loadCompressedGLB: vi.fn<typeof loadCompressedGLB>(),
}));

const idle = { pitchAxis: 0, rollAxis: 0 };
const forward = { pitchAxis: 1, rollAxis: 0 };
const isMesh = (node: Object3D): node is Mesh => node instanceof Mesh;
function model(scene: Group): LoadedGLB {
  const byName = new Map<string, Object3D>();
  scene.traverse((node) => byName.set(node.name, node));
  return {
    scene,
    byName,
    getNode: (name) => byName.get(name),
    animations: [],
    gltf: {} as LoadedGLB['gltf'],
  };
}

describe('Ten metre platform', () => {
  it.each([24, 60, 144])('slows only the Moonwake flight and its inputs at %i fps', (fps) => {
    const normal = createDive();
    const slow = createDive(0.5);
    for (const dive of [normal, slow]) {
      dive.start(0, 4.14, 0.64);
      dive.step(0.64, idle);
      expect(dive.pose.time).toBeCloseTo(0);
    }
    for (let frame = 0; frame < fps; frame++) {
      const input = frame < Math.round(0.52 * fps) ? forward : idle;
      normal.step(0.5 / fps, input);
      slow.step(1 / fps, input);
      expect(slow.position.distanceTo(normal.position)).toBeLessThan(1e-8);
      expect(slow.pose.pitch).toBeCloseTo(normal.pose.pitch, 8);
      expect(slow.rhythm.clock).toBeCloseTo(normal.rhythm.clock, 8);
    }
    normal.step(1.5, idle);
    expect(slow.step(2.3, idle)).toBe(false);
    expect(slow.step(0.2, idle)).toBe(true);
    expect(slow.pose.time).toBeCloseTo(3.5 - normal.flightTime * 2, 6);
    expect(slow.score).toBe(normal.score);
    expect(slow.entryPart).toBe('hands');
    expect(slow.pose.phase).toBe('water');
    slow.step(3.2, idle);
    expect(slow.pose.phase).toBe('finish');
  });

  it.each([24, 60, 144])(
    'supports repeated launches, scoring and one entry per jump at %i fps',
    (fps) => {
      const dive = createDive();
      for (let attempt = 0; attempt < 4; attempt++) {
        expect(dive.start()).toBe(true);
        expect(dive.start()).toBe(false);
        let hits = 0;
        for (let frame = 0; frame < 5 * fps; frame++) {
          const pitchAxis = frame < Math.round(0.26 * fps) ? 1 : 0;
          if (dive.step(1 / fps, { pitchAxis, rollAxis: 0 })) hits++;
        }
        expect(hits).toBe(1);
        expect(dive.entryPart).toBe('hands');
        expect(dive.flightTime).toBeCloseTo(1.676, 2);
        expect(dive.impactSpeed).toBeCloseTo(14.28, 1);
        expect(dive.score).toBeGreaterThanOrEqual(97);
        expect(dive.error).toBeLessThanOrEqual(2);
        expect(dive.pose.phase).toBe('finish');
        expect(dive.start()).toBe(true);
        expect(dive.pose.phase).toBe('ready');
        expect(dive.score).toBe(0);
        expect(dive.entryPart).toBeUndefined();
        expect(dive.best).toBeGreaterThanOrEqual(97);
      }
    },
  );

  it('rolls in both directions and rewards a counter-correction', () => {
    function bank(rollAxis: number, counter: boolean) {
      const dive = createDive();
      dive.start();
      dive.step(0.26, { ...forward, rollAxis });
      dive.step(0.26, { pitchAxis: 0, rollAxis: counter ? -rollAxis : 0 });
      expect(dive.step(2, idle)).toBe(true);
      return dive;
    }
    const left = bank(-1, false),
      right = bank(1, false);
    expect(left.score).toEqual(right.score);
    expect(left.contact.x).toBeCloseTo(-right.contact.x, 5);
    expect(right.contact.x).toBeGreaterThan(0.3);
    expect(right.error).toBeGreaterThan(15);
    const level = bank(1, true);
    expect(level.error).toBeLessThan(2);
    expect(level.score).toBeGreaterThan(95);
  });

  it('preserves velocity through contact, and pauses or skips across a whole round', () => {
    const dive = createDive();
    dive.start();
    expect(dive.step(0, idle)).toBe(false);
    expect(dive.step(12, idle)).toBe(true);
    expect(dive.pose.phase).toBe('finish');
    expect(dive.score).toBe(72);
    expect(dive.step(0.2, idle)).toBe(false);
    const again = createDive();
    again.start();
    const dt = 0.0001;
    again.step(dive.flightTime - dt, idle);
    const start = again.position.clone();
    const speed = again.speed;
    expect(again.step(2 * dt, idle)).toBe(true);
    expect(again.start()).toBe(false);
    expect(start.distanceTo(again.position) / (2 * dt)).toBeCloseTo(speed, 2);
    expect(again.step(3.24, idle)).toBe(false);
    expect(again.pose.phase).toBe('water');
    again.step(0.02, idle);
    expect(again.pose.phase).toBe('finish');
    expect(again.position.y).toBeCloseTo(-0.69);
  });

  it('keeps extreme controls inside the pool and tracks the first part to enter', () => {
    for (const [hold, part] of [
      [-0.85, 'hands'],
      [-0.875, 'head'],
      [1.13, 'body'],
      [2, 'feet'],
      [-2, 'feet'],
    ] as const) {
      const dive = createDive();
      dive.start();
      dive.step(Math.abs(hold), { pitchAxis: Math.sign(hold), rollAxis: 0 });
      dive.step(2 - Math.abs(hold), idle);
      expect(dive.entryPart).toBe(part);
      expect(dive.score).toBe(0);
      expect(dive.flightTime).toBeGreaterThan(1.69);
      expect(dive.flightTime).toBeLessThan(1.77);
    }
    for (const pitchAxis of [-1, 0, 1])
      for (const rollAxis of [-1, 0, 1]) {
        const dive = createDive();
        for (let round = 0; round < 4; round++) {
          dive.start();
          let low = 10,
            fastest = 0;
          for (let i = 0; i < 300; i++) {
            const previous = dive.pose.pitch;
            dive.step(1 / 60, { pitchAxis, rollAxis });
            fastest = Math.max(fastest, Math.abs(dive.pose.pitch - previous) * 60);
            low = Math.min(low, dive.position.y);
          }
          expect(low - 1.31).toBeGreaterThan(-5.37);
          expect(fastest).toBeLessThan(4);
          expect(dive.pose.phase).toBe('finish');
          dive.start();
        }
      }
  });

  it.each(characters)(
    'matches $name’s skinned soles, fingertips, face and torso in the rendered ZXY order',
    async (pilot) => {
      const bag = new DisposableBag();
      onTestFinished(() => bag.dispose());
      const scene = await parseGlb(await readFile('public/assets/plugins/' + pilot.swimmer));
      const glasses = await parseGlb(await readFile('public/assets/plugins/' + platformGoggles));
      bag.add(() => disposeObject3D(scene));
      vi.mocked(loadCompressedGLB)
        .mockResolvedValueOnce(model(scene))
        .mockResolvedValueOnce(model(glasses));
      const actor = createDiver({
        bag,
        character: () => pilot.id,
        id: 'selene',
        model: model(new Group()),
        lighting: { sunElevation: 30, sunAzimuth: 160 },
        reduceFlashes: () => false,
        sampleElevation: () => 0,
      });
      await vi.waitFor(() => expect(actor.ready).toBe(true));
      expect(glasses.parent?.name).toBe('Helmet');
      const point = new Vector3(),
        contact = new Vector3();
      function minimum() {
        actor.root.updateMatrixWorld(true);
        let low = Infinity;
        actor.root.traverse((node) => {
          if (!isMesh(node)) return;
          const count = node.geometry.getAttribute('position').count;
          for (let i = 0; i < count; i++) {
            node.getVertexPosition(i, point).applyMatrix4(node.matrixWorld);
            low = Math.min(low, point.y);
          }
        });
        return low;
      }
      expect(minimum()).toBeCloseTo(-stance, 4);
      const heel = scene.getObjectByName('AnkleL')!;
      const planted = heel.getWorldPosition(new Vector3());
      const hip = scene.getObjectByName('Pelvis')!;
      const knee = scene.getObjectByName('KneeL')!;
      for (const time of [0.3, 1.2, 3, 5.4]) {
        actor.animate({ phase: 'ready', time, pitch: 0, roll: 0, entry: 0 });
        expect(heel.getWorldPosition(point).distanceTo(planted)).toBeLessThan(0.00001);
        expect(knee.getWorldPosition(point).z).toBeLessThan(planted.z - 0.07);
        expect(hip.getWorldPosition(point).y).toBeLessThan(-0.008);
        expect(minimum()).toBeCloseTo(-stance, 4);
      }
      const pos = (name: string) => scene.getObjectByName(name)!.getWorldPosition(new Vector3());
      for (const form of ['tuck', 'pike', 'doublePike', 'tripleTuck', 'triplePike'] as const)
        for (const compression of [0.84, 0.92, 0.97, 1]) {
          actor.animate({
            phase: 'flight',
            time: 0.68,
            pitch: 0,
            roll: 0,
            entry: 0,
            compression,
            form,
          });
          for (const s of ['R', 'L']) {
            const elbow = pos('Elbow' + s),
              wrist = pos('Wrist' + s),
              palm = pos('DiveGrip' + s);
            const patella = pos('Knee' + s),
              ankle = pos('Ankle' + s);
            const shin = ankle.clone().sub(patella),
              f = palm.clone().sub(patella).dot(shin) / shin.lengthSq();
            const gap = palm.distanceTo(patella.addScaledVector(shin, f));
            const angle = wrist.clone().sub(elbow).angleTo(palm.clone().sub(wrist));
            expect(f).toBeGreaterThan(0.31);
            expect(f).toBeLessThan(0.47);
            expect(gap).toBeGreaterThan(0.074);
            expect(gap).toBeLessThan(0.082);
            expect(angle).toBeLessThan(0.84);
          }
        }
      for (const count of [0, 1, 2, 3, 4, 5]) {
        const dive = launch(count);
        dive.compress(true);
        for (const time of [0.01, 0.05, 0.1, 0.15, 0.2, 0.22, 0.3]) {
          const rollAxis = count === 5 && time > 0.2 ? -1 : 0;
          dive.step(time - dive.pose.time, { ...forward, rollAxis });
          actor.animate(dive.pose);
          actor.root.rotation.set(dive.pose.pitch, dive.pose.twist, dive.pose.roll, 'ZXY');
          expect(minimum() + dive.position.y).toBeGreaterThan(springboard);
        }
      }
      for (const [pitch, roll, part] of [
        [0, 0.56, 'feet'],
        [-1.57, 0, 'head'],
        [-Math.PI, 0, 'hands'],
        [-2.4, -0.56, 'hands'],
        [-4.72, 0.22, 'body'],
        [-5.3, 0.56, 'feet'],
      ] as const) {
        actor.animate({ phase: 'flight', time: 1.7, entry: 0, pitch, roll });
        actor.root.rotation.set(pitch, 0, roll, 'ZXY');
        expect(surfacePoint(pitch, roll, contact)).toBe(part);
        expect(Math.abs(minimum() - contact.y)).toBeLessThan(0.005);
      }
    },
  );
});

function launch(count: number) {
  const dive = createDive();
  for (let i = 0; i < count; i++) dive.cycleForm();
  dive.start();
  return dive;
}

function timedDive(count: number, release: number, start = 0) {
  const dive = launch(count);
  dive.step(start, idle);
  dive.compress(true);
  dive.step(release - start, idle);
  dive.compress(false);
  dive.step(2, idle);
  return dive;
}

const twistingFigures = [
  { count: 3, keys: 'XAX', at: 0.48, side: -1, target: 5 },
  { count: 4, keys: 'XDX', at: 0.48, side: 1, target: 7 },
  { count: 5, keys: 'XADX', at: 0.36, side: -1, target: 7 },
] as const;

function tapFold(dive: ReturnType<typeof createDive>, side?: TrickButton) {
  const { index, phrase } = dive.rhythm;
  const note = phrase?.notes[index];
  const key = side ?? (note ? buttonOf(note) : dive.form === 'doublePike' ? 'right' : 'left');
  if (key === 'both') throw Error('Twists use alternating taps');
  dive.compress(true, key);
  dive.compress(false, key);
}
type Figure = (typeof twistingFigures)[number];
function fly(
  figure: Figure,
  hz: number,
  {
    adjust = true,
    release = 'onMark',
    first = figure.at,
    side = figure.side,
    brake = true,
    keys = false,
  }: {
    adjust?: boolean;
    release?: 'early' | 'onMark' | 'late' | 'hold';
    first?: number;
    side?: number;
    brake?: boolean;
    keys?: boolean;
  } = {},
) {
  const dive = launch(figure.count);
  tapFold(dive);
  const mark = dive.releaseIn;
  const open =
    release === 'early'
      ? Math.floor((mark - dive.releaseWindow - 0.001) * hz)
      : release === 'late'
        ? Math.ceil((mark + dive.releaseWindow + 0.001) * hz)
        : release === 'hold'
          ? Infinity
          : Math.round(mark * hz);
  let hits = 0,
    maxRate = 0,
    maxBank = 0,
    delta = 0,
    pitch = 0;
  const cues = new Set<number>();
  for (let i = 0; i < 2 * hz; i++) {
    const start = i === Math.round(first * hz);
    const counter = figure.count === 5 && brake && i === Math.round(0.76 * hz);
    if (start && side) tapFold(dive, side === 1 ? 'right' : 'left');
    if (counter && side) tapFold(dive, 'right');
    if (i === open) {
      delta = dive.releaseIn;
      tapFold(dive);
      pitch = dive.remainingDeg;
    }
    if (dive.rhythm.phrase) cues.add(dive.rhythm.index);
    const aim = adjust && dive.stage === 'trim' ? dive.remainingDeg : 0;
    const axis = Math.max(-1, Math.min(1, (aim * hz) / 150));
    const pitchAxis = keys ? Math.round(axis) : axis;
    const twist = dive.pose.twist;
    if (dive.step(1 / hz, { pitchAxis, rollAxis: 0 })) hits++;
    maxRate = Math.max(maxRate, Math.abs(dive.pose.twist - twist) * hz);
    maxBank = Math.max(maxBank, Math.abs(dive.pose.roll));
  }
  return { dive, hits, cues, maxRate, maxBank, delta, pitch };
}

describe('ten metre dive combinations', () => {
  it('prepares on the board, then takes one fresh tap per fold and opening', () => {
    const d = createDive();
    for (let i = 0; i < 3; i++) d.cycleForm();
    d.start(0, undefined, 0.64);
    const origin = d.position.clone();
    expect(d.rhythm.shownAt).toBe(-0.64);
    expect(d.rhythm.clock).toBe(-0.64);
    expect(d.speed).toBe(0);
    d.step(0.57, idle);
    expect(d.position.equals(origin)).toBe(true);
    expect(d.rhythm.phrase?.notes[0]?.at).toBe(0);
    d.compress(true);
    d.compress(true);
    d.compress(false);
    expect(d.timing).toBeUndefined();
    expect(d.rhythm.held).toBe(false);
    expect(d.rhythm.index).toBe(1);
    d.step(0.55, idle);
    tapFold(d, 'left');
    d.step(0.03, idle);
    d.step(d.releaseIn, idle);
    expect(d.rhythm.index).toBe(2);
    tapFold(d);
    d.step(1, idle);
    expect(d.rhythm.last?.grade).toBe('perfect');
  });
  it('rejects mashing before takeoff but admits the full outer approach ring', () => {
    for (const [t, grade] of [
      [-0.37, 'miss'],
      [-0.23, 'good'],
      [-0.12, 'perfect'],
    ] as const) {
      const d = createDive();
      d.cycleForm();
      d.start(0, undefined, 0.64);
      d.step(0.64 + t, idle);
      d.compress(true);
      d.step(d.releaseIn, idle);
      d.compress(false);
      d.step(1, idle);
      expect(d.rhythm.last?.grade).toBe(grade);
    }
  });
  it('previews each hold, turn and opening before takeoff and follows a delayed squeeze', () => {
    const dive = createDive();
    for (const keys of ['', 'XX', 'XX', 'XAX', 'XDX', 'XADX']) {
      dive.step(8, idle);
      const { clock, phrase, index } = dive.rhythm;
      expect(clock).toBe(0);
      expect(index).toBe(0);
      expect(phrase?.notes.map((note) => note.key).join('') ?? '').toBe(keys);
      expect(phrase?.notes[0]?.kind ?? '').toBe(keys === 'XX' ? 'hold' : '');
      expect(phrase?.notes.at(-1)?.kind ?? '').toBe(keys === 'XX' ? 'release' : '');
      expect(phrase?.notes.at(-1)?.at ?? 0).toBeCloseTo(dive.releaseIn);
      dive.cycleForm();
    }
    expect(dive.form).toBe('layout');
    dive.cycleForm();
    const initial = dive.releaseIn;
    dive.start();
    dive.step(0.24, idle);
    dive.compress(true);
    dive.step(0.4, idle);
    expect(dive.rhythm.phrase?.notes.at(-1)?.at).toBeCloseTo(initial + 0.1, 6);
    expect(dive.rhythm.index).toBe(1);
    expect(dive.rhythm.grade).toBe('good');
    dive.step(dive.releaseIn, idle);
    dive.compress(false);
    expect(dive.timing).toBe('onMark');
    expect(dive.rhythm.phrase).toBeUndefined();
    expect(dive.rhythm.last).toBeUndefined();
    dive.step(1, idle);
    expect(dive.rhythm.last).toMatchObject({ grade: 'good', points: 0 });
    expect(dive.score).toBe(89);
  });

  it.each([24, 60, 144])(
    'rotates once about the local body axis and scores the entry once at %i Hz',
    (hz) => {
      for (const figure of twistingFigures) {
        const { dive, hits, cues, maxRate, maxBank } = fly(figure, hz);
        expect(hits).toBe(1);
        expect([...cues]).toEqual(Array.from({ length: figure.keys.length - 1 }, (_, i) => i + 1));
        expect(dive.timing).toBe('onMark');
        expect(maxRate).toBeGreaterThan(9);
        expect(maxRate).toBeLessThan(10.2);
        expect(maxBank).toBe(0);
        expect(dive.pose.twist).toBeCloseTo(-figure.side * 2 * Math.PI, 5);
        expect(dive.flightTime).toBeCloseTo(1.676, 2);
        expect(dive.entryPart).toBe('hands');
        expect(dive.error).toBeLessThanOrEqual(2);
        expect(dive.completion).toBe(100);
        expect(dive.score).toBeGreaterThanOrEqual(97);
        expect(dive.points).toBe(Math.round(dive.difficulty * dive.score));
        const last = dive.rhythm.last;
        expect(last).toMatchObject({
          id: 1,
          at: dive.flightTime,
          grade: 'perfect',
          streak: 1,
          points: 0,
        });
        expect(dive.step(4, idle)).toBe(false);
        expect(dive.rhythm.last).toEqual(last);
        expect(dive.pose.pitch).toBeCloseTo(-(figure.target + 1) * Math.PI, 5);
        expect(dive.rhythm.clock).toBeGreaterThan(dive.flightTime);
      }
    },
  );

  it.each([24, 60, 144])('lets W and S save opposite sides of the gold mark at %i Hz', (hz) => {
    for (const figure of twistingFigures) {
      for (const release of ['early', 'late'] as const) {
        const { dive, delta, pitch } = fly(figure, hz, { release, keys: true });
        const raw = fly(figure, hz, { release, adjust: false }).dive;
        expect(Math.sign(delta)).toBe(release === 'early' ? 1 : -1);
        expect(Math.sign(pitch)).toBe(Math.sign(delta));
        expect(Math.abs(delta)).toBeGreaterThan(dive.releaseWindow);
        expect(dive.timing).toBe(release);
        expect(dive.error).toBeLessThan(raw.error - 12);
        expect(dive.score).toBeGreaterThan(raw.score);
        expect(dive.rhythm.last?.grade).toBe('good');
        expect(dive.score).toBeLessThan(90);
      }
    }
  });

  it.each([24, 60, 144])(
    'rejects missing, premature, reversed and unfinished turns at %i Hz',
    (hz) => {
      for (const figure of twistingFigures) {
        const missing = fly(figure, hz, { side: 0 }).dive;
        expect(missing.error).toBeLessThan(3);
        expect(missing.entryPart).toBe('hands');
        expect(missing.pose.twist).toBe(0);
        const wrong = fly(figure, hz, { side: -figure.side }).dive;
        const early = fly(figure, hz, { first: 0.07 }).dive;
        const held = fly(figure, hz, { release: 'hold' }).dive;
        expect(wrong.rhythm.last?.reason).toBe('wrong');
        expect(early.rhythm.last?.reason).toBe('early');
        expect(held.timing).toBe('late');
        for (const dive of [missing, wrong, early, held]) {
          expect(dive.rhythm.last).toMatchObject({ grade: 'miss', streak: 0, points: 0 });
          expect([dive.score, dive.points, dive.best, dive.completion]).toEqual([0, 0, 0, 0]);
        }
      }
      const over = fly(twistingFigures[2], hz, { brake: false }).dive;
      expect(over.pose.twist).toBeCloseTo(3 * Math.PI, 5);
      expect(over.entryPart).toBe('hands');
      expect(over.rhythm.last).toMatchObject({ grade: 'miss', reason: 'late' });
      expect(over.points).toBe(0);
    },
  );

  it('separates the turn button from a held stick and allows entry trim after opening', () => {
    const dive = launch(3);
    const left = { ...idle, rollAxis: -1 };
    tapFold(dive);
    dive.step(0.48, { ...idle, rollAxis: -0.48 });
    expect(dive.rhythm.index).toBe(1);
    dive.step(0.024, left);
    expect(dive.rhythm.index).toBe(1);
    tapFold(dive, 'left');
    dive.step(0.1, { ...idle, rollAxis: -0.36 });
    dive.step(dive.releaseIn, left);
    expect(dive.rhythm.index).toBe(2);
    expect(dive.rhythm.grade).toBe('perfect');
    tapFold(dive);
    expect(dive.pose.roll).toBe(0);
    dive.step(0.12, left);
    expect(dive.pose.roll).toBeLessThan(-0.04);
    dive.step(1, idle);
    expect(dive.points).toBeGreaterThan(0);
  });

  it('leaves a clean entry possible at the end of the advertised hold window', () => {
    for (const { count, at, side } of twistingFigures) {
      const dive = launch(count);
      dive.step(dive.rhythm.phrase!.window, idle);
      tapFold(dive);
      dive.step(at - dive.pose.time, idle);
      tapFold(dive, side < 0 ? 'left' : 'right');
      dive.step(0.76 - dive.pose.time, { ...idle, rollAxis: side });
      if (count === 5) tapFold(dive, 'right');
      dive.step(dive.releaseIn, idle);
      tapFold(dive);
      dive.step(1, idle);
      expect(dive.timing).toBe('onMark');
      expect(dive.error).toBeLessThan(1);
      expect(dive.rhythm.last?.grade).toBe('good');
    }
  });

  it('rejects pre-held directions, premature openings and a missing squeeze', () => {
    const preheld = launch(3);
    const left = { ...idle, rollAxis: -1 };
    preheld.step(0.08, left);
    tapFold(preheld);
    preheld.step(preheld.releaseIn, left);
    tapFold(preheld);
    preheld.step(2, idle);
    expect(preheld.pose.twist).toBe(0);
    expect(preheld.rhythm.last?.grade).toBe('miss');
    const dropped = launch(5);
    tapFold(dropped);
    dropped.step(0.36, idle);
    tapFold(dropped, 'left');
    dropped.step(0.04, left);
    tapFold(dropped, 'right');
    expect(dropped.rhythm.grade).toBe('miss');
    dropped.step(2, idle);
    expect(dropped.rhythm.last).toMatchObject({ grade: 'miss', reason: 'early' });
    const late = launch(4);
    late.step(0.31, idle);
    expect(late.timing).toBe('missedFold');
    expect(late.compress(true)).toBe(false);
    expect(late.rhythm.phrase).toBeUndefined();
    late.step(2, idle);
    expect(late.points).toBe(0);
  });

  it('leaves the final verdict to contact even after a perfect combination', () => {
    const dive = launch(4);
    tapFold(dive);
    dive.step(0.48, idle);
    tapFold(dive, 'right');
    dive.step(0.06, idle);
    dive.step(dive.releaseIn, idle);
    tapFold(dive);
    expect(dive.rhythm.grade).toBe('perfect');
    expect(dive.rhythm.last).toBeUndefined();
    expect(dive.points).toBe(0);
    dive.step(1, forward);
    expect(dive.error).toBeGreaterThan(45);
    expect(dive.rhythm.last?.grade).toBe('miss');
    expect(dive.points).toBe(0);
  });

  it('resets the cues for a replay without awarding rhythm points twice', () => {
    const dive = launch(5);
    for (const id of [1, 2]) {
      const run = new ParkRun('dive');
      const status = () => ({
        phase: dive.pose.phase,
        following: true,
        busy: true,
        elapsedSeconds: dive.rhythm.clock,
        ...dive.status(),
      });
      expect(dive.rhythm.index).toBe(0);
      expect(dive.rhythm.last).toBeUndefined();
      expect(dive.pose.twist).toBe(0);
      const line = dive.rhythm.phrase!.notes;
      expect(line.map(buttonOf)).toEqual(
        id === 1 ? ['right', 'left', 'right', 'left'] : ['left', 'right', 'left', 'right'],
      );
      for (const n of line.slice(0, -1)) {
        dive.step(n.at - dive.rhythm.clock, idle);
        tapFold(dive);
      }
      dive.step(dive.releaseIn, idle);
      tapFold(dive);
      dive.step(0.7, idle);
      expect(dive.rhythm.last).toMatchObject({ id, streak: id, grade: 'perfect' });
      run.observe(status(), 1.85);
      run.observe(status(), 0.1);
      dive.step(4, idle);
      expect(run.observe(status(), 3)).toMatchObject({
        score: 200,
        moves: {
          perfect: { count: 1, points: 0 },
          entry: { count: 1, points: 100 },
          difficulty: { count: 1, points: 100 },
        },
      });
      dive.start();
      dive.start();
    }
  });
});

describe('voluntary platform figures', () => {
  it('keeps the layout accessible and scores difficulty separately from execution', () => {
    const straight = launch(0);
    expect(straight.compress(true)).toBe(false);
    expect(straight.stage).toBe('trim');
    straight.step(0.26, forward);
    straight.step(2, idle);
    const pike = timedDive(1, launch(1).releaseIn);
    const tuck = timedDive(2, launch(2).releaseIn);
    expect([straight, pike, tuck].map(({ rhythm }) => rhythm.last?.grade)).toEqual([
      'perfect',
      'perfect',
      'perfect',
    ]);
    expect([straight.score, pike.score, tuck.score]).toEqual([100, 100, 100]);
    expect([straight.points, pike.points, tuck.points]).toEqual([100, 120, 140]);
    const latePike = timedDive(1, launch(1).releaseIn + 0.04);
    const lateTuck = timedDive(2, launch(2).releaseIn + 0.04);
    expect(lateTuck.error).toBeGreaterThan(latePike.error + 6);
    expect(lateTuck.score).toBeLessThan(latePike.score);
  });

  it.each([1, 2])('needs a deliberate hold and release for figure %i', (count) => {
    const missed = launch(count);
    const release = missed.releaseIn;
    expect(release).toBeGreaterThan(0.9);
    expect(release).toBeLessThan(1.2);
    missed.step(0.8, idle);
    expect(missed.pose.compression).toBe(0);
    missed.step(2, idle);
    expect(missed.points).toBe(0);
    const held = launch(count);
    held.compress(true);
    held.step(1.65, idle);
    expect(held.pose.compression).toBe(0);
    expect(held.compress(true)).toBe(false);
    expect(held.step(2, idle)).toBe(true);
    expect(held.points).toBe(0);
    expect(timedDive(count, release - 0.155).score).toBeLessThan(35);
    expect(timedDive(count, release + 0.15).score).toBeLessThan(35);
    expect(timedDive(count, release, 0.77).score).toBe(0);
  });

  it('gives no credit for a vertical hand entry missing one entire somersault', () => {
    const short = timedDive(2, 0.53);
    expect(short.entryPart).toBe('hands');
    expect(short.error).toBeLessThan(1);
    expect(short.completion).toBe(0);
    expect(short.score).toBe(0);
    expect(short.points).toBe(0);
    expect(short.best).toBe(0);
  });

  it.each([1, 2])(
    'predicts the residual rotation through a continuous opening for figure %i',
    (count) => {
      const dive = launch(count);
      dive.compress(true);
      dive.step(0.68, idle);
      expect(dive.pose.compression).toBe(1);
      const projected = dive.remainingDeg;
      const angle = dive.pose.pitch;
      dive.compress(false);
      expect(dive.stage).toBe('trim');
      expect(dive.pose.pitch).toBe(angle);
      dive.step(0.1, idle);
      expect(dive.pose.pitch).toBeLessThan(angle - 0.7);
      expect(dive.pose.compression).toBeGreaterThan(0.5);
      expect(dive.pose.compression).toBeLessThan(1);
      expect(dive.remainingDeg).toBe(projected);
      dive.step(0.24, idle);
      expect(dive.pose.compression).toBe(0);
      expect(dive.remainingDeg).toBe(projected);
    },
  );

  it('keeps a timed squeeze, roll reversal and first contact independent of frame grouping', () => {
    function run(hz: number) {
      const dive = launch(1);
      let hits = 0;
      for (const [duration, held, rollAxis] of [
        [0.812, true, 1],
        [0.155, true, -1],
        [0.62, false, -1],
        [0.6, false, 0],
      ] as const) {
        dive.compress(held);
        const frames = Math.ceil(duration * hz);
        for (let i = 0; i < frames; i++) {
          if (dive.step(duration / frames, { pitchAxis: 0, rollAxis })) hits++;
        }
      }
      return { dive, hits };
    }
    const reference = run(1).dive;
    expect(reference.score).toBeGreaterThan(50);
    for (const hz of [24, 60, 120, 144, 240]) {
      const { dive, hits } = run(hz);
      expect(hits).toBe(1);
      expect(dive.score).toBe(reference.score);
      expect(dive.flightTime).toBeCloseTo(reference.flightTime, 8);
      expect(dive.contact.distanceTo(reference.contact)).toBeLessThan(1e-7);
      expect(dive.pose.pitch).toBeCloseTo(reference.pose.pitch, 7);
      expect(dive.pose.roll).toBeCloseTo(reference.pose.roll, 7);
    }
  });

  it.each([24, 60, 144])(
    'integrates a 1½ pike and 2½ tuck through a clean entry at %i Hz',
    (hz) => {
      for (const count of [1, 2]) {
        const d = createDive();
        for (let k = 0; k < count; k++) expect(d.cycleForm()).toBe(true);
        expect(d.form).toBe(count === 1 ? 'pike' : 'tuck');
        expect(d.start()).toBe(true);
        expect(d.cycleForm()).toBe(false);
        let hits = 0,
          peak = 0,
          round = 0,
          compressed = 0;
        expect(d.remainingDeg).toBeGreaterThan(21);
        expect(d.stage).toBe('hold');
        expect(d.compress(true)).toBe(true);
        const stages = new Set<string>();
        for (let i = 0; i < 5 * hz; i++) {
          stages.add(d.stage);
          if (d.stage === 'release') d.compress(false);
          const w = d.stage === 'trim' ? d.remainingDeg : 0;
          const axis = Math.max(-1, Math.min(1, (w * hz) / 87));
          if (d.step(1 / hz, { pitchAxis: axis, rollAxis: 0 })) hits++;
          if (d.pose.phase === 'flight') {
            peak = Math.max(peak, Math.abs(d.pose.pitch - round) * hz);
            round = d.pose.pitch;
            compressed = Math.max(compressed, d.pose.compression ?? 0);
          }
        }
        expect(hits).toBe(1);
        expect(stages).toEqual(new Set(['hold', 'release', 'trim', 'water', 'finish']));
        expect(compressed).toBeGreaterThan(0.87);
        expect(peak).toBeGreaterThan(count === 1 ? 8 : 14);
        expect(-round / Math.PI).toBeCloseTo(2 * count + 1, 0);
        expect(d.score).toBeGreaterThan(97);
        expect(d.completion).toBe(100);
        expect(d.points).toBe(Math.round(d.score * d.difficulty));
        expect(d.entryPart).toBe('hands');
        expect(d.best).toBe(d.score);
        expect(d.pose.phase).toBe('finish');
        expect(d.start()).toBe(true);
        expect(d.cycleForm()).toBe(true);
        expect(d.best).toBe(0);
      }
    },
  );
});
