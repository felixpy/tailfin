// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { STANDARD_PAD } from '@/config/flight-controls';
import type { FlightRuntime } from '@/contracts';
import type { ActionChoice } from '@/gameplay/aircraft-action';
import { beat, hold, release, type RhythmView } from '@/gameplay/challenges/rhythm';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { createLanguageSession } from '@/i18n/session';
import { noteGamepad } from '@/simulation/input-source';
import { ActivityPause } from '@/ui/park/ActivityPause';

beforeAll(() => {
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
    },
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

type Props = ComponentProps<typeof ActivityPause>;
const setup: ActionChoice[] = [
  {
    axis: 'roll',
    label: { en: 'Exit' },
    options: [{ en: 'Port' }, { en: 'Starboard' }],
    selected: 0,
  },
  {
    axis: 'pitch',
    label: { en: 'Style' },
    options: [{ en: 'Wingsuit' }, { en: 'Skydive' }],
    selected: 0,
  },
];
const rhythm: RhythmView = {
  clock: 0.8,
  index: 1,
  held: false,
  side: 1,
  streak: 0,
  phrase: {
    trick: 'barrel',
    notes: [beat('X', 0.5), beat('W', 1), hold(1.5), release(2)],
    window: 0.16,
    step: 0.5,
    level: 2,
  },
};

async function pause(id = 'wingsuit', overrides: Partial<Props> = {}) {
  const session = await createLanguageSession({ saved: 'en', languages: ['en'], save: () => true });
  const close = vi.fn<Props['close']>();
  const select = vi.fn<Props['onSelect']>();
  const props: Props = {
    activity: {
      id,
      title: { en: id },
      description: { en: '' },
      category: { en: 'Park' },
      image: '',
    },
    aircraft: 'Sky Gate',
    cover: '/cover.webp',
    phase: 'deck',
    handle: {} as FlightRuntime,
    returnTo: 'resume',
    jumpSetup: undefined,
    onSelect: select,
    choose: () => {},
    settings: () => {},
    close,
    ...overrides,
  };
  const content = (next?: Partial<Props>) => (
    <LanguageProvider session={session}>
      <ActivityPause {...props} {...next} />
    </LanguageProvider>
  );
  const { rerender } = render(content());
  const footer = screen.getByRole('dialog').querySelector('footer')!;
  return { close, select, footer, update: (next: Partial<Props>) => rerender(content(next)) };
}

function keys(root: Element) {
  return Array.from(root.querySelectorAll('kbd'), (key) => key.textContent);
}

function pad(id: string) {
  act(() => noteGamepad({ id, index: 0, axes: [0.7, 0, 0, 0], buttons: [] } as unknown as Gamepad));
}

describe('Activity pause controls', () => {
  it('returns a freefall caused by a lost grip to the swing', async () => {
    const startExperience = vi.fn<NonNullable<FlightRuntime['startExperience']>>(() => true);
    const { close } = await pause('skydive', {
      phase: 'flight',
      returnExperience: 'swing',
      handle: { startExperience } as unknown as FlightRuntime,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Back to swing' }));
    expect(startExperience).toHaveBeenCalledWith('swing');
    expect(close).toHaveBeenCalledOnce();
  });

  it.each(['Escape', 'Space'])(
    'resumes once on %s even with a setup button focused',
    async (code) => {
      const user = userEvent.setup();
      const { close, select, footer } = await pause('wingsuit', { jumpSetup: setup });
      expect(keys(footer)).toEqual(['W', 'S', 'A', 'D', 'Shift', 'Z', 'Space', 'Esc']);
      const resume = screen.getByRole('button', { name: 'Resume activity' });
      expect(document.activeElement).toBe(resume);
      expect(resume.getAttribute('aria-keyshortcuts')?.split(' ')).toContain(code);
      await user.tab({ shift: true });
      const style = screen.getByRole('button', { name: 'Style · Wingsuit' });
      expect(document.activeElement).toBe(style);
      expect(keys(footer)).toEqual(['Enter', 'F', 'Space', 'Esc']);
      expect(footer.textContent).toContain('Switch to Skydive');
      fireEvent.keyDown(style, { code, repeat: true });
      expect(close).not.toHaveBeenCalled();
      await user.keyboard('[' + code + ']');
      expect(close).toHaveBeenCalledOnce();
      expect(select).not.toHaveBeenCalled();
    },
  );

  it('updates the focused option, the next value and the confirmation keys together', async () => {
    const user = userEvent.setup();
    const { close, select, footer, update } = await pause('wingsuit', { jumpSetup: setup });
    await user.tab({ shift: true });
    await user.keyboard('{Enter}');
    expect(select).toHaveBeenCalledExactlyOnceWith('pitch', 1);
    update({ jumpSetup: [setup[0]!, { ...setup[1]!, selected: 1 }] });
    expect(footer.textContent).toContain('Switch to Wingsuit');
    await user.tab({ shift: true });
    expect(footer.textContent).toContain('Switch to Starboard');
    await user.keyboard('f');
    expect(select).toHaveBeenNthCalledWith(2, 'roll', 1);
    expect(close).not.toHaveBeenCalled();
    pad('DualSense');
    expect(keys(footer)).toEqual(['×', 'Options', '○']);
    pad('Xbox');
    expect(keys(footer)).toEqual(['A', 'Menu', 'B']);
    await user.tab();
    await user.tab();
    expect(within(footer).getByText('Sprint')).toBeDefined();
  });

  it('distinguishes stick movement from confirmation and both pad resume shortcuts', async () => {
    let frame: FrameRequestCallback;
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
    const device = {
      id: 'DualSense',
      mapping: 'standard',
      index: 0,
      connected: true,
      buttons,
      axes: [0, 0, 0, 0],
    };
    vi.stubGlobal('navigator', { getGamepads: () => [device] });
    vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => {
      frame = next;
      return 1;
    });
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    const { close, select, footer } = await pause('wingsuit', { jumpSetup: setup });
    const tick = () => act(() => frame(16));
    const press = (button: number) => {
      buttons[button]!.pressed = true;
      tick();
      buttons[button]!.pressed = false;
      tick();
    };
    device.axes[1] = -0.9;
    tick();
    device.axes[1] = 0;
    tick();
    expect(footer.textContent).toContain('Switch to Skydive');
    expect(select).not.toHaveBeenCalled();
    press(STANDARD_PAD.autopilot.button);
    expect(select).toHaveBeenCalledExactlyOnceWith('pitch', 1);
    press(STANDARD_PAD.flaps.button);
    press(STANDARD_PAD.menu.button);
    expect(close).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['wingsuit', 'flight'],
    ['skydive', 'flight'],
    ['bungee', 'rebound'],
    ['swing', 'swing'],
    ['dive', 'flight'],
  ])('shows one %s beat at a time for tap, hold and release', async (id, phase) => {
    const { footer, update } = await pause(id, { phase, rhythm });
    expect(keys(footer)).toEqual(['←', 'Space', 'Esc']);
    expect(footer.textContent).not.toContain('Hold');
    expect(footer.textContent).toContain('Tap');
    pad('DualSense');
    expect(keys(footer)).toEqual(['L1', 'Options', '○']);
    expect(footer.textContent).toContain('Tap');
    update({ rhythm: { ...rhythm, index: 2 } });
    expect(keys(footer)).toEqual(['R1', 'Options', '○']);
    expect(footer.textContent).toContain('Hold');
    update({ rhythm: { ...rhythm, index: 3, held: true } });
    expect(keys(footer)).toEqual(['R1', 'Options', '○']);
    expect(footer.textContent).toContain('Release');
    update({ rhythm: undefined });
    expect(footer.textContent).not.toContain('Release');
  });

  it('reserves the timed dive instruction for flight, even with the pattern loaded on the board', async () => {
    const { footer, update } = await pause('dive', { phase: 'ready', rhythm });
    expect(footer.textContent).toContain('Change dive');
    expect(footer.textContent).toContain('Take off');
    expect(footer.textContent).not.toContain('Tap');
    update({ phase: 'flight' });
    expect(footer.textContent).toContain('Tap');
    expect(footer.textContent).not.toContain('Change dive');
    update({ phase: 'flight', rhythm: undefined });
    expect(keys(footer)).toEqual(['W', 'S', 'A', 'D', 'Space', 'Esc']);
    update({ phase: 'water' });
    expect(keys(footer)).toEqual(['Space', 'Esc']);
  });

  it('uses scope controls in place of walking and omits keyboard-only zoom on a controller', async () => {
    const { footer, update } = await pause('quarters', { phase: 'quarters', scope: true });
    expect(keys(footer)).toEqual(['Drag', 'F', 'Space', 'Esc']);
    expect(footer.textContent).toContain('Scroll to zoom');
    pad('Xbox');
    expect(keys(footer)).toEqual(['RS', 'A', 'Menu', 'B']);
    expect(footer.textContent).not.toContain('Scroll to zoom');
    update({ scope: false });
    expect(keys(footer)).toEqual(['LS', 'L3', 'R3', 'Menu', 'B']);
  });
});
