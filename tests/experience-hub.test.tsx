// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AircraftActionStatus, ExperienceSpec } from '@/gameplay/aircraft-action';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { createLanguageSession } from '@/i18n/session';
import { ExperienceHub } from '@/ui/park/ExperienceHub';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const wing: ExperienceSpec = {
  id: 'wing',
  title: { en: 'Wingsuit', 'zh-CN': '翼装飞行' },
  category: { en: 'Free flight', 'zh-CN': '自由飞行' },
  description: { en: 'Glide from the forward deck.', 'zh-CN': '从前甲板起跳，滑翔至云下。' },
  image: '/park/wing.webp',
};
const pool: ExperienceSpec = {
  id: 'pool',
  title: { en: 'Swimming pool', 'zh-CN': '泳池' },
  category: { en: 'Recreation', 'zh-CN': '休闲' },
  description: { en: 'Swim above the clouds.', 'zh-CN': '在云层上方畅游。' },
  image: '/park/pool.webp',
};
const ready: AircraftActionStatus = {
  busy: false,
  following: false,
  elapsedSeconds: 0,
  experiences: [wing, pool],
};
const four: AircraftActionStatus = {
  ...ready,
  experiences: [
    wing,
    { ...wing, id: 'fall', title: { en: 'Freefall' } },
    pool,
    { ...pool, id: 'cabin', title: { en: 'Quarters' }, category: { en: 'On board' } },
  ],
};

async function show(status = ready) {
  const user = userEvent.setup();
  const session = await createLanguageSession({ saved: 'en', languages: ['en'], save: () => true });
  const onStart = vi.fn<(id: string) => void>();
  const onResume = vi.fn<() => void>();
  const onLeave = vi.fn<() => void>();
  const frame = (next: AircraftActionStatus) => (
    <LanguageProvider session={session}>
      <ExperienceHub status={next} onStart={onStart} onLeave={onLeave} onResume={onResume} />
    </LanguageProvider>
  );
  const view = render(frame(status));
  return {
    user,
    session,
    unmount: view.unmount,
    onStart,
    onResume,
    onLeave,
    refresh: (next: AircraftActionStatus) => view.rerender(frame(next)),
    button: (key: 'start' | 'resume' | 'leave') =>
      screen.getByRole('button', { name: session.snapshot().translator.t(`park.${key}`) }),
  };
}

