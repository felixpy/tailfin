// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STANDARD_PAD } from '@/config/flight-controls';
import type { FlightRuntime } from '@/contracts';
import type { AircraftActionStatus } from '@/gameplay/aircraft-action';
import type { CharacterButton } from '@/gameplay/expedition';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { createLanguageSession } from '@/i18n/session';
import { board } from '@/plugins/sdk/deck/floor';
import { station } from '@/plugins/sdk/deck/plan';
import { Navigation } from '@/plugins/sdk/deck/navigation';
import { pollGamepadState } from '@/simulation/gamepad-input';
import { DeckHud } from '@/ui/deck/DeckHud';
import { useEdgeTools } from '@/ui/use-edge-tools';
import type { ReactNode } from 'react';

const actionsCss = readFileSync('src/ui/deck/actions.css', 'utf8');

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function room(orbital = false) {
  return new Navigation(orbital, board(orbital, []), ['pool'], () => {});
}

function FlightLayer({ children }: { children: ReactNode }) {
  const edge = useEdgeTools(true, true, false);
  return (
    <div className="tf-ui" data-edge={edge}>
      {children}
    </div>
  );
}

function pad(id = 'Xbox', active = true, button?: number) {
  const device = {
    mapping: 'standard',
    connected: true,
    index: 0,
    id,
    axes: [active ? 0.67 : 0, 0, 0, 0],
    buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === button })),
  };
  vi.stubGlobal('navigator', { getGamepads: () => [device] });
  act(() => {
    pollGamepadState();
    device.axes[0] = 0;
    pollGamepadState();
  });
}

async function open(nav: Navigation, activeView?: number) {
  const session = await createLanguageSession({ saved: 'en', languages: ['en'], save: () => true });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const use = vi.fn<FlightRuntime['triggerAircraftAction']>(() => {
    nav.use();
    return true;
  });
  const characterButton = vi.fn<CharacterButton>((key, down) => nav.button(key, down));
  const endExperience = vi.fn<() => void>();
  const snapshot = (): AircraftActionStatus => ({
    busy: false,
    following: true,
    ...(activeView && { activeView }),
    elapsedSeconds: 0,
    habitat: nav.status,
    prompt: nav.prompt,
  });
  const handle: Partial<FlightRuntime> = {
    triggerAircraftAction: use,
    characterButton,
    endExperience,
  };
  const content = (override?: Partial<AircraftActionStatus>) => (
    <LanguageProvider session={session}>
      <FlightLayer>
        <style>{actionsCss}</style>
        <canvas />
        <DeckHud status={{ ...snapshot(), ...override }} handle={handle as FlightRuntime} />
      </FlightLayer>
    </LanguageProvider>
  );
  const { rerender, container } = render(content());
  return {
    use,
    endExperience,
    characterButton,
    update: (override?: Partial<AircraftActionStatus>) => rerender(content(override)),
    cue: () => container.querySelector('.tf-deck-prompt[data-visible]'),
    guide: () => container.querySelector('.tf-deck-guide'),
    touch: () => container.querySelector('.tf-ui[data-edge="touch"] .tf-deck-actions'),
    canvas: container.querySelector('canvas')!,
    container,
  };
}

function tick(time: number) {
  act(() => {
    vi.advanceTimersByTime(time);
  });
}

