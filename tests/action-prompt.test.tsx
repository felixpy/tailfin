// @vitest-environment jsdom
import { noteGamepad } from '@/simulation/input-source';
import { bindFlightInputListeners } from '@/simulation/flight-input';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { factoryFinish } from '@/aircraft/finish';
import { useStageBridge } from '@/app/use-stage-bridge';
import type { PhotoSession } from '@/capture/activity-camera';
import * as album from '@/capture/flight-album';
import { DEFAULT_FLIGHT_SETTINGS } from '@/config/constants';
import { STANDARD_PAD } from '@/config/flight-controls';
import type { FlightRuntime, FlightSettings, HangarControls } from '@/contracts';
import type { ActionChoice, ActionResult, AircraftActionStatus } from '@/gameplay/aircraft-action';
import { defaultProfile, type Profile } from '@/gameplay/wardrobe';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { createLanguageSession } from '@/i18n/session';
import { readProgress } from '@/platform/storage/achievements';
import { storageCatalog } from '@/platform/storage/catalog';
import { createInitialTelemetry } from '@/simulation/flight-atmosphere';
import { FlightHub } from '@/ui/FlightHub';
import type { FlightNotice } from '@/ui/FlightToast';
import { Hangar } from '@/ui/hangar/Hangar';
import { FlightContext } from '@engine/core/FlightContext';
import { TelemetryStore } from '@engine/core/telemetry';
import { ViewportControlStore } from '@engine/core/viewport-controls';

vi.mock('@/ui/atlas/Destinations', () => ({ Destinations: () => null }));
vi.mock('@/ui/menu/ReleaseMenu', () => ({ ReleaseMenu: () => null }));

beforeAll(() => {
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
    },
  });
  Object.assign(HTMLElement.prototype, { scrollIntoView() {}, showPopover() {}, hidePopover() {} });
  Object.assign(Element.prototype, { getAnimations: () => [] });
  document.head.append(
    Object.assign(document.createElement('style'), {
      textContent: '[popover] { display: block !important }',
    }),
  );
});
function usePad(id = 'Xbox') {
  act(() => noteGamepad({ index: 0, id, axes: [0.7, 0, 0, 0], buttons: [] } as unknown as Gamepad));
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.removeItem(storageCatalog.settings.achievements[0]);
});

const ready = { busy: false, following: false, elapsedSeconds: 0 };
const launch = {
  label: { en: 'Jump', 'zh-CN': '起跳' },
  detail: { en: 'North deck', 'zh-CN': '北侧跳台' },
};

const experiences = ['wingsuit', 'pool', 'bungee'].map((id) => ({
  id,
  title: { en: id },
  category: { en: 'On board' },
  description: { en: 'Explore ' + id },
  image: '/' + id + '.webp',
}));

const swim: AircraftActionStatus = {
  ...ready,
  experiences,
  following: true,
  activeExperience: 'pool',
  activeView: 2,
  views: [
    { id: 1, label: { en: 'Poolside' } },
    { id: 2, label: { en: 'Underwater' } },
  ],
  prompt: { label: { en: 'Return to ship' }, detail: { en: 'WASD to walk and swim' } },
};

function completedJump(): ActionResult {
  return Object.freeze({
    exit: 1,
    wingsuit: true,
    durationS: 150,
    dropM: 4000,
    distanceM: 3700,
    maxSpeedMps: 60,
    deploymentM: 1000,
    deploymentS: 75,
    profile: [
      [0, 4200],
      [75, 1000],
      [150, 200],
    ],
    automatic: true,
  } as const);
}

async function start(toast: FlightNotice | null = null) {
  const user = userEvent.setup();
  const session = await createLanguageSession({ saved: 'en', languages: ['en'], save: () => true });
  const viewportControls = new ViewportControlStore();
  const mode = { cleanCaptureMode: false };
  const photographRef: { current: (() => void) | null } = { current: null };
  const telemetry = new TelemetryStore();
  const trigger = vi.fn<FlightRuntime['triggerAircraftAction']>(() => true);
  const getStatus = vi.fn<FlightRuntime['getAircraftAction']>(() => ({ ...ready, prompt: launch }));
  const gamepad = vi.fn<FlightRuntime['getGamepadConnected']>(() => false);
  const handle: Partial<FlightRuntime> = {
    canWave: () => false,
    getAircraftAction: getStatus,
    setTouchAxes: vi.fn<FlightRuntime['setTouchAxes']>(),
    triggerAircraftAction: trigger,
    getGamepadConnected: gamepad,
    getTraffic: () => 'normal',
    getAltitudeState: () => ({
      selectedAltM: 3000,
      effectiveTargetAltM: 3000,
      currentAltM: 3000,
      msaFloorM: 0,
      msaActive: false,
      mode: 'ALT',
    }),
  };
  const params: FlightSettings = { ...DEFAULT_FLIGHT_SETTINGS, aircraft: 'sky-gate' };
  const nav = {
    activeLocationId: null,
    locationLabel: 'Alps',
    locationTag: 'CH',
    isNavigating: false,
  };
  const notify = vi.fn<() => void>();
  function Frame() {
    const [controlsOpen, setControlsOpen] = useState(false);
    const [hudVisible, setHudVisible] = useState(false);
    const bridge = useStageBridge({ telemetry, viewportControls, setControlsOpen, setHudVisible });
    const chrome = { ...mode, ...bridge, controlsOpen, setControlsOpen, hudVisible, setHudVisible };
    return (
      <LanguageProvider session={session}>
        <FlightContext.Provider value={{ chrome, telemetry, viewportControls }}>
          <FlightHub
            handle={handle as FlightRuntime}
            photographRef={photographRef}
            params={params}
            telemetry={createInitialTelemetry('swiss-alps', 0.8)}
            nav={nav}
            quality={{ mode: 'auto', level: 'high', measuredMs: null }}
            radio={{ stationId: params.radioStation, state: 'off', volume: 0 }}
            toast={toast}
            notify={notify}
          />
        </FlightContext.Provider>
      </LanguageProvider>
    );
  }
  const view = render(<Frame />);
  return {
    user,
    mode,
    session,
    viewportControls,
    photographRef,
    trigger,
    getStatus,
    handle,
    gamepad,
    params,
    nav,
    refresh: () => view.rerender(<Frame />),
    async openFlight() {
      await user.keyboard('{Escape}');
      await user.click(await screen.findByRole('tab', { name: 'Settings' }));
      expect(screen.getByRole('tab', { name: 'Flight', selected: true })).toBeDefined();
    },
  };
}

async function onDeck() {
  const hub = await start();
  const selected: Record<ActionChoice['axis'], 0 | 1> = { roll: 0, pitch: 0 };
  const select = vi.fn<FlightRuntime['selectActionOption']>((axis, index) => {
    selected[axis] = index;
    return true;
  });
  hub.handle.selectActionOption = select;
  hub.getStatus.mockImplementation(() => ({
    ...ready,
    following: true,
    phase: 'deck',
    prompt: {
      label: launch.label,
      choices: [
        {
          axis: 'roll',
          label: { en: 'Exit' },
          options: [{ en: 'Port gallery' }, { en: 'Starboard gallery' }],
          selected: selected.roll,
        },
        {
          axis: 'pitch',
          label: { en: 'Jump type' },
          options: [{ en: 'Wingsuit' }, { en: 'Skydive' }],
          selected: selected.pitch,
        },
      ],
    },
  }));
  hub.refresh();
  return { ...hub, select, selected };
}

function photoLens() {
  return {
    close: vi.fn<PhotoSession['close']>(),
    reset: vi.fn<PhotoSession['reset']>(),
    move: vi.fn<PhotoSession['move']>(),
    fov: 58,
    orbit: true,
  };
}

