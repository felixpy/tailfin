// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { FlightRuntime } from '@/contracts';
import type { AircraftActionStatus } from '@/gameplay/aircraft-action';
import { ParkRun } from '@/gameplay/challenges/run';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { createLanguageSession } from '@/i18n/session';
import { ActivityHud } from '@/ui/ActivityHud';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('updates the verdict, score and combo on one frame between instrument samples', async () => {
  const session = await createLanguageSession({ saved: 'en', languages: ['en'], save: () => true });
  let frame: FrameRequestCallback;
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frame = cb;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  const run = new ParkRun('swing');
  const prompt = { label: { en: 'End ride' } };
  const state: AircraftActionStatus = {
    activeExperience: 'swing',
    phase: 'swing',
    following: true,
    busy: false,
    elapsedSeconds: 6.48,
    prompt,
    rhythm: { clock: 4.2, held: false, index: 0, side: 1, streak: 0 },
  };
  run.observe(state, 4.2);
  let current = { ...state, challenge: run.view };
  const getAircraftAction = vi.fn<FlightRuntime['getAircraftAction']>(() => current);
  const handle = { getAircraftAction } as unknown as FlightRuntime;
  const { container } = render(
    <LanguageProvider session={session}>
      <ActivityHud handle={handle} status={current} prompt={prompt} visible={false} muted={false} />
    </LanguageProvider>,
  );
  const digits = () =>
    [...container.querySelectorAll('.tf-live-score dd')].map((d) => d.textContent);
  expect(digits()).toEqual(['0', '0', '00:04']);
  const last = {
    id: 1,
    at: 4.28,
    grade: 'perfect',
    trick: 'kneeRaise',
    streak: 1,
    points: 100,
  } as const;
  const made = { ...state, rhythm: { ...state.rhythm!, clock: 4.28, last, streak: 1 } };
  run.observe(made, 0.08);
  current = { ...made, challenge: run.view };
  act(() => frame(16));
  expect(container.querySelector('.tf-verdict b')?.textContent).toBe('+100');
  expect(digits()).toEqual(['100', '1', '00:04']);
  const miss = { ...last, id: 2, grade: 'miss', points: 0, streak: 0 } as const;
  const missed = { ...state, rhythm: { ...made.rhythm, last: miss, streak: 0 } };
  run.observe(missed, 0);
  current = { ...missed, challenge: run.view };
  act(() => frame(32));
  expect(container.querySelector('.tf-verdict')?.getAttribute('data-grade')).toBe('miss');
  expect(digits()).toEqual(['100', '0', '00:04']);
  expect(getAircraftAction).toHaveBeenCalledTimes(2);
});

it('keeps the live score independent of instruments, ends the combo on a miss and hides for capture', async () => {
  const session = await createLanguageSession({ saved: 'en', languages: ['en'], save: () => true });
  const run = new ParkRun('swing');
  const frame = (hits: number, muted = false, visible = false) => {
    const prompt = { label: { en: 'End ride' } };
    const status: AircraftActionStatus = {
      activeExperience: 'swing',
      phase: 'swing',
      following: true,
      busy: false,
      elapsedSeconds: 65,
      prompt,
      rhythm: {
        clock: 65,
        held: false,
        index: 0,
        side: 1,
        streak: hits,
        last: {
          id: hits ? 1 : 2,
          at: 60,
          grade: hits ? 'perfect' : 'miss',
          points: hits ? 250 : 0,
          trick: 'swingTurn',
          streak: hits,
        },
      },
    };
    run.observe(status, run.view.started ? 0 : 65);
    return (
      <LanguageProvider session={session}>
        <ActivityHud
          handle={{} as FlightRuntime}
          status={{ ...status, challenge: run.view }}
          prompt={prompt}
          visible={visible}
          muted={muted}
        />
      </LanguageProvider>
    );
  };
  const { container, rerender } = render(frame(7));
  const digits = () =>
    [...container.querySelectorAll('.tf-live-score dd')].map((d) => d.textContent);
  expect(digits()).toEqual(['250', '7', '01:05']);
  rerender(frame(0, false, true));
  expect(digits()).toEqual(['250', '0', '01:05']);
  expect(container.querySelector('.tf-activity-readings')?.textContent).not.toContain('250');
  rerender(frame(0, true));
  expect(digits()).toEqual([]);
});

