import { expect, it, vi } from 'vitest';
import { flightRecordings } from '@/audio/flight-recordings';
import { listenerMix, type AirframeMix } from '@/audio/listener-mix';
import { RECORDINGS } from '@/config/audio-profiles';

function listener(id: AirframeMix['aircraft']) {
  return listenerMix(
    id,
    'cockpit',
    { weather: 'sky-clear', rpm: 0, throttle: 0.6, iasKt: 70, stall: false },
    0,
    0,
  );
}

it('mutes air and weather in orbit and restores them for atmospheric flight', () => {
  const storm = { weather: 'imc-storm', rpm: 0, throttle: 0.6, iasKt: 14000, stall: true } as const;
  const orbital = listenerMix('selene', 'chase', storm, 1, 0);
  expect(orbital).toMatchObject({ atmosphere: false, stall: false, rain: 0, speed: 0 });
  const resumed = listenerMix('corona', 'chase', storm, 1, 0);
  expect(resumed).toMatchObject({ atmosphere: true, rain: 1 });
  expect(resumed.speed).toBeGreaterThan(0);
});

it('only requests clips used by the selected vehicle, even after repeated switches', ({
  onTestFinished,
}) => {
  const fetch = vi
    .fn<(url: string, options?: RequestInit) => Promise<Response>>()
    .mockResolvedValue(new Response(null, { status: 404 }));
  vi.stubGlobal('fetch', fetch);
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  const output = {} as AudioNode;
  const ctx = {
    createGain: () => ({ gain: { value: 0 }, connect() {} }),
    createBufferSource: () => ({ connect() {} }),
  } as unknown as AudioContext;
  const clips = flightRecordings(ctx, output, output, []);
  const requested = () => fetch.mock.calls.map(([url]) => url.split('/').slice(-2).join('/'));
  clips.update(0, listener('vesper'), 0);
  clips.update(1, listener(null), 0);
  expect(fetch).not.toHaveBeenCalled();
  clips.update(2, listener('sr22t'), 0);
  clips.update(3, listener('vesper'), 0);
  clips.update(4, listener('sr22t'), 0);
  expect(requested()).toEqual([RECORDINGS.piston]);
  clips.update(5, listener('c-17'), 0);
  clips.update(6, listener('c-17'), 1);
  clips.update(7, listener('vesper'), 0);
  clips.update(8, listener('c-17'), 1);
  expect(requested()).toEqual([RECORDINGS.piston, RECORDINGS.cabin, RECORDINGS.flaps]);
  clips.dispose();
  for (const [, options] of fetch.mock.calls) expect(options?.signal?.aborted).toBe(true);
});
