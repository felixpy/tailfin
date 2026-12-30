// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import type { PhotoSession } from '@/capture/activity-camera';
import type { FlightRuntime } from '@/contracts';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { createLanguageSession } from '@/i18n/session';
import { pollGamepadState } from '@/simulation/gamepad-input';
import { ActivityHud } from '@/ui/ActivityHud';
import { PhotoButton, PhotoMode } from '@/ui/album/PhotoMode';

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
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const profiles = [
  { id: 'Xbox', smoke: 'X', back: 'B', reset: 'Y', out: 'LT', in: 'RT' },
  { id: 'DualSense', smoke: '□', back: '○', reset: '△', out: 'L2', in: 'R2' },
];
const language = () => createLanguageSession({ saved: 'en', languages: ['en'], save: () => true });

function press(id: string, index: number) {
  const device = {
    id,
    mapping: 'standard',
    connected: true,
    index: 0,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === index })),
  };
  vi.stubGlobal('navigator', { getGamepads: () => [device] });
  act(() => {
    pollGamepadState();
  });
}

it('shows only the camera on touch until a gamepad is used', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' }));
  const session = await language();
  const take = vi.fn<() => void>();
  render(
    <LanguageProvider session={session}>
      <PhotoButton active take={take} />
    </LanguageProvider>,
  );
  const trigger = screen.getByRole('button', { name: 'Photo mode' });
  expect(trigger.title).toBe('Photo mode');
  expect(trigger.querySelector('kbd')).toBeNull();
  fireEvent.click(trigger);
  expect(take).toHaveBeenCalledOnce();
  press('Xbox', 12);
  expect(trigger.title).toBe('Photo mode (D-pad ↑)');
  expect(trigger.querySelector('.tf-pad-key')).not.toBeNull();
});

it.each(profiles)('separates photography and signal smoke on $id', async (pad) => {
  const session = await language();
  const take = vi.fn<() => void>();
  const characterButton = vi.fn<NonNullable<FlightRuntime['characterButton']>>();
  const handle: Partial<FlightRuntime> = { characterButton };
  const node = (phase?: 'deck' | 'flight') => (
    <LanguageProvider session={session}>
      <PhotoButton active={!!phase} take={take} />
      {phase && (
        <ActivityHud
          status={{
            activeExperience: 'skydive',
            phase,
            perspective: 'third',
            busy: false,
            following: true,
            elapsedSeconds: 1,
            ...(phase === 'flight' && { smoke: false }),
          }}
          prompt={{ label: { en: phase === 'flight' ? 'Open canopy' : 'Jump' } }}
          visible={false}
          muted={false}
          handle={handle as FlightRuntime}
        />
      )}
    </LanguageProvider>
  );
  const { rerender } = render(node());
  const camera = screen.getByRole('button', { name: 'Take photo' });
  expect(camera.title).toBe('Take photo (K)');
  expect(camera.querySelector('kbd')?.textContent).toBe('K');
  press(pad.id, 12);
  expect(camera.title).toBe('Take photo (D-pad ↑)');
  expect(camera.querySelector('kbd')?.dataset['down']).toBe('true');
  fireEvent.click(camera);
  expect(take).toHaveBeenCalledOnce();

  rerender(node('deck'));
  const mode = screen.getByRole('button', { name: 'Photo mode' });
  expect(mode.title).toBe('Photo mode (D-pad ↑)');
  expect(screen.queryByRole('button', { name: 'Smoke' })).toBeNull();
  expect(screen.getByText('Jump').querySelector('kbd')?.textContent).toBe(
    pad.id === 'Xbox' ? 'A' : '×',
  );
  expect(screen.getByText('Sprint').querySelector('kbd')?.textContent).toBe('L3');

  rerender(node('flight'));
  fireEvent.keyDown(window, { code: 'KeyT' });
  const smoke = screen.getByRole('button', { name: 'Smoke' });
  expect(mode.title).toBe('Photo mode (K)');
  expect(smoke.querySelector('kbd')?.textContent).toBe('T');
  expect(smoke.querySelector('kbd')?.dataset['down']).toBe('true');
  fireEvent.keyUp(window, { code: 'KeyT' });
  fireEvent.blur(window);
  press(pad.id, 2);
  expect(mode.title).toBe('Photo mode (D-pad ↑)');
  expect(mode.querySelector('kbd')?.dataset['shape']).toBe('dpad');
  expect(mode.querySelector('kbd')?.dataset['down']).toBeUndefined();
  expect(smoke.querySelector('kbd')?.textContent).toBe(pad.smoke);
  expect(smoke.querySelector('kbd')?.dataset['shape']).toBe('face');
  expect(smoke.querySelector('kbd')?.dataset['down']).toBe('true');
  fireEvent.click(smoke);
  expect(characterButton.mock.calls).toEqual([
    ['light', true],
    ['light', false],
  ]);
  expect(take).toHaveBeenCalledOnce();
});

it.each(profiles)('shows the active shutter, framing and resume bindings on $id', async (pad) => {
  const session = await language();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const lens = {
    orbit: true,
    fov: 58,
    reset: vi.fn<PhotoSession['reset']>(),
    close: vi.fn<PhotoSession['close']>(),
    move: vi.fn<PhotoSession['move']>(),
  };
  const take = vi.fn<() => void>();
  const close = vi.fn<() => void>();
  const { container } = render(
    <LanguageProvider session={session}>
      <PhotoMode session={lens} take={take} close={close} notice={null} />
    </LanguageProvider>,
  );
  const key = (shortcut: string) =>
    container.querySelector<HTMLButtonElement>(`button[aria-keyshortcuts="${shortcut}"]`)!;
  const legend = (shortcut: string) => key(shortcut).querySelector('kbd')!;
  expect(['K', 'R', 'U', 'Escape'].map((k) => legend(k).textContent)).toEqual([
    'K',
    'R',
    'U',
    'Esc',
  ]);
  press(pad.id, 2);
  expect(legend('K').dataset['down']).toBeUndefined();
  press(pad.id, 12);
  expect(legend('K').textContent).toBe('D-pad ↑');
  expect(legend('K').dataset['shape']).toBe('dpad');
  expect(legend('K').dataset['down']).toBe('true');
  expect(legend('R').textContent).toBe(pad.reset);
  expect(legend('U').textContent).toBe('R3');
  expect(legend('Escape').textContent).toBe(pad.back);
  expect(
    Array.from(container.querySelectorAll('.tf-photo-lens kbd'), (k) => k.textContent),
  ).toEqual([pad.out, pad.in]);
  const dialog = screen.getByRole('dialog');
  fireEvent.keyDown(dialog, { code: 'KeyK', ctrlKey: true });
  expect(take).not.toHaveBeenCalled();
  fireEvent.keyDown(dialog, { code: 'KeyK' });
  fireEvent.keyDown(dialog, { code: 'KeyK', repeat: true });
  expect(legend('K').textContent).toBe('K');
  expect(legend('K').dataset['down']).toBe('true');
  fireEvent.keyUp(dialog, { code: 'KeyK' });
  act(() => {
    vi.advanceTimersByTime(200);
  });
  expect(legend('K').dataset['down']).toBeUndefined();
  expect(take).toHaveBeenCalledOnce();
  fireEvent.click(key('R'));
  fireEvent.click(key('K'));
  fireEvent.click(key('Escape'));
  expect(lens.reset).toHaveBeenCalledOnce();
  expect(take).toHaveBeenCalledTimes(2);
  expect(close).toHaveBeenCalledOnce();
  fireEvent.click(key('U'));
  expect(container.querySelector('dialog')?.dataset['clean']).toBe('true');
});