describe('activity photo shortcut', () => {
  it('passes one physical shutter edge from flight to a frozen frame and back', async () => {
    const hub = await start({ type: 'photo', size: '1600 × 900' });
    const snap = vi.spyOn(album, 'photograph').mockResolvedValue(null);
    const lens = photoLens();
    const open = vi.fn<() => PhotoSession>(() => lens);
    hub.handle.startPhotoMode = open;
    const character = vi.fn<NonNullable<FlightRuntime['characterButton']>>(
      (key) => key === 'light',
    );
    const pilot = {};
    const gear = vi.fn<() => void>();
    const input = bindFlightInputListeners({
      domElement: document.createElement('canvas'),
      isPaused: () => hub.viewportControls.state.paused,
      isDisposed: () => false,
      getMotionTarget: () => (hub.getStatus()?.activeExperience ? pilot : undefined),
      getCameraMode: () => (hub.getStatus()?.following ? 'action' : 'chase'),
      onPhotograph: () => hub.photographRef.current?.(),
      characterButton: character,
      onToggleGear: gear,
      hasRetractableGear: () => true,
      onSelectCameraMode: vi.fn<() => void>(),
      onToggleAutopilot: vi.fn<() => void>(),
      onCycleFlaps: vi.fn<() => void>(),
      onPointerDrag: vi.fn<() => void>(),
      onWheelZoom: vi.fn<() => void>(),
    });
    let id = 'Xbox';
    let down: number[] = [];
    const pads = () =>
      id
        ? [
            {
              id,
              index: 0,
              connected: true,
              mapping: 'standard',
              axes: [0, 0, 0, 0],
              buttons: Array.from({ length: 17 }, (_, i) => ({
                pressed: down.includes(i),
                value: Number(down.includes(i)),
              })),
            },
          ]
        : [];
    vi.stubGlobal('navigator', { getGamepads: pads });
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
    async function sample(...buttons: number[]) {
      down = buttons;
      await act(async () => {
        if (!hub.viewportControls.state.paused) input.sampleGamepad();
        vi.advanceTimersByTime(48);
      });
    }
    try {
      await sample();
      await sample(12);
      expect(snap).toHaveBeenCalledOnce();
      expect(open).not.toHaveBeenCalled();
      hub.getStatus.mockReturnValue({ ...swim, activeExperience: 'skydive', smoke: false });
      hub.refresh();
      await sample(12);
      expect(open).not.toHaveBeenCalled();
      await sample(2);
      await sample();
      expect(character.mock.calls.filter(([key]) => key === 'light')).toEqual([
        ['light', true],
        ['light', false],
      ]);
      await sample(12);
      await sample(12);
      expect(open).toHaveBeenCalledOnce();
      expect(hub.viewportControls.state.paused).toBe(true);
      expect(screen.getByRole('dialog').textContent).not.toContain('Saved to album');
      await sample(2);
      await sample(12, 15);
      await sample(12);
      await sample();
      id = '';
      await sample();
      id = 'DualSense';
      await sample(12);
      await sample(12);
      expect(snap).toHaveBeenCalledOnce();
      await sample();
      await sample(12);
      await sample(12);
      expect(snap).toHaveBeenCalledTimes(2);
      await sample(1, 12);
      expect(lens.close).toHaveBeenCalledOnce();
      expect(hub.viewportControls.state.paused).toBe(false);
      hub.getStatus.mockReturnValue(ready);
      hub.refresh();
      await sample(12);
      await sample(12);
      expect(snap).toHaveBeenCalledTimes(2);
      await sample(2);
      expect(gear).toHaveBeenCalledOnce();
      await sample(12);
      expect(snap).toHaveBeenCalledTimes(3);
      expect(open).toHaveBeenCalledOnce();
    } finally {
      input.dispose();
      vi.useRealTimers();
      vi.unstubAllGlobals();
      act(() => noteGamepad(undefined));
    }
  });

  it('keeps the shutter closed during a transfer, a lift choice or an unavailable activity frame', async () => {
    const hub = await start();
    const snap = vi.spyOn(album, 'photograph').mockResolvedValue(null);
    const open = vi.fn<() => undefined>(() => undefined);
    hub.handle.startPhotoMode = open;
    const room = { ...swim, activeExperience: 'quarters' };
    hub.getStatus.mockReturnValue(room);
    hub.refresh();
    act(() => hub.photographRef.current?.());
    expect(open).toHaveBeenCalledOnce();
    expect(hub.viewportControls.state.paused).toBe(false);
    open.mockClear();
    for (const status of [
      { ...room, transitioning: true },
      { ...room, habitat: { place: 'lift', x: 0, z: 1, heading: 0, floor: 'pool' } as const },
      { ...room, result: completedJump() },
    ]) {
      hub.getStatus.mockReturnValue(status);
      hub.refresh();
      act(() => hub.photographRef.current?.());
      fireEvent.keyDown(window, { code: 'KeyK' });
      fireEvent.keyUp(window, { code: 'KeyK' });
    }
    expect(open).not.toHaveBeenCalled();
    expect(snap).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeDefined();
  });

  it.each(['sr22t', 'a350-1000'] as const)(
    'keeps the %s action out of the collapsed tools',
    async (id) => {
      const { params, getStatus, refresh, trigger, user } = await start();
      params.aircraft = id;
      getStatus.mockReturnValue({ ...ready, prompt: { label: { en: 'Begin sequence' } } });
      refresh();
      const startButton = screen.getByRole('button', { name: 'Begin sequence' });
      expect(startButton.closest('.tf-extra-tools')).toBeNull();
      expect(startButton.getAttribute('aria-keyshortcuts')).toBe('F');
      await user.click(startButton);
      expect(trigger).toHaveBeenCalledOnce();
      getStatus.mockReturnValue({
        ...ready,
        following: true,
        prompt: { label: { en: 'Return to flight' } },
      });
      refresh();
      expect(
        screen.getByRole('button', { name: 'Return to flight' }).closest('.tf-extra-tools'),
      ).toBeNull();
      expect(screen.queryByRole('button', { name: 'Begin sequence' })).toBeNull();
    },
  );

  it('freezes on the first K, takes one shot on the next K and resumes without opening a menu', async () => {
    const hub = await start();
    const shutter = vi.spyOn(album, 'photograph').mockResolvedValue(null);
    const lens = photoLens();
    const openPhoto = vi.fn<() => PhotoSession>(() => lens);
    hub.getStatus.mockReturnValue({ ...swim, activeExperience: 'wingsuit', phase: 'flight' });
    hub.handle.startPhotoMode = openPhoto;
    hub.refresh();
    const key = (code: string, repeat = false) => fireEvent.keyDown(window, { code, repeat });
    key('KeyK');
    expect(screen.getByRole('dialog', { name: 'Photo mode' })).toBeDefined();
    expect(hub.viewportControls.state.paused).toBe(true);
    key('KeyK', true);
    fireEvent.keyUp(window, { code: 'KeyK' });
    expect(shutter).not.toHaveBeenCalled();
    key('KeyF');
    expect(hub.trigger).not.toHaveBeenCalled();
    key('KeyR');
    expect(lens.reset).toHaveBeenCalledOnce();
    await act(async () => {
      key('KeyK');
    });
    expect(shutter).toHaveBeenCalledOnce();
    expect(openPhoto).toHaveBeenCalledOnce();
    expect(hub.viewportControls.state.paused).toBe(true);
    fireEvent.keyUp(window, { code: 'KeyK' });
    key('Escape');
    expect(lens.close).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(hub.viewportControls.state.paused).toBe(false);
    expect(hub.getStatus()?.activeExperience).toBe('wingsuit');
    key('KeyK');
    cleanup();
    expect(hub.viewportControls.state.paused).toBe(false);
    expect(lens.close).toHaveBeenCalledTimes(2);
  });

  it('keeps quick capture outside activities and ignores K in dialogs and text fields', async () => {
    const hub = await start();
    const shutter = vi.spyOn(album, 'photograph').mockResolvedValue(null);
    hub.handle.startPhotoMode = vi.fn<() => undefined>(() => undefined);
    hub.refresh();
    const input = document.createElement('input');
    document.body.append(input);
    fireEvent.keyDown(input, { code: 'KeyK' });
    input.remove();
    fireEvent.keyDown(window, { code: 'KeyK', ctrlKey: true });
    expect(hub.handle.startPhotoMode).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.keyDown(window, { code: 'KeyK' });
    });
    expect(shutter).toHaveBeenCalledOnce();
    expect(hub.viewportControls.state.paused).toBe(false);
    await hub.user.keyboard('{Escape}');
    fireEvent.keyDown(window, { code: 'KeyK' });
    expect(shutter).toHaveBeenCalledOnce();
  });
});

