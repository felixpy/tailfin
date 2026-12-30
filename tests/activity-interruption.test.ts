// @vitest-environment jsdom
import { act, cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TelemetryStore } from '@engine/core/telemetry';
import { ViewportControlStore } from '@engine/core/viewport-controls';
import { useStageBridge } from '@/app/use-stage-bridge';
import type { AircraftActionStatus } from '@/gameplay/aircraft-action';
import type { CharacterButton } from '@/gameplay/expedition';
import { bindFlightInputListeners } from '@/simulation/flight-input';
import { useInputSource } from '@/ui/use-input-source';
import { Navigation } from '@/plugins/sdk/deck/navigation';
import { board } from '@/plugins/sdk/deck/floor';
import { station } from '@/plugins/sdk/deck/plan';

const key = (code: string, target: EventTarget = window) =>
  fireEvent.keyDown(target as HTMLElement, { code, key: code });

function session(mode: 'walk' | 'swim' | 'flight' = 'walk') {
  const viewportControls = new ViewportControlStore();
  const telemetry = new TelemetryStore();
  const reset = vi.fn<() => void>();
  const open = vi.fn<(value: boolean | ((before: boolean) => boolean)) => void>();
  const end = vi.fn<() => void>();
  const characterButton = vi.fn<CharacterButton>(() => false);
  viewportControls.registerResetHandler(reset);
  const actor = {};
  const playing = mode !== 'flight';
  const state: AircraftActionStatus = {
    following: playing,
    elapsedSeconds: 0,
    busy: false,
    ...(playing && { activeExperience: mode === 'swim' ? 'pool' : 'quarters' }),
  };
  const get = vi.fn<() => AircraftActionStatus>(() => state);
  viewportControls.registerDirectorActions({
    getAircraftAction: get,
    characterButton,
    endExperience: end,
  });
  renderHook(() =>
    useStageBridge({ viewportControls, telemetry, setControlsOpen: open, setHudVisible: () => {} }),
  );
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  let lock: HTMLElement | null = null;
  const change = () => document.dispatchEvent(new Event('pointerlockchange'));
  const unlock = vi.fn<() => void>(() => {
    lock = null;
    change();
  });
  Object.defineProperties(document, {
    pointerLockElement: { configurable: true, get: () => lock },
    exitPointerLock: { configurable: true, value: unlock },
  });
  canvas.requestPointerLock = vi.fn<() => Promise<void>>(() => {
    lock = canvas;
    change();
    return Promise.resolve();
  });
  const controls = {
    onAircraftAction: vi.fn<() => void>(),
    onActivityBack: vi.fn<() => void>(),
    onToggleAutopilot: vi.fn<() => void>(),
    onCycleFlaps: vi.fn<() => void>(),
    onSelectCameraMode: vi.fn<() => void>(),
    onExperienceView: vi.fn<(id: number) => boolean>(() => playing),
    onPointerDrag: vi.fn<() => void>(),
    onCycleCameraMode: vi.fn<() => void>(),
  };
  const input = bindFlightInputListeners({
    domElement: canvas,
    getMotionTarget: () => (playing ? actor : undefined),
    getLocomotion: () => (mode === 'flight' ? undefined : mode),
    getCameraMode: () => (playing ? 'action' : 'chase'),
    isPaused: () => viewportControls.state.paused,
    isDisposed: () => false,
    characterButton,
    ...controls,
    onWheelZoom: () => {},
  });
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const device = { index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons };
  vi.stubGlobal('navigator', { getGamepads: () => [device] });
  return {
    open,
    get,
    end,
    reset,
    input,
    characterButton,
    controls,
    state,
    canvas,
    unlock,
    viewportControls,
    enterPool() {
      mode = 'swim';
      get.mockReturnValue({ ...state, activeExperience: 'pool' });
    },
    pad: (...pressed: number[]) => {
      buttons.forEach((button, i) => {
        button.pressed = pressed.includes(i);
        button.value = Number(button.pressed);
      });
      return input.sampleGamepad();
    },
    [Symbol.dispose]() {
      input.dispose();
      canvas.remove();
      Reflect.deleteProperty(document, 'pointerLockElement');
      Reflect.deleteProperty(document, 'exitPointerLock');
    },
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Activity interruption at the input boundary', () => {
  it.each(['keyboard', 'native'] as const)(
    'opens exactly once after %s Escape in pointer lock',
    (source) => {
      using s = session();
      fireEvent.click(s.canvas);
      expect(document.pointerLockElement).toBe(s.canvas);
      key('KeyW');
      s.characterButton.mockImplementation((command) => command === 'absorb');
      key('KeyC');
      expect(s.characterButton).toHaveBeenCalledWith('absorb', true);
      if (source === 'keyboard') key('Escape');
      else s.unlock();
      expect(s.open).toHaveBeenCalledExactlyOnceWith(true);
      expect(s.unlock).toHaveBeenCalledOnce();
      expect(s.input.sampleKeys(1 / 60).size).toBe(0);
      expect(s.characterButton).toHaveBeenLastCalledWith('absorb', false);
      fireEvent.mouseMove(document, { movementX: 14, movementY: 20 });
      expect(s.controls.onPointerDrag).not.toHaveBeenCalled();
    },
  );
  it('keeps pointer buttons out of character commands with or without mouse lock', () => {
    using s = session();
    s.characterButton.mockReturnValue(true);
    const clickButtons = () => {
      for (const button of [0, 2]) {
        const event = { button, pointerId: 1, clientX: 30, clientY: 15 };
        fireEvent(s.canvas, Object.assign(new Event('pointerdown'), event));
        fireEvent.mouseDown(s.canvas, { button });
        fireEvent(s.canvas, Object.assign(new Event('pointerup'), event));
        fireEvent.mouseUp(s.canvas, { button });
      }
    };
    clickButtons();
    fireEvent.click(s.canvas);
    expect(document.pointerLockElement).toBe(s.canvas);
    clickButtons();
    expect(s.characterButton).not.toHaveBeenCalled();
    expect(s.controls.onAircraftAction).not.toHaveBeenCalled();
  });
  it('does not turn an intentional release for a pause, dialog or scene transition into a second Escape', () => {
    using s = session();
    fireEvent.click(s.canvas);
    s.viewportControls.setPaused(true);
    expect(document.pointerLockElement).toBeNull();
    s.viewportControls.setPaused(false);
    fireEvent.click(s.canvas);
    s.input.clear();
    expect(s.open).not.toHaveBeenCalled();
  });
  it('opens the activity menu directly at the writing desk', () => {
    using s = session();
    const nav = new Navigation(false, board(false, []), ['pool'], () => {});
    s.get.mockImplementation(() => ({ ...s.state, habitat: nav.status }));
    nav.placeAt(1, 0, -Math.PI / 2, 0, 66);
    expect(nav.status.interaction).toBeUndefined();
    key('Escape');
    expect(s.characterButton).not.toHaveBeenCalledWith('back', true);
    expect(s.open).toHaveBeenCalledExactlyOnceWith(true);
  });
  it('puts away the scope or closes the lift directory before opening the activity menu', () => {
    using s = session();
    const nav = new Navigation(false, board(false, []), ['pool'], () => {});
    s.get.mockImplementation(() => ({ ...s.state, habitat: nav.status }));
    s.characterButton.mockImplementation((k, v) => nav.button(k, v));
    nav.placeAt(0, -1.7, 0, 0, 66);
    nav.use();
    expect(nav.scope).toBeGreaterThan(0);
    key('Escape');
    expect(nav.scope).toBe(0);
    nav.placeAt(station.liftX, 15, 0, 0, 66);
    nav.use();
    expect(nav.status.floor).toBe('pool');
    key('Escape');
    expect(nav.status.floor).toBeUndefined();
    expect(s.open).not.toHaveBeenCalled();
    key('Escape');
    expect(s.open).toHaveBeenCalledExactlyOnceWith(true);
  });
  it('returns from a pending inter-ship destination without starting travel or opening a loop', () => {
    using s = session();
    s.get.mockReturnValue({
      ...s.state,
      activeExperience: 'elevator',
      destinations: [
        {
          id: 'sky-gate',
          code: 'A',
          altitudeM: 2000,
          durationS: 83,
          name: { en: 'Gate' },
          image: '',
        },
      ],
    });
    key('Escape');
    expect(s.end).toHaveBeenCalledOnce();
    expect(s.open).not.toHaveBeenCalled();
    expect(s.controls.onAircraftAction).not.toHaveBeenCalled();
  });
  it('leaves controlled dialogs and text entry to their owner', () => {
    using s = session();
    const dialog = document.createElement('dialog');
    dialog.open = true;
    const field = document.createElement('input');
    dialog.append(field);
    document.body.append(dialog);
    try {
      key('Escape', field);
      key('KeyF', field);
      key('KeyB', dialog);
      key('Digit1', dialog);
      key('Escape');
      expect(s.characterButton).not.toHaveBeenCalled();
      expect(s.controls.onExperienceView).not.toHaveBeenCalled();
      expect(s.open).not.toHaveBeenCalled();
      expect(s.controls.onSelectCameraMode).not.toHaveBeenCalled();
      expect(s.controls.onAircraftAction).not.toHaveBeenCalled();
    } finally {
      dialog.remove();
    }
    key('Escape');
    expect(s.open).toHaveBeenCalledExactlyOnceWith(true);
  });
  it('lets a trampoline consume C and LB, falling back to menu and yaw if declined', () => {
    using s = session();
    s.characterButton.mockImplementation(
      (command) => command === 'absorb' || command === 'technique',
    );
    expect(key('KeyC')).toBe(false);
    fireEvent.keyDown(window, { code: 'KeyC', repeat: true });
    fireEvent.keyUp(window, { code: 'KeyC' });
    expect(s.characterButton.mock.calls).toEqual([
      ['absorb', true],
      ['absorb', false],
    ]);
    expect(s.open).not.toHaveBeenCalled();
    s.pad();
    expect(s.pad(4).rudderAxis).toBe(0);
    expect(s.characterButton).toHaveBeenLastCalledWith('absorb', true);
    s.pad();
    expect(s.characterButton).toHaveBeenLastCalledWith('absorb', false);
    s.pad(3);
    expect(s.characterButton).toHaveBeenLastCalledWith('technique', true);
    expect(s.controls.onCycleCameraMode).not.toHaveBeenCalled();
    s.pad();
    s.characterButton.mockReturnValue(false);
    expect(s.pad(4).rudderAxis).toBe(-1);
    expect(s.pad(5).rudderAxis).toBe(1);
    key('KeyC');
    expect(s.open).toHaveBeenCalledOnce();
  });
  it('keeps absorb held until both C and LB release', () => {
    using s = session();
    s.characterButton.mockImplementation((command) => command === 'absorb');
    s.pad();
    key('KeyC');
    s.pad(4);
    fireEvent.keyUp(window, { code: 'KeyC' });
    expect(s.characterButton).not.toHaveBeenCalledWith('absorb', false);
    s.pad();
    expect(s.characterButton).toHaveBeenLastCalledWith('absorb', false);
  });
  it('keeps C as a dive when swimming even if another pilot accepts absorb', () => {
    using s = session('swim');
    s.characterButton.mockImplementation((command) => command === 'absorb');
    key('KeyC');
    expect(s.input.sampleKeys(1 / 60)).toEqual(new Set(['KeyC']));
    s.pad();
    s.pad(4);
    expect(s.characterButton).not.toHaveBeenCalledWith('absorb', true);
    expect(s.open).not.toHaveBeenCalled();
  });
  it('pauses an activity on Space once per press without ending it', () => {
    using s = session();
    key('KeyW');
    expect(key('Space')).toBe(false);
    fireEvent.keyDown(window, { code: 'Space', repeat: true });
    expect(s.open).toHaveBeenCalledExactlyOnceWith(true);
    expect(s.input.sampleKeys(1 / 60).size).toBe(0);
    expect(s.controls.onAircraftAction).not.toHaveBeenCalled();
  });
  it('ignores flight shortcuts in the activity and reserves F for interaction', () => {
    using s = session();
    for (const code of ['KeyR', 'KeyP', 'KeyG', 'KeyX']) key(code);
    expect(s.reset).not.toHaveBeenCalled();
    expect(s.open).not.toHaveBeenCalled();
    expect(s.viewportControls.state.paused).toBe(false);
    expect(s.controls.onToggleAutopilot).not.toHaveBeenCalled();
    expect(s.controls.onCycleFlaps).not.toHaveBeenCalled();
    expect(s.characterButton).toHaveBeenCalledExactlyOnceWith('technique', true);
    key('KeyV');
    expect(s.controls.onAircraftAction).not.toHaveBeenCalled();
    key('KeyF');
    fireEvent.keyDown(window, { code: 'KeyF', repeat: true });
    expect(s.controls.onAircraftAction).toHaveBeenCalledOnce();
  });
  it('sends digits to views and only X to technique, leaving other shortcuts available', () => {
    using s = session();
    s.characterButton.mockReturnValue(true);
    for (const code of ['KeyM', 'KeyN', 'KeyY', 'KeyG', 'Digit1', 'Digit2', 'Digit3']) {
      expect(key(code)).toBe(true);
      fireEvent.keyUp(window, { code });
    }
    expect(s.controls.onExperienceView.mock.calls).toEqual([[1], [2], [3]]);
    expect(s.characterButton).not.toHaveBeenCalled();
    expect(key('KeyX')).toBe(false);
    fireEvent.keyUp(window, { code: 'KeyX' });
    expect(s.characterButton.mock.calls).toEqual([
      ['technique', true],
      ['technique', false],
    ]);
  });
  it('preserves swimming triggers and yaw independently of gamepad character actions', () => {
    using s = session('swim');
    s.characterButton.mockReturnValue(true);
    s.pad();
    expect(s.pad(0, 2, 5, 7, 8)).toMatchObject({ throttleAxis: 1, rudderAxis: 1 });
    expect(s.pad(4, 6)).toMatchObject({ throttleAxis: -1, rudderAxis: -1 });
    expect(s.characterButton).not.toHaveBeenCalled();
    expect(s.controls.onToggleAutopilot).not.toHaveBeenCalled();
    expect(s.controls.onCycleFlaps).not.toHaveBeenCalled();
  });
  it('tracks actual device changes without rendering on held or idle samples or scripted clicks', () => {
    using s = session();
    const render = vi.fn<typeof useInputSource>(useInputSource);
    const { result } = renderHook(render);
    const pad = (...inputs: number[]) =>
      act(() => {
        s.pad(...inputs);
      });
    pad();
    expect(result.current).toBe('keyboard');
    pad(0);
    expect(result.current).toBe('gamepad');
    const renders = render.mock.calls.length;
    pad(0);
    pad();
    pad();
    fireEvent.click(document.body);
    expect(render).toHaveBeenCalledTimes(renders);
    for (const keyboard of [
      () => key('KeyW'),
      () => fireEvent.mouseDown(document.body),
      () => fireEvent.pointerDown(document.body, { pointerType: 'touch' }),
      () => fireEvent.wheel(document.body, { deltaY: 10 }),
      () => fireEvent.mouseMove(document.body, { clientX: 33 }),
    ]) {
      pad(0);
      expect(result.current).toBe('gamepad');
      keyboard();
      pad(0);
      pad();
      expect(result.current).toBe('keyboard');
    }
    pad(0);
    fireEvent(window, Object.assign(new Event('gamepaddisconnected'), { gamepad: { index: 0 } }));
    expect(result.current).toBe('keyboard');
  });
  it('pauses on lost focus, releases queued touches and clears held movement', () => {
    using s = session('swim');
    key('KeyR');
    s.input.holdMovement('forward');
    expect(s.input.sampleKeys(1 / 60)).toEqual(new Set(['KeyR', 'KeyW']));
    expect(s.reset).not.toHaveBeenCalled();
    expect(s.open).not.toHaveBeenCalled();
    fireEvent.blur(window);
    expect(s.open).toHaveBeenCalledExactlyOnceWith(true);
    s.viewportControls.setPaused(true);
    key('Digit1');
    key('KeyF');
    fireEvent.focus(window);
    s.viewportControls.setPaused(false);
    expect(s.controls.onSelectCameraMode).not.toHaveBeenCalled();
    expect(s.controls.onExperienceView).not.toHaveBeenCalled();
    expect(s.controls.onAircraftAction).not.toHaveBeenCalled();
    expect(s.input.sampleKeys(1 / 60).size).toBe(0);
  });
  it('gives Start priority over held actions and blocks a held menu cancel until rearmed', () => {
    using s = session();
    s.characterButton.mockImplementation((k) => k === 'absorb');
    s.pad();
    s.pad(4, 7);
    expect(s.characterButton).toHaveBeenCalledWith('absorb', true);
    s.pad(9, 4, 7);
    expect(s.open).toHaveBeenCalledExactlyOnceWith(true);
    expect(s.characterButton).toHaveBeenLastCalledWith('absorb', false);
    s.viewportControls.setPaused(true);
    s.pad(1, 4, 7);
    s.viewportControls.setPaused(false);
    expect(s.pad(1, 4, 7).throttleAxis).toBe(0);
    expect(s.controls.onActivityBack).not.toHaveBeenCalled();
    s.pad();
    s.characterButton.mockClear();
    s.pad(1, 4, 7);
    expect(s.controls.onActivityBack).toHaveBeenCalledOnce();
    expect(s.characterButton).not.toHaveBeenCalledWith('absorb', true);
    s.pad();
    s.pad(4, 7);
    expect(s.characterButton).toHaveBeenLastCalledWith('absorb', true);
  });
  it('requires a fresh D-pad action press after the menu and after switching to a new activity', () => {
    using s = session();
    s.pad();
    s.pad(13);
    expect(s.controls.onAircraftAction).toHaveBeenCalledOnce();
    s.viewportControls.setPaused(true);
    s.pad(13);
    s.enterPool();
    s.viewportControls.setPaused(false);
    s.pad(13);
    s.pad(13);
    expect(s.controls.onAircraftAction).toHaveBeenCalledOnce();
    s.pad();
    s.pad(13);
    s.pad(13);
    expect(s.controls.onAircraftAction).toHaveBeenCalledTimes(2);
  });
  it('can pause again with Start even while the trigger is waiting for a release', () => {
    using s = session('swim');
    s.characterButton.mockReturnValue(true);
    s.viewportControls.setPaused(true);
    s.viewportControls.setPaused(false);
    expect(s.pad(7).throttleAxis).toBe(0);
    s.pad(9, 7);
    expect(s.open).toHaveBeenCalledExactlyOnceWith(true);
    expect(s.characterButton).not.toHaveBeenCalled();
  });
  it('clears movement on a hidden tab even without a window blur event', () => {
    using s = session();
    key('KeyW');
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    try {
      document.dispatchEvent(new Event('visibilitychange'));
      expect(s.open).toHaveBeenCalledExactlyOnceWith(true);
      expect(s.input.sampleKeys(1 / 60).size).toBe(0);
    } finally {
      Reflect.deleteProperty(document, 'hidden');
    }
  });
  it('leaves normal flight shortcuts intact and only pauses on blur in activities', () => {
    using s = session('flight');
    key('KeyR');
    expect(s.reset).toHaveBeenCalledOnce();
    key('KeyP');
    expect(s.controls.onToggleAutopilot).toHaveBeenCalledOnce();
    key('Space');
    expect(s.viewportControls.state.paused).toBe(true);
    key('Space');
    expect(s.viewportControls.state.paused).toBe(false);
    fireEvent.blur(window);
    expect(s.open).not.toHaveBeenCalled();
  });
});