describe('Deck interactions', () => {
  it.each([false, true])(
    'keeps the writing desk clear of interactions (orbital: %s)',
    (orbital) => {
      const nav = room(orbital);
      nav.placeAt(1, 0, -Math.PI / 2, 0, 66);
      expect(nav.status.interaction).toBeUndefined();
      nav.use();
      expect(nav.halted).toBe(false);
      expect(nav.button('back', true)).toBe(false);
      nav.orbit(40, 15);
      expect(nav.yaw).not.toBe(-Math.PI / 2);
      nav.zoom(-100);
      expect(nav.fov).toBeLessThan(66);
    },
  );

  it('publishes only the scope and lift within reach in each cabin layout', () => {
    const nav = room();
    nav.placeAt(0, -1.7, 0, 0, 66);
    expect(nav.status.interaction).toBe('scope');
    nav.use();
    expect(nav.status.scope).toBeCloseTo(3);
    expect(nav.status.interaction).toBeUndefined();
    const orbital = room(true);
    orbital.placeAt(0, -1.7, 0, 0, 66);
    expect(orbital.status.interaction).toBeUndefined();
    orbital.board.place(0, -2.65);
    expect(orbital.status.interaction).toBe('scope');
    nav.placeAt(station.liftX, 11, 0, 0, 66);
    expect(nav.status.interaction).toBeUndefined();
    nav.board.place(station.liftX, 15);
    expect(nav.status.interaction).toBe('lift');
    nav.use();
    expect(nav.status.floor).toBe('pool');
    expect(nav.status.interaction).toBeUndefined();
  });

  it('keeps one movement key visible and reflects the remaining direction after a diagonal step', async () => {
    const { guide, update } = await open(room());
    const visible = () => guide()?.querySelector('kbd');
    expect(visible()?.textContent).toBe('W');
    fireEvent.keyDown(window, { code: 'KeyD' });
    expect(visible()?.textContent).toBe('D');
    expect(visible()?.dataset['down']).toBe('true');
    fireEvent.keyDown(window, { code: 'KeyW' });
    expect(guide()?.querySelectorAll('kbd')).toHaveLength(1);
    fireEvent.keyUp(window, { code: 'KeyD' });
    tick(220);
    expect(visible()?.textContent).toBe('W');
    expect(visible()?.dataset['down']).toBe('true');
    tick(6400);
    expect(visible()?.dataset['down']).toBe('true');
    fireEvent.keyUp(window, { code: 'KeyW' });
    tick(6400);
    update();
    expect(visible()?.dataset['down']).toBeUndefined();
    expect(visible()?.textContent).toBe('W');
    expect(guide()?.textContent).toContain('Move');
  });

  it('keeps move and view controls mapped to the last deliberate input, with a separate room exit', async () => {
    const nav = room();
    const { guide, use, endExperience, update } = await open(nav);
    const leave = screen.getByRole('button', { name: 'Leave quarters' });
    expect(leave.getAttribute('aria-keyshortcuts')).toBeNull();
    expect(leave.querySelector('kbd')).toBeNull();
    const view = screen.getByRole('button', { name: 'Switch view' });
    expect(view.getAttribute('aria-keyshortcuts')).toBe('Z');
    expect(view.textContent).toContain('Switch view');
    const tools = view.closest('.tf-deck-tools')!;
    expect(getComputedStyle(tools).opacity).not.toBe('0');
    expect(getComputedStyle(leave.parentElement!).opacity).toBe('0');
    fireEvent.keyDown(window, { code: 'KeyZ' });
    expect(view.querySelector('kbd')?.dataset['down']).toBe('true');
    fireEvent.keyUp(window, { code: 'KeyZ' });
    const keys = () =>
      Array.from(guide()?.querySelectorAll('kbd') ?? [], (node) => node.textContent);
    expect(keys()).toEqual(['W']);
    tick(3800);
    update();
    expect(keys()).toEqual(['W']);
    expect(view.querySelector('kbd')?.textContent).toBe('Z');
    expect(view.querySelector('kbd')?.dataset['down']).toBeUndefined();
    pad('DualSense', false);
    expect(keys()).toEqual(['W']);
    pad('DualSense');
    expect(keys()).toEqual(['LS']);
    expect(guide()?.querySelector('kbd')?.dataset['shape']).toBe('stick');
    expect(guide()?.querySelector('kbd')?.dataset['down']).toBe('true');
    expect(guide()?.textContent).not.toContain('WASD');
    tick(3800);
    expect(keys()).toEqual(['LS']);
    expect(guide()?.querySelector('kbd')?.dataset['down']).toBeUndefined();
    pad('DualSense', false, STANDARD_PAD.perspective.button);
    expect(view.querySelector('kbd')?.textContent).toBe('R3');
    expect(getComputedStyle(tools).opacity).not.toBe('0');
    expect(view.querySelector('kbd')?.dataset['down']).toBe('true');
    pad('DualSense', false);
    tick(3800);
    expect(view.querySelector('kbd')?.dataset['down']).toBeUndefined();
    fireEvent.pointerDown(leave, { pointerType: 'mouse' });
    expect(keys()).toEqual(['W']);
    fireEvent.click(leave);
    expect(endExperience).toHaveBeenCalledOnce();
    expect(use).not.toHaveBeenCalled();
  });

  it('orients a new arrival and keeps gallery directions free of a nonfunctional F shortcut', async () => {
    const nav = room();
    nav.placeAt(0, 2.1, 0, 0, 66);
    const { guide, cue, update } = await open(nav, 1);
    expect(guide()?.textContent).toContain('Exit behind you');
    expect(cue()).toBeNull();
    tick(2000);
    nav.yaw = Math.PI;
    update();
    expect(guide()?.textContent).not.toContain('Exit behind you');
    tick(1700);
    expect(guide()?.textContent).toContain('Move');
    nav.board.place(0, 5);
    update();
    expect(guide()?.textContent).toMatch(/lift/i);
    expect(guide()?.querySelector('kbd')?.textContent).toBe('W');
    expect(cue()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Return to room' })).toBeNull();
    expect(document.querySelector('[aria-keyshortcuts="F"]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Switch view' })).toBeDefined();
  });

  it('keeps the desk quiet and shows the scope action for as long as it is in reach', async () => {
    const nav = room();
    const { cue, guide, update, use, container } = await open(nav);
    expect(cue()).toBeNull();
    expect(container.querySelector('.tf-deck-strip')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Leave quarters' }).getAttribute('aria-description'),
    ).toContain('WASD');
    nav.placeAt(1, 0, -Math.PI / 2, 0, 66);
    update();
    expect(cue()).toBeNull();
    nav.placeAt(0, -1.7, 0, 0, 66);
    update();
    expect(cue()?.textContent).toContain('Use scope');
    expect(cue()?.querySelectorAll('kbd')).toHaveLength(1);
    tick(2000);
    nav.board.place(0.1, -1.8);
    update();
    expect(cue()?.textContent).toContain('Use scope');
    tick(1800);
    expect(cue()?.textContent).toContain('Use scope');
    update();
    fireEvent.keyDown(window, { code: 'KeyF' });
    expect(cue()?.querySelector('kbd')?.dataset['down']).toBe('true');
    fireEvent.keyUp(window, { code: 'KeyF' });
    tick(200);
    expect(cue()?.querySelector('kbd')?.dataset['down']).toBeUndefined();
    const action = screen.getByRole('button', { name: 'Use scope' });
    vi.useRealTimers();
    await userEvent.tab();
    expect(document.activeElement).toBe(action);
    expect(getComputedStyle(guide()!).display).toBe('flex');
    expect(guide()?.textContent).toContain('Move');
    expect(action.getAttribute('aria-keyshortcuts')).toBe('F');
    nav.board.place(0, 0);
    update();
    expect(cue()).toBeNull();
    nav.board.place(0, -1.7);
    update();
    expect(cue()?.textContent).toContain('Use scope');
    fireEvent.click(screen.getByRole('button', { name: 'Use scope' }));
    expect(use).toHaveBeenCalledOnce();
    expect(nav.status.scope).toBeCloseTo(3);
  });

  it('moves the lift selection only once per stick deflection after returning to neutral', () => {
    const nav = new Navigation(false, board(false, []), ['pool', 'club', 'gallery'], () => {});
    nav.placeAt(station.liftX, 15, 0, 0, 65);
    const steer = (y: number) => {
      nav.input.set(0, y);
      for (let frame = 0; frame < 60; frame++) nav.advance(1 / 60);
      return nav.status.floor;
    };
    nav.input.set(0, 1);
    nav.use();
    expect(steer(1)).toBe('pool');
    steer(0);
    expect(steer(-1)).toBe('club');
    expect(steer(-1)).toBe('club');
    steer(0);
    expect(steer(1)).toBe('pool');
    nav.button('left', true);
    expect(nav.status.floor).toBe('gallery');
  });

  it('does not advertise an inaccessible action during a transition or passive prompt', async () => {
    const nav = room();
    nav.placeAt(station.liftX, 15, 0, 0, 65);
    const { update, cue, container } = await open(nav);
    expect(cue()?.textContent).toContain('Select floor');
    update({ busy: true });
    expect(container.querySelector('[aria-keyshortcuts="F"]')).toBeNull();
    update({ prompt: { ...nav.prompt, passive: true } });
    expect(screen.queryByRole('button', { name: 'Select floor' })).toBeNull();
    update();
    fireEvent.click(screen.getByRole('button', { name: 'Select floor' }));
    update();
    fireEvent.click(screen.getByRole('button', { name: 'Enter' }));
    update();
    expect(screen.getByText('Doors closing')).toBeDefined();
    expect(container.querySelector('button')).toBeNull();
  });

  it('replaces the elevator cue with working floor controls and leaves no prompt in the gallery', async () => {
    const nav = room();
    nav.placeAt(station.liftX, 15, 0, 0, 65);
    const { cue, update, container } = await open(nav);
    expect(cue()?.textContent).toContain('Select floor');
    fireEvent.click(screen.getByRole('button', { name: 'Select floor' }));
    update();
    expect(cue()).toBeNull();
    expect(container.querySelector('.tf-deck-lift')).not.toBeNull();
    pad('DualSense');
    expect(container.querySelector('.tf-deck-lift h2 kbd')?.textContent).toBe('LS');
    expect(screen.getByRole('button', { name: 'Back' }).querySelector('kbd')?.textContent).toBe(
      '○',
    );
    expect(screen.getByRole('button', { name: 'Enter' }).querySelector('kbd')?.textContent).toBe(
      '×',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    update();
    expect(cue()?.textContent).toContain('Select floor');
    nav.board.place(station.liftX, 12);
    update();
    expect(cue()).toBeNull();
    expect(container.querySelector('.tf-deck-lift')).toBeNull();
  });

  it('keeps the lower-scope shortcut visible through zoom and changes the active controls', async () => {
    const nav = room();
    nav.placeAt(0, -2, 0, 0, 66);
    const { update, cue, guide, use } = await open(nav);
    const action = screen.getByRole('button', { name: 'Use scope' });
    tick(3800);
    expect(cue()?.textContent).toContain('Use scope');
    pad();
    expect(cue()?.querySelector('kbd')?.textContent).toBe('A');
    expect(action.getAttribute('aria-description') ?? '').not.toContain('K photo mode');
    fireEvent.pointerDown(action, { pointerType: 'mouse' });
    expect(action.isConnected).toBe(true);
    expect(cue()?.querySelector('kbd')?.textContent).toBe('F');
    fireEvent.click(action);
    update();
    expect(use).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Switch view' })).toBeNull();
    expect(guide()?.textContent).toContain('Scroll to zoom');
    expect(guide()?.textContent).toContain('KPhoto mode');
    pad();
    expect(guide()?.textContent).toContain('RS');
    expect(guide()?.textContent).toContain('D-pad ↑Photo mode');
    expect(guide()?.querySelector('[data-control="photograph"]')?.getAttribute('data-shape')).toBe(
      'dpad',
    );
    expect(cue()?.textContent).toContain('Lower scope');
    tick(2600);
    nav.zoom(-200);
    update();
    tick(1500);
    expect(cue()?.textContent).toContain('Lower scope');
    expect(screen.getByText(nav.status.scope!.toFixed(1) + ' ×')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Lower scope' }));
    expect(nav.scope).toBe(0);
    update();
    expect(cue()?.textContent).toContain('Use scope');
    expect(guide()?.textContent).toContain('Move');
  });

  it('reveals touch controls for a tap, without capturing the camera drag or a mouse click', async () => {
    const nav = room();
    const { canvas, touch, guide, characterButton, container } = await open(nav);
    function gesture(pointerType: string, distance: number) {
      const event = { pointerType, pointerId: 3, clientY: 62 };
      fireEvent.pointerDown(canvas, { ...event, clientX: 12 });
      fireEvent.pointerUp(canvas, { ...event, clientX: 12 + distance });
    }
    gesture('mouse', 0);
    gesture('touch', 30);
    expect(touch()).toBeNull();
    gesture('touch', 1);
    expect(touch()).not.toBeNull();
    expect(getComputedStyle(guide()!).display).toBe('none');
    fireEvent.click(screen.getByRole('button', { name: 'Switch view' }));
    expect(characterButton).toHaveBeenCalledWith('perspective', true);
    expect(characterButton).toHaveBeenCalledWith('perspective', false);
    tick(4400);
    expect(touch()).toBeNull();
    fireEvent.pointerMove(canvas, { pointerType: 'mouse', clientY: window.innerHeight - 4 });
    expect(container.querySelector('.tf-ui[data-edge="bottom"] .tf-deck-actions')).not.toBeNull();
    expect(getComputedStyle(guide()!).display).toBe('flex');
    expect(getComputedStyle(container.querySelector('.tf-deck-prompt')!).opacity).not.toBe('0');
    expect(guide()?.textContent).toContain('Move');
    expect(
      screen.getByRole('button', { name: 'Switch view' }).querySelector('kbd')?.textContent,
    ).toBe('Z');
  });
});
