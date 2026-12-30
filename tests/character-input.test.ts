import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ActionPilot } from '@/plugins/sdk';
import { readCharacterInput, type CharacterMode } from '@/simulation/character-input';
import { createFlightDynamics } from '@/simulation/flight-dynamics';
import { readGamepadState } from '@/simulation/gamepad-input';

function pad(axes = [0, 0, 0, 0], left = 0, right = 0, held: readonly number[] = []) {
  const buttons = Array.from({ length: 16 }, (_, i) => ({
    value: i === 6 ? left : i === 7 ? right : Number(held.includes(i)),
    pressed: held.includes(i),
  }));
  return { connected: true, mapping: 'standard', index: 0, axes, buttons } as unknown as Gamepad;
}
function sample(mode: CharacterMode, codes: string[], device = pad()) {
  return readCharacterInput(mode, new Set(codes), readGamepadState([device])!);
}
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('character motion and look', () => {
  it.each(['walk', 'swim'] as const)('separates %s movement, turning and free look', (mode) => {
    expect(sample(mode, ['KeyW', 'KeyD', 'KeyE', 'ShiftLeft', 'ArrowLeft', 'ArrowUp'])).toEqual({
      controls: {
        pitchAxis: 1,
        rollAxis: 1,
        rudderAxis: 1,
        sprint: true,
        level: false,
        throttleAxis: 0,
      },
      lookX: -1,
      lookY: -1,
    });
    expect(sample(mode, ['KeyS', 'KeyA', 'KeyQ', 'ShiftRight', 'ArrowRight', 'ArrowDown'])).toEqual(
      {
        controls: {
          pitchAxis: -1,
          rollAxis: -1,
          rudderAxis: -1,
          sprint: true,
          level: false,
          throttleAxis: 0,
        },
        lookX: 1,
        lookY: 1,
      },
    );
    expect(
      sample(mode, ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE', 'KeyL', 'Equal', 'Minus']),
    ).toEqual(sample(mode, []));
  });
  it('preserves analog strength, reverses only the left stick Y, and caps mixed input', () => {
    const device = pad([0.56, -0.56, 1, -1], 0.52, 0);
    const input = sample('swim', [], device);
    expect(input.controls.pitchAxis).toBeCloseTo(0.5);
    expect(input.controls.rollAxis).toBeCloseTo(0.5);
    expect(input.controls.throttleAxis).toBeCloseTo(-0.5);
    expect(input.lookX).toBe(1);
    expect(input.lookY).toBe(-1);
    expect(
      sample('swim', ['KeyW', 'KeyD', 'KeyC', 'ArrowRight', 'ArrowDown'], device),
    ).toMatchObject({
      controls: { pitchAxis: 1, rollAxis: 1, throttleAxis: -1 },
      lookX: 1,
      lookY: 0,
    });
    expect(sample('walk', [], device).controls.throttleAxis).toBe(0);
  });
  it.each(['walk', 'swim'] as const)(
    'preserves %s motion and look while photographing or toggling the light',
    (mode) => {
      const moving = (...held: number[]) => pad([0.35, -0.6, 0.8, -0.55], 0.4, 0, [10, ...held]);
      const expected = sample(mode, [], moving());
      expect(expected.controls.sprint).toBe(true);
      expect(sample(mode, [], moving(12))).toEqual(expected);
      expect(sample(mode, [], moving(2))).toEqual(expected);
      expect(sample(mode, ['KeyT'], moving(12))).toEqual(expected);
    },
  );
  it('dives with C or LT and rises with R or RT, only while swimming', () => {
    for (const [code, left, right, direction] of [
      ['KeyC', 1, 0, -1],
      ['KeyR', 0, 1, 1],
    ] as const) {
      const device = pad(undefined, left, right);
      expect(sample('swim', [code]).controls.throttleAxis).toBe(direction);
      expect(sample('swim', [], device).controls.throttleAxis).toBe(direction);
      expect(sample('walk', [code], device).controls.throttleAxis).toBe(0);
    }
    expect(sample('swim', ['KeyR', 'KeyC'], pad(undefined, 1, 1)).controls.throttleAxis).toBe(0);
  });
  it('returns to flight axes without replaying a shutter press held during locomotion', () => {
    const events = new EventTarget();
    vi.stubGlobal('window', events);
    vi.stubGlobal('HTMLElement', class extends EventTarget {});
    let device = pad();
    vi.stubGlobal('navigator', { getGamepads: () => [device] });
    let locomotion: ActionPilot['locomotion'] = 'swim';
    const control = vi.fn<ActionPilot['control']>();
    const pilot: ActionPilot = {
      get locomotion() {
        return locomotion;
      },
      position: new Vector3(),
      velocity: new Vector3(),
      control,
    };
    const drag = vi.fn<(x: number, y: number) => boolean>(() => true);
    const onPhotograph = vi.fn<() => void>();
    const flight = createFlightDynamics({
      domElement: new EventTarget() as HTMLElement,
      actionPilot: () => pilot,
      onActionDrag: drag,
      onPhotograph,
      isPaused: () => false,
      sampleElevation: () => 0,
    });
    const camera = new PerspectiveCamera();
    const step = () =>
      flight.update({
        dt: 1 / 60,
        elapsed: 0,
        region: 'swiss-alps',
        camera,
        cameraMode: 'chase',
        weather: 'sky-clear',
        inCloud: 0,
        turnResponse: 'standard',
        autoLevel: true,
        autopilot: true,
        flaps: 0,
      });
    const key = (code: string) =>
      events.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code }));
    try {
      key('ArrowRight');
      key('KeyC');
      key('ShiftLeft');
      key('KeyW');
      step();
      expect(control).toHaveBeenLastCalledWith({
        pitchAxis: 1,
        rollAxis: 0,
        rudderAxis: 0,
        throttleAxis: -1,
        sprint: true,
        level: false,
      });
      expect(drag).toHaveBeenCalledExactlyOnceWith(320 / 60, 0);
      locomotion = 'walk';
      device = pad([0, -1, 0, -1], 1, 0, [12]);
      step();
      expect(onPhotograph).toHaveBeenCalledOnce();
      expect(control).toHaveBeenLastCalledWith({
        pitchAxis: 1,
        rollAxis: 0,
        rudderAxis: 0,
        throttleAxis: 0,
        sprint: false,
        level: false,
      });
      expect(drag).toHaveBeenLastCalledWith(0, -320 / 60);
      locomotion = undefined;
      key('ArrowRight');
      step();
      expect(onPhotograph).toHaveBeenCalledOnce();
      expect(control).toHaveBeenLastCalledWith({
        pitchAxis: -1,
        rollAxis: 1,
        rudderAxis: 0,
        throttleAxis: -1,
        level: false,
      });
    } finally {
      flight.dispose();
    }
  });
});