it('shows one combined front tuck award without counting the wall approach twice', async () => {
  const session = await createLanguageSession({ saved: 'en', languages: ['en'], save: () => true });
  const run = new ParkRun('bungee');
  const prompt = { label: { en: 'Return to deck' } };
  const before: AircraftActionStatus = {
    activeExperience: 'bungee',
    phase: 'fall',
    following: true,
    busy: false,
    elapsedSeconds: 4.7,
    prompt,
    trampoline: {
      bounces: 1,
      wallSteps: 4,
      wallKicks: 1,
      flips: 0,
      twists: 0,
      steps: 0,
      landed: false,
      atExit: false,
      heightM: 10,
      maxHeightM: 12,
      score: 285,
    },
  };
  run.observe(before, 4.7);
  expect(run.view.score).toBe(285);
  const after: AircraftActionStatus = {
    ...before,
    elapsedSeconds: 5.3,
    trampoline: { ...before.trampoline!, flips: 1, score: 385 },
    rhythm: {
      clock: 5.3,
      held: false,
      index: 0,
      side: 1,
      streak: 1,
      last: { id: 1, at: 5.3, grade: 'perfect', points: 100, trick: 'frontFlip', streak: 1 },
    },
  };
  run.observe(after, 0.6);
  run.observe(after, 0);
  const characterButton = vi.fn<NonNullable<FlightRuntime['characterButton']>>(() => true);
  const handle = { characterButton } as unknown as FlightRuntime;
  const frame = (rhythm = after.rhythm!, challenge = run.view) => (
    <LanguageProvider session={session}>
      <ActivityHud
        handle={handle}
        status={{ ...after, rhythm, challenge }}
        prompt={prompt}
        visible={false}
        muted={false}
      />
    </LanguageProvider>
  );
  const { container, rerender } = render(
    frame({ ...after.rhythm!, clock: 0 }, { ...run.view, hint: 'trick' }),
  );
  const slot = container.querySelector('.tf-activity-cue [data-free-trick]');
  expect(container.querySelectorAll('.tf-activity-cue button')).toHaveLength(1);
  expect(slot?.hasAttribute('disabled')).toBe(false);
  rerender(frame());
  expect(container.querySelector('.tf-activity-cue [data-free-trick]')).toBe(slot);
  expect(run.view.moves).toMatchObject({ flip: { points: 100 }, perfect: { points: 100 } });
  expect([...container.querySelectorAll('.tf-live-score dd')].map((d) => d.textContent)).toEqual([
    '485',
    '1',
    '00:05',
  ]);
  const grade = container.querySelector('.tf-verdict strong');
  const reward = container.querySelector('.tf-verdict b');
  const trick = container.querySelector<HTMLButtonElement>('.tf-activity-cue [data-free-trick]');
  expect(trick?.disabled).toBe(false);
  expect(grade?.textContent).toBe('Perfect');
  expect(reward?.textContent).toBe('+200');
  expect(container.querySelector('.tf-verdict span')?.textContent).toContain('Front tuck');
  expect(container.querySelector('.tf-reward')).toBeNull();

  const last = after.rhythm!.last!;
  const next = {
    ...after.rhythm!,
    clock: last.at + 0.34,
    phrase: {
      trick: 'backFlip',
      notes: [{ key: 'S', at: 6.6 }],
      level: 1,
      step: 0.55,
      window: 0.3,
    },
  } as const;
  rerender(frame(next));
  const verdict = () => container.querySelector('.tf-verdict')?.textContent;
  expect(container.querySelector('.tf-verdict strong')).toBe(grade);
  expect(container.querySelector('.tf-verdict b')).toBe(reward);
  expect(trick?.isConnected).toBe(true);
  expect(trick?.disabled).toBe(true);
  expect(trick?.getAttribute('aria-hidden')).toBe('true');
  trick?.click();
  expect(characterButton).not.toHaveBeenCalled();
  expect(verdict()).toBe('Perfect+200');
  expect(container.querySelector('.tf-beat-caption')?.textContent).toBe('Back tuck');
  expect(container.querySelectorAll('.tf-beat-target button')).toHaveLength(2);
  rerender(frame({ ...next, clock: last.at + 0.73 }));
  expect(container.querySelector('.tf-verdict b')).toBe(reward);
  expect(verdict()).toBe('Perfect+200');
  rerender(frame({ ...next, clock: last.at + 0.75 }));
  expect(verdict()).toBeUndefined();
  expect(container.querySelector('.tf-beat-caption')?.textContent).toBe('Back tuck');

  const hit = { ...last, id: 2, at: 6.6, trick: 'backFlip' } as const;
  rerender(frame({ ...next, clock: hit.at, last: { ...hit, grade: 'good', points: 60 } }));
  expect(verdict()).toBe('Good+60');
  rerender(
    frame({ ...next, clock: hit.at, last: { ...hit, grade: 'miss', points: 0, streak: 0 } }),
  );
  expect(verdict()).toBe('Miss');
  rerender(frame());
  expect(trick?.disabled).toBe(false);
  expect(trick?.hasAttribute('aria-hidden')).toBe(false);
  trick?.click();
  expect(characterButton.mock.calls).toEqual([
    ['technique', true],
    ['technique', false],
  ]);
});
