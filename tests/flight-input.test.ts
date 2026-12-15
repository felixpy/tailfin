import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindFlightInputListeners, readManualFlightAxes } from '@/simulation/flight-input';

function controls() {
  class FocusTarget extends EventTarget {
    tagName = 'BODY';
    closest() {
      return null;
    }
  }
  const events = new FocusTarget();
  const canvas = Object.assign(new EventTarget() as HTMLElement, {
    setPointerCapture: vi.fn<(pointerId: number) => void>(),
    releasePointerCapture: vi.fn<(pointerId: number) => void>(),
  });
  let cockpit = false;
  let paused = false;
  let controlled = true;
  vi.stubGlobal('window', events);
  vi.stubGlobal('HTMLElement', FocusTarget);
  type Bindings = Parameters<typeof bindFlightInputListeners>[0];
  const actions = {
    onSelectCameraMode: vi.fn<Bindings['onSelectCameraMode']>(),
    onToggleAutopilot: vi.fn<Bindings['onToggleAutopilot']>(),
    onCycleFlaps: vi.fn<Bindings['onCycleFlaps']>(),
    onPointerDrag: vi.fn<Bindings['onPointerDrag']>(),
    onWheelZoom: vi.fn<Bindings['onWheelZoom']>(),
  };
  const input = bindFlightInputListeners({
    domElement: canvas,
    isDisposed: () => false,
    isControlled: () => controlled,
    isPaused: () => paused,
    getCameraMode: () => (cockpit ? 'cockpit' : 'chase'),
    ...actions,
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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('flight input sampling', () => {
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
  it('keeps a drag with its first pointer and ignores stale movement after capture loss', () => {
    const { input, actions, canvas, pointer } = controls();
    pointer('pointerdown', 3, 50, 100, 2);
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
  it('maps W/S and Up/Down to flight-sim pitch and Shift/Control to throttle', () => {
    expect(readManualFlightAxes(new Set(['KeyW']))).toMatchObject({
      pitchAxis: -1,
      throttleAxis: 0,
    });
    expect(readManualFlightAxes(new Set(['ArrowUp']))).toMatchObject({
      pitchAxis: -1,
      throttleAxis: 0,
    });
    expect(readManualFlightAxes(new Set(['KeyS']))).toMatchObject({
      pitchAxis: 1,
      throttleAxis: 0,
    });
    expect(readManualFlightAxes(new Set(['ArrowDown']))).toMatchObject({
      pitchAxis: 1,
      throttleAxis: 0,
    });
    expect(readManualFlightAxes(new Set(['ShiftLeft']))).toMatchObject({
      pitchAxis: 0,
      throttleAxis: 1,
    });
    expect(readManualFlightAxes(new Set(['ControlLeft']))).toMatchObject({
      pitchAxis: 0,
      throttleAxis: -1,
    });

    const { input, events } = controls();
    events.dispatchEvent(
      Object.assign(new Event('keydown', { cancelable: true }), {
        code: 'ControlLeft',
        ctrlKey: true,
      }),
    );
    expect(readManualFlightAxes(input.sampleKeys(1 / 60)).throttleAxis).toBe(-1);
    input.dispose();
  });
});
