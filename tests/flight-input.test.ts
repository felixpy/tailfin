import { afterEach, describe, expect, it, vi } from 'vitest';
import { activityInput } from '@/platform/activity-input';
import { bindFlightInputListeners, readManualFlightAxes } from '@/simulation/flight-input';

type Bindings = Parameters<typeof bindFlightInputListeners>[0];

function controls(
  mode?: 'walk' | 'swim',
  options?: Partial<
    Pick<
      Bindings,
      | 'tricksEnabled'
      | 'holdingTechnique'
      | 'characterButton'
      | 'getMotionTarget'
      | 'getCameraMode'
      | 'getChannelSelector'
      | 'hasRetractableGear'
    >
  >,
) {
  class FocusTarget extends EventTarget {
    tagName = 'BODY';
    closest(_selector: string): FocusTarget | null {
      return null;
    }
  }
  const events = new FocusTarget();
  const canvas = Object.assign(new EventTarget() as HTMLElement, {
    clientHeight: 800,
    getBoundingClientRect: () => ({ left: 40, top: 20, width: 1200, height: 800 }),
    setPointerCapture: vi.fn<(pointerId: number) => void>(),
    releasePointerCapture: vi.fn<(pointerId: number) => void>(),
  });
  let cockpit = false;
  let paused = false;
  let controlled = true;
  vi.stubGlobal('window', events);
  vi.stubGlobal('HTMLElement', FocusTarget);
  const actions = {
    onSelectCameraMode: vi.fn<Bindings['onSelectCameraMode']>(),
    onExperienceView: vi.fn<NonNullable<Bindings['onExperienceView']>>(),
    onToggleAutopilot: vi.fn<Bindings['onToggleAutopilot']>(),
    onCycleFlaps: vi.fn<Bindings['onCycleFlaps']>(),
    onToggleGear: vi.fn<NonNullable<Bindings['onToggleGear']>>(),
    onCycleCameraMode: vi.fn<NonNullable<Bindings['onCycleCameraMode']>>(),
    onAircraftAction: vi.fn<NonNullable<Bindings['onAircraftAction']>>(),
    onPhotograph: vi.fn<NonNullable<Bindings['onPhotograph']>>(),
    onMenuDirection: vi.fn<NonNullable<Bindings['onMenuDirection']>>(() => false),
    onWave: vi.fn<NonNullable<Bindings['onWave']>>(),
    onPointerDrag: vi.fn<Bindings['onPointerDrag']>(),
    onPointerPan: vi.fn<NonNullable<Bindings['onPointerPan']>>(),
    onInspect: vi.fn<NonNullable<Bindings['onInspect']>>(),
    onWheelZoom: vi.fn<Bindings['onWheelZoom']>(),
  };
  const input = bindFlightInputListeners({
    domElement: canvas,
    isDisposed: () => false,
    isControlled: () => controlled,
    getLocomotion: () => mode,
    isPaused: () => paused,
    getCameraMode: () => (cockpit ? 'cockpit' : 'chase'),
    ...actions,
    ...options,
  });
  const key = (type: 'keydown' | 'keyup', code: string, repeat = false) =>
    events.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code, repeat }));
  return {
    input,
    actions,
    key,
    events,
    canvas,
    pointer: (type: string, pointerId: number, clientX = 0, clientY = 0, button = 0) =>
      canvas.dispatchEvent(Object.assign(new Event(type), { pointerId, clientX, clientY, button })),
    setMode(next: 'walk' | 'swim' | undefined) {
      mode = next;
    },
    transferControl: (active: boolean) => {
      controlled = active;
    },
    enterCockpit: () => {
      cockpit = true;
    },
    pause: (active: boolean) => {
      paused = active;
    },
  };
}

