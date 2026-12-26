import { afterEach, describe, expect, it, vi } from 'vitest';
import { yieldToMain } from '@engine/three/asset-loader';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('flight startup', () => {
  it('yields to the next frame and clears the fallback', async () => {
    vi.useFakeTimers();
    const request = vi.fn<typeof requestAnimationFrame>().mockReturnValue(9);
    vi.stubGlobal('requestAnimationFrame', request);
    const ready = yieldToMain();
    request.mock.calls[0]![0](16);
    await ready;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('continues loading and cancels a suspended frame in a covered window', async () => {
    vi.useFakeTimers();
    const cancel = vi.fn<typeof cancelAnimationFrame>();
    vi.stubGlobal('requestAnimationFrame', () => 9);
    vi.stubGlobal('cancelAnimationFrame', cancel);
    const ready = yieldToMain();
    vi.advanceTimersByTime(250);
    await ready;
    expect(cancel).toHaveBeenCalledExactlyOnceWith(9);
    expect(vi.getTimerCount()).toBe(0);
  });
});