describe('Experience menu', () => {
  it('previews a touch selection, keeps it across updates and starts only on confirmation', async () => {
    const { user, refresh, button, onStart, onResume, onLeave } = await show();
    expect(screen.getByRole('img', { name: 'Wingsuit' }).getAttribute('src')).toBe(wing.image);
    const choice = screen.getByRole('radio', { name: 'Swimming pool' });
    await user.pointer({ keys: '[TouchA]', target: choice });
    expect(screen.getByRole('radio', { checked: true })).toBe(choice);
    refresh({ ...ready, experiences: [pool, wing] });
    expect(screen.getByRole('radio', { checked: true })).toBe(choice);
    expect(screen.getByRole('img', { name: 'Swimming pool' }).getAttribute('src')).toBe(pool.image);
    expect(screen.getByText(pool.description.en)).toBeDefined();
    expect(onStart).not.toHaveBeenCalled();
    expect(screen.getAllByRole('button')).toEqual([button('start')]);
    await user.click(button('start'));
    expect(onStart).toHaveBeenCalledExactlyOnceWith('pool');
    expect(onResume).not.toHaveBeenCalled();
    expect(onLeave).not.toHaveBeenCalled();
  });

  it('navigates with arrows and confirms the preview with Enter', async () => {
    const { user, onStart } = await show();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Wingsuit' }));
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: 'Swimming pool', checked: true })).toBe(
      document.activeElement,
    );
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('radio', { name: 'Wingsuit', checked: true })).toBe(
      document.activeElement,
    );
    expect(onStart).not.toHaveBeenCalled();
    await user.keyboard('{ArrowRight}{Enter}');
    expect(onStart).toHaveBeenCalledExactlyOnceWith('pool');
  });

  it('moves across the adjoining edges of different-sized photographs, including with WASD', async () => {
    const { user, onStart } = await show(four);
    const [lead, fall, swim, room] = screen.getAllByRole('radio');
    vi.spyOn(lead!, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 210, 210));
    vi.spyOn(fall!, 'getBoundingClientRect').mockReturnValue(new DOMRect(220, 0, 100, 100));
    vi.spyOn(swim!, 'getBoundingClientRect').mockReturnValue(new DOMRect(330, 0, 100, 100));
    vi.spyOn(room!, 'getBoundingClientRect').mockReturnValue(new DOMRect(220, 110, 210, 100));
    await user.click(lead!);
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(fall);
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(room);
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Start activity' }));
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(room);
    await user.keyboard('a');
    expect(document.activeElement).toBe(lead);
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(screen.getByRole('button', { pressed: true }));
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(lead);
    await user.keyboard('dd');
    expect(document.activeElement).toBe(swim);
    expect(onStart).not.toHaveBeenCalled();
    await user.keyboard('f');
    expect(onStart).toHaveBeenCalledExactlyOnceWith('pool');
  });

  it('filters by category across locale changes, restores focus and keeps the active trip accessible', async () => {
    const { user, session, onStart, onResume } = await show({ ...four, activeExperience: 'cabin' });
    const free = screen.getByRole('button', { name: 'Free flight' });
    expect(free.getAttribute('aria-controls')).toBe(screen.getByRole('radiogroup').id);
    await user.click(free);
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(document.activeElement).toBe(
      screen.getByRole('radio', { checked: true, name: 'Wingsuit' }),
    );
    await user.keyboard('{ArrowRight}');
    await act(async () => {
      await session.select('zh-CN');
    });
    expect(screen.getByRole('button', { pressed: true, name: '自由飞行' })).toBe(free);
    expect(screen.getByRole('radio', { name: 'Freefall', checked: true })).toBe(
      document.activeElement,
    );
    await user.keyboard('{PageDown}');
    expect(screen.getAllByRole('radio')).toEqual([
      screen.getByRole('radio', { name: '泳池', checked: true }),
    ]);
    expect(document.activeElement).toBe(screen.getByRole('radio'));
    await user.keyboard('{PageDown}{Enter}');
    expect(onResume).toHaveBeenCalledOnce();
    expect(onStart).not.toHaveBeenCalled();
    await user.keyboard('{PageDown}');
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    expect(screen.getByRole('radio', { current: true }).getAttribute('aria-label')).toBe(
      'Quarters',
    );
  });

  it('ignores key repeats and modified shortcuts, returns with B and accepts an intentional double click', async () => {
    const { user, onStart, onResume, onLeave } = await show();
    const choice = screen.getByRole('radio', { name: 'Swimming pool' });
    await user.click(choice);
    fireEvent.keyDown(choice, { key: 'f', code: 'KeyF', repeat: true });
    fireEvent.keyDown(choice, { key: 'b', code: 'KeyB', repeat: true });
    await user.keyboard('{Control>}fb{/Control}');
    expect(onStart).not.toHaveBeenCalled();
    expect(onResume).not.toHaveBeenCalled();
    await user.keyboard('b');
    expect(onResume).toHaveBeenCalledOnce();
    expect(onLeave).not.toHaveBeenCalled();
    await user.dblClick(choice);
    expect(onStart).toHaveBeenCalledExactlyOnceWith('pool');
  });

  it('releases the opening D-pad press before navigation and repeats movement but never confirmation', async () => {
    let pressed = [13];
    let axis = 0;
    let frame: FrameRequestCallback;
    const cancel = vi.fn<(id: number) => void>();
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => {
      frame = next;
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', cancel);
    vi.stubGlobal('navigator', {
      getGamepads: () => [
        {
          mapping: 'standard',
          connected: true,
          index: 0,
          axes: [axis, 0, 0, 0],
          buttons: Array.from({ length: 16 }, (_, i) => ({
            pressed: pressed.includes(i),
            value: 0,
          })),
        },
      ],
    });
    const { onStart, onResume, unmount } = await show(four);
    const tick = (time: number, ...buttons: number[]) => {
      pressed = buttons;
      act(() => frame(time));
    };
    const selected = () => screen.getByRole('radio', { checked: true }).getAttribute('aria-label');
    tick(500, 13);
    expect(selected()).toBe('Wingsuit');
    tick(510);
    tick(520, 13);
    expect(selected()).toBe('Freefall');
    tick(680, 13);
    expect(selected()).toBe('Freefall');
    tick(940, 13);
    expect(selected()).toBe('Swimming pool');
    tick(960);
    axis = -0.8;
    tick(980);
    expect(selected()).toBe('Freefall');
    axis = 0;
    tick(1000, 5);
    expect(screen.getByRole('button', { pressed: true }).textContent).toBe('Free flight');
    tick(1020, 0);
    tick(1600, 0);
    expect(onStart).toHaveBeenCalledExactlyOnceWith('fall');
    tick(1700, 1);
    expect(onResume).toHaveBeenCalledOnce();
    unmount();
    expect(cancel).toHaveBeenCalledWith(1);
  });

  it('keeps resume, return and starting another activity separate', async () => {
    const { user, onStart, onResume, onLeave, button } = await show({
      ...ready,
      activeExperience: 'pool',
      following: true,
    });
    const active = screen.getByRole('radio', {
      name: 'Swimming pool',
      current: true,
      checked: true,
    });
    await user.click(button('resume'));
    expect(onResume).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('radio', { name: 'Wingsuit' }));
    expect(screen.getByRole('radio', { current: true, checked: false })).toBe(active);
    expect(onStart).not.toHaveBeenCalled();
    await user.click(button('leave'));
    expect(onLeave).toHaveBeenCalledOnce();
    expect(onStart).not.toHaveBeenCalled();
    await user.click(button('start'));
    expect(onStart).toHaveBeenCalledExactlyOnceWith('wing');
    expect(onResume).toHaveBeenCalledOnce();
  });

  it('updates the selection in place when the language changes and falls back to English', async () => {
    const { user, session, button } = await show();
    await user.click(screen.getByRole('radio', { name: 'Swimming pool' }));
    await act(async () => {
      await session.select('zh-CN');
    });
    const preview = within(screen.getByRole('region', { name: '泳池' }));
    expect(preview.getByText('休闲')).toBeDefined();
    expect(preview.getByText('在云层上方畅游。')).toBeDefined();
    expect(screen.getByRole('radio', { name: '泳池', checked: true })).toBeDefined();
    expect(within(button('start')).getByText('进入项目')).toBeDefined();
    await act(async () => {
      await session.select('fr');
    });
    expect(screen.getByRole('region', { name: 'Swimming pool' })).toBeDefined();
  });

  it('falls back to the remaining item, preserves actions on image failure and handles an empty list', async () => {
    const { user, refresh, button, onStart } = await show();
    await user.click(screen.getByRole('radio', { name: 'Swimming pool' }));
    refresh({ ...ready, experiences: [wing] });
    expect(screen.queryByRole('radiogroup')).toBeNull();
    fireEvent.error(screen.getByRole('img', { name: 'Wingsuit' }));
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText(wing.description.en)).toBeDefined();
    await user.click(button('start'));
    expect(onStart).toHaveBeenCalledExactlyOnceWith('wing');
    refresh({ ...ready, experiences: [] });
    expect(screen.queryByRole('button')).toBeNull();
  });
});