function attachPad(input: ReturnType<typeof controls>['input'], id = 'Xbox') {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const device = {
    index: 0,
    id,
    connected: true,
    mapping: 'standard',
    axes: [0, 0, 0, 0],
    buttons,
  };
  vi.stubGlobal('navigator', { getGamepads: () => [device] });
  const sample = (...pressed: number[]) => {
    buttons.forEach((button, i) => {
      button.pressed = pressed.includes(i);
      button.value = Number(button.pressed);
    });
    return input.sampleGamepad();
  };
  return { device, sample };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('exterior cameras at the helm', () => {
  it('isolates channel selection from held rudder, photography and menus', () => {
    const cycle = vi.fn<(direction: 'left' | 'right') => void>();
    const { enterCockpit, actions, key, input, pause } = controls(undefined, {
      getChannelSelector: () => cycle,
    });
    const { sample, device } = attachPad(input);
    sample();
    expect(sample(14).rudderAxis).toBe(-1);
    key('keydown', 'BracketLeft');
    enterCockpit();
    expect(sample(14).rudderAxis).toBe(0);
    expect(cycle).not.toHaveBeenCalled();
    sample();
    expect(sample(14, 5).rudderAxis).toBe(1);
    for (let i = 0; i < 60; i++) expect(sample(14).rudderAxis).toBe(0);
    sample();
    sample(15, 12);
    sample(12);
    sample();
    key('keydown', 'BracketLeft');
    key('keydown', 'BracketLeft', true);
    key('keyup', 'BracketLeft');
    key('keydown', 'BracketRight');
    key('keyup', 'BracketRight');
    expect(cycle.mock.calls).toEqual([['left'], ['right'], ['left'], ['right']]);
    cycle.mockClear();
    pause(true);
    key('keydown', 'BracketLeft');
    sample(15);
    pause(false);
    sample(15);
    sample();
    actions.onMenuDirection.mockReturnValueOnce(true);
    sample(15);
    sample();
    device.id = 'DualSense';
    expect(sample(14).rudderAxis).toBe(0);
    sample(14);
    sample();
    expect(cycle).not.toHaveBeenCalled();
    expect(actions.onPhotograph).not.toHaveBeenCalled();
    sample(12);
    expect(actions.onPhotograph).toHaveBeenCalledOnce();
    input.dispose();
  });

  it('retains D-pad yaw on an ordinary cockpit without a monitor', () => {
    const { enterCockpit, input } = controls();
    enterCockpit();
    const { sample } = attachPad(input);
    sample();
    expect(sample(14).rudderAxis).toBe(-1);
    expect(sample(15).rudderAxis).toBe(1);
    input.dispose();
  });
});

describe('sport contacts', () => {
  function park() {
    const target = {};
    const characterButton = vi.fn<(command: string, down: boolean) => boolean>((command: string) =>
      ['technique', 'trickLeft', 'absorb'].includes(command),
    );
    return {
      ...controls(undefined, {
        characterButton,
        holdingTechnique: () => true,
        tricksEnabled: () => true,
        getMotionTarget: () => target,
      }),
      characterButton,
    };
  }
  it('isolates both trick arrows from simultaneous WASD steering and repeat events', () => {
    const { input, key, characterButton } = park();
    key('keydown', 'KeyA');
    key('keydown', 'ArrowLeft');
    key('keydown', 'ArrowLeft', true);
    key('keydown', 'ArrowRight');
    expect([...input.sampleKeys(1 / 60)]).toEqual(['KeyA']);
    key('keyup', 'ArrowLeft');
    key('keyup', 'ArrowRight');
    key('keyup', 'KeyA');
    expect(characterButton.mock.calls).toEqual([
      ['trickLeft', true],
      ['technique', true],
      ['trickLeft', false],
      ['technique', false],
    ]);
    input.dispose();
  });
  it('maps keyboard and right mouse to a single contact, even while dragging', () => {
    const { input, events, actions, canvas, key, pointer, characterButton } = park();
    pointer('pointerdown', 7);
    key('keydown', 'KeyJ');
    key('keydown', 'KeyJ', true);
    canvas.dispatchEvent(Object.assign(new Event('mousedown'), { button: 2 }));
    key('keyup', 'KeyJ');
    expect(characterButton.mock.calls).toEqual([['technique', true]]);
    events.dispatchEvent(Object.assign(new Event('mouseup'), { button: 2 }));
    expect(characterButton.mock.calls).toEqual([
      ['technique', true],
      ['technique', false],
    ]);
    expect(actions.onWave).not.toHaveBeenCalled();
    input.dispose();
  });
  it.each([
    ['KeyJ', 'technique', true],
    ['KeyJ', 'technique', false],
    ['ArrowLeft', 'trickLeft', true],
    ['ArrowLeft', 'trickLeft', false],
  ] as const)(
    'freezes %s during photos without scoring a %s release (regrip %s)',
    (code, command, regrip) => {
      const { input, characterButton, key, pause } = park();
      key('keydown', code);
      input.clear();
      pause(true);
      input.sampleKeys(0);
      if (regrip) key('keyup', code);
      expect(characterButton.mock.calls).toEqual([[command, true]]);
      pause(false);
      if (regrip) key('keydown', code);
      key('keyup', code);
      expect(characterButton.mock.calls.filter(([, d]) => !d)).toEqual([[command, false]]);
      input.dispose();
    },
  );
  it('keeps the shoulder hold across a photograph and camera controls', () => {
    const { input, characterButton, pause, actions } = park();
    const { sample } = attachPad(input);
    sample();
    expect(sample(5).rudderAxis).toBe(0);
    sample(5, 12);
    pause(true);
    input.clear();
    sample(5, 12);
    sample(5);
    pause(false);
    sample(5);
    expect(actions.onPhotograph).toHaveBeenCalledOnce();
    expect(characterButton.mock.calls).toEqual([['technique', true]]);
    sample();
    expect(characterButton.mock.calls).toEqual([
      ['technique', true],
      ['technique', false],
    ]);
    expect(actions.onCycleFlaps).not.toHaveBeenCalled();
    characterButton.mockClear();
    expect(sample(4, 5).rudderAxis).toBe(0);
    sample(4);
    sample();
    sample(3);
    sample();
    expect(characterButton.mock.calls).toEqual([
      ['trickLeft', true],
      ['technique', true],
      ['technique', false],
      ['trickLeft', false],
      ['absorb', true],
      ['absorb', false],
    ]);
    sample(0);
    expect(actions.onAircraftAction).toHaveBeenCalledOnce();
    input.dispose();
  });
});

describe('gamepad photography and activity controls', () => {
  it('photographs once per press, ignoring wake-up, diagonal and paused holds', () => {
    const { input, actions, pause } = controls();
    const { device, sample } = attachPad(input);
    device.axes[2] = 0.8;
    expect(sample(12).lookX).toBeGreaterThan(0);
    sample(12);
    sample();
    for (const [direction, yaw] of [
      [14, -1],
      [15, 1],
    ] as const) {
      expect(sample(12, direction).rudderAxis).toBe(yaw);
      sample(12);
      sample();
    }
    sample(12, 13);
    sample(12);
    sample();
    pause(true);
    sample(12);
    pause(false);
    sample(12);
    sample();
    expect(actions.onPhotograph).not.toHaveBeenCalled();
    expect(sample(12).lookX).toBeGreaterThan(0);
    for (let frame = 0; frame < 90; frame++) sample(12);
    expect(actions.onPhotograph).toHaveBeenCalledOnce();
    sample();
    sample(12);
    expect(actions.onPhotograph).toHaveBeenCalledTimes(2);
    expect(actions.onAircraftAction).not.toHaveBeenCalled();
    input.dispose();
  });

  it('consumes lift navigation once and ignores an arrow still held when the directory closes', () => {
    const { input, actions } = controls('walk');
    const { sample } = attachPad(input);
    actions.onMenuDirection.mockReturnValue(true);
    sample();
    for (const [button, direction] of [
      [12, 'up'],
      [13, 'down'],
      [14, 'left'],
      [15, 'right'],
    ] as const) {
      sample(button);
      expect(actions.onMenuDirection).toHaveBeenCalledExactlyOnceWith(direction);
      actions.onMenuDirection.mockClear();
      actions.onMenuDirection.mockReturnValue(false);
      for (let i = 0; i < 60; ++i) sample(button);
      sample();
      expect(actions.onMenuDirection).not.toHaveBeenCalled();
      actions.onMenuDirection.mockReturnValue(true);
    }
    sample(12, 14);
    sample(12);
    sample();
    sample(13, 15);
    sample(13);
    sample();
    expect(actions.onMenuDirection.mock.calls).toEqual([['left'], ['right']]);
    expect(actions.onPhotograph).not.toHaveBeenCalled();
    expect(actions.onAircraftAction).not.toHaveBeenCalled();
    actions.onMenuDirection.mockReturnValue(false);
    sample(12);
    sample();
    sample(13);
    expect(actions.onPhotograph).toHaveBeenCalledOnce();
    expect(actions.onAircraftAction).toHaveBeenCalledOnce();
    input.dispose();
  });

  it('gives the pause menu priority and discards presses held through resume', () => {
    const { input, actions, pause, events } = controls('swim');
    const { sample } = attachPad(input);
    const openMenu = vi.fn<() => void>(() => pause(true));
    events.addEventListener(activityInput.pause, openMenu);
    sample();
    sample(9, 12);
    expect(openMenu).toHaveBeenCalledOnce();
    sample();
    sample(12);
    pause(false);
    sample(12);
    expect(actions.onPhotograph).not.toHaveBeenCalled();
    sample();
    sample(13);
    expect(actions.onAircraftAction).toHaveBeenCalledOnce();
    expect(actions.onPhotograph).not.toHaveBeenCalled();
    sample();
    sample(12);
    expect(actions.onPhotograph).toHaveBeenCalledOnce();
    input.dispose();
  });

  it('stops activity input in the same frame that photography pauses play', () => {
    const pilot = {};
    const characterButton = vi.fn<NonNullable<Bindings['characterButton']>>(
      (command) => command === 'light',
    );
    const { input, actions, pause } = controls(undefined, {
      getMotionTarget: () => pilot,
      characterButton,
    });
    const { sample, device } = attachPad(input);
    actions.onPhotograph.mockImplementationOnce(() => pause(true));
    sample();
    device.axes[2] = 0.8;
    expect(sample(12, 2).lookX).toBe(0);
    sample(12, 2);
    pause(false);
    sample(12, 2);
    expect(actions.onPhotograph).toHaveBeenCalledOnce();
    expect(characterButton).not.toHaveBeenCalled();
    device.axes[2] = 0;
    sample();
    sample(2);
    expect(characterButton).toHaveBeenCalledExactlyOnceWith('light', true);
    input.dispose();
  });

  it('keeps a single shutter press across flight, walking and swimming', () => {
    const { input, actions, setMode } = controls();
    const { sample } = attachPad(input);
    sample();
    sample(12);
    for (const mode of ['walk', 'swim', undefined] as const) {
      const before = actions.onPhotograph.mock.calls.length;
      setMode(mode);
      sample(12);
      expect(actions.onPhotograph).toHaveBeenCalledTimes(before);
      sample();
      sample(12);
      expect(actions.onPhotograph).toHaveBeenCalledTimes(before + 1);
    }
    expect(actions.onPhotograph).toHaveBeenCalledTimes(4);
    input.dispose();
  });

  it.each([
    ['Xbox', true],
    ['Xbox', false],
    ['DualSense', true],
    ['DualSense', false],
  ] as const)(
    'routes a fresh %s left face press by mode (retractable gear %s)',
    (id, retractable) => {
      const characterButton = vi.fn<NonNullable<Bindings['characterButton']>>(
        (command) => command === 'light',
      );
      const { input, actions, setMode } = controls(undefined, {
        characterButton,
        hasRetractableGear: () => retractable,
      });
      const { sample } = attachPad(input, id);
      const flightAction = retractable ? actions.onToggleGear : actions.onCycleFlaps;
      const other = retractable ? actions.onCycleFlaps : actions.onToggleGear;
      sample();
      sample(2);
      sample(2);
      expect(flightAction).toHaveBeenCalledOnce();
      setMode('walk');
      sample(2);
      sample();
      expect(characterButton).not.toHaveBeenCalled();
      sample(2);
      sample(2);
      expect(characterButton.mock.calls).toEqual([['light', true]]);
      setMode(undefined);
      sample(2);
      sample();
      expect(characterButton.mock.calls).toEqual([
        ['light', true],
        ['light', false],
      ]);
      expect(flightAction).toHaveBeenCalledOnce();
      sample(2);
      expect(flightAction).toHaveBeenCalledTimes(2);
      expect(other).not.toHaveBeenCalled();
      expect(actions.onPhotograph).not.toHaveBeenCalled();
      input.dispose();
    },
  );

  it('requires a fresh T or left face press to toggle smoke after leaving the jump deck', () => {
    const pilot = {};
    let airborne = false;
    const toggleSmoke = vi.fn<() => void>();
    const { input, actions, key, setMode } = controls('walk', {
      getMotionTarget: () => pilot,
      tricksEnabled: () => airborne,
      characterButton(command, pressed) {
        if (command !== 'light' || !airborne) return false;
        if (pressed) toggleSmoke();
        return true;
      },
    });
    const { sample } = attachPad(input);
    sample();
    sample(2);
    airborne = true;
    setMode(undefined);
    sample(2);
    sample();
    sample(12);
    sample();
    expect(actions.onPhotograph).toHaveBeenCalledOnce();
    expect(toggleSmoke).not.toHaveBeenCalled();
    sample(2);
    sample(2);
    sample();
    expect(toggleSmoke).toHaveBeenCalledOnce();
    key('keydown', 'KeyT');
    key('keydown', 'KeyT', true);
    key('keyup', 'KeyT');
    expect(toggleSmoke).toHaveBeenCalledTimes(2);
    expect(actions.onPhotograph).toHaveBeenCalledOnce();
    expect(actions.onToggleGear).not.toHaveBeenCalled();
    expect(actions.onCycleFlaps).not.toHaveBeenCalled();
    input.dispose();
  });

  it('recognizes an activity light press after releasing the previous hold in flight', () => {
    let pilot: object | undefined = {};
    const toggleSmoke = vi.fn<() => void>();
    const { input, actions } = controls(undefined, {
      getMotionTarget: () => pilot,
      characterButton(command, pressed) {
        if (!pilot || command !== 'light') return false;
        if (pressed) toggleSmoke();
        return true;
      },
    });
    const { sample } = attachPad(input);
    sample();
    sample(2);
    expect(toggleSmoke).toHaveBeenCalledOnce();
    pilot = undefined;
    sample(2);
    sample();
    pilot = {};
    sample(2);
    expect(toggleSmoke).toHaveBeenCalledTimes(2);
    expect(actions.onCycleFlaps).not.toHaveBeenCalled();
    input.dispose();
  });

  it('reserves the left face button when an activity pilot has no light', () => {
    const pilot = {};
    const { input, actions } = controls(undefined, {
      getCameraMode: () => 'action',
      getMotionTarget: () => pilot,
      hasRetractableGear: () => true,
    });
    const { sample } = attachPad(input);
    sample();
    sample(2);
    sample();
    expect(actions.onToggleGear).not.toHaveBeenCalled();
    expect(actions.onCycleFlaps).not.toHaveBeenCalled();
    expect(actions.onPhotograph).not.toHaveBeenCalled();
    sample(12);
    expect(actions.onPhotograph).toHaveBeenCalledOnce();
    input.dispose();
  });

  it('keeps the aircraft controls while a camera follows an airdrop without a pilot', () => {
    const { input, actions } = controls(undefined, {
      getCameraMode: () => 'action',
      hasRetractableGear: () => true,
    });
    const { sample } = attachPad(input);
    sample();
    sample(0);
    sample();
    sample(2);
    sample();
    sample(3);
    sample();
    expect(actions.onToggleAutopilot).toHaveBeenCalledOnce();
    expect(actions.onToggleGear).toHaveBeenCalledOnce();
    expect(actions.onCycleCameraMode).toHaveBeenCalledOnce();
    expect(actions.onAircraftAction).not.toHaveBeenCalled();
    expect(actions.onPhotograph).not.toHaveBeenCalled();
    sample(12);
    expect(actions.onPhotograph).toHaveBeenCalledOnce();
    input.dispose();
  });
});

describe('flight input sampling', () => {
  it('mixes both touch controls with held keys and a gamepad, clamping each flight axis', () => {
    const { input, key } = controls();
    const pad = { rollAxis: 0.25, pitchAxis: 0.5, throttleAxis: -0.5, rudderAxis: -0.4 };
    const sample = () => readManualFlightAxes(input.sampleKeys(1 / 60), pad, input.touchAxes);
    expect(sample()).toMatchObject(pad);
    input.setTouchAxes({ rollAxis: 0.5, pitchAxis: -0.75 });
    input.setTouchAxes({ throttleAxis: -0.8 });
    key('keydown', 'KeyD');
    expect(sample()).toMatchObject({
      rollAxis: 1,
      pitchAxis: -0.25,
      rudderAxis: -0.4,
      throttleAxis: -1,
    });
    input.setTouchAxes({ throttleAxis: 0 });
    expect(sample()).toMatchObject({ pitchAxis: -0.25, throttleAxis: -0.5 });
    input.dispose();
  });

  it('drops touch axes across pause, focus loss, activity and pilot changes', () => {
    let actor: object | undefined;
    const { input, events, pause, transferControl } = controls(undefined, {
      getMotionTarget: () => actor,
    });
    const steer = () => input.setTouchAxes({ rollAxis: 0.8, throttleAxis: 1 });
    const sample = () => readManualFlightAxes(input.sampleKeys(1 / 60), null, input.touchAxes);
    const neutral = { rollAxis: 0, throttleAxis: 0 };
    steer();
    pause(true);
    expect(sample()).toMatchObject(neutral);
    steer();
    pause(false);
    expect(sample()).toMatchObject(neutral);
    steer();
    events.dispatchEvent(new Event('blur'));
    events.dispatchEvent(new Event('focus'));
    expect(sample()).toMatchObject(neutral);
    steer();
    actor = {};
    expect(sample()).toMatchObject(neutral);
    steer();
    actor = undefined;
    expect(sample()).toMatchObject(neutral);
    steer();
    transferControl(false);
    expect(sample()).toMatchObject(neutral);
    transferControl(true);
    expect(sample()).toMatchObject(neutral);
    input.dispose();
  });

  it('maps W/S and the arrow keys to pitch, with throttle on = and -', () => {
    const keys = (...codes: string[]) => new Set(codes);
    for (const code of ['ArrowUp', 'KeyW'])
      expect(readManualFlightAxes(keys(code))).toMatchObject({
        pitchAxis: 1,
        throttleAxis: 0,
      });
    for (const code of ['ArrowDown', 'KeyS'])
      expect(readManualFlightAxes(keys(code))).toMatchObject({
        pitchAxis: -1,
        throttleAxis: 0,
      });
    expect(readManualFlightAxes(keys('ArrowUp', 'KeyW')).pitchAxis).toBe(1);
    expect(readManualFlightAxes(keys('ArrowUp', 'ArrowDown')).pitchAxis).toBe(0);
    expect(readManualFlightAxes(keys('KeyW', 'KeyS')).pitchAxis).toBe(0);
    expect(readManualFlightAxes(keys('Equal'))).toMatchObject({
      pitchAxis: 0,
      throttleAxis: 1,
    });
    expect(readManualFlightAxes(keys('Minus'))).toMatchObject({
      pitchAxis: 0,
      throttleAxis: -1,
    });
    expect(readManualFlightAxes(keys('KeyA', 'KeyD')).rollAxis).toBe(0);
  });

  it.each([
    ['KeyF', 'onAircraftAction'],
    ['KeyJ', 'onWave'],
  ] as const)('accepts %s once per active press and preserves modified keys', (code, action) => {
    const { input, key, actions, events, pause, transferControl } = controls();
    for (const modifier of ['ctrlKey', 'altKey', 'metaKey']) {
      events.dispatchEvent(Object.assign(new Event('keydown'), { code, [modifier]: true }));
    }
    pause(true);
    key('keydown', code);
    pause(false);
    transferControl(false);
    key('keydown', code);
    transferControl(true);
    expect(actions[action]).not.toHaveBeenCalled();
    key('keydown', code);
    key('keydown', code, true);
    key('keyup', code);
    expect(actions[action]).toHaveBeenCalledTimes(1);
    expect(input.sampleKeys(1 / 60).size).toBe(0);
    input.dispose();
  });

  it('keeps a held F from triggering the newly entered activity and leaves V unbound', () => {
    const { input, key, actions, setMode } = controls();
    key('keydown', 'KeyV');
    key('keyup', 'KeyV');
    expect(actions.onAircraftAction).not.toHaveBeenCalled();
    actions.onAircraftAction.mockImplementationOnce(() => setMode('walk'));
    key('keydown', 'KeyF');
    key('keydown', 'KeyF', true);
    key('keydown', 'KeyF');
    setMode('swim');
    key('keydown', 'KeyF', true);
    expect(actions.onAircraftAction).toHaveBeenCalledOnce();
    key('keyup', 'KeyF');
    key('keydown', 'KeyF');
    expect(actions.onAircraftAction).toHaveBeenCalledTimes(2);
    input.dispose();
  });

  it('separates D-pad down from pitch and rejects held, paused and diagonal wake-ups', () => {
    const { input, actions, pause } = controls();
    const { device, sample } = attachPad(input);
    device.axes[1] = -1;
    expect(sample(13).pitchAxis).toBe(-1);
    sample(13);
    sample();
    expect(sample(13, 14).rudderAxis).toBe(-1);
    sample(13);
    sample();
    pause(true);
    sample(13);
    pause(false);
    sample(13);
    sample();
    expect(actions.onAircraftAction).not.toHaveBeenCalled();
    device.axes[1] = 1;
    expect(sample(13, 4)).toMatchObject({ pitchAxis: 1, rudderAxis: -1 });
    sample(13);
    sample();
    sample(13);
    expect(actions.onAircraftAction).toHaveBeenCalledTimes(2);
    expect(actions.onPhotograph).not.toHaveBeenCalled();
    input.dispose();
  });

  it('photographs once per D-pad up press and rejects held, paused and diagonal wake-ups', () => {
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
    const device = {
      index: 0,
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0.8, 0],
      buttons,
    };
    vi.stubGlobal('navigator', { getGamepads: () => [device] });
    const { input, actions, pause } = controls();
    const sample = (...pressed: number[]) => {
      buttons.forEach((button, i) => {
        button.pressed = pressed.includes(i);
      });
      return input.sampleGamepad();
    };
    expect(sample(12).lookX).toBeGreaterThan(0);
    sample(12);
    sample(12);
    sample();
    expect(sample(12, 15).rudderAxis).toBe(1);
    sample(12);
    sample();
    pause(true);
    sample(12);
    pause(false);
    sample(12);
    sample();
    expect(actions.onPhotograph).not.toHaveBeenCalled();
    sample(12);
    sample(12);
    sample();
    sample(12);
    expect(actions.onPhotograph).toHaveBeenCalledTimes(2);
    input.dispose();
  });

  it.each(['ShiftLeft', 'ShiftRight'])(
    'uses %s to climb or dive without consuming other roll controls',
    (shift) => {
      const { input, key, events } = controls();
      const sample = () => readManualFlightAxes(input.sampleKeys(1 / 60));
      key('keydown', shift);
      expect(sample()).toEqual(readManualFlightAxes(new Set()));
      key('keydown', 'KeyS');
      expect(sample()).toMatchObject({ pitchAxis: -1, rollAxis: 0, rapidPitch: true });
      key('keydown', 'KeyD');
      expect(sample()).toMatchObject({ pitchAxis: -1, rollAxis: 1 });
      key('keyup', 'KeyD');
      key('keydown', 'KeyW');
      expect(sample()).toMatchObject({ pitchAxis: 0, rollAxis: 0 });
      key('keyup', 'KeyS');
      expect(sample()).toMatchObject({ pitchAxis: 1, rollAxis: 0, rapidPitch: true });
      key('keyup', shift);
      expect(sample()).toEqual(readManualFlightAxes(new Set(['KeyW'])));
      key('keyup', 'KeyW');
      key('keydown', 'KeyS');
      expect(sample()).toEqual(readManualFlightAxes(new Set(['KeyS'])));
      key('keydown', shift);
      expect(sample()).toMatchObject({ pitchAxis: -1, rollAxis: 0, rapidPitch: true });
      key('keyup', shift);
      expect(sample()).toEqual(readManualFlightAxes(new Set(['KeyS'])));
      key('keydown', shift);
      events.dispatchEvent(new Event('blur'));
      expect(sample()).toEqual(readManualFlightAxes(new Set()));
      input.dispose();
    },
  );

  it('samples a brief shifted dive once and never queues a stray right bank', () => {
    const { input, key } = controls();
    key('keydown', 'ShiftLeft');
    key('keydown', 'KeyS');
    key('keyup', 'ShiftLeft');
    key('keyup', 'KeyS');
    input.sampleKeys(0);
    expect(readManualFlightAxes(input.sampleKeys(1 / 60))).toMatchObject({
      pitchAxis: -1,
      rapidPitch: true,
      rollAxis: 0,
    });
    expect(input.sampleKeys(1 / 60).size).toBe(0);
    key('keydown', 'ShiftRight');
    key('keyup', 'ShiftRight');
    key('keydown', 'KeyS');
    expect(readManualFlightAxes(input.sampleKeys(1 / 60))).toEqual(
      readManualFlightAxes(new Set(['KeyS'])),
    );
    key('keyup', 'KeyS');
    key('keydown', 'ShiftLeft');
    key('keydown', 'KeyD');
    expect(readManualFlightAxes(input.sampleKeys(1 / 60))).toEqual(
      readManualFlightAxes(new Set(['KeyD'])),
    );
    input.dispose();
  });

  it('samples simultaneous taps on the physical pitch, roll and throttle keys once', () => {
    const { input, key } = controls();
    for (const code of ['KeyW', 'KeyD', 'Minus']) {
      key('keydown', code);
      key('keyup', code);
    }
    expect(readManualFlightAxes(input.sampleKeys(1 / 60))).toMatchObject({
      pitchAxis: 1,
      rollAxis: 1,
      throttleAxis: -1,
      rudderAxis: 0,
    });
    expect(input.sampleKeys(1 / 60).size).toBe(0);
    input.dispose();
  });

  it('keeps keyboard control when the hosting page blocks controller access', () => {
    vi.stubGlobal('navigator', {
      getGamepads: () => {
        throw new DOMException('Denied', 'SecurityError');
      },
    });
    const { input, key } = controls();
    key('keydown', 'ArrowUp');
    expect(readManualFlightAxes(input.sampleKeys(1 / 60), input.sampleGamepad()).pitchAxis).toBe(1);
    input.dispose();
  });

  it.each([
    [0, 'onToggleAutopilot'],
    [12, 'onPhotograph'],
  ] as const)(
    'ignores held button %i on wake-up, reconnect, device switch and return of control',
    (button, action) => {
      const { input, actions, transferControl } = controls();
      const { device, sample } = attachPad(input);
      device.axes[1] = 1;
      expect(sample(button).pitchAxis).toBe(1);
      sample();
      device.connected = false;
      expect(sample(button).pitchAxis).toBe(0);
      device.connected = true;
      sample(button);
      sample();
      device.index++;
      sample(button);
      sample();
      device.id = 'DualSense Wireless Controller';
      sample(button);
      sample();
      transferControl(false);
      sample(button);
      transferControl(true);
      sample(button);
      expect(actions[action]).not.toHaveBeenCalled();
      sample();
      sample(button);
      sample(button);
      expect(actions[action]).toHaveBeenCalledOnce();
      input.dispose();
    },
  );

  it('ignores flight input inside a dialog, while paused or after a window blur', () => {
    const { input, actions, events, key, pause } = controls();
    const { device, sample } = attachPad(input);
    device.axes[1] = 1;
    vi.stubGlobal('document', { activeElement: events });
    sample();
    const dialog = vi.spyOn(events, 'closest').mockReturnValue(events);
    events.dispatchEvent(new Event('focusin'));
    key('keydown', 'KeyP');
    expect(sample(0, 12).pitchAxis).toBe(0);
    dialog.mockRestore();
    expect(sample(0, 12).pitchAxis).toBe(1);
    sample();
    pause(true);
    for (const code of ['KeyP', 'KeyG', 'KeyX']) key('keydown', code);
    expect(sample(0, 12).pitchAxis).toBe(0);
    pause(false);
    sample();
    events.dispatchEvent(new Event('blur'));
    expect(sample(0, 12).pitchAxis).toBe(0);
    events.dispatchEvent(new Event('focus'));
    expect(sample(0, 12).pitchAxis).toBe(1);
    expect(actions.onPhotograph).not.toHaveBeenCalled();
    expect(actions.onToggleAutopilot).not.toHaveBeenCalled();
    expect(actions.onCycleFlaps).not.toHaveBeenCalled();
    input.dispose();
  });

  it('merges analog gamepad axes with keyboard controls', () => {
    const gamepad = { rollAxis: 0.5, pitchAxis: -0.75, rudderAxis: 0.25, throttleAxis: 0.4 };
    expect(readManualFlightAxes(new Set(['KeyA']), gamepad)).toMatchObject({
      level: false,
      rollAxis: -0.5,
      pitchAxis: -0.75,
      rudderAxis: 0.25,
      throttleAxis: 0.4,
    });
    expect(readManualFlightAxes(new Set(), gamepad)).toMatchObject(gamepad);
  });

  it('releases queued controls and leaves keyboard, pointer and wheel to the new player', () => {
    const { input, key, actions, canvas, pointer, transferControl } = controls();
    key('keydown', 'KeyA');
    pointer('pointerdown', 5);
    transferControl(false);
    pointer('pointermove', 5, 10, 15);
    pointer('pointerdown', 7);
    expect(key('keydown', 'ArrowRight')).toBe(true);
    key('keydown', 'KeyP');
    key('keydown', 'Digit3');
    key('keydown', 'KeyG');
    expect(
      canvas.dispatchEvent(Object.assign(new Event('wheel', { cancelable: true }), { deltaY: 60 })),
    ).toBe(true);
    expect(canvas.setPointerCapture).toHaveBeenCalledExactlyOnceWith(5);
    expect(canvas.releasePointerCapture).toHaveBeenCalledExactlyOnceWith(5);
    expect(input.sampleKeys(1 / 60).size).toBe(0);
    transferControl(true);
    expect(input.sampleKeys(1 / 60).size).toBe(0);
    for (const action of Object.values(actions)) expect(action).not.toHaveBeenCalled();
    key('keydown', 'KeyP');
    expect(actions.onToggleAutopilot).toHaveBeenCalledOnce();
    input.dispose();
  });
  it('ignores IME composition for flight, navigation keys and one-shot actions', () => {
    const { events, input, actions, key } = controls();
    for (const code of ['ArrowLeft', 'KeyA', 'KeyP', 'KeyG', 'Digit2']) {
      const accepted = events.dispatchEvent(
        Object.assign(new Event('keydown', { cancelable: true }), { code, isComposing: true }),
      );
      expect(accepted, code).toBe(true);
    }
    expect(input.sampleKeys(1 / 60).size).toBe(0);
    expect(actions.onSelectCameraMode).not.toHaveBeenCalled();
    expect(actions.onToggleAutopilot).not.toHaveBeenCalled();
    expect(actions.onCycleFlaps).not.toHaveBeenCalled();
    key('keydown', 'Digit2');
    expect(actions.onSelectCameraMode).toHaveBeenCalledOnce();
    input.dispose();
  });
  it('leaves modified shortcuts to the browser and accepts physical keys on non-Latin layouts', () => {
    const { input, actions, events, key } = controls();
    for (const modifier of ['metaKey', 'ctrlKey', 'altKey']) {
      events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyP', [modifier]: true }));
    }
    events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyP', key: 'з' }));
    key('keydown', 'KeyP', true);
    key('keydown', 'KeyG');
    key('keydown', 'Digit0');
    key('keydown', 'Digit7');
    expect(actions.onSelectCameraMode).toHaveBeenCalledExactlyOnceWith('formation');
    expect(actions.onToggleAutopilot).toHaveBeenCalledOnce();
    expect(actions.onCycleFlaps).toHaveBeenCalledOnce();
    expect(key('keydown', 'ArrowDown')).toBe(false);
    expect(key('keydown', 'ArrowUp')).toBe(false);
    input.dispose();
  });
  it('routes activity numbers independently of the aircraft shot list', () => {
    const { input, actions, key } = controls();
    actions.onExperienceView.mockReturnValue(true);
    for (const digit of [6, 8, 9, 0]) key('keydown', 'Digit' + digit);
    key('keydown', 'Digit8', true);
    expect(actions.onExperienceView.mock.calls).toEqual([[6], [8], [9]]);
    expect(actions.onSelectCameraMode).not.toHaveBeenCalled();
    actions.onExperienceView.mockReturnValue(false);
    key('keydown', 'Digit8');
    key('keydown', 'Digit2');
    expect(actions.onSelectCameraMode).toHaveBeenCalledExactlyOnceWith('cockpit');
    input.dispose();
  });
  it('maps the mouse double click to the flying canvas only, ignoring drags and other controls', () => {
    const { input, pointer, actions, setMode, pause, enterCockpit, transferControl } = controls();
    const click = () => pointer('dblclick', 1, 940, 620);
    click();
    expect(actions.onInspect).toHaveBeenCalledExactlyOnceWith(0.5, -0.5);
    pointer('dblclick', 1, 940, 620, 2);
    pointer('pointerdown', 1, 940, 620);
    pointer('pointermove', 1, 966, 620);
    click();
    pointer('pointerup', 1);
    click();
    pointer('pointerdown', 1, 940, 620);
    pointer('pointerup', 1);
    pause(true);
    click();
    pause(false);
    transferControl(false);
    click();
    transferControl(true);
    setMode('walk');
    click();
    setMode(undefined);
    enterCockpit();
    click();
    expect(actions.onInspect).toHaveBeenCalledTimes(1);
    input.dispose();
    const fresh = controls();
    fresh.input.dispose();
    fresh.pointer('dblclick', 1, 620, 420);
    expect(fresh.actions.onInspect).not.toHaveBeenCalled();
  });
  it('keeps a drag with its first pointer and ignores stale movement after capture loss', () => {
    const { input, actions, canvas, pointer } = controls();
    pointer('pointerdown', 3, 50, 100, 1);
    pointer('pointerdown', 1, 51, 74);
    pointer('pointerdown', 2, 141, 480);
    pointer('pointermove', 2, 155, 481);
    pointer('pointerup', 2);
    pointer('pointermove', 1, 49, 84);
    pointer('lostpointercapture', 1);
    pointer('pointermove', 1, 50, 87);
    expect(canvas.setPointerCapture).toHaveBeenCalledExactlyOnceWith(1);
    expect(actions.onPointerDrag).toHaveBeenCalledExactlyOnceWith(-2, 10);
    input.dispose();
  });
  it('releases a drag on cancel, focus loss or disposal even when synthetic capture fails', () => {
    const { input, actions, events, pointer, canvas } = controls();
    canvas.setPointerCapture.mockImplementationOnce(() => {
      throw new Error('Synthetic event');
    });
    canvas.releasePointerCapture.mockImplementationOnce(() => {
      throw new Error('Not captured');
    });
    pointer('pointerdown', 1);
    pointer('pointermove', 1, 13, 22);
    pointer('pointercancel', 1);
    pointer('pointermove', 1, 18, 40);
    pointer('pointerdown', 4);
    events.dispatchEvent(new Event('blur'));
    pointer('pointermove', 4, 65, 81);
    pointer('pointerdown', 6);
    input.dispose();
    pointer('pointerdown', 7);
    pointer('pointermove', 7, 50, 90);
    expect(canvas.releasePointerCapture.mock.calls).toEqual([[1], [4], [6]]);
    expect(actions.onPointerDrag).toHaveBeenCalledExactlyOnceWith(13, 22);
  });
  it('reserves the secondary button for chase panning and releases it on a view change', () => {
    const { input, canvas, actions, pointer, enterCockpit, pause } = controls();
    const menu = () =>
      canvas.dispatchEvent(
        Object.assign(new Event('contextmenu', { cancelable: true }), { button: 2 }),
      );
    pause(true);
    pointer('pointerdown', 3, 110, 70, 2);
    expect(menu()).toBe(false);
    pointer('pointermove', 3, 150, 54);
    enterCockpit();
    pointer('pointermove', 3, 180, 32);
    pointer('pointerdown', 1, 0, 50, 2);
    pointer('pointermove', 1, 20, 60);
    expect(menu()).toBe(true);
    expect(actions.onPointerPan).toHaveBeenCalledExactlyOnceWith(0.05, -0.02);
    expect(actions.onPointerDrag).not.toHaveBeenCalled();
    expect(canvas.releasePointerCapture).toHaveBeenCalledExactlyOnceWith(3);
    input.dispose();
  });
  it('only captures the wheel for exterior views while bound', () => {
    const { canvas, actions, input, enterCockpit } = controls();
    const wheel = () =>
      canvas.dispatchEvent(
        Object.assign(new Event('wheel', { cancelable: true }), { deltaY: -128 }),
      );
    expect(wheel()).toBe(false);
    enterCockpit();
    expect(wheel()).toBe(true);
    input.dispose();
    expect(wheel()).toBe(true);
    expect(actions.onWheelZoom).toHaveBeenCalledExactlyOnceWith(-128);
  });
  it('keeps a short tap for one simulation step even across a zero-time redraw', () => {
    const { input, key } = controls();
    key('keydown', 'KeyD');
    key('keyup', 'KeyD');
    input.sampleKeys(0);
    expect(input.sampleKeys(1 / 30).has('KeyD')).toBe(true);
    expect(input.sampleKeys(1 / 30).size).toBe(0);
    input.dispose();
  });
  it('discards queued turns when focus moves into a text field', () => {
    const { input, key, events } = controls();
    key('keydown', 'KeyD');
    events.tagName = 'INPUT';
    events.dispatchEvent(new Event('focusin'));
    key('keydown', 'KeyA');
    events.tagName = 'BODY';
    expect(input.sampleKeys(1 / 60).size).toBe(0);
    input.dispose();
  });
  it('does not replay a paused tap or a held key after leaving the window', () => {
    const { input, key, events, pause } = controls();
    key('keydown', 'KeyA');
    pause(true);
    input.sampleKeys(0);
    key('keydown', 'KeyE');
    key('keyup', 'KeyE');
    pause(false);
    expect(input.sampleKeys(1 / 30).size).toBe(0);
    key('keydown', 'ArrowLeft');
    events.dispatchEvent(new Event('blur'));
    key('keydown', 'ArrowLeft', true);
    expect(input.sampleKeys(1 / 30).size).toBe(0);
    key('keydown', 'KeyQ');
    input.clear();
    expect(input.sampleKeys(1 / 30).size).toBe(0);
    input.dispose();
    key('keydown', 'KeyD');
    expect(input.sampleKeys(1 / 30).size).toBe(0);
  });
});

