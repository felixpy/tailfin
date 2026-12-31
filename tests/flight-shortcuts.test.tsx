// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { DEFAULT_FLIGHT_SETTINGS } from '@/config/constants';
import { flightSystems } from '@/config/fleet.catalog';
import type { FlightRuntime } from '@/contracts';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { createLanguageSession } from '@/i18n/session';
import { createInitialTelemetry } from '@/simulation/flight-atmosphere';
import { noteGamepad } from '@/simulation/input-source';
import { Conditions } from '@/ui/menu/FlightOptions';
import { FlightShortcuts } from '@/ui/menu/FlightShortcuts';

beforeAll(() => {
  Object.assign(HTMLElement.prototype, { showPopover() {}, hidePopover() {}, scrollIntoView() {} });
  Object.assign(Element.prototype, { getAnimations: () => [], checkVisibility: () => true });
  Object.assign(document, { elementFromPoint: () => null, elementsFromPoint: () => [] });
  Object.assign(globalThis, {
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  });
  document.head.append(
    Object.assign(document.createElement('style'), {
      textContent: '[popover] { display: block !important }',
    }),
  );
});

afterEach(() => {
  cleanup();
  noteGamepad(undefined);
});

function pad(id: string) {
  noteGamepad({ index: 0, id, axes: [0, 0.8], buttons: [] } as unknown as Gamepad);
}

const panel = () => within(screen.getByRole('tabpanel'));
const binding = (label: string) => panel().getByText(label).nextElementSibling!;
const caps = (label: string) =>
  Array.from(binding(label).querySelectorAll('kbd'), (cap) => cap.textContent);

type Props = ComponentProps<typeof FlightShortcuts>;
const active = { following: true, busy: false, elapsedSeconds: 3, perspective: 'third' } as const;
const jumping = {
  ...active,
  phase: 'flight',
  activeExperience: 'skydive',
  aerial: { yaw: 0, pitch: 0, brake: 0, rolls: 0, rolling: false, canRoll: true },
  views: [
    { id: 1, label: { en: 'Chase' } },
    { id: 2, label: { en: 'Helmet' } },
  ],
};
async function guide(initial: Partial<Props>, saved = 'en') {
  const user = userEvent.setup();
  const session = await createLanguageSession({ saved, languages: [saved], save: () => true });
  const content = (props: Partial<Props>) => (
    <LanguageProvider session={session}>
      <FlightShortcuts
        systems={flightSystems('c-17')}
        canWave={false}
        shots={[{ id: 1 }]}
        getGamepadConnected={() => true}
        dismiss={vi.fn<() => void>()}
        {...props}
      />
    </LanguageProvider>
  );
  const view = render(content(initial));
  await screen.findByRole('dialog');
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole('tab', { selected: true })),
  );
  return { user, update: (props: Partial<Props>) => view.rerender(content(props)) };
}

it('keeps the photo and aircraft commands on opposite D-pad directions across controller layouts', async () => {
  pad('Xbox');
  const { user, update } = await guide({ action: 'airdrop' });
  expect(binding('Photograph').querySelector('[data-shape="dpad"]')?.textContent).toBe('D-pad ↑');
  expect(binding('Airdrop supplies').querySelector('[data-shape="dpad"]')?.textContent).toBe(
    'D-pad ↓',
  );
  expect(caps('Landing gear')).toEqual(['X']);
  expect(caps('Flaps')).toEqual(['B']);
  act(() => pad('DualSense'));
  expect(caps('Landing gear')).toEqual(['□']);
  expect(caps('Flaps')).toEqual(['○']);
  expect(caps('Photograph')).toEqual(['D-pad ↑']);
  const outerShortcut = vi.fn<() => void>();
  window.addEventListener('keydown', outerShortcut);
  try {
    await user.keyboard('{ArrowLeft}kt');
    expect(outerShortcut).not.toHaveBeenCalled();
  } finally {
    window.removeEventListener('keydown', outerShortcut);
  }
  expect(caps('Photograph')).toEqual(['K']);
  expect(caps('Lightning shutter')).toEqual(['Shift', 'K']);
  expect(caps('Time of day')).toEqual(['T']);
  expect(caps('Airdrop supplies')).toEqual(['F']);
  update({ systems: flightSystems('sr22t') });
  await user.click(screen.getByRole('tab', { name: 'Gamepad' }));
  expect(panel().queryByText('Landing gear')).toBeNull();
  expect(caps('Flaps')).toEqual(['○', '□']);
  expect(caps('Photograph')).toEqual(['D-pad ↑']);
});

