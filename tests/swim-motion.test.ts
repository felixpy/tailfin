import { describe, it, expect } from 'vitest';
import { Euler, Vector3 } from 'three/webgpu';
import { poolMotion } from '@/plugins/sdk/pool/swim-motion';
import { swimCamera } from '@/plugins/sdk/pool/swim-camera';
import { poseSwimmer } from '@/plugins/sdk/pool/swim-avatar';
import { x as divider } from '@/plugins/sdk/pool/lane-axis';
import { readCharacterInput } from '@/simulation/character-input';
import { NO_GAMEPAD_STATE, readGamepadState } from '@/simulation/gamepad-input';
import {
  clubFloor,
  deckPlanters,
  landing,
  planterRadius,
  plinth,
  run,
  stairCentre,
} from '@/plugins/sdk/pool/gallery-plan';
import { waterLevel } from '@/plugins/sdk/pool/surface';
import { swimmer } from './pool-swimmer';

const walk = { pitchAxis: 1, rollAxis: 0, throttleAxis: 0 };
const still = { ...walk, pitchAxis: 0 };
const down = { ...still, throttleAxis: -1 };
const up = { ...still, throttleAxis: 1 };
const sea = waterLevel + 0.18;
function keyboard(...codes: string[]) {
  return readCharacterInput('swim', new Set(codes), NO_GAMEPAD_STATE).controls;
}
function gamepad(y: number, lt = 0, rt = 0, x = 0) {
  const buttons = [0, 0, 0, 0, 0, 0, lt, rt].map((value) => ({
    value,
    pressed: value > 0.5,
    touched: value > 0,
  }));
  const device: Partial<Gamepad> = {
    connected: true,
    mapping: 'standard',
    axes: [x, y, 0, 1],
    buttons,
  };
  const pad = readGamepadState([device as Gamepad])!;
  return readCharacterInput('swim', new Set(), pad).controls;
}
function rig(x: number, y: number, z: number, hz = 60, training = false) {
  const eye = new Vector3(x, y, z);
  const s = poolMotion(eye, waterLevel, false, undefined, undefined, training);
  s.reset();
  let hits = 0;
  function move(t: number, keys: typeof still & { sprint?: boolean } = still, yaw = 0, pitch = 0) {
    for (let i = 0; i < Math.round(t * hz); i++) {
      s.step(1 / hz, keys, yaw, pitch);
      if (s.impactSpeed > 0) hits++;
    }
  }
  return { s, eye, move, entries: () => hits };
}

