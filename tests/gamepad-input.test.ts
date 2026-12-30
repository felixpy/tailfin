import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { gamepadLayout, gamepadShortcuts, padLabel } from '@/config/flight-controls';
import {
  hasStandardGamepad,
  NO_GAMEPAD_STATE,
  pollGamepadState,
  readGamepadState,
} from '@/simulation/gamepad-input';
import {
  getGamepadLayout,
  getInputSource,
  keyboardInput,
  watchInputSource,
} from '@/simulation/input-source';

function pad(options: {
  id?: string;
  axes?: readonly number[];
  buttons?: readonly { pressed?: boolean; value?: number }[];
  connected?: boolean;
  mapping?: GamepadMappingType;
}): Gamepad {
  const buttons = Array.from({ length: 16 }, (_, index) => {
    const button = options.buttons?.[index] ?? {};
    return {
      pressed: button.pressed ?? (button.value ?? 0) >= 0.5,
      touched: false,
      value: button.value ?? (button.pressed ? 1 : 0),
    };
  });
  return {
    id: options.id ?? 'Xbox Wireless Controller (STANDARD GAMEPAD)',
    index: 0,
    connected: options.connected ?? true,
    timestamp: 0,
    mapping: options.mapping ?? 'standard',
    axes: options.axes ?? [0, 0, 0, 0],
    buttons,
    vibrationActuator: null,
  } as unknown as Gamepad;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Xbox / standard gamepad input', () => {
  it('labels standard buttons and sticks using the controller identity without remapping them', () => {
    for (const id of [
      'Sony Interactive Entertainment',
      'DualShock 4',
      'DualSense Edge',
      '054c-09cc-Wireless Controller',
      'Wireless Controller (Vendor: 054c Product: 0ce6)',
    ]) {
      expect(gamepadLayout(id)).toBe('sony');
    }
    expect(gamepadLayout('Xbox Wireless Controller')).toBe('standard');
    expect(gamepadLayout('Wireless Controller')).toBe('standard');
    expect(padLabel('aircraftAction', 'sony')).toBe('D-pad ↓');
    expect(padLabel('sprint')).toBe('L3');
    expect(padLabel('perspective')).toBe('R3');
    expect(padLabel('look')).toBe('RS');
    expect(padLabel('autopilot')).toBe('A');
    expect(padLabel('autopilot', 'sony')).toBe('×');
    const bindings = gamepadShortcuts(
      { autopilot: true, retractableGear: true, flaps: true },
      'airdrop',
      'sony',
    );
    expect(bindings).toContainEqual(['R2 L2', 'keys.throttle']);
    expect(bindings).toContainEqual(['L1 R1 / ← →', 'keys.rudder']);
    expect(bindings).toContainEqual(['△', 'keys.views']);
  });

  it('ignores idle pads and drift, senses either trigger even at equal pressure, and resets on disconnect', () => {
    const axes = [0, 0, 0, 0];
    const buttons = Array.from({ length: 16 }, () => ({ value: 0 }));
    let connected = true;
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('navigator', {
      getGamepads: () => [pad({ id: 'DualSense', axes, buttons, connected })],
    });
    const notify = vi.fn<() => void>();
    onTestFinished(watchInputSource(notify));
    pollGamepadState();
    expect(getInputSource()).toBe('keyboard');
    expect(getGamepadLayout()).toBe('sony');
    axes[2] = 0.15;
    buttons[6]!.value = 0.06;
    pollGamepadState();
    expect(getInputSource()).toBe('keyboard');
    for (const index of [0, 1, 2, 3]) {
      axes[index] = -0.7;
      pollGamepadState();
      expect(getInputSource()).toBe('gamepad');
      keyboardInput();
      const count = notify.mock.calls.length;
      axes[index] = -0.709;
      pollGamepadState();
      axes[index] = -0.5;
      pollGamepadState();
      axes[index] = 0;
      pollGamepadState();
      expect(notify).toHaveBeenCalledTimes(count);
      expect(getInputSource()).toBe('keyboard');
    }
    buttons[6]!.value = buttons[7]!.value = 0.31;
    expect(pollGamepadState()?.throttleAxis).toBe(0);
    expect(getInputSource()).toBe('gamepad');
    connected = false;
    pollGamepadState();
    expect(getInputSource()).toBe('keyboard');
    expect(getGamepadLayout()).toBe('standard');
  });

  it('ignores missing or disconnected controllers', () => {
    expect(readGamepadState([])).toBeNull();
    expect(readGamepadState([null])).toBeNull();
    expect(readGamepadState([pad({ connected: false })])).toBeNull();
  });

  it('survives a blocked Gamepad API and finds a standard device after an unmapped one', () => {
    vi.stubGlobal('navigator', {
      getGamepads: () => {
        throw new DOMException('Blocked by embedding policy', 'SecurityError');
      },
    });
    expect(readGamepadState()).toBeNull();
    expect(hasStandardGamepad()).toBe(false);
    const other = pad({ mapping: '', axes: [0, -1] });
    expect(readGamepadState([other])).toBeNull();
    vi.stubGlobal('navigator', { getGamepads: () => [other, pad({})] });
    expect(hasStandardGamepad()).toBe(true);
    expect(readGamepadState()?.pitchAxis).toBe(0);
  });

  it('preserves analog resolution outside the dead zone and bounds faulty samples', () => {
    const sample = (y: number) => readGamepadState([pad({ axes: [0, y] })])!.pitchAxis;
    expect(sample(Number.NaN)).toBe(0);
    expect(sample(0.12)).toBe(0);
    expect(sample(0.121)).toBeGreaterThan(0);
    expect(sample(0.121)).toBeLessThan(sample(0.5));
    expect(sample(0.5)).toBeLessThan(sample(1));
    expect(sample(-1.1)).toBe(-1);
  });

  it('reads sticks, applies a deadzone, inverts pitch, and leaves the right stick for camera look', () => {
    const state = readGamepadState([pad({ axes: [0.8, -0.7, 0.5, -0.25] })]);
    expect(state).not.toBeNull();
    expect(state!.rollAxis).toBeCloseTo((0.8 - 0.12) / 0.88, 6);
    expect(state!.pitchAxis).toBeCloseTo(-((0.7 - 0.12) / 0.88), 6);
    expect(state!.rudderAxis).toBe(0);
    expect(state!.lookX).toBeCloseTo((0.5 - 0.12) / 0.88, 6);
    expect(state!.lookY).toBeCloseTo(-((0.25 - 0.12) / 0.88), 6);

    const down = readGamepadState([pad({ axes: [0, 0.7, 0, 0] })])!;
    expect(down.pitchAxis).toBeGreaterThan(0);

    const centered = readGamepadState([pad({ axes: [0.05, -0.08, 0.1, 0] })])!;
    expect(centered.rollAxis).toBe(0);
    expect(centered.pitchAxis).toBe(0);
    expect(centered.rudderAxis).toBe(0);
    expect(centered.lookX).toBe(0);
    expect(centered.lookY).toBe(0);
  });

  it('reads analog triggers as throttle and maps button presses', () => {
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
    buttons[7] = { pressed: false, value: 1 };
    buttons[6] = { pressed: false, value: 0.2 };
    buttons[0] = { pressed: true, value: 1 };
    buttons[2] = { pressed: false, value: 0.8 };
    const state = readGamepadState([pad({ buttons })])!;
    expect(state.throttleAxis).toBeCloseTo(1 - (0.2 - 0.04) / 0.96, 6);
    expect(state.autopilot).toBe(true);
    expect(state.flaps).toBe(false);
    expect(state.gear).toBe(true);

    const brake = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
    brake[6] = { pressed: true, value: 1 };
    expect(readGamepadState([pad({ buttons: brake })])!.throttleAxis).toBe(-1);
  });

  it('reads the raw D-pad up switch independently of yaw, down and the left face button', () => {
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
    const read = () => readGamepadState([pad({ buttons })])!;
    expect(NO_GAMEPAD_STATE.photograph).toBe(false);
    expect(read().photograph).toBe(false);
    buttons[12] = { pressed: true, value: 1 };
    expect(read()).toMatchObject({
      photograph: true,
      aircraftAction: false,
      gear: false,
      rudderAxis: 0,
      dpadYaw: false,
    });
    buttons[12] = { pressed: false, value: 0.5 };
    buttons[14] = { pressed: true, value: 1 };
    expect(read()).toMatchObject({ photograph: true, dpadYaw: true, rudderAxis: -1 });
    buttons[12] = { pressed: false, value: 0 };
    buttons[13] = buttons[2] = { pressed: true, value: 1 };
    expect(read()).toMatchObject({ photograph: false, aircraftAction: true, gear: true });
  });

  it('maps shoulder buttons and the D-pad to yaw', () => {
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
    buttons[5] = { pressed: true, value: 1 };
    expect(readGamepadState([pad({ buttons })])!.rudderAxis).toBe(1);
    buttons[4] = { pressed: true, value: 1 };
    expect(readGamepadState([pad({ buttons })])!.rudderAxis).toBe(0);
    buttons[4] = { pressed: false, value: 0 };
    buttons[14] = { pressed: true, value: 1 };
    expect(readGamepadState([pad({ buttons })])!.rudderAxis).toBe(0);
    buttons[5] = { pressed: false, value: 0 };
    expect(readGamepadState([pad({ buttons })])!.rudderAxis).toBe(-1);
  });

  it('maps D-pad up to photograph without touching yaw', () => {
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
    expect(readGamepadState([pad({ buttons })])!.photograph).toBe(false);
    buttons[12] = { pressed: true, value: 1 };
    const state = readGamepadState([pad({ buttons })])!;
    expect(state.photograph).toBe(true);
    expect(state.rudderAxis).toBe(0);
    expect(state.dpadYaw).toBe(false);
  });
});