it('tracks smoke availability, not its on/off state, and describes the two-step activity shutter', async () => {
  const photo = 'Freeze, then press again to take a photo';
  pad('Xbox');
  const { user, update } = await guide({ status: { ...jumping, smoke: false } });
  expect(caps('Smoke')).toEqual(['X']);
  expect(caps(photo)).toEqual(['D-pad ↑']);
  expect(caps('Views')).toEqual(['R3']);
  expect(caps('Yaw left / right')).toEqual(['←', '→']);
  expect(panel().queryByText('Landing gear')).toBeNull();
  expect(panel().queryByText('Flaps')).toBeNull();
  expect(panel().queryByText('Throttle up / down')).toBeNull();
  update({ status: { ...jumping, smoke: true } });
  act(() => pad('DualSense'));
  expect(caps('Smoke')).toEqual(['□']);
  expect(caps(photo)).toEqual(['D-pad ↑']);
  await user.click(screen.getByRole('tab', { name: 'Keyboard & mouse' }));
  expect(caps('Smoke')).toEqual(['T']);
  expect(caps(photo)).toEqual(['K']);
  expect(caps('Views')).toEqual(['Z', '1', '2']);
  expect(caps('Rapid climb / dive')).toEqual(['Shift', 'W', 'S']);
  expect(caps('Level out')).toEqual(['L']);
  expect(panel().queryByText('Lightning shutter')).toBeNull();
  expect(panel().queryByText('Time of day')).toBeNull();
  update({ status: jumping });
  expect(panel().queryByText('Smoke')).toBeNull();
  expect(caps('Time of day')).toEqual(['T']);
  expect(caps(photo)).toEqual(['K']);
  update({ status: { ...jumping, transitioning: true } });
  expect(panel().queryByText(photo)).toBeNull();
  expect(panel().queryByText('Photograph')).toBeNull();
  expect(panel().queryByText('Lightning shutter')).toBeNull();
  update({
    status: {
      ...jumping,
      destinations: [
        {
          id: 'nadir',
          code: 'P',
          altitudeM: 11500,
          durationS: 30,
          name: { en: 'Deepneedle' },
          image: '/nadir.jpg',
        },
      ],
    },
  });
  expect(panel().queryByText(photo)).toBeNull();
  expect(panel().queryByText('Photograph')).toBeNull();
});

it('removes the time shortcut in weather settings only while the jump consumes T', async () => {
  const session = await createLanguageSession({ saved: 'en', languages: ['en'], save: () => true });
  const getAircraftAction = vi.fn<FlightRuntime['getAircraftAction']>(() => ({
    ...jumping,
    smoke: false,
  }));
  const weather = () => (
    <LanguageProvider session={session}>
      <Conditions
        params={DEFAULT_FLIGHT_SETTINGS}
        telemetry={createInitialTelemetry('swiss-alps', 0.8)}
        handle={{ getAircraftAction } as unknown as FlightRuntime}
      />
    </LanguageProvider>
  );
  const { rerender } = render(weather());
  const timeKey = () => screen.queryByText('T', { selector: 'kbd' });
  expect(screen.getByText('Time of day')).toBeDefined();
  expect(timeKey()).toBeNull();
  getAircraftAction.mockReturnValue(null);
  rerender(weather());
  expect(timeKey()).not.toBeNull();
});

it('shows hull inspection only for supported free-flight mouse controls', async () => {
  const { user, update } = await guide({ inspectExterior: true });
  expect(caps('Inspect hull in view 1')).toEqual(['Double-click']);
  expect(caps('Pan in view 1')).toEqual(['Right-drag']);
  update({ inspectExterior: false });
  expect(panel().queryByText('Inspect hull in view 1')).toBeNull();
  update({
    inspectExterior: true,
    status: { ...active, activeExperience: 'quarters', travelM: 2 },
  });
  expect(panel().queryByText('Pan in view 1')).toBeNull();
  update({ inspectExterior: true });
  await user.click(screen.getByRole('tab', { name: 'Gamepad' }));
  expect(panel().queryByText('Inspect hull in view 1')).toBeNull();
});

it('uses the walking controls and only offers camera shortcuts the room supports', async () => {
  const status = { ...active, activeExperience: 'quarters', travelM: 2 };
  const { user, update } = await guide({ status, shots: [{ id: 2, name: 'controlRoom' }] });
  expect(caps('Forward / back')).toEqual(['W', 'S']);
  expect(caps('Move sideways')).toEqual(['A', 'D']);
  expect(caps('Views')).toEqual(['Z']);
  expect(panel().queryByText('Control room')).toBeNull();
  expect(panel().queryByText('Rapid climb / dive')).toBeNull();
  update({ status: { ...status, activeExperience: 'pool', pool: { swimming: true, rim: false } } });
  expect(caps('Flight menu')).toEqual(['Esc']);
  update({ status });
  await user.click(screen.getByRole('tab', { name: 'Gamepad' }));
  expect(caps('Views')).toEqual(['R3']);
  update({ status: { ...status, habitat: { place: 'room', x: 1, z: 0, heading: 0, scope: 4 } } });
  expect(panel().queryByText('Views')).toBeNull();
  expect(panel().queryByText('Forward / back')).toBeNull();
  expect(caps('Look around')).toEqual(['RS']);
  expect(caps('Freeze, then press again to take a photo')).toEqual(['D-pad ↑']);
});

it('labels the activity shortcuts in Chinese on both input tabs', async () => {
  const { user } = await guide(
    { status: { ...jumping, activeExperience: 'wingsuit', smoke: false } },
    'zh-CN',
  );
  expect(caps('定格，再按一次拍照')).toEqual(['K']);
  expect(caps('拉烟')).toEqual(['T']);
  expect(panel().queryByText('时段')).toBeNull();
  await user.click(screen.getByRole('tab', { name: '手柄' }));
  expect(caps('定格，再按一次拍照')).toEqual(['D-pad ↑']);
  expect(caps('拉烟')).toEqual(['X']);
});
