import { afterEach, describe, expect, it, vi } from 'vitest';
import { isTouchDevice, touchFlightInput } from '@/platform/touch-input';
import { readManualFlightAxes } from '@/simulation/flight-input';

afterEach(() => {
  touchFlightInput.reset();
  vi.unstubAllGlobals();
});

describe('touch flight input', () => {
  it('starts neutral and combines touch axes with keyboard input', () => {
    expect(touchFlightInput.sample()).toEqual({ roll: 0, pitch: 0, throttle: 0 });
    touchFlightInput.set({ roll: 0.5, pitch: -0.25, throttle: 1 });
    expect(readManualFlightAxes(new Set(['ArrowRight', 'ArrowUp']))).toMatchObject({
      rollAxis: 1,
      pitchAxis: 0.75,
      throttleAxis: 1,
    });
  });

  it('resets held touch axes', () => {
    touchFlightInput.set({ roll: -1, pitch: 1, throttle: -1 });
    touchFlightInput.reset();
    expect(readManualFlightAxes(new Set())).toMatchObject({
      rollAxis: 0,
      pitchAxis: 0,
      throttleAxis: 0,
    });
  });

  it('detects coarse pointers without requiring touch event support', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(isTouchDevice()).toBe(true);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    expect(isTouchDevice()).toBe(false);
  });
});
