// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createAgent, type AgentStep } from '@ui-sdk/react/agent';
import type { ReactNode } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { factoryFinish } from '@/aircraft/finish';
import { FLEET } from '@/config/fleet.catalog';
import { FLIGHT_KEYS, STANDARD_PAD, keycap } from '@/config/flight-controls';
import { DEFAULT_FLIGHT_SETTINGS } from '@/config/constants';
import type { FinishPreview, FlightRuntime } from '@/contracts';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { createLanguageSession } from '@/i18n/session';
import { flightCode } from '@/navigation/flight-code';
import { describeFrame, type RevisitControls } from '@/navigation/flight-frame';
import { createInitialTelemetry } from '@/simulation/flight-atmosphere';
import { FlybyDialog } from '@/ui/atlas/FlybyDialog';
import { FlightShortcuts } from '@/ui/menu/FlightShortcuts';
import { Hangar } from '@/ui/hangar/Hangar';
import { LiveryStudio } from '@/ui/hangar/LiveryStudio';
import { PhotoCollage } from '@/ui/album/PhotoCollage';
import { deferred } from './deferred';

let approve = false;
const agent = createAgent({ allow: (step) => !step.confirm || approve });
beforeAll(() => {
  // jsdom has no top layer or layout. Chrome checks placement in pnpm playtest.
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
  Reflect.deleteProperty(navigator, 'share');
  Reflect.deleteProperty(navigator, 'canShare');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  approve = false;
});

async function show(children: ReactNode, role: 'dialog' | 'searchbox' = 'dialog') {
  const session = await createLanguageSession({ saved: 'en', languages: ['en'], save: () => true });
  render(<LanguageProvider session={session}>{children}</LanguageProvider>);
  await screen.findByRole(role);
}

function visibleControls(...expected: string[]) {
  const entries = agent
    .snapshot()
    .filter((item) => !item.offPage && item.component !== 'more' && item.component !== 'closed');
  for (const item of entries) expect(item.label, item.component + ' ' + item.ref).toBeTruthy();
  expect(entries.map((item) => item.label)).toEqual(expect.arrayContaining(expected));
  return entries;
}

async function operate(...steps: AgentStep[]) {
  const result = await agent.act({ steps });
  expect(result.ok, result.error?.message).toBe(true);
}

function studio() {
  const preview = {
    paint: vi.fn<FinishPreview['paint']>(),
    pose: vi.fn<FinishPreview['pose']>(),
    orbit: vi.fn<FinishPreview['orbit']>(),
    zoom: vi.fn<FinishPreview['zoom']>(),
    dispose: vi.fn<FinishPreview['dispose']>(),
  };
  const handle = {
    getFinish: factoryFinish,
    applyFinish: vi.fn<FlightRuntime['applyFinish']>(() => true),
    inspectAircraft: vi.fn<FlightRuntime['inspectAircraft']>().mockResolvedValue(preview),
  };
  const dismiss = vi.fn<(stored?: boolean) => void>();
  return { handle, dismiss, preview };
}

async function openHangar(getFinish: FlightRuntime['getFinish'] = factoryFinish) {
  const handle = {
    ...studio().handle,
    getFinish,
    setAircraft: vi.fn<FlightRuntime['setAircraft']>().mockResolvedValue(undefined),
    getAircraftCover: vi.fn<FlightRuntime['getAircraftCover']>().mockResolvedValue(undefined),
  };
  await show(<Hangar handle={handle} aircraft="an-225" />, 'searchbox');
  return {
    handle,
    user: userEvent.setup(),
    search: screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search aircraft' }),
  };
}

const frame = describeFrame(DEFAULT_FLIGHT_SETTINGS, createInitialTelemetry('swiss-alps', 0.8));
const code = flightCode({ kind: 'view', frame });
function flyby() {
  const handle: RevisitControls = {
    getMetrics: () => ({ aircraft: frame.aircraft }),
    setAircraft: vi.fn<RevisitControls['setAircraft']>(),
    setShot: vi.fn<RevisitControls['setShot']>(),
    teleportToLocation: vi.fn<RevisitControls['teleportToLocation']>(),
    setCloudCoverage: vi.fn<RevisitControls['setCloudCoverage']>(),
    setTimeOfDay: vi.fn<RevisitControls['setTimeOfDay']>(),
    setWeather: vi.fn<RevisitControls['setWeather']>(),
  };
  return { frame, handle, dismiss: vi.fn<() => void>(), resume: vi.fn<() => void>() };
}