function withLock(initial: 'walk' | 'swim' = 'swim') {
  const owner = Object.assign(new EventTarget(), {
    pointerLockElement: null as HTMLElement | null,
    activeElement: null as HTMLElement | null,
    exitPointerLock: vi.fn<() => void>(() => {
      owner.pointerLockElement = null;
      owner.dispatchEvent(new Event('pointerlockchange'));
    }),
  });
  vi.stubGlobal('document', owner);
  const handlers = controls(initial);
  const { canvas } = handlers;
  const request = vi.fn<() => Promise<void>>(() => {
    owner.pointerLockElement = canvas;
    owner.dispatchEvent(new Event('pointerlockchange'));
    return Promise.resolve();
  });
  Object.assign(canvas, { requestPointerLock: request });
  const click = (pointerType = 'mouse') =>
    canvas.dispatchEvent(Object.assign(new Event('click'), { button: 0, pointerType }));
  const move = () =>
    owner.dispatchEvent(Object.assign(new Event('mousemove'), { movementX: 7, movementY: -9 }));
  return { ...handlers, owner, request, click, move };
}

describe('character input bindings', () => {
  it.each(['KeyC', 'KeyR'])('reserves %s only while actively swimming', (code) => {
    const { input, key, pause, events, setMode, transferControl } = controls();
    expect(key('keydown', code)).toBe(true);
    setMode('walk');
    expect(key('keydown', code)).toBe(true);
    setMode('swim');
    pause(true);
    expect(key('keydown', code)).toBe(true);
    pause(false);
    transferControl(false);
    expect(key('keydown', code)).toBe(true);
    transferControl(true);
    events.tagName = 'INPUT';
    expect(key('keydown', code)).toBe(true);
    events.tagName = 'BODY';
    const button = vi
      .spyOn(events, 'closest')
      .mockImplementation((selector: string) => (selector.includes('button') ? events : null));
    expect(key('keydown', code)).toBe(true);
    button.mockRestore();
    for (const modifier of ['ctrlKey', 'metaKey', 'altKey', 'isComposing']) {
      expect(
        events.dispatchEvent(
          Object.assign(new Event('keydown', { cancelable: true }), { code, [modifier]: true }),
        ),
      ).toBe(true);
    }
    expect(input.sampleKeys(1 / 60).size).toBe(0);
    key('keydown', 'ShiftLeft');
    expect(key('keydown', code)).toBe(false);
    expect(key('keydown', code, true)).toBe(false);
    key('keyup', code);
    key('keyup', 'ShiftLeft');
    input.sampleKeys(0);
    expect(input.sampleKeys(1 / 60)).toEqual(new Set([code, 'ShiftLeft']));
    expect(input.sampleKeys(1 / 60).size).toBe(0);
    input.dispose();
    expect(key('keydown', code)).toBe(true);
  });
  it('keeps shifted strafes as short taps and keeps activity photo keys available', () => {
    const { input, key, actions } = controls('walk');
    actions.onExperienceView.mockReturnValue(true);
    key('keydown', 'KeyA');
    key('keydown', 'ShiftRight');
    key('keyup', 'KeyA');
    key('keyup', 'ShiftRight');
    key('keydown', 'Digit3');
    expect(actions.onExperienceView).toHaveBeenCalledExactlyOnceWith(3);
    expect(actions.onSelectCameraMode).not.toHaveBeenCalled();
    expect(input.sampleKeys(1 / 60)).toEqual(new Set(['KeyA', 'ShiftRight']));
    input.dispose();
  });
  it('locks on a primary mouse click only and releases without consuming Escape before the stage', () => {
    const { input, key, request, actions, owner, click, move, pointer, setMode } = withLock('walk');
    setMode(undefined);
    click();
    setMode('walk');
    click('touch');
    pointer('pointerdown', 1, 1, 1);
    pointer('pointermove', 1, 7, 3);
    pointer('pointerup', 1);
    click();
    expect(request).not.toHaveBeenCalled();
    expect(actions.onPointerDrag).toHaveBeenCalledExactlyOnceWith(6, 2);
    pointer('pointerdown', 2);
    pointer('pointermove', 2, 1, 0);
    pointer('pointerup', 2);
    click();
    expect(request).toHaveBeenCalledOnce();
    move();
    expect(actions.onPointerDrag).toHaveBeenLastCalledWith(7, -9);
    expect(key('keydown', 'Escape')).toBe(true);
    expect(owner.exitPointerLock).toHaveBeenCalledOnce();
    move();
    expect(actions.onPointerDrag).toHaveBeenCalledTimes(3);
    expect(key('keydown', 'Escape')).toBe(true);
    input.dispose();
  });
  it.each(['blur', 'paused', 'dialog', 'transfer', 'exit', 'dispose', 'native'])(
    'releases character look and held movement on %s',
    (reason) => {
      const { input, key, click, events, actions, owner, move, pause, transferControl, setMode } =
        withLock();
      click();
      key('keydown', 'KeyW');
      key('keydown', 'KeyC');
      if (reason === 'blur') events.dispatchEvent(new Event('blur'));
      if (reason === 'paused') pause(true);
      if (reason === 'dialog') {
        vi.spyOn(events, 'closest').mockReturnValue(events);
        events.dispatchEvent(new Event('focusin'));
      }
      if (reason === 'transfer') transferControl(false);
      if (reason === 'exit') {
        actions.onAircraftAction.mockImplementationOnce(() => setMode(undefined));
        key('keydown', 'KeyF');
      }
      if (reason === 'dispose') input.dispose();
      if (reason === 'native') owner.exitPointerLock();
      expect(input.sampleKeys(0).size).toBe(0);
      expect(owner.exitPointerLock).toHaveBeenCalledOnce();
      expect(owner.pointerLockElement).toBeNull();
      move();
      expect(actions.onPointerDrag).not.toHaveBeenCalled();
      input.dispose();
    },
  );
  it('continues to accept drag after a failed lock request and discards late grants', async () => {
    const { input, actions, click, request, owner, canvas, pointer } = withLock();
    request.mockImplementationOnce(() => {
      throw new Error('unsupported');
    });
    click();
    request.mockRejectedValueOnce(new Error('blocked'));
    click();
    await Promise.resolve();
    pointer('pointerdown', 1);
    pointer('pointermove', 1, 3, -8);
    pointer('pointerup', 1);
    expect(actions.onPointerDrag).toHaveBeenCalledExactlyOnceWith(3, -8);
    pointer('pointerdown', 2);
    pointer('pointerup', 2);
    request.mockImplementationOnce(async () => {
      await Promise.resolve();
      owner.pointerLockElement = canvas;
    });
    click();
    input.dispose();
    await Promise.resolve();
    await Promise.resolve();
    expect(owner.exitPointerLock).toHaveBeenCalledOnce();
    expect(owner.pointerLockElement).toBeNull();
  });
});
