import { afterEach, expect, it, vi } from 'vitest';
import { withBaseUrl } from '@engine/core/asset-url';
import { preferences } from '@/platform/storage/preferences';
import { ViewportControlStore } from '@engine/core/viewport-controls';

afterEach(() => {
  vi.unstubAllGlobals();
});
it('normalizes local flight assets exactly once', () => {
  const url = withBaseUrl('assets/aircraft/a350-1000/a350-1000.glb');
  expect(url).toBe('/assets/aircraft/a350-1000/a350-1000.glb');
  expect(withBaseUrl(url)).toBe(url);
  expect(withBaseUrl('')).toBe('');
});

it.each(['blob:local-flight', 'data:image/png;base64,AA==', 'https://maps.example/tile.jpg'])(
  'leaves browser and remote URLs intact (%s)',
  (path) => expect(withBaseUrl(path)).toBe(path),
);

it('respects user preferences on the same origin without overwriting old data', () => {
  const values = new Map([['skyborne-atlas:quality', '"ultra"']]);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key),
    setItem: (k: string, v: string) => values.set(k, v),
  });
  expect(preferences.quality.read()).toBe('ultra');
  expect(preferences.quality.write('auto')).toBe(true);
  expect(preferences.quality.read()).toBe('auto');
  expect(values.get('skyborne-atlas:quality')).toBe('"ultra"');
});
it('defaults mobile rendering to 1x and restores an explicit 2x choice', () => {
  const prefs = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => prefs.get(key),
    setItem: (key: string, value: string) => prefs.set(key, value),
  });
  expect(preferences.renderScale.read()).toBe('1');
  preferences.renderScale.write('2');
  expect(preferences.renderScale.read()).toBe('2');
  prefs.set('tailfin:render-scale', JSON.stringify('0.85'));
  expect(preferences.renderScale.read()).toBe('1');
});
it('keeps an explicit mobile render scale independent of the automatic quality budget', () => {
  vi.stubGlobal('window', { devicePixelRatio: 3 });
  const controls = new ViewportControlStore();
  controls.setRenderBudget({ pixels: 1_296_000, minDpr: 0.8, maxDpr: 1 });
  controls.setDprMode('1');
  expect(controls.resolveDpr(2, 360, 780)).toBe(1);
  controls.setDprMode('2');
  expect(controls.resolveDpr(2, 360, 780)).toBe(2);
});
it('restores valid handling options and ignores stale or invalid values', () => {
  const prefs = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => prefs.get(key),
    setItem: (key: string, value: string) => prefs.set(key, value),
  });
  expect({
    turnResponse: preferences.turnResponse.read(),
    autoLevel: preferences.autoLevel.read(),
  }).toEqual({ turnResponse: 'standard', autoLevel: true });
  preferences.turnResponse.write('gentle');
  preferences.autoLevel.write(false);
  expect({
    turnResponse: preferences.turnResponse.read(),
    autoLevel: preferences.autoLevel.read(),
  }).toEqual({ turnResponse: 'gentle', autoLevel: false });
  prefs.set('tailfin:turn-response', JSON.stringify('fastest'));
  prefs.set('tailfin:auto-level', JSON.stringify('false'));
  expect({
    turnResponse: preferences.turnResponse.read(),
    autoLevel: preferences.autoLevel.read(),
  }).toEqual({ turnResponse: 'standard', autoLevel: true });
});
it('handles damaged preferences and a browser that denies writes', () => {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => (key === 'tailfin:recent' ? '{broken' : null),
    setItem: () => {
      throw new Error('Storage denied');
    },
  });
  expect(preferences.language.read()).toBe('auto');
  expect(preferences.recent.read()).toEqual([]);
  expect(preferences.language.write('fr')).toBe(false);
  expect(preferences.language.read()).toBe('fr');
  expect(preferences.quality.read()).toBe('auto');
});
it('filters incomplete atlas records and lets an explicit flash preference override the system', () => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key),
    setItem: (key: string, value: string) => data.set(key, value),
  });
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(prefers-reduced-motion: reduce)',
  }));
  const site = {
    id: 'lofoten-islands',
    name: 'Lofoten Islands',
    region: 'NO',
    lat: 68,
    lon: 13,
    headingDeg: 0,
    recommendedAltM: 5000,
  };
  data.set(
    'tailfin:saved',
    JSON.stringify([
      null,
      {},
      site,
      { ...site, region: 123 },
      { ...site, lat: null },
      { ...site, recommendedAltM: 0 },
    ]),
  );
  expect(preferences.saved.read()).toMatchObject([{ ...site, source: 'landmark' }]);
  const online = {
    ...site,
    id: 'geocoder-match',
    source: 'photon',
    subtitle: 'Norway',
    icao: 'ENLK',
  };
  data.set(
    'tailfin:recent',
    JSON.stringify([
      online,
      { ...online, lat: 200 },
      { ...online, recommendedAltM: -1 },
      { ...site, id: 'custom', category: 'bad-key' },
    ]),
  );
  expect(preferences.recent.read()).toEqual([
    online,
    { ...site, id: 'custom', source: 'coordinate' },
  ]);
  expect(preferences.reduceFlashes.read()).toBe(true);
  preferences.reduceFlashes.write(false);
  expect(preferences.reduceFlashes.read()).toBe(false);
});
it('separates live time scale, pause and explicit recording frames', async () => {
  const controls = new ViewportControlStore();
  const step = vi.fn<(dtSeconds: number) => void>();
  const dispose = controls.registerFrameStepper(step, vi.fn<(enabled: boolean) => void>());
  controls.setTimeScale(Number.NaN);
  expect(controls.state.timeScale).toBe(1);
  controls.setPaused(true);
  await controls.stepFrame(1 / 60);
  dispose();
  await controls.stepFrame();
  expect(step).toHaveBeenCalledExactlyOnceWith(1 / 60);
});