describe('flight deck walk', () => {
  const gallery = [
    ...experiences.map((item) => ({ ...item, category: { en: 'Open air' } })),
    {
      id: 'bridge',
      category: { en: 'On board' },
      title: { en: 'Flight deck', 'zh-CN': '驾驶室' },
      description: { en: 'Watch four exterior cameras' },
      image: '/bridge.webp',
    },
  ];
  const walk: AircraftActionStatus = {
    ...ready,
    experiences: gallery,
    following: true,
    activeExperience: 'bridge',
    phase: 'bridge',
    perspective: 'third',
    prompt: { label: { en: 'Walk the bridge' }, passive: true },
  };
  const monitor: AircraftActionStatus = {
    ...ready,
    experiences: gallery,
    following: true,
    activeExperience: 'bridge',
    phase: 'monitor',
    activeView: 1,
    views: ['Bow', 'Drive', 'Below', 'Exterior'].map((en, i) => ({ id: i + 1, label: { en } })),
    prompt: { label: { en: 'Step back', 'zh-CN': '退出监看' } },
  };
  const keys = (root: Element) => [...root.querySelectorAll('kbd')].map((key) => key.textContent);
  const hud = () => screen.getByRole('complementary');

  it('keeps flight F for Activities, then enters the on-board gallery without a score', async () => {
    const { refresh, params, handle, getStatus, trigger, user } = await start();
    const enter = vi.fn<(id: string) => boolean>(() => true);
    handle.startExperience = enter;
    params.cameraMode = 'cockpit';
    getStatus.mockReturnValue({
      ...ready,
      experiences: gallery,
      prompt: { label: { en: 'Activities' } },
    });
    refresh();
    const menu = screen.getByRole('button', { name: 'Activities' });
    expect(menu.getAttribute('aria-keyshortcuts')).toBe('F');
    await user.click(menu);
    await user.click(screen.getByRole('button', { name: 'On board' }));
    expect(screen.getByRole('radio', { name: 'Flight deck', checked: true })).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Start activity' }));
    expect(enter).toHaveBeenCalledExactlyOnceWith('bridge');
    getStatus.mockReturnValue(walk);
    refresh();
    expect(keys(hud())).toEqual(['W', 'S', 'A', 'D', 'Shift', 'Z']);
    expect(screen.queryByText('Walk the bridge')).toBeNull();
    expect(document.querySelector('.tf-live-score,.tf-quick-action,.tf-rhythm')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Choose activity' }).getAttribute('aria-keyshortcuts'),
    ).toBe('B');
    for (const en of ['View cameras', 'Take controls', 'Return to quarters']) {
      getStatus.mockReturnValue({
        ...walk,
        atReturnDoor: en === 'Return to quarters',
        prompt: { label: { en } },
      });
      refresh();
      const action = screen.getByRole('button', { name: en });
      expect(keys(action)).toEqual(['F']);
      await user.click(action);
    }
    expect(trigger).toHaveBeenCalledTimes(3);
    usePad('DualSense');
    expect(keys(hud())).toEqual(['×', 'R3']);
    getStatus.mockReturnValue(walk);
    refresh();
    expect(keys(hud())).toEqual(['LS', 'L3', 'R3']);
  });

  it('leaves the screen in charge of its channel label and routes clicks to adjacent and direct cameras', async () => {
    const { refresh, handle, getStatus, trigger } = await start();
    const select = vi.fn<(id: number) => boolean>(() => true);
    const back = vi.fn<NonNullable<FlightRuntime['characterButton']>>(() => true);
    handle.selectExperienceView = select;
    handle.characterButton = back;
    getStatus.mockReturnValue(monitor);
    refresh();
    fireEvent.keyDown(window, { code: 'KeyB', key: 'b' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(back).not.toHaveBeenCalled();
    expect(
      document.querySelector('.tf-play-activities,.tf-quick-action,.tf-activity-view'),
    ).toBeNull();
    expect(keys(screen.getByRole('button', { name: 'Paused' }))).toEqual(['Space']);
    expect(
      screen.getByRole('button', { name: 'Step back' }).getAttribute('aria-keyshortcuts'),
    ).toBe('F B Escape');
    const strip = screen.getByRole('group', { name: 'Switch camera' });
    expect(strip.textContent).toBe('←1234→');
    const camera = within(strip);
    fireEvent.click(camera.getByRole('button', { name: /Previous camera · Exterior/ }));
    fireEvent.click(camera.getByRole('button', { name: /Next camera · Drive/ }));
    fireEvent.click(camera.getByRole('button', { name: '3 · Below' }));
    expect(select.mock.calls).toEqual([[4], [2], [3]]);
    getStatus.mockReturnValue({ ...monitor, activeView: 4 });
    refresh();
    expect(camera.getByRole('button', { pressed: true }).textContent).toBe('4');
    fireEvent.click(camera.getByRole('button', { name: /Next camera · Bow/ }));
    expect(select).toHaveBeenLastCalledWith(1);
    getStatus.mockReturnValue({ ...monitor, activeView: 0 });
    refresh();
    expect(screen.queryByRole('group', { name: 'Switch camera' })).toBeNull();
    fireEvent.keyDown(window, { code: 'Backspace', key: 'Backspace' });
    fireEvent.keyDown(window, { code: 'Backspace', key: 'Backspace', repeat: true });
    expect(back.mock.calls).toEqual([
      ['back', true],
      ['back', false],
    ]);
    expect(trigger).not.toHaveBeenCalled();
  });

  it.each([
    ['Xbox', 'A', 'B'],
    ['DualSense', '×', '○'],
  ])(
    'uses %s face buttons, D-pad and translated labels without a second view or shutter',
    async (pad, use, back) => {
      const hub = await start();
      hub.getStatus.mockReturnValue(monitor);
      hub.refresh();
      usePad(pad);
      expect(keys(hud())).toEqual([use, back, '←', '→']);
      expect(keys(screen.getByRole('button', { name: 'Photo mode' }))).toEqual(['D-pad ↑']);
      expect(screen.queryByRole('button', { name: 'Choose activity' })).toBeNull();
      await act(async () => {
        await hub.session.select('zh-CN');
      });
      expect(keys(screen.getByRole('button', { name: '退出监看' }))).toEqual([use, back]);
      expect(screen.getByRole('group', { name: '切换机位' }).textContent).toBe('←切换机位→');
      expect(hud().querySelectorAll('[data-shape=dpad]').length).toBe(2);
    },
  );

  it('freezes a monitor with K and restores the same camera with no menu or extra interaction', async () => {
    const hub = await start();
    const lens = photoLens();
    hub.handle.startPhotoMode = () => lens;
    hub.getStatus.mockReturnValue({ ...monitor, activeView: 3 });
    hub.refresh();
    fireEvent.keyDown(window, { code: 'KeyK' });
    expect(screen.getByRole('dialog', { name: 'Photo mode' })).toBeDefined();
    expect(screen.queryByRole('group', { name: 'Switch camera' })).toBeNull();
    fireEvent.keyUp(window, { code: 'KeyK' });
    fireEvent.keyDown(window, { code: 'Escape' });
    expect(lens.close).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: '3 · Below', pressed: true })).toBeDefined();
    expect(hub.trigger).not.toHaveBeenCalled();
  });

  it('shows the walking controls while paused without advertising a passive F or aircraft camera slots', async () => {
    const { user, getStatus, refresh } = await start();
    getStatus.mockReturnValue(walk);
    refresh();
    await user.keyboard('{Escape}');
    const pause = screen.getByRole('dialog', { name: 'Paused' });
    expect(keys(pause.querySelector('.tf-jump-keys')!)).toEqual(['W', 'S', 'A', 'D', 'Shift', 'Z']);
    await user.click(within(pause).getByRole('button', { name: 'Settings' }));
    expect(screen.queryByRole('button', { name: 'Walk the bridge' })).toBeNull();
    expect(screen.queryByText('Control room')).toBeNull();
    expect(keys(screen.getByRole('button', { name: /^Switch view/ }))).toEqual(['Z']);
    await user.click(screen.getByRole('button', { name: 'Shortcuts' }));
    const guide = within(await screen.findByRole('dialog', { name: 'Shortcuts' }));
    expect(keys(guide.getByRole('tabpanel'))).toEqual(
      expect.arrayContaining(['W', 'S', 'A', 'D', 'Shift', 'B', 'Z', 'K']),
    );
    expect(keys(guide.getByRole('tabpanel'))).not.toContain('F');
    await user.click(guide.getByRole('tab', { name: 'Gamepad' }));
    expect(keys(guide.getByRole('tabpanel'))).toEqual(
      expect.arrayContaining(['L3', 'R3', 'B', 'D-pad ↑']),
    );
    expect(keys(guide.getByRole('tabpanel'))).not.toContain('D-pad ↓');
  });

  it('keeps monitor controls and movement mutually exclusive in pause, camera settings and both shortcut tabs', async () => {
    const { user, getStatus, refresh } = await start();
    getStatus.mockReturnValue(monitor);
    refresh();
    await user.click(screen.getByRole('button', { name: 'Paused' }));
    const pause = screen.getByRole('dialog', { name: 'Paused' });
    expect(keys(pause.querySelector('.tf-jump-keys')!)).toEqual(['←', '→', '1–4', 'F', 'K']);
    await user.click(within(pause).getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('radiogroup', { name: 'Switch camera' })).toBeDefined();
    expect(screen.queryByText('Control room')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Shortcuts' }));
    const guide = within(await screen.findByRole('dialog', { name: 'Shortcuts' }));
    function binding(name: string) {
      return keys(within(guide.getByRole('tabpanel')).getByText(name).nextElementSibling!);
    }
    expect(binding('Switch camera')).toEqual(['←', '→', '1', '2', '3', '4']);
    expect(binding('Step back')).toEqual(['F', 'B', 'Esc']);
    expect(keys(guide.getByRole('tabpanel'))).not.toContain('Z');
    await user.click(guide.getByRole('tab', { name: 'Gamepad' }));
    expect(binding('Switch camera')).toEqual(['←', '→']);
    expect(binding('Step back')).toEqual(['A', 'B']);
    expect(keys(guide.getByRole('tabpanel'))).not.toContain('R3');
  });
});