describe('Poolside movement', () => {
  it.each([12, 30, 120])(
    'slides along the lane, crosses only on manual descent and holds depth at %i Hz',
    (hz) => {
      const { s, eye, move } = rig(divider - 0.94, sea, 1, hz, true);
      const diagonal = keyboard('KeyW', 'KeyD', 'ShiftLeft');
      move(1.2, diagonal);
      expect(s.laneSide).toBe(-1);
      expect(eye.x).toBeGreaterThan(divider - 0.18);
      expect(eye.x).toBeLessThan(divider);
      expect(eye.z).toBeLessThan(-0.46);
      move(0.48, keyboard('KeyD'));
      expect(s.depth).toBe(0);
      expect(eye.x).toBeLessThan(divider);
      move(0.73, keyboard('KeyC', 'KeyD', 'ShiftLeft'));
      const depth = s.depth;
      expect(depth).toBeGreaterThan(0.54);
      move(0.5, keyboard('KeyD'));
      expect(s.depth).toBeCloseTo(depth, 6);
      expect(s.laneSide).toBe(1);
      expect(eye.x).toBeGreaterThan(divider + 0.52);
      move(1.1, keyboard('KeyR'));
      expect(s.depth).toBe(0);
      move(1.5, keyboard('KeyA'));
      expect(eye.x).toBeGreaterThan(divider);
      expect(eye.x).toBeLessThan(divider + 0.18);
      expect(s.depth).toBe(0);
    },
  );
  it('keeps the last stair and the reel clear without toggling repeatedly between wading and swimming', () => {
    const { s, eye, move } = rig(3.04, sea, 5.48, 30, true);
    const left = keyboard('KeyA');
    move(1.62, left);
    expect(s.place).toBe('swim');
    for (let i = 0; i < 45; i++) {
      move(1 / 30, left);
      expect(s.place).toBe('swim');
      expect(eye.x).toBeGreaterThan(divider);
    }
    expect(eye.z).toBeLessThan(5.28);
    move(1.2, keyboard('KeyD'));
    expect(s.place).toBe('wade');
    expect(eye.x).toBeGreaterThan(2.71);
  });
  it('leaves pools without a training lane open to surface crossings', () => {
    const { s, eye, move } = rig(divider - 0.62, sea, 0);
    move(1.08, keyboard('KeyD'));
    expect(eye.x).toBeGreaterThan(divider + 0.63);
    expect(s.depth).toBe(0);
    expect(s.laneSide).toBe(0);
  });
  it.each([20, 60, 144])(
    'clears the round window planters without blocking the aisle at %i Hz',
    (hz) => {
      for (const [x, z] of deckPlanters) {
        if (x > 0) continue;
        for (const offset of [0, 0.36, -0.36]) {
          const { eye, move } = rig(-4.61, 1.562, z + offset, hz);
          move(1.5, walk, Math.PI / 2);
          const gap = Math.hypot(eye.x - x, eye.z - z) - planterRadius;
          expect(gap).toBeGreaterThanOrEqual(0.21);
          expect(gap).toBeLessThan(0.23);
        }
        const { eye, move } = rig(x + planterRadius + 0.24, 1.562, z + 0.8, hz);
        move(1, walk);
        expect(eye.z).toBeLessThan(z - 0.8);
      }
    },
  );
  it.each([20, 60, 144])(
    'walks, splashes once, swims, dives, holds, then climbs out at %i Hz',
    (hz) => {
      const { s, eye, move, entries } = rig(-0.855, 1.562, 7.604, hz);
      move(0.65, walk, -0.13);
      expect(s.place).toBe('deck');
      move(2.2, walk, -0.13);
      expect(s.place).toBe('swim');
      expect(entries()).toBe(1);
      expect(eye.y).toBeCloseTo(sea, 1);
      move(1.6, down);
      expect(s.depth).toBeCloseTo(1.138, 3);
      move(0.51, up);
      move(1.3);
      const before = s.depth;
      expect(before).toBeGreaterThan(0.26);
      move(1.5);
      expect(s.depth).toBeCloseTo(before, 3);
      move(2, up);
      expect(s.depth).toBe(0);
      move(2.9, { ...walk, pitchAxis: -1 });
      expect(eye.z).toBeCloseTo(5.79);
      expect(s.place).toBe('swim');
      move(0.11, up);
      expect(s.place).toBe('swim');
      move(1, up);
      expect(s.place).toBe('deck');
      expect(eye.y).toBeCloseTo(1.562, 2);
      expect(eye.z).toBeGreaterThan(6);
      expect(entries()).toBe(1);
    },
  );
  it('walks down the submerged steps and back up between the handrails without a second drop', () => {
    const { eye, s, move, entries } = rig(4.3, 1.562, 5.03);
    move(1.172, walk, Math.PI / 2);
    expect(s.place).toBe('wade');
    expect(eye.y).toBeGreaterThan(0.42);
    expect(eye.y).toBeLessThan(1.15);
    move(1.46, walk, Math.PI / 2, -1.1);
    expect(s.place).toBe('swim');
    move(0.61);
    expect(s.height).toBeCloseTo(waterLevel + 0.184, 2);
    move(2.976, walk, -Math.PI / 2);
    expect(eye.x).toBeGreaterThan(3.8);
    expect(s.place).toBe('deck');
    expect(entries()).toBe(0);
  });
  it('enters the water without snapping sideways to the wall clearance', () => {
    const { eye, s, move } = rig(0.21, 1.562, 6.32);
    for (let i = 0; i < 71; i++) {
      const z = eye.z;
      move(1 / 60, i < 17 ? walk : still);
      expect(Math.abs(eye.z - z)).toBeLessThan(0.032);
    }
    expect(s.place).toBe('swim');
  });
  it.each([20, 60, 144])(
    'keeps keyboard and left-stick travel level regardless of gaze at %i Hz',
    (hz) => {
      for (const keys of [
        keyboard('KeyW'),
        keyboard('KeyW', 'ShiftLeft'),
        keyboard('KeyS'),
        gamepad(-1),
        gamepad(1),
        gamepad(-0.6, 0, 0, 0.4),
      ]) {
        for (const y of [sea, -0.72]) {
          const flat = rig(0, y, 0, hz);
          flat.move(1, keys, 0.4);
          expect(Math.hypot(flat.eye.x, flat.eye.z)).toBeGreaterThan(0.6);
          for (const pitch of [-1.2, 1.2]) {
            const { s, eye, move } = rig(0, y, 0, hz);
            move(1, keys, 0.4, pitch);
            expect(eye.distanceTo(flat.eye)).toBeLessThan(1e-8);
            expect(s.depth).toBeCloseTo(Math.max(0, waterLevel - y), 8);
            expect(s.place).toBe('swim');
          }
        }
      }
    },
  );
  it.each([20, 60, 144])('stops at the release depth for both triggers and keys at %i Hz', (hz) => {
    for (const [sink, rise, level] of [
      [keyboard('KeyC'), keyboard('KeyR'), keyboard('KeyW')],
      [gamepad(0, 1), gamepad(0, 0, 1), gamepad(-1, 0.5, 0.5)],
    ] as const) {
      const { s, eye, move } = rig(0, sea, 2.3, hz);
      move(0.3, sink, 0, 1.1);
      const shallow = s.depth;
      expect(shallow).toBeGreaterThan(0.05);
      expect(shallow).toBeLessThan(0.23);
      move(1.5, level, 0, -1.2);
      expect(s.depth).toBeCloseTo(shallow, 8);
      move(0.55, sink);
      const deep = s.depth;
      expect(deep).toBeGreaterThan(0.65);
      move(0.8);
      expect(s.depth).toBeCloseTo(deep, 8);
      move(0.33, rise, 0.4, -1);
      const midway = s.depth;
      expect(midway).toBeGreaterThan(0);
      expect(midway).toBeLessThan(deep);
      move(1.5, level, 0.4, 1.1);
      expect(s.depth).toBeCloseTo(midway, 8);
      expect(eye.x).toBeLessThan(-0.5);
      move(1.5, rise, 0.4, -0.59);
      expect(eye.y).toBeGreaterThan(waterLevel);
    }
  });
  it('hands off entry buoyancy to an explicit dive, then brakes on reversal or neutral input', () => {
    const { s, move, entries } = rig(0, 1.562, 6.32);
    for (let i = 0; i < 90 && s.place !== 'swim'; i++) move(1 / 60, walk, 0, -1);
    expect(entries()).toBe(1);
    expect(s.place).toBe('swim');
    move(0.15, keyboard('KeyW', 'KeyC'), 0, 1);
    const before = s.depth;
    expect(before).toBeGreaterThan(0.07);
    move(1 / 60, keyboard('KeyR'));
    const held = s.depth;
    expect(held).toBeLessThan(before);
    move(1, keyboard('KeyR', 'KeyC'));
    move(1, gamepad(0, 0.06), 0, -1.1);
    expect(s.depth).toBeCloseTo(held, 8);
  });
  it.each([20, 60, 144])(
    'recovers after walking in and leaves the rim only on an explicit rise at %i Hz',
    (hz) => {
      const { s, eye, move, entries } = rig(-0.85, 1.562, 7.604, hz);
      move(3.2, keyboard('KeyW'), 0, -1.1);
      expect(entries()).toBe(1);
      expect(s.place).toBe('swim');
      expect(s.height).toBeCloseTo(sea, 2);
      move(3, gamepad(1), 0, -1.1);
      expect(eye.z).toBeCloseTo(5.79);
      expect(s.place).toBe('swim');
      expect(s.brace).toBe(0);
      move(0.6, gamepad(1), 0, 1.1);
      expect(s.depth).toBe(0);
      move(0.36, gamepad(0, 0, 1));
      expect(s.place).toBe('climb');
    },
  );
  it('does not stand a shallow diver on the steps until they surface', () => {
    const { eye, s, move } = rig(1.45, waterLevel - 0.085, 5.03);
    move(1.2, walk, -Math.PI / 2, 0.82);
    expect(s.depth).toBeCloseTo(0.085, 8);
    expect(s.place).toBe('swim');
    expect(eye.x).toBeLessThan(2.12);
    move(0.8, { ...walk, throttleAxis: 1 }, -Math.PI / 2, -0.82);
    expect(s.place).toBe('wade');
    expect(eye.y).toBeGreaterThan(waterLevel);
  });
  it.each([15, 60, 120])(
    'keeps the follow lens clear of the line without reversing the view on ascent at %i Hz',
    async (hz) => {
      const { model, root } = await swimmer();
      const pose = poseSwimmer(model, root);
      const { s, eye } = rig(0.82, sea, 3.75, hz, true);
      const follow = swimCamera(undefined, true);
      const lens = new Vector3(),
        prior = new Vector3(),
        look = new Euler();
      const yaw = -1.298,
        dt = 1 / hz;
      let speed = 0,
        turn = 0,
        clearance = Infinity,
        under = false;
      for (let i = 0; i < hz * 4.25; i++) {
        const t = i * dt;
        s.step(
          dt,
          {
            pitchAxis: t < 2.94 ? 1 : 0,
            rollAxis: 0,
            throttleAxis: t >= 1.48 && t < 2.32 ? -1 : t >= 2.87 ? 1 : 0,
            sprint: t < 2.99,
          },
          yaw,
        );
        pose(s, eye, yaw, dt, t);
        const angle = look.y;
        follow(lens.copy(eye), look, s, yaw, -0.05, dt, !i);
        if (i) {
          speed = Math.max(speed, Math.hypot(lens.x - prior.x, lens.z - prior.z) * hz);
          const delta = look.y - angle;
          turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) * hz);
        }
        if (Math.abs(lens.y - waterLevel) < 0.089)
          clearance = Math.min(clearance, Math.abs(lens.x - divider));
        if (eye.x > divider && lens.y < waterLevel) under = true;
        prior.copy(lens);
      }
      expect(under).toBe(true);
      expect(lens.y).toBeGreaterThan(waterLevel);
      expect(speed).toBeLessThanOrEqual(7.501);
      expect(turn).toBeLessThan(6.5);
      expect(clearance).toBeGreaterThan(0.15);
    },
  );
  it('waits for the lens to submerge before allowing it to pass under the lane', () => {
    const hz = 20;
    const { s, eye } = rig(-1, sea, 5.79, hz, true);
    const follow = swimCamera(undefined, true);
    const lens = new Vector3(),
      look = new Euler();
    let clearance = Infinity;
    for (let i = 0; i < 3 * hz; i++) {
      s.step(1 / hz, { ...down, sprint: true }, 1.298);
      follow(lens.copy(eye), look, s, 1.298, -0.05, 1 / hz, !i);
      if (Math.abs(lens.y - waterLevel) < 0.12)
        clearance = Math.min(clearance, Math.abs(lens.x - divider));
    }
    expect(lens.y).toBeLessThan(waterLevel);
    expect(clearance).toBeGreaterThan(0.16);
    expect(Number.isFinite(clearance)).toBe(true);
  });
  it('keeps the follow lens on the same side of the waterline while looking up or down at a fixed depth', () => {
    for (const depth of [0, 0.095, 0.148, 0.162, 0.21, 0.26, 0.3, 0.36, 0.4, 0.45, 0.7]) {
      const { s, eye } = rig(0, depth ? waterLevel - depth : sea, 0);
      const lens = new Vector3(),
        look = new Euler();
      const follow = swimCamera();
      let lowest = Infinity,
        highest = -Infinity;
      for (let i = 0; i < 121; i++) {
        const pitch = Math.cos((i * Math.PI) / 60) * 1.1;
        s.step(1 / 60, still, 0, pitch);
        follow(lens.copy(eye), look, s, 0, pitch, 1 / 60, i === 0);
        expect(lens.y < waterLevel).toBe(depth > 0.155);
        lowest = Math.min(lowest, look.x);
        highest = Math.max(highest, look.x);
      }
      expect(highest - lowest).toBeGreaterThan(0.1);
    }
  });
  it.each([20, 60, 144])('clears the coping on a steep dive and ascent at %i Hz', (hz) => {
    const { s, eye } = rig(-3.59, sea, -8.79, hz);
    const lens = new Vector3(),
      look = new Euler();
    const follow = swimCamera();
    let clearance = Infinity,
      verticalSpeed = 0,
      lowest = Infinity;
    for (let i = 0; i < hz * 3; i++) {
      const previous = lens.y;
      s.step(1 / hz, i < 1.5 * hz ? down : up, -2.4, -1.1);
      follow(lens.copy(eye), look, s, -2.4, -1.1, 1 / hz, i === 0);
      lowest = Math.min(lowest, lens.y);
      if (i) verticalSpeed = Math.max(verticalSpeed, Math.abs(lens.y - previous) * hz);
      if (lens.y < 0)
        clearance = Math.min(clearance, 3.8 - Math.abs(lens.x), lens.z + 9, 6 - lens.z);
    }
    expect(lowest).toBeLessThan(waterLevel);
    expect(lens.y).toBeGreaterThan(waterLevel);
    expect(verticalSpeed).toBeLessThan(7.51);
    expect(clearance).toBeGreaterThan(0.1);
  });
  it('slides along a submerged wall without crossing it, and stops making waves', () => {
    const { eye, move, s } = rig(3.56, -0.68, -1.38);
    move(1.2, { ...walk, rollAxis: 1, sprint: true });
    expect(eye.x).toBeCloseTo(3.59);
    expect(eye.z).toBeLessThan(-2.9);
    move(2, { ...still, rollAxis: 1 });
    expect(s.speed).toBeCloseTo(0, 2);
    expect(s.feet.lift).toBe(0);
  });
  it('traverses the staircase in both directions with continuous eye height', () => {
    const { s, eye, move } = rig(stairCentre(run.z), 1.562 + plinth, run.z + 0.375);
    let y = eye.y;
    const offsets: number[] = [];
    for (let i = 0; i < 256; i++) {
      move(1 / 60, walk);
      if (s.place === 'stairs') offsets.push(Math.abs(eye.x - stairCentre(eye.z)));
      expect(Math.abs(eye.y - y)).toBeLessThan(0.04);
      y = eye.y;
    }
    expect(offsets.length).toBeGreaterThan(120);
    expect(Math.max(...offsets)).toBeLessThan(run.half - 0.19);
    move(0.6);
    expect(s.place).toBe('gallery');
    expect(eye.y).toBeCloseTo(1.562 + clubFloor, 2);
    expect(eye.z).toBeLessThan(landing);
    move(4.8, { ...still, pitchAxis: -1 });
    move(0.59);
    expect(s.place).toBe('deck');
    expect(eye.y).toBeCloseTo(1.562 + plinth, 2);
  });
  it('keeps the swimmer and the stair flight separated at the landing', () => {
    const { eye, s, move } = rig(4.08, 1.562, -2.03);
    move(1.4, { ...still, rollAxis: 1, sprint: true });
    expect(eye.x).toBeLessThan(stairCentre(eye.z) - run.half);
    expect(s.place).toBe('deck');
    move(1.5);
    expect(s.feet.lift).toBe(0);
    expect(s.feet.sway).toBe(0);
    eye.set(6.674, clubFloor + 1.562, 1.72);
    s.reset();
    move(1.6, { ...still, rollAxis: -1 });
    expect(s.place).toBe('gallery');
    expect(eye.x).toBeGreaterThan(5.6);
  });
});
