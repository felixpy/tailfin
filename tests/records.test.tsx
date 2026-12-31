// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { DEFAULT_FLIGHT_SETTINGS } from '@/config/constants';
import type { FlightRuntime, FlightSettings } from '@/contracts';
import type { AircraftActionStatus } from '@/gameplay/aircraft-action';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { LOCALES } from '@/i18n/language';
import { createLanguageSession } from '@/i18n/session';
import { readProgress, recordMilestone } from '@/platform/storage/achievements';
import { storageCatalog } from '@/platform/storage/catalog';
import { Records } from '@/ui/records/Records';
import { useFlightLog } from '@/ui/records/use-flight-log';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.removeItem(storageCatalog.settings.achievements[0]);
});

it('logs an actual bridge visit once per ship from the tour, a monitor or the cockpit', () => {
  const settings: FlightSettings = {
    ...DEFAULT_FLIGHT_SETTINGS,
    aircraft: 'sky-gate',
    cameraMode: 'chase',
  };
  const status: AircraftActionStatus = {
    activeExperience: 'bridge',
    phase: 'bridge',
    following: true,
    busy: false,
    elapsedSeconds: 0,
  };
  const handle = {} as FlightRuntime;
  const write = vi.spyOn(Storage.prototype, 'setItem');
  const { result, rerender } = renderHook(
    ({ current, clean }) => useFlightLog(settings, current, handle, clean),
    { initialProps: { current: status, clean: true } },
  );
  rerender({ current: { ...status, transitioning: true }, clean: false });
  rerender({ current: { ...status, phase: 'lift' }, clean: false });
  rerender({ current: { ...status, following: false }, clean: false });
  expect(write).not.toHaveBeenCalled();
  rerender({ current: status, clean: false });
  rerender({ current: { ...status, phase: 'monitor' }, clean: false });
  rerender({ current: status, clean: false });
  expect(write).toHaveBeenCalledTimes(1);
  settings.aircraft = 'corona';
  rerender({ current: { ...status, phase: 'monitor' }, clean: false });
  settings.aircraft = 'nadir';
  settings.cameraMode = 'cockpit';
  rerender({ current: { ...status, activeExperience: 'pool' }, clean: false });
  expect(readProgress().bridges).toEqual(['sky-gate', 'corona']);
  rerender({ current: { ...status, following: false }, clean: false });
  expect(readProgress().bridges).toEqual(['sky-gate', 'corona', 'nadir']);
  expect(result.current.notice).toBeNull();
  expect(result.current.report).toBeNull();
});

it('logs completed dives silently, only once per finish, and skips clean captures', () => {
  const settings: FlightSettings = { ...DEFAULT_FLIGHT_SETTINGS, aircraft: 'selene' };
  const handle: Partial<FlightRuntime> = {
    triggerAircraftAction: vi.fn<FlightRuntime['triggerAircraftAction']>(),
  };
  const status: AircraftActionStatus = {
    activeExperience: 'dive',
    phase: 'finish',
    following: true,
    busy: false,
    elapsedSeconds: 5,
    diveScore: 82,
    entryErrorDeg: 10,
  };
  const write = vi.spyOn(Storage.prototype, 'setItem');
  const { result, rerender } = renderHook(
    ({ current, clean }) => useFlightLog(settings, current, handle as FlightRuntime, clean),
    { initialProps: { current: status, clean: true } },
  );
  expect(write).not.toHaveBeenCalled();
  rerender({ current: { ...status, phase: 'ready' }, clean: false });
  expect(write).not.toHaveBeenCalled();
  rerender({ current: status, clean: false });
  rerender({ current: { ...status, elapsedSeconds: 6 }, clean: false });
  expect(write).toHaveBeenCalledTimes(1);
  rerender({ current: { ...status, phase: 'flight' }, clean: false });
  rerender({ current: { ...status, diveScore: 91, entryErrorDeg: 4 }, clean: false });
  expect(result.current.report).toBeNull();
  expect(readProgress()).toMatchObject({
    jumps: 0,
    unlocked: {},
    activities: { platform: { score: 91, errorDeg: 4 } },
  });
});

it('renders the same four activity records in every supported language alongside legacy milestones', async () => {
  recordMilestone({ type: 'quarters' });
  recordMilestone({
    type: 'activity',
    result: { kind: 'platform', form: 'pike', value: { score: 91, errorDeg: 4 } },
  });
  recordMilestone({ type: 'activity', result: { kind: 'station', value: 'nadir' } });
  recordMilestone({ type: 'activity', result: { kind: 'swingSpeedMps', value: 75 } });
  recordMilestone({ type: 'activity', result: { kind: 'trampolineScore', value: 1490 } });
  const session = await createLanguageSession({ saved: 'en', languages: ['en'], save: () => true });
  for (const locale of LOCALES) {
    await session.select(locale);
    const html = renderToStaticMarkup(
      <LanguageProvider session={session}>
        <Records />
      </LanguageProvider>,
    );
    expect(html).toContain('91 / 100 · 4°');
    expect(html).toContain('tf-log-figures');
    expect(html.match(/class="tf-log-section"/g)).toHaveLength(4);
    expect(html.match(/data-recorded="true"/g)).toHaveLength(4);
    expect(html).toContain('1 / 3');
    expect(html).toContain(new Intl.NumberFormat(locale).format(270) + ' km/h');
    expect(html).toContain(new Intl.NumberFormat(locale).format(1490));
    expect(html).toContain('C-08');
    expect(html).not.toContain('records.');
  }
});