describe('aircraft action prompt', () => {
  it('replaces the arrival coordinates with the activity prompt on a direct jump link', async () => {
    const { getStatus, refresh } = await start({
      type: 'navigation',
      id: null,
      name: 'Arrival point',
      lat: 46.58,
      lon: 7.98,
      altitude: 12000,
    });
    expect(screen.getByText('Arrival point')).toBeDefined();
    getStatus.mockReturnValue({
      ...ready,
      following: true,
      activeExperience: 'wingsuit',
      experiences,
      phase: 'deck',
      prompt: { label: launch.label, detail: { en: 'WASD move · Shift sprint' } },
    });
    refresh();
    expect(screen.queryByText('Arrival point')).toBeNull();
    const cue = screen.getByRole('complementary').querySelector('.tf-activity-cue')!;
    expect(cue.textContent).toContain('Jump');
    expect(Array.from(cue.querySelectorAll('kbd'), (key) => key.textContent)).toEqual([
      'F',
      'Shift',
    ]);
  });

  it('keeps identity, wardrobe and settings distinct with keyboard and touch navigation', async () => {
    const { user, handle, refresh, viewportControls } = await start();
    let pilot: Profile = defaultProfile;
    handle.getProfile = () => pilot;
    handle.setProfile = (next) => {
      pilot = next;
      return true;
    };
    refresh();
    await user.keyboard('{Escape}');
    const menu = within(screen.getByRole('tablist', { name: 'Flight menu' }));
    expect(menu.getAllByRole('tab').map((item) => item.getAttribute('aria-label'))).toEqual([
      'World atlas',
      'Hangar',
      'Character',
      'Wardrobe',
      'Album',
      'Flight log',
      'Settings',
    ]);
    expect(screen.queryByRole('tab', { name: 'Audio' })).toBeNull();
    await user.keyboard('[BracketLeft]');
    expect(menu.getByRole('tab', { name: 'Settings', selected: true })).toBe(
      document.activeElement,
    );
    const settings = within(screen.getByRole('tablist', { name: 'Settings' }));
    expect(settings.getAllByRole('tab').map((item) => item.getAttribute('aria-label'))).toEqual([
      'Flight',
      'Weather & time',
      'Audio',
      'Graphics',
    ]);
    await user.keyboard('[BracketRight]');
    expect(menu.getByRole('tab', { name: 'World atlas', selected: true })).toBe(
      document.activeElement,
    );
    await user.pointer({ keys: '[TouchA]', target: menu.getByRole('tab', { name: 'Character' }) });
    const input = screen.getByRole('textbox', { name: 'Call sign' });
    await user.type(input, 'Robin{Backspace}n{Enter}');
    expect(pilot.name).toBe('Robin');
    await user.click(screen.getByRole('button', { name: 'Wardrobe' }));
    expect(screen.queryByRole('textbox', { name: 'Call sign' })).toBeNull();
    expect(menu.getByRole('tab', { name: 'Wardrobe', selected: true })).toBe(
      document.activeElement,
    );
    await user.keyboard('b');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(viewportControls.state.paused).toBe(false);
  });

  it('exposes activities directly on the flight screen even when the aircraft has no prompt', async () => {
    const { user, getStatus, trigger, refresh, viewportControls, handle } = await start();
    getStatus.mockReturnValue({ ...ready, experiences });
    handle.startExperience = vi.fn<NonNullable<typeof handle.startExperience>>(() => true);
    refresh();
    const play = screen.getByRole('button', { name: 'Activities' });
    expect(play.getAttribute('aria-keyshortcuts')).toBe('F');
    expect(screen.queryByRole('complementary')).toBeNull();
    await user.click(play);
    const dialog = screen.getByRole('dialog', { name: 'Activities' });
    expect(within(dialog).queryByRole('tablist')).toBeNull();
    expect(viewportControls.state.paused).toBe(true);
    expect(handle.startExperience).not.toHaveBeenCalled();
    await user.keyboard('{ArrowDown}{Enter}');
    expect(handle.startExperience).toHaveBeenCalledExactlyOnceWith('pool');
    expect(trigger).not.toHaveBeenCalled();
    expect(viewportControls.state.paused).toBe(false);
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Flight menu' })).toBeDefined();
    expect(screen.queryByRole('dialog', { name: 'Activities' })).toBeNull();
  });
  it('hides the entire interface in one action without stopping movement or losing the H setting', async () => {
    const { user, getStatus, trigger, refresh, viewportControls } = await start();
    getStatus.mockReturnValue(swim);
    refresh();
    await user.keyboard('h');
    expect(document.querySelector('.tf-activity')).not.toBeNull();
    await user.keyboard('{Control>}u{/Control}');
    expect(screen.getByRole('button', { name: 'Choose activity' })).toBeDefined();
    await user.keyboard('u');
    expect(
      document.querySelector('.tf-play-activities,.tf-activity,.tf-hotspot,.tf-hud,.tf-paused'),
    ).toBeNull();
    expect(viewportControls.state.paused).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Show or hide interface' }));
    expect(document.querySelector('.tf-activity')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Toggle HUD' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(trigger).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Show or hide interface' }));
    expect(document.querySelector('.tf-hotspot')).toBeNull();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Paused' })).toBeDefined();
  });
  it('focuses the selected activity on the F menu request and takes arrows and Enter directly', async () => {
    const { user, handle, getStatus, refresh, viewportControls } = await start();
    let open: (() => void) | undefined;
    handle.onExperienceMenu = (callback) => {
      open = callback;
      return () => {
        open = undefined;
      };
    };
    const begin = vi.fn<(id: string) => boolean>(() => true);
    handle.startExperience = begin;
    getStatus.mockReturnValue({ ...ready, experiences, prompt: { label: { en: 'Activities' } } });
    refresh();
    act(() => open?.());
    expect(viewportControls.state.paused).toBe(true);
    expect(document.activeElement).toBe(
      screen.getByRole('radio', { name: 'wingsuit', checked: true }),
    );
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'pool', checked: true }));
    await user.keyboard('{Enter}');
    expect(begin).toHaveBeenCalledExactlyOnceWith('pool');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(viewportControls.state.paused).toBe(false);
  });

  it.each([
    ['bungee', 'fall'],
    ['bungee', 'compression'],
    ['bungee', 'rebound'],
    ['bungee', 'settling'],
    ['bungee', 'net'],
    ['swing', 'locking'],
    ['swing', 'swing'],
  ])('offers a direct safe return during %s / %s', async (id, phase) => {
    const { user, getStatus, handle, trigger, refresh, viewportControls } = await start();
    const startActivity = vi.fn<(id: string) => boolean>(() => true),
      exit = vi.fn<() => void>();
    handle.startExperience = startActivity;
    handle.endExperience = exit;
    getStatus.mockReturnValue({
      ...swim,
      experiences: [...experiences, { ...experiences[0]!, id: 'swing' }],
      activeExperience: id,
      phase,
    });
    refresh();
    await user.keyboard('{Escape}');
    const dialog = within(screen.getByRole('dialog', { name: 'Paused' }));
    expect(document.activeElement).toBe(dialog.getByRole('button', { name: 'Resume activity' }));
    expect(viewportControls.state.paused).toBe(true);
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(dialog.getByRole('button', { name: 'Return to deck' }));
    expect(trigger).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(trigger).toHaveBeenCalledTimes(1);
    expect(startActivity).not.toHaveBeenCalled();
    expect(exit).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(viewportControls.state.paused).toBe(false);
  });
  it('stays frozen between pause, activities and settings, then leaves only the active sport', async () => {
    const { user, getStatus, handle, trigger, refresh, viewportControls } = await start();
    const startActivity = vi.fn<(id: string) => boolean>(() => true),
      exit = vi.fn<() => void>();
    handle.startExperience = startActivity;
    handle.endExperience = exit;
    getStatus.mockReturnValue({ ...swim, activeExperience: 'bungee', phase: 'fall' });
    refresh();
    const transitions: boolean[] = [];
    const sub = viewportControls.subscribe(() => transitions.push(viewportControls.state.paused));
    await user.keyboard('{Escape}');
    const current = () => within(screen.getByRole('dialog', { name: 'Paused' }));
    await user.click(current().getByRole('button', { name: 'Activities' }));
    expect(screen.getByRole('radio', { name: 'bungee', checked: true })).toBeDefined();
    await user.keyboard('{Backspace}');
    expect(document.activeElement).toBe(current().getByRole('button', { name: 'Activities' }));
    await user.click(current().getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('tab', { name: 'Settings', selected: true })).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Back to pause' }));
    expect(document.activeElement).toBe(current().getByRole('button', { name: 'Settings' }));
    expect(transitions).toEqual([true]);
    await user.click(current().getByRole('button', { name: 'Exit activity' }));
    expect(trigger).not.toHaveBeenCalled();
    expect(startActivity).not.toHaveBeenCalled();
    expect(exit).toHaveBeenCalledTimes(1);
    expect(transitions).toEqual([true, false]);
    sub();
  });

  it('restarts the current activity from the pause menu without exiting to flight', async () => {
    const { user, getStatus, handle, trigger, refresh, viewportControls } = await start();
    const startActivity = vi.fn<(id: string) => boolean>(() => true),
      exit = vi.fn<() => void>();
    handle.startExperience = startActivity;
    handle.endExperience = exit;
    getStatus.mockReturnValue(swim);
    refresh();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Restart' }));
    expect(startActivity).toHaveBeenCalledExactlyOnceWith('pool');
    expect(trigger).not.toHaveBeenCalled();
    expect(exit).not.toHaveBeenCalled();
    expect(viewportControls.state.paused).toBe(false);
  });

  it('keeps controls available across rebounds and issues one command per tap', async () => {
    const { getStatus, handle, refresh } = await start();
    const send = vi.fn<NonNullable<FlightRuntime['characterButton']>>(() => true);
    handle.characterButton = send;
    const bounce = {
      ...swim,
      activeExperience: 'bungee',
      phase: 'fall',
      perspective: 'third',
    } as const;
    getStatus.mockReturnValue(bounce);
    vi.useFakeTimers();
    try {
      refresh();
      const hud = screen.getByRole('complementary');
      fireEvent.click(within(hud).getByRole('button', { name: 'Random trick' }));
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      for (const phase of ['compression', 'rebound', 'fall']) {
        getStatus.mockReturnValue({ ...bounce, phase });
        refresh();
        expect(
          within(hud)
            .getByRole('button', { name: 'Random trick' })
            .getAttribute('aria-keyshortcuts'),
        ).toBe('ArrowRight J X');
        expect(within(hud).getByRole('button', { name: 'Stop bouncing' })).toBeDefined();
      }
      fireEvent.click(within(hud).getByRole('button', { name: 'Stop bouncing' }));
      expect(send.mock.calls).toEqual([
        ['technique', true],
        ['technique', false],
        ['absorb', true],
        ['absorb', false],
      ]);
      getStatus.mockReturnValue({ ...bounce, phase: 'settling' });
      refresh();
      expect(screen.queryByRole('button', { name: 'Random trick' })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('pauses on B, legacy Backspace or touch without losing the active experience', async () => {
    const { user, getStatus, handle, refresh, viewportControls, trigger, mode } = await start();
    const startActivity = vi.fn<(id: string) => boolean>(() => true);
    const end = vi.fn<() => void>();
    handle.startExperience = startActivity;
    handle.endExperience = end;
    await user.keyboard('b{Backspace}');
    expect(screen.queryByRole('dialog')).toBeNull();
    getStatus.mockReturnValue(swim);
    refresh();
    await user.keyboard('{Control>}b{Backspace}{/Control}');
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.keyboard('b');
    expect(document.activeElement).toBe(
      screen.getByRole('radio', { name: 'pool', checked: true, current: true }),
    );
    expect(viewportControls.state.paused).toBe(true);
    await user.keyboard('{Enter}');
    expect(viewportControls.state.paused).toBe(false);
    await user.keyboard('{Backspace}');
    expect(viewportControls.state.paused).toBe(true);
    await user.keyboard('{Enter}');
    expect(viewportControls.state.paused).toBe(false);
    const target = screen.getByRole('button', { name: 'Choose activity' });
    await user.pointer({ keys: '[TouchA]', target });
    expect(viewportControls.state.paused).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Resume activity' }));
    expect(startActivity).not.toHaveBeenCalled();
    expect(end).not.toHaveBeenCalled();
    expect(trigger).not.toHaveBeenCalled();
    mode.cleanCaptureMode = true;
    refresh();
    await user.keyboard('b{Backspace}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.querySelector('.tf-activity')).toBeNull();
  });

  it.each(['pool', 'quarters', 'promenade'])(
    'keeps %s usable without camera shortcuts and keeps the movement hint in view',
    async (activeExperience) => {
      const { getStatus, refresh, user, trigger } = await start();
      const walking = {
        ...swim,
        experiences: [{ ...experiences[0]!, id: activeExperience }],
        activeExperience,
        phase: 'ready',
      };
      getStatus.mockReturnValue(walking);
      vi.useFakeTimers();
      try {
        refresh();
        const display = screen.getByRole('complementary');
        const hud = within(display);
        const move = hud.getByText('to walk and swim');
        expect(Array.from(move.querySelectorAll('kbd'), (key) => key.textContent)).toEqual(['W']);
        expect(hud.queryByText(/1–2|Poolside|Underwater|Return to ship/)).toBeNull();
        expect(hud.queryByRole('button', { name: /Change view/ })).toBeNull();
        const back = screen.getByRole('button', { name: 'Choose activity' });
        expect(back.getAttribute('aria-keyshortcuts')).toBe('B');
        act(() => {
          vi.advanceTimersByTime(7000);
        });
        expect(hud.getByText('to walk and swim').querySelector('kbd')?.textContent).toBe('W');
        getStatus.mockReturnValue({
          ...walking,
          activeView: 1,
          elapsedSeconds: 13,
        });
        refresh();
        expect(hud.getByText('to walk and swim').querySelector('kbd')?.textContent).toBe('W');
      } finally {
        vi.useRealTimers();
      }
      const action = screen.getByRole('button', { name: 'Return to ship' });
      expect(action.closest('.tf-quick')).not.toBeNull();
      expect(within(action).getByText('F')).toBeDefined();
      await user.click(action);
      expect(trigger).toHaveBeenCalledOnce();
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('complementary')).toBeNull();
      const pause = screen.getByRole('dialog', { name: 'Paused' });
      const group = (label: string) =>
        Array.from(
          within(pause).queryByText(label)?.querySelectorAll('kbd') ?? [],
          (node) => node.textContent,
        );
      expect(group('Forward / back')).toEqual(activeExperience === 'pool' ? [] : ['W', 'S']);
      expect(group('Move sideways')).toEqual(activeExperience === 'pool' ? [] : ['A', 'D']);
    },
  );

  it('offers a drag hint on touchscreens instead of a keyboard-only movement guide', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' }));
    try {
      const { getStatus, refresh, gamepad } = await start();
      const stick = () => screen.queryByRole('group', { name: /Roll left/ });
      const throttle = () => screen.queryByRole('slider', { name: 'Throttle' });
      expect(stick()).not.toBeNull();
      expect(throttle()).not.toBeNull();
      getStatus.mockReturnValue({
        ...swim,
        prompt: {
          label: { en: 'Return to ship' },
          detail: { en: 'C to dive' },
          gamepadDetail: { en: 'LT to dive' },
        },
      });
      refresh();
      expect(stick()).toBeNull();
      expect(throttle()).toBeNull();
      const hud = within(screen.getByRole('complementary'));
      expect(hud.getByText('Drag · Look around')).toBeDefined();
      expect(hud.queryByText('C to dive')).toBeNull();
      gamepad.mockReturnValue(true);
      refresh();
      usePad();
      expect(hud.getByText('LT to dive')).toBeDefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps a live bearing when a primary action takes priority over movement help', async () => {
    const { getStatus, refresh } = await start();
    getStatus.mockReturnValue({
      ...swim,
      activeExperience: 'capsule',
      busy: true,
      prompt: {
        label: { en: 'Steer to deck centre' },
        detail: { en: 'Time ×60  ·  WASD  Steer  ·  Centre ↖ 8 m' },
      },
    });
    refresh();
    const hud = screen.getByRole('complementary');
    expect(within(hud).getByText('Time ×60')).toBeDefined();
    expect(within(hud).getByText('Centre ↖ 8 m')).toBeDefined();
    expect(hud.querySelector('.tf-step')).toBeNull();
  });

  it('follows the dive judge across the hold, release and correction windows', async () => {
    const { getStatus, refresh } = await start();
    function cue(diveStage: 'hold' | 'release' | 'trim', trimDeg = 0) {
      getStatus.mockReturnValue({
        ...swim,
        activeExperience: 'dive',
        phase: 'flight',
        busy: true,
        diveForm: 'pike',
        diveStage,
        releaseIn: diveStage === 'hold' ? 0.0645 : 0.04,
        trimDeg,
      });
      refresh();
      const row = screen.getByRole('complementary').querySelector('.tf-activity-cue')!;
      return [row.textContent, Array.from(row.querySelectorAll('kbd'), (key) => key.textContent)];
    }
    expect(cue('hold')).toEqual([expect.stringContaining('Hold to fold'), ['→']]);
    expect(cue('release')).toEqual([expect.stringContaining('Release now'), ['→']]);
    expect(cue('trim', 8)).toEqual([expect.stringContaining('Rotate'), ['W']]);
    expect(cue('trim', -8)).toEqual([expect.stringContaining('Slow rotation'), ['S']]);
    expect(cue('trim')).toEqual([expect.stringContaining('On target'), []]);
  });

  it('shows each pool control on its own key and changes device without duplicating hints', async () => {
    const { getStatus, refresh, gamepad } = await start();
    getStatus.mockReturnValue({
      ...swim,
      prompt: {
        label: { en: 'Return to ship' },
        detail: { en: 'WASD move · C dive · R rise · Shift sprint' },
        gamepadDetail: { en: 'LS move · RS look · LT dive · RT rise' },
      },
    });
    refresh();
    const keys = () =>
      Array.from(
        screen.getByRole('complementary').querySelectorAll('.tf-instructions kbd'),
        (key) => key.textContent,
      );
    expect(keys()).toEqual(['C', 'R']);
    expect(screen.getByRole('button', { name: 'Return to ship' }).getAttribute('title')).toBeNull();
    gamepad.mockReturnValue(true);
    usePad();
    expect(keys()).toEqual(['LT', 'RT']);
    usePad('DualSense');
    expect(keys()).toEqual(['L2', 'R2']);
  });

  it('uses one localized water hint for the active device, even with the data layer on', async () => {
    const { getStatus, refresh, session, gamepad, user } = await start();
    getStatus.mockReturnValue({
      ...swim,
      phase: 'swim',
      depthM: 7.65,
      maxDepthM: 11,
      prompt: {
        label: { en: 'Return to ship', 'zh-CN': '返回飞行器' },
        detail: { en: 'C to dive', 'zh-CN': 'C 下潜' },
        gamepadDetail: { en: 'LT to dive', 'zh-CN': 'LT 下潜' },
        speedMps: 2.4,
      },
    });
    refresh();
    const display = screen.getByRole('complementary');
    const hud = within(display);
    expect(hud.getByText('C to dive')).toBeDefined();
    expect(hud.queryByText('Depth')).toBeNull();
    gamepad.mockReturnValue(true);
    refresh();
    expect(hud.getByText('C to dive')).toBeDefined();
    usePad();
    expect(hud.queryByText('C to dive')).toBeNull();
    expect(hud.getByText('LT to dive')).toBeDefined();
    await user.keyboard('h');
    expect(hud.getByText('C to dive')).toBeDefined();
    usePad('DualSense');
    expect(hud.getByText('L2 to dive')).toBeDefined();
    usePad();
    expect(hud.getByText('Depth').nextElementSibling?.textContent).toBe('7.7 m');
    expect(hud.queryByText(/SPD|Max depth|km\/h|m\/s/)).toBeNull();
    await act(async () => {
      await session.select('zh-CN');
    });
    expect(hud.getByText('LT 下潜')).toBeDefined();
    expect(
      screen.getByRole('button', { name: '返回飞行器', description: 'LT 下潜' }),
    ).toBeDefined();
    vi.useFakeTimers();
    try {
      gamepad.mockReturnValue(false);
      act(() => noteGamepad(undefined));
      refresh();
      expect(hud.getByText('C 下潜')).toBeDefined();
      act(() => {
        vi.advanceTimersByTime(7000);
      });
      expect(hud.getByText('C 下潜')).toBeDefined();
      expect(hud.getByText('7.7 m')).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
    await user.keyboard('h');
    expect(hud.queryByText('7.7 m')).toBeNull();
    expect(hud.getByText('C 下潜')).toBeDefined();
  });

  it('keeps the camera control available for a jump without a permanent key list', async () => {
    const { getStatus, handle, refresh, user, trigger } = await start();
    const view = vi.fn<(id: number) => boolean>(() => true);
    handle.selectExperienceView = view;
    getStatus.mockReturnValue({
      ...swim,
      activeExperience: 'wingsuit',
      phase: 'flight',
      canDeploy: true,
      views: [
        { id: 1, label: { en: 'Chase' } },
        { id: 2, label: { en: 'Helmet' } },
      ],
      prompt: { label: { en: 'Open canopy' }, detail: { en: 'Wingsuit' } },
    });
    refresh();
    const hud = within(screen.getByRole('complementary'));
    expect(hud.queryByText(/1–2|Wingsuit/)).toBeNull();
    expect(
      Array.from(hud.getByText('Turn').querySelectorAll('kbd'), (key) => key.textContent),
    ).toEqual(['A', 'D']);
    expect(hud.getByText('Slow down').querySelector('kbd')?.textContent).toBe('W');
    expect(hud.getByText('Speed up').querySelector('kbd')?.textContent).toBe('S');
    const open = screen.getByRole('button', { name: 'Open canopy' });
    expect(open.closest('.tf-quick')).not.toBeNull();
    await user.pointer({ keys: '[TouchA]', target: hud.getByText('Open canopy') });
    expect(trigger).toHaveBeenCalledOnce();
    await user.click(hud.getByRole('button', { name: 'Change view · Helmet' }));
    expect(view).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('preserves swing guidance throughout a long pass and across H toggles', async () => {
    const { getStatus, refresh, user } = await start();
    getStatus.mockReturnValue({
      ...swim,
      activeExperience: 'swing',
      phase: 'swing',
      prompt: { label: { en: 'Brake' }, detail: { en: 'Hold → · 30° · Pass 2/10' } },
    });
    vi.useFakeTimers();
    try {
      refresh();
      act(() => {
        vi.advanceTimersByTime(9000);
      });
      const display = screen.getByRole('complementary');
      expect(display.querySelector('.tf-activity-cue')?.textContent).toContain('Brake');
      expect(within(display).getByText('Hold → · 30° · Pass 2/10')).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
    await user.keyboard('hh');
    expect(
      screen.getByRole('complementary').querySelector('.tf-activity-cue')?.textContent,
    ).toContain('Brake');
  });

  it('distinguishes the travel distance and altitude of the space elevator', async () => {
    const { getStatus, refresh, user } = await start();
    const orbital = {
      ...swim,
      busy: true,
      activeExperience: 'elevator',
      prompt: {
        label: { en: 'Approach' },
        detail: { en: 'Lift in motion' },
        altitudeM: 18123,
        speedMps: 123.46,
        distanceM: 6123,
      },
    };
    getStatus.mockReturnValue(orbital);
    refresh();
    expect(screen.queryByText('ALT')).toBeNull();
    await user.keyboard('h');
    const display = screen.getByRole('complementary');
    const hud = within(display);
    expect(hud.getByText('ALT').nextElementSibling?.textContent).toBe('18,123 m');
    expect(hud.getByText('123.5 m/s')).toBeDefined();
    expect(hud.getByText('Lift in motion')).toBeDefined();
    expect(hud.queryByText(/AGL|km\/h|^F$/)).toBeNull();
    getStatus.mockReturnValue({ ...orbital, activeExperience: 'elevator' });
    refresh();
    expect(hud.getByText('Remaining').nextElementSibling?.textContent).toBe('6,123 m');
    await user.keyboard('h');
    expect(hud.queryByText('Remaining')).toBeNull();
    expect(hud.getByText('Lift in motion')).toBeDefined();
  });

  it('keeps sport results and swim depth in the units of the activity', async () => {
    const { getStatus, refresh, user } = await start();
    function show(activity: Partial<AircraftActionStatus>) {
      getStatus.mockReturnValue({
        ...swim,
        phase: 'complete',
        prompt: { label: { en: 'Again' } },
        ...activity,
      });
      refresh();
      return within(screen.getByRole('complementary'));
    }
    const bungee = show({
      activeExperience: 'bungee',
      prompt: { label: { en: 'Again' }, dropM: 67.2, maxSpeedMps: 24 },
    });
    expect(bungee.getByText('67 m')).toBeDefined();
    expect(bungee.getByText('86 km/h')).toBeDefined();
    const dive = show({
      activeExperience: 'dive',
      phase: 'finish',
      diveScore: 91,
      entryErrorDeg: 2.6,
    });
    expect(dive.getByText('91 / 100')).toBeDefined();
    expect(dive.getByText('2.6°')).toBeDefined();
    expect(
      show({ activeExperience: 'swing', swingSpeedMps: 80 }).getByText('288 km/h'),
    ).toBeDefined();
    await user.keyboard('h');
    const water = show({
      activeExperience: 'pool',
      phase: 'return',
      depthM: 12.35,
      maxDepthM: 30.02,
    });
    expect(water.getByText('Depth').nextElementSibling?.textContent).toBe('12.4 m');
    expect(water.getByText('Max depth').nextElementSibling?.textContent).toBe('30.0 m');
  });

  it.each(['en', 'zh-CN', 'zh-TW'])(
    'finds the action aircraft through both hangar filters in %s',
    async (locale) => {
      const session = await createLanguageSession({
        saved: locale,
        languages: ['en'],
        save: () => true,
      });
      const handle: HangarControls = {
        getFinish: factoryFinish,
        getRider: () => null,
        setRider: async () => true,
        setAircraft: async () => {},
        applyFinish: () => true,
        inspectAircraft: async () => undefined,
        getAircraftCover: async () => undefined,
      };
      render(
        <LanguageProvider session={session}>
          <Hangar handle={handle} aircraft="sr22t" />
        </LanguageProvider>,
      );
      const user = userEvent.setup();
      for (const category of ['skypark', 'space'] as const) {
        const label = session.snapshot().translator.t(`aircraftTypes.${category}`);
        expect(label).not.toContain('aircraftTypes.');
        await user.click(screen.getByRole('radio', { name: label }));
        const sky =
          locale === 'en'
            ? ['Cloudspan', 'Suncrown', 'Deepneedle']
            : locale === 'zh-CN'
              ? ['天阙', '日冕', '探渊']
              : ['天闕', '日冕', '探淵'];
        const models = category === 'skypark' ? sky : [locale === 'en' ? 'Moonwake' : '望舒'];
        expect(
          screen.getAllByRole('region').map((card) => card.getAttribute('aria-label')),
        ).toEqual(
          models.map(
            (model, i) =>
              (category === 'skypark' ? ['G-108', 'R-032', 'V-024'][i] : 'O-245') + ' ' + model,
          ),
        );
        const room = locale === 'en' ? 'Control room' : '控制室';
        expect(screen.queryAllByRole('button', { name: room })).toHaveLength(
          category === 'skypark' ? 3 : 0,
        );
      }
    },
  );

  it('advertises the control-room monitor only in the active sky-park cockpit and preserves external yaw', async () => {
    const hub = await start();
    const { params, refresh, user } = hub;
    hub.getStatus.mockReturnValue({
      ...ready,
      experiences,
      prompt: { label: { en: 'Activities' } },
    });
    params.cameraMode = 'cockpit';
    refresh();
    const label = 'Cycle monitor feeds';
    const caps = (element: Element) =>
      Array.from(element.querySelectorAll('kbd'), (key) => key.textContent);
    expect(screen.queryByText(label)).toBeNull();
    await hub.openFlight();
    for (const aircraft of ['sky-gate', 'corona', 'nadir'] as const) {
      params.aircraft = aircraft;
      refresh();
      expect(caps(screen.getByText(label))).toEqual(['[', ']']);
    }
    params.aircraft = 'sr22t';
    refresh();
    expect(screen.queryByText(label)).toBeNull();
    params.aircraft = 'corona';
    refresh();
    await user.click(screen.getByRole('button', { name: 'Shortcuts' }));
    const guide = within(await screen.findByRole('dialog', { name: 'Shortcuts' }));
    const panel = () => within(guide.getByRole('tabpanel'));
    const binding = (name: string) => caps(panel().getByText(name).nextElementSibling!);
    expect(binding(label)).toEqual(['[', ']']);
    expect(binding('Yaw left / right')).toEqual(['Q', 'E']);
    await user.click(guide.getByRole('tab', { name: 'Gamepad' }));
    expect(binding(label)).toEqual(['←', '→']);
    expect(binding('Yaw left / right')).toEqual(['LB', 'RB']);
    usePad('DualSense');
    expect(binding(label)).toEqual(['←', '→']);
    expect(binding('Yaw left / right')).toEqual(['L1', 'R1']);
    params.cameraMode = 'chase';
    refresh();
    expect(panel().queryByText(label)).toBeNull();
    expect(binding('Yaw left / right')).toEqual(['L1', 'R1', '←', '→']);
  });

  it('localizes the control-room camera hint and never offers bracket keys on foot', async () => {
    const hub = await start();
    hub.params.cameraMode = 'cockpit';
    await hub.openFlight();
    usePad();
    for (const [locale, hint] of [
      ['fr', 'Changer la source du moniteur'],
      ['ja', 'モニター映像の切替'],
      ['zh-CN', '切换监控画面'],
      ['zh-TW', '切換監控畫面'],
    ] as const) {
      await act(async () => {
        await hub.session.select(locale);
      });
      expect(screen.getByText(hint).querySelectorAll('[data-shape="dpad"]')).toHaveLength(2);
    }
    hub.getStatus.mockReturnValue({ ...swim, activeExperience: 'bridge', phase: 'monitor' });
    hub.refresh();
    expect(screen.queryByText('切換監控畫面')).toBeNull();
    expect(screen.queryByText('[')).toBeNull();
    expect(screen.queryByText(']')).toBeNull();
  });

  it('names the control room in the camera menu and keyboard guide without changing shot 2', async () => {
    const { openFlight, handle, params, refresh, session } = await start();
    const setShot = vi.fn<FlightRuntime['setShot']>();
    handle.setShot = setShot;
    params.aircraft = 'sr22t';
    await openFlight();
    expect(screen.getByRole('radio', { name: /Flight deck/ })).toBeDefined();
    params.aircraft = 'selene';
    refresh();
    expect(screen.queryByRole('radio', { name: /Flight deck|Control room/ })).toBeNull();
    params.aircraft = 'corona';
    refresh();
    fireEvent.click(screen.getByRole('radio', { name: /Control room/ }));
    expect(setShot).toHaveBeenCalledWith(2);
    fireEvent.click(
      screen.getByRole('button', { name: session.snapshot().translator.t('keys.title') }),
    );
    const room = await screen.findByText('Control room', { selector: 'dt' });
    expect(room.nextElementSibling?.textContent).toBe('2');
  });

  it('changes both jump settings through Esc → Flight while paused, then jumps once', async () => {
    const { user, openFlight, viewportControls, select, trigger, refresh } = await onDeck();
    await openFlight();
    expect(viewportControls.state.paused).toBe(true);
    const exit = within(screen.getByRole('radiogroup', { name: 'Exit' }));
    const style = within(screen.getByRole('radiogroup', { name: 'Jump type' }));
    expect(exit.getByRole('radio', { name: 'Port gallery', checked: true })).toBeDefined();
    expect(style.getByRole('radio', { name: 'Wingsuit', checked: true })).toBeDefined();
    await user.click(exit.getByRole('radio', { name: 'Starboard gallery' }));
    expect(select).toHaveBeenCalledExactlyOnceWith('roll', 1);
    expect(exit.getByRole('radio', { name: 'Starboard gallery', checked: true })).toBeDefined();
    await user.click(style.getByRole('radio', { name: 'Skydive' }));
    expect(select).toHaveBeenNthCalledWith(2, 'pitch', 1);
    expect(style.getByRole('radio', { name: 'Skydive', checked: true })).toBeDefined();
    refresh();
    expect(exit.getByRole('radio', { checked: true }).textContent).toBe('Starboard gallery');
    expect(style.getByRole('radio', { checked: true }).textContent).toBe('Skydive');
    expect(trigger).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Jump' }));
    expect(trigger).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog', { name: 'Flight menu' })).toBeNull();
    expect(viewportControls.state.paused).toBe(false);
  });

  it('maps the active deck options on both shortcut tabs instead of aircraft pitch and roll', async () => {
    const { user, openFlight } = await onDeck();
    await openFlight();
    await user.click(screen.getByRole('button', { name: 'Shortcuts' }));
    const guide = within(await screen.findByRole('dialog', { name: 'Shortcuts' }));
    const bindings = () => {
      const panel = within(guide.getByRole('tabpanel'));
      expect(panel.queryByText(/Nose up|Roll left|Rapid climb/)).toBeNull();
      return ['Port gallery', 'Starboard gallery', 'Wingsuit', 'Skydive', 'Jump'].map(
        (name) => panel.getByText(name).nextElementSibling?.textContent,
      );
    };
    expect(bindings()).toEqual(['A / ←', 'D / →', 'W / ↑', 'S / ↓', 'F']);
    const port = guide.getByText('Port gallery').nextElementSibling!;
    expect(Array.from(port.querySelectorAll('kbd'), (key) => key.textContent)).toEqual(['A', '←']);
    await user.click(guide.getByRole('tab', { name: 'Gamepad' }));
    expect(bindings()).toEqual(['LS ←', 'LS →', 'LS ↓', 'LS ↑', STANDARD_PAD.aircraftAction.name]);
  });

  it('shows the selection on H and only flashes a change when the data layer is hidden', async () => {
    const { user, selected, refresh } = await onDeck();
    expect(document.querySelector('.tf-prompt')).toBeNull();
    expect(screen.queryByText('Port gallery')).toBeNull();
    await user.keyboard('h');
    const hud = within(screen.getByRole('complementary', { name: 'Flight instruments' }));
    expect(hud.getByText('Port gallery')).toBeDefined();
    expect(hud.getByText('Wingsuit')).toBeDefined();
    expect(hud.queryByText('HDG')).toBeNull();
    await user.keyboard('h');
    expect(screen.queryByRole('complementary')).toBeNull();
    vi.useFakeTimers();
    try {
      selected.pitch = 1;
      refresh();
      expect(screen.getByRole('status').textContent).toContain('Skydive');
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(screen.queryByRole('status')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('follows the active language and controller, and keeps pointer input clear of pause', async () => {
    const { session, gamepad, trigger, refresh, user } = await start();
    const jump = screen.getByRole('button', { name: 'Jump', description: 'North deck' });
    expect(jump.closest('.tf-quick')).not.toBeNull();
    expect(document.querySelector('.tf-prompt')).toBeNull();
    expect(within(jump).getByText('F')).toBeDefined();
    expect(jump.getAttribute('aria-keyshortcuts')).toBe('F');
    await user.click(jump);
    expect(trigger).toHaveBeenCalledTimes(1);
    expect(document.activeElement).not.toBe(jump);
    jump.focus();
    await user.keyboard('{Enter}');
    expect(trigger).toHaveBeenCalledTimes(2);
    expect(document.activeElement).toBe(jump);
    gamepad.mockReturnValue(true);
    refresh();
    expect(within(jump).getByText('F')).toBeDefined();
    usePad();
    expect(within(jump).getByText(STANDARD_PAD.aircraftAction.name)).toBeDefined();
    await act(async () => {
      await session.select('zh-CN');
    });
    expect(screen.getByRole('button', { name: '起跳', description: '北侧跳台' })).toBe(jump);
    await act(async () => {
      await session.select('fr');
    });
    expect(screen.getByRole('button', { name: 'Jump', description: 'North deck' })).toBe(jump);
  });

  it('keeps the cockpit and walkaround views clear without changing aircraft with no prompt', async () => {
    const { user, params, getStatus, refresh } = await start();
    params.cameraMode = 'cockpit';
    await user.keyboard('h');
    expect(screen.queryByText('HDG')).toBeNull();
    expect(screen.getByRole('button', { name: 'Jump' })).toBeDefined();
    params.cameraMode = 'chase';
    getStatus.mockReturnValue({ ...ready, following: true, prompt: launch });
    refresh();
    expect(screen.queryByText('HDG')).toBeNull();
    expect(screen.getByRole('button', { name: 'Jump' })).toBeDefined();
    params.aircraft = 'sr22t';
    params.cameraMode = 'cockpit';
    getStatus.mockReturnValue(null);
    refresh();
    expect(screen.getByText('HDG')).toBeDefined();
    expect(screen.queryByText('Jump')).toBeNull();
  });

  it('uses H for live player readings, independently of the aircraft action in quick controls', async () => {
    const { user, getStatus, trigger, viewportControls, refresh } = await start();
    await user.keyboard('h');
    expect(screen.getByText('HDG')).toBeDefined();
    const flight = {
      label: { en: 'Open canopy' },
      altitudeM: 1234.6,
      speedMps: 52.6,
      distanceM: 4999.9,
    };
    getStatus.mockReturnValue({ ...ready, prompt: flight });
    refresh();
    expect(screen.queryByText('HDG')).toBeNull();
    expect(screen.getByText('AGL')).toBeDefined();
    expect(screen.getByText('1,235 m')).toBeDefined();
    expect(screen.getByText('189 km/h')).toBeDefined();
    expect(screen.getByText('4,999 m')).toBeDefined();
    await user.keyboard('h');
    expect(screen.queryByText('AGL')).toBeNull();
    expect(screen.queryByText('189 km/h')).toBeNull();
    expect(document.querySelector('.tf-prompt')).toBeNull();
    expect(screen.getByRole('button', { name: 'Open canopy' }).closest('.tf-quick')).not.toBeNull();
    await user.keyboard('h');
    act(() => viewportControls.setPaused(true));
    fireEvent.click(screen.getByRole('button', { name: 'Open canopy' }));
    expect(trigger).not.toHaveBeenCalled();
    getStatus.mockReturnValue({
      ...ready,
      busy: true,
      prompt: { ...flight, label: { en: 'Opening' } },
    });
    act(() => viewportControls.setPaused(false));
    fireEvent.click(screen.getByRole('button', { name: 'Opening' }));
    expect(trigger).not.toHaveBeenCalled();
    getStatus.mockReturnValue({
      ...ready,
      prompt: { label: { en: 'Return' }, altitudeM: 0, speedMps: 0 },
    });
    refresh();
    expect(screen.getByText('0 m')).toBeDefined();
    expect(screen.getByText('0 km/h')).toBeDefined();
    getStatus.mockReturnValue(null);
    refresh();
    expect(screen.queryByText('AGL')).toBeNull();
    expect(screen.getByText('HDG')).toBeDefined();
  });

  it('keeps the current action in the menu and suppresses the flight prompt outside live play', async () => {
    const { openFlight, mode, trigger, handle, getStatus, nav, refresh } = await start();
    await openFlight();
    expect(screen.getByText('North deck')).toBeDefined();
    expect(document.querySelector('.tf-quick')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Jump' }));
    expect(trigger).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog', { name: 'Flight menu' })).toBeNull();
    mode.cleanCaptureMode = true;
    refresh();
    expect(screen.queryByText('Jump')).toBeNull();
    mode.cleanCaptureMode = false;
    nav.isNavigating = true;
    refresh();
    expect(screen.queryByText('Jump')).toBeNull();
    nav.isNavigating = false;
    getStatus.mockReturnValue(ready);
    refresh();
    expect(screen.queryByText('Jump')).toBeNull();
    delete handle.getAircraftAction;
    refresh();
    expect(screen.queryByText('Jump')).toBeNull();
  });

  it('holds the 200 m report open on Escape and only resumes through the return action', async () => {
    const { user, getStatus, trigger, refresh, viewportControls } = await start();
    getStatus.mockReturnValue({
      ...ready,
      following: true,
      busy: true,
      phase: 'canopy',
      prompt: { label: { en: 'Under canopy' }, altitudeM: 201, speedMps: 5 },
    });
    refresh();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(readProgress().jumps).toBe(0);
    const result = completedJump();
    getStatus.mockReturnValue({ ...swim, activeExperience: 'wingsuit', phase: 'complete', result });
    refresh();
    const dialog = await screen.findByRole('dialog', { name: 'Jump complete' });
    const report = within(dialog);
    const back = report.getByRole('button', { name: 'Return to aircraft' });
    expect(report.getAllByRole('button')).toEqual([back]);
    expect(report.getByText('02:30')).toBeDefined();
    expect(report.getByText('216 km/h')).toBeDefined();
    expect(report.getByText('1,000 m AGL')).toBeDefined();
    expect(report.getByText('200 m AGL')).toBeDefined();
    expect(viewportControls.state.paused).toBe(true);
    back.focus();
    await user.keyboard('b{Backspace}{Escape}');
    expect(fireEvent(dialog, new Event('cancel', { cancelable: true }))).toBe(false);
    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(trigger).not.toHaveBeenCalled();
    trigger.mockImplementation(() => {
      getStatus.mockReturnValue(ready);
      return true;
    });
    await user.click(back);
    expect(trigger).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(viewportControls.state.paused).toBe(false);
  });

  it('saves and awards a result once across telemetry updates and a second jump', async () => {
    const { user, getStatus, refresh } = await start();
    const writes = vi.spyOn(Storage.prototype, 'setItem');
    const result = completedJump();
    getStatus.mockImplementation(() => ({ ...ready, following: true, phase: 'complete', result }));
    refresh();
    refresh();
    refresh();
    const report = within(screen.getByRole('dialog'));
    expect(report.getAllByText('First leap')).toHaveLength(1);
    expect(report.getByText('New record')).toBeDefined();
    expect(readProgress()).toMatchObject({ jumps: 1, best: { wing: 3700 }, exits: ['sky-gate:1'] });
    const award = readProgress().unlocked.first;
    expect(award).toBeGreaterThan(0);
    const saves = () =>
      writes.mock.calls.filter(([name]) => name === storageCatalog.settings.achievements[0]);
    expect(saves()).toHaveLength(1);
    const back = report.getByRole('button', { name: 'Return to aircraft' });
    back.focus();
    await user.keyboard('f');
    refresh();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(saves()).toHaveLength(1);
    getStatus.mockReturnValue({
      ...ready,
      following: true,
      phase: 'complete',
      result: completedJump(),
    });
    refresh();
    const second = within(screen.getByRole('dialog'));
    expect(second.queryByText('First leap')).toBeNull();
    expect(second.queryByText('New record')).toBeNull();
    expect(readProgress()).toMatchObject({ jumps: 2, unlocked: { first: award } });
    expect(saves()).toHaveLength(2);
  });
});