describe('Flight menu controls', () => {
  it('combines aircraft categories and search without changing the flight', async () => {
    const { user, search, handle } = await openHangar();
    const count = screen.getByRole('status');
    const fleet = Object.values(FLEET);
    const transports = fleet.filter((item) => item.category === 'transport');
    expect(count.textContent).toBe(fleet.length + ' aircraft');
    const transport = screen.getByRole('radio', { name: 'Transport' });
    await user.click(transport);
    expect(screen.getAllByRole('region')).toHaveLength(transports.length);
    await user.type(search, 'an 225{Enter}');
    expect(count.textContent).toBe('1 / ' + fleet.length + ' aircraft');
    expect(screen.getByRole('region').getAttribute('aria-current')).toBe('true');
    await user.keyboard('{Escape}');
    expect(search.value).toBe('');
    expect(transport.getAttribute('aria-checked')).toBe('true');
    expect(count.textContent).toBe(transports.length + ' / ' + fleet.length + ' aircraft');
    await user.type(search, 'A350');
    expect(screen.getByRole('heading', { name: 'No aircraft found' })).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Show all aircraft' }));
    expect(document.activeElement).toBe(search);
    expect(screen.getAllByRole('region')).toHaveLength(fleet.length);
    expect(handle.setAircraft).not.toHaveBeenCalled();
    expect(handle.getAircraftCover).not.toHaveBeenCalled();
  });

  it('finds airframes by model, registration, name and signature action', async () => {
    const { user, search } = await openHangar();
    for (const [query, name] of [
      ['Ａ３５０１０００', 'Airbus A350-1000'],
      ['N227 SR', 'Cirrus SR22T G7'],
      ['C17', 'Boeing C-17 Globemaster III'],
      ['空投', 'Boeing C-17 Globemaster III'],
      ['Buran', 'Antonov An-225 Mriya'],
      ['暴风雪号', 'Antonov An-225 Mriya'],
      ['cccp82060', 'Antonov An-225 Mriya'],
    ] as const) {
      fireEvent.input(search, { target: { value: query } });
      expect(screen.getByRole('region').getAttribute('aria-label')).toBe(name);
    }
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(search.value).toBe('');
    expect(document.activeElement).toBe(search);
  });

  it('waits for a custom livery to enter view and cancels its cover when filtered out', async () => {
    let notify: (visible: boolean) => void;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(onChange: (entries: { isIntersecting: boolean }[]) => void) {
          notify = (isIntersecting) => onChange([{ isIntersecting }]);
        }
        observe() {}
        disconnect() {}
      },
    );
    const custom = { ...factoryFinish('c-17'), livery: 'glacier' } as const;
    const { handle, search } = await openHangar((id) =>
      id === 'c-17' ? custom : factoryFinish(id),
    );
    notify!(false);
    expect(handle.getAircraftCover).not.toHaveBeenCalled();
    notify!(true);
    expect(handle.getAircraftCover).toHaveBeenCalledExactlyOnceWith(
      'c-17',
      expect.any(AbortSignal),
    );
    const [, signal] = handle.getAircraftCover.mock.calls[0]!;
    expect(signal.aborted).toBe(false);
    fireEvent.input(search, { target: { value: 'A350' } });
    expect(signal.aborted).toBe(true);
  });

  it('previews the cockpit separately and identifies the aircraft if switching fails', async () => {
    const { user, handle } = await openHangar();
    const card = within(screen.getByRole('region', { name: 'Boeing C-17 Globemaster III' }));
    await user.click(card.getByRole('button', { name: 'Flight deck' }));
    expect(card.getByRole('img').getAttribute('src')).toContain('cockpit.webp');
    await user.click(card.getByRole('button', { name: 'Exterior' }));
    expect(card.getByRole('img').getAttribute('src')).toContain('hangar.webp');
    expect(handle.setAircraft).not.toHaveBeenCalled();
    handle.setAircraft.mockRejectedValueOnce(new Error('offline'));
    await user.click(card.getByRole('button', { name: 'Switch aircraft' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Boeing C-17 Globemaster III');
    await user.click(card.getByRole('button', { name: 'Switch aircraft' }));
    expect(handle.setAircraft).toHaveBeenLastCalledWith('c-17');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the chosen shortcut tab as the controller connects and disconnects', async () => {
    const user = userEvent.setup();
    let connected = false;
    await show(
      <FlightShortcuts
        retractable
        shots={[{ id: 1 }, { id: 3 }]}
        getGamepadConnected={() => connected}
        dismiss={vi.fn<() => void>()}
      />,
    );
    const keyboard = screen.getByRole('tab', { name: 'Keyboard & mouse', selected: true });
    await waitFor(() => expect(document.activeElement).toBe(keyboard));
    const panel = () => within(screen.getByRole('tabpanel'));
    expect(panel().getByText('1 3')).toBeDefined();
    expect(panel().queryByText('Airdrop supplies')).toBeNull();
    expect(panel().getByText('Landing gear').nextElementSibling?.textContent).toBe(
      keycap(FLIGHT_KEYS.gear),
    );
    connected = true;
    fireEvent(window, new Event('gamepadconnected'));
    expect(keyboard.getAttribute('aria-selected')).toBe('true');
    await user.keyboard('{ArrowRight}');
    expect(panel().getByRole('status').textContent).toBe('Connected');
    expect(panel().queryByText('Airdrop supplies')).toBeNull();
    expect(panel().getByText('Landing gear').nextElementSibling?.textContent).toBe(
      STANDARD_PAD.gear.name,
    );
    connected = false;
    fireEvent(window, new Event('gamepaddisconnected'));
    expect(panel().getByRole('status').textContent).toBe('Not connected');
  });

  it.each([
    ['airdrop', 'Airdrop supplies'],
    ['launch', 'Launch Buran'],
    ['restore', 'Restore Buran'],
  ] as const)('lists the %s command with the right input on each tab', async (command, label) => {
    const user = userEvent.setup();
    await show(
      <FlightShortcuts
        action={command}
        retractable
        shots={[{ id: 1 }]}
        getGamepadConnected={() => true}
        dismiss={vi.fn<() => void>()}
      />,
    );
    const binding = () =>
      within(screen.getByRole('tabpanel')).getByText(label).nextElementSibling?.textContent;
    expect(binding()).toBe(STANDARD_PAD.aircraftAction.name);
    await user.click(screen.getByRole('tab', { name: 'Keyboard & mouse' }));
    expect(binding()).toBe(keycap(FLIGHT_KEYS.aircraftAction));
  });

  it('routes both bindings to flaps on fixed-gear aircraft', async () => {
    const user = userEvent.setup();
    await show(
      <FlightShortcuts
        retractable={false}
        shots={[{ id: 1 }]}
        getGamepadConnected={() => true}
        dismiss={vi.fn<() => void>()}
      />,
    );
    const panel = () => within(screen.getByRole('tabpanel'));
    expect(panel().queryByText('Landing gear')).toBeNull();
    expect(panel().getByText('Flaps').nextElementSibling?.textContent).toBe(
      [STANDARD_PAD.flaps.name, STANDARD_PAD.gear.name].join(' / '),
    );
    await user.click(screen.getByRole('tab', { name: 'Keyboard & mouse' }));
    expect(panel().queryByText('Landing gear')).toBeNull();
    expect(panel().getByText('Flaps').nextElementSibling?.textContent).toBe(
      [FLIGHT_KEYS.flaps, FLIGHT_KEYS.gear].map(keycap).join(' / '),
    );
  });

  it('keeps the edited collage and active frame when the browser changes language', async () => {
    vi.stubGlobal(
      'URL',
      class extends URL {
        static override createObjectURL() {
          return 'blob:thumbnail';
        }
        static override revokeObjectURL() {}
      },
    );
    const session = await createLanguageSession({
      saved: 'auto',
      languages: ['en'],
      save: () => true,
    });
    const photos = ['A', 'B', 'C', 'D', 'E'].map((id, captured) => ({
      ...frame,
      id,
      captured,
      locationLabel: 'Waypoint ' + id,
      width: 1920,
      height: 1080,
      thumbnail: new Blob(),
    }));
    const user = userEvent.setup();
    render(
      <LanguageProvider session={session}>
        <PhotoCollage photos={photos} back={vi.fn<() => void>()} />
      </LanguageProvider>,
    );
    const layout = () =>
      within(
        screen.getByRole('group', { name: session.snapshot().translator.t('collage.layout') }),
      );
    const unused = photos.find(
      ({ locationLabel }) => !layout().queryByRole('img', { name: locationLabel }),
    )!;
    const name = (label: string) => label.includes(unused.locationLabel);
    await user.click(layout().getAllByRole('button', { pressed: false })[0]!);
    await user.click(screen.getByRole('button', { name }));
    await user.click(layout().getByRole('button', { name }));

    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['fr-CA']);
    fireEvent(window, new Event('languagechange'));
    await waitFor(() => expect(document.documentElement.lang).toBe('fr'));
    expect(layout().getByRole('button', { pressed: true, name })).toBeDefined();
  });

  it('keeps the livery panel quiet until the committed name is invalid', async () => {
    const { handle, dismiss } = studio();
    await show(<LiveryStudio id="sr22t" handle={handle} dismiss={dismiss} />);
    const save = screen.getByRole<HTMLButtonElement>('button', { name: 'Apply' });
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Airline' });
    await waitFor(() => expect(save.disabled).toBe(false));
    expect(document.body.textContent).not.toMatch(/\d+\s*\/\s*24|Hidden|Saved on this device/);
    await act(async () => input.focus());
    fireEvent.compositionStart(input);
    fireEvent.input(input, { target: { value: '航'.repeat(25) } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.compositionEnd(input, { data: '航'.repeat(25) });
    expect((await screen.findByRole('alert')).textContent).toContain('24');
    expect(save.disabled).toBe(true);
    expect(input.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);
    fireEvent.input(input, { target: { value: '航'.repeat(24) } });
    await waitFor(() => expect(save.disabled).toBe(false));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(handle.applyFinish).not.toHaveBeenCalled();
  });

  it('separates visibility from the label, previews choices and applies only on request', async () => {
    const user = userEvent.setup();
    const { handle, dismiss, preview } = studio();
    await show(<LiveryStudio id="a350-1000" handle={handle} dismiss={dismiss} />);
    const controls = visibleControls(
      'Livery',
      'Show Airline',
      'Airline',
      'Show X',
      'Show GitHub',
      'Hide all',
      'Reset',
      'Apply',
    );
    const livery = controls.find((entry) => entry.label === 'Livery');
    const delta = livery?.items?.find((item) => item.label === 'Delta Air Lines');
    expect(delta).toBeDefined();
    await operate({ ref: 'Livery', action: 'setValue', args: [delta!.value] });
    for (const name of ['Show Airline', 'Show GitHub', 'Show X']) {
      const toggle = screen.getByRole('switch', { name });
      const initial = toggle.getAttribute('aria-checked');
      toggle.focus();
      await user.keyboard('[Space]');
      expect(toggle.getAttribute('aria-checked')).not.toBe(initial);
      if (initial === 'true') await user.keyboard('[Space]');
    }
    visibleControls('Airline', 'GitHub', 'X');
    await operate(
      { ref: 'Airline', action: 'setValue', args: ['Pacific'] },
      { ref: 'GitHub', action: 'setValue', args: ['local-pilot'] },
      { ref: 'X', action: 'setValue', args: ['local_pilot'] },
      { ref: 'Side', action: 'press' },
    );
    const draft = {
      livery: 'delta',
      airline: { text: 'Pacific', visible: true },
      github: { text: 'local-pilot', visible: true },
      x: { text: 'local_pilot', visible: true },
    };
    await waitFor(() => expect(preview.paint).toHaveBeenLastCalledWith(draft));
    expect(preview.pose).toHaveBeenCalledWith('profile');
    expect(handle.applyFinish).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(handle.applyFinish).toHaveBeenCalledWith('a350-1000', draft);
    expect(dismiss).toHaveBeenCalledWith(true);
  });

  it('can hide a handle without losing it and discard an entire draft', async () => {
    const user = userEvent.setup();
    const { handle, dismiss } = studio();
    await show(<LiveryStudio id="sr22t" handle={handle} dismiss={dismiss} />);
    const press = async (name: string) => user.click(screen.getByRole('button', { name }));
    const marks = () =>
      screen.queryAllByRole<HTMLInputElement>('textbox').map((input) => input.value);
    const creator = ['FELIX YANG', 'felixpy', 'gofelixpy'];
    expect(marks()).toEqual(creator);
    await press('TAILFIN');
    expect(marks()).toEqual(['TAILFIN']);
    await press('Felix Yang');
    expect(marks()).toEqual(creator);
    const github = screen.getByRole<HTMLInputElement>('textbox', { name: 'GitHub' });
    await user.clear(github);
    await user.type(github, 'a--b');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Apply' }).disabled).toBe(true);
    await press('Hide all');
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.queryByRole('alert')).toBeNull();
    await user.click(screen.getByRole('switch', { name: 'Show GitHub' }));
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'GitHub' }).value).toBe('a--b');
    await press('Reset');
    expect(marks()).toEqual(creator);
    await press('Cancel');
    expect(dismiss).toHaveBeenCalledWith();
    expect(handle.applyFinish).not.toHaveBeenCalled();
  });

  it('shares a tagged flight and imports the entire caption', async () => {
    const user = userEvent.setup();
    const share = vi.fn<Navigator['share']>().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { configurable: true, value: share });
    const props = flyby();
    await show(<FlybyDialog {...props} />);
    visibleControls('Import', 'Share');
    const request = { ref: 'Share', action: 'press' };
    expect((await agent.act({ steps: [request] })).ok).toBe(false);
    expect(share).not.toHaveBeenCalled();
    approve = true;
    await operate(request);
    expect(share).toHaveBeenCalledWith({ text: code + '\n#Tailfin' });
    await user.click(screen.getByRole('button', { name: 'Import' }));
    const field = screen.getByRole<HTMLTextAreaElement>('textbox');
    await user.click(field);
    await user.paste(share.mock.calls[0]![0]!.text);
    await user.click(screen.getByRole('button', { name: 'Fly here' }));
    await waitFor(() => expect(props.resume).toHaveBeenCalledOnce());
    expect(props.handle.setShot).toHaveBeenCalledWith(frame.shotId);
    expect(props.handle.teleportToLocation).toHaveBeenCalledOnce();
  });

  it('keeps sharing to two choices and never copies after a native cancellation', async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    const share = vi
      .fn<Navigator['share']>()
      .mockRejectedValue(new DOMException('Cancelled', 'AbortError'));
    Object.defineProperty(navigator, 'share', { configurable: true, value: share });
    await show(<FlybyDialog {...flyby()} />);
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
      '',
      'Share',
      'Import',
    ]);
    expect(screen.queryByRole('tab')).toBeNull();
    const button = screen.getByRole('button', { name: 'Share' });
    await user.click(button);
    expect(document.activeElement).toBe(button);
    expect(share).toHaveBeenCalledOnce();
    expect(write).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('copies a ready-to-send caption when a share sheet is unavailable', async () => {
    const user = userEvent.setup();
    await show(<FlybyDialog {...flyby()} />);
    await user.click(screen.getByRole('button', { name: 'Share' }));
    expect(await navigator.clipboard.readText()).toBe(code + '\n#Tailfin');
    expect(screen.getByRole('button', { name: 'Copied' })).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Import' }));
    expect(document.activeElement).toBe(screen.getByRole('textbox'));
    await user.click(screen.getByRole('button', { name: 'Paste' }));
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Fly here' })),
    );
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Fly here' }).disabled).toBe(
      false,
    );
    expect(screen.queryByRole('textbox')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    const editor = screen.getByRole<HTMLTextAreaElement>('textbox');
    expect(editor.value).toBe(code + '\n#Tailfin');
    expect(document.activeElement).toBe(editor);
    expect(editor.selectionStart).toBe(0);
    expect(editor.selectionEnd).toBe(editor.value.length);
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Import' }));
  });

  it('uses the clipboard when the share sheet rejects the payload before opening', async () => {
    const user = userEvent.setup();
    const share = vi.fn<Navigator['share']>().mockResolvedValue(undefined);
    Object.defineProperties(navigator, {
      share: { configurable: true, value: share },
      canShare: { configurable: true, value: () => false },
    });
    await show(<FlybyDialog {...flyby()} />);
    await user.click(screen.getByRole('button', { name: 'Share' }));
    expect(share).not.toHaveBeenCalled();
    expect(await navigator.clipboard.readText()).toBe(code + '\n#Tailfin');
  });

  it('does not open multiple share sheets while a request is pending', async () => {
    const user = userEvent.setup();
    const sheet = deferred<void>();
    const share = vi.fn<Navigator['share']>().mockReturnValue(sheet.promise);
    Object.defineProperty(navigator, 'share', { configurable: true, value: share });
    await show(<FlybyDialog {...flyby()} />);
    const send = screen.getByRole('button', { name: 'Share' });
    await user.click(send);
    expect(send.hasAttribute('data-pending')).toBe(true);
    await user.keyboard('{Enter}');
    expect(share).toHaveBeenCalledOnce();
    await act(async () => {
      sheet.resolve();
      await sheet.promise;
    });
    await waitFor(() => expect(send.hasAttribute('data-pending')).toBe(false));
    expect(document.activeElement).toBe(send);
  });

  it('ignores a clipboard response after leaving the import editor', async () => {
    const user = userEvent.setup();
    const pending = deferred<string>();
    vi.spyOn(navigator.clipboard, 'readText').mockReturnValueOnce(pending.promise);
    await show(<FlybyDialog {...flyby()} />);
    await user.click(screen.getByRole('button', { name: 'Import' }));
    await user.click(screen.getByRole('button', { name: 'Paste' }));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await act(async () => {
      pending.resolve(code);
      await pending.promise;
    });
    expect(screen.getByRole('button', { name: 'Share' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Fly here' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Import' }));
    expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe('');
  });

  it('selects the entire caption for manual copy if both APIs are blocked', async () => {
    const user = userEvent.setup();
    const share = vi
      .fn<Navigator['share']>()
      .mockRejectedValue(new DOMException('Denied', 'NotAllowedError'));
    Object.defineProperty(navigator, 'share', { configurable: true, value: share });
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('Blocked'));
    await show(<FlybyDialog {...flyby()} />);
    await user.click(screen.getByRole('button', { name: 'Share' }));
    const fallback = await screen.findByRole<HTMLTextAreaElement>('textbox', {
      name: /copy the text manually/,
    });
    expect(fallback.value).toBe(code + '\n#Tailfin');
    expect(fallback.selectionEnd).toBe(fallback.value.length);
    expect(fallback.selectionStart).toBe(0);
  });

  it('allows a paste error to be corrected and requires confirmation before flight', async () => {
    const user = userEvent.setup();
    const props = flyby();
    await show(<FlybyDialog {...props} initial={'tf:bad'} />);
    const input = screen.getByRole<HTMLTextAreaElement>('textbox');
    expect(document.activeElement).toBe(input);
    const go = screen.getByRole<HTMLButtonElement>('button', { name: 'Fly here' });
    expect(go.disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toContain('Check');
    await user.clear(input);
    await user.type(input, '68.15, 13.61');
    expect(go.disabled).toBe(false);
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(props.handle.teleportToLocation).not.toHaveBeenCalled();
    await user.paste('#Tailfin\n' + code);
    const confirm = screen.getByRole<HTMLButtonElement>('button', { name: 'Fly here' });
    expect(confirm.disabled).toBe(false);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(document.activeElement).toBe(confirm);
    expect(props.handle.teleportToLocation).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(props.resume).toHaveBeenCalledOnce());
    expect(props.handle.teleportToLocation).toHaveBeenCalledOnce();
  });
});
