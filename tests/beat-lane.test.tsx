// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FlightRuntime } from '@/contracts';
import {
  beat,
  buttonOf,
  doubleBeat,
  hold,
  release,
  Rhythm,
  together,
  type RhythmView,
} from '@/gameplay/challenges/rhythm';
import type { AircraftActionStatus } from '@/gameplay/aircraft-action';
import { DiveSequence, type DiveForm } from '@/gameplay/water-sports';
import { RhythmCue } from '@/ui/park/RhythmCue';
import { DiveCue } from '@/ui/park/DiveCue';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { createLanguageSession } from '@/i18n/session';
import { noteGamepad } from '@/simulation/input-source';
import { BeatLane, beatPosition } from '@/ui/park/BeatLane';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function show(view: RhythmView) {
  const session = await createLanguageSession({ saved: 'en', languages: ['en'], save: () => true });
  const input = vi.fn<NonNullable<FlightRuntime['characterButton']>>(() => true);
  const handle = { characterButton: input } as unknown as FlightRuntime;
  const lane = (v: RhythmView) => (
    <LanguageProvider session={session}>
      <BeatLane view={v} phrase={v.phrase} handle={handle} />
    </LanguageProvider>
  );
  const { container, rerender } = render(lane(view));
  return {
    input,
    container,
    current: () => container.querySelector<HTMLElement>('li[aria-current]')!,
    next: () => container.querySelector<HTMLElement>('li[data-next]')!,
    verb: () => container.querySelector('li[aria-current] small')!.textContent,
    update: (v: RhythmView) => rerender(lane(v)),
  };
}
const x = (el: HTMLElement) => Number(el.style.getPropertyValue('--x'));

describe('Sport timing cues', () => {
  it('keeps one landmark across rest, notes, execution, scoring and recovery', async () => {
    const session = await createLanguageSession({
      saved: 'en',
      languages: ['en'],
      save: () => true,
    });
    const handle = {} as FlightRuntime;
    const r = new Rhythm();
    const empty = r.view;
    const frame = (
      view: RhythmView,
      phase = 'swing',
      extra: Partial<AircraftActionStatus> = {},
    ) => (
      <LanguageProvider session={session}>
        <RhythmCue
          handle={handle}
          status={
            { activeExperience: 'swing', phase, rhythm: view, ...extra } as AircraftActionStatus
          }
        />
      </LanguageProvider>
    );
    const ui = render(frame(empty, 'deck'));
    const target = () => ui.container.querySelector('.tf-beat-scale');
    expect(target()).toBeNull();
    ui.rerender(frame(empty));
    const rail = target();
    expect(rail).not.toBeNull();
    const expectState = (state: string) => {
      expect(target()).toBe(rail);
      expect(ui.container.querySelector('.tf-rhythm')?.getAttribute('data-state')).toBe(state);
      expect(!!ui.container.querySelector('.tf-beat-target')).toBe(state === 'play');
    };
    expectState('rest');
    r.plan('kneeRaise', [beat('A', 1), beat('D', 1.5)], 0.5, () => true);
    ui.rerender(frame(r.view));
    expectState('play');
    ui.rerender(frame({ ...empty, moving: 'kneeRaise' }));
    expectState('move');
    const last = {
      id: 1,
      at: 2,
      trick: 'kneeRaise',
      grade: 'perfect',
      streak: 1,
      points: 100,
    } as const;
    ui.rerender(frame({ ...empty, clock: 2.5, last }));
    expectState('score');
    ui.rerender(frame({ ...empty, clock: 4, last }));
    expectState('rest');
    for (const phase of ['flight', 'fall', 'compression', 'rebound']) {
      ui.rerender(
        frame(empty, phase, { trampoline: {} as NonNullable<AircraftActionStatus['trampoline']> }),
      );
      expectState('rest');
    }
    ui.rerender(frame(empty, 'pool', { diveForm: 'tuck', diveStage: 'trim' }));
    expectState('rest');
    for (const phase of ['net', 'complete', 'deck', 'opening', 'canopy']) {
      ui.rerender(frame(empty, phase));
      expect(target()).toBeNull();
    }
    ui.rerender(frame(empty, 'flight', { diveForm: 'layout', diveStage: 'trim' }));
    expect(target()).toBeNull();
  });

  it('maps the entire scoring interval to the field, with no discontinuity at the leading edge', () => {
    for (const limit of [0.06, 0.18, 0.2, 0.3, 0.37]) {
      expect(beatPosition(-limit, limit)).toBe(-1);
      expect(beatPosition(-limit - 1e-8, limit)).toBeCloseTo(-1, 5);
      expect(beatPosition(0, limit)).toBe(0);
      expect(beatPosition(limit, limit)).toBe(1);
      let last = -3.36;
      for (let t = -4; t <= limit; t += 0.01) {
        const current = beatPosition(t, limit);
        expect(current).toBeGreaterThan(last);
        last = current;
      }
    }
  });

  it('keeps the preview node and its position as it becomes the active note', async () => {
    const r = new Rhythm();
    r.plan('barrel', [beat('A', 1), beat('D', 1.64), beat('W', 2.32)], 0.64, () => true);
    const lane = await show(r.view);
    const next = lane.next();
    const start = x(next);
    expect(start).toBeLessThan(x(lane.current()));
    expect(lane.next().querySelector('small')?.textContent).toBe('Tap');
    r.advance(0.98);
    lane.update(r.view);
    const at = x(next);
    expect(at).toBeGreaterThan(start);
    expect(lane.current().getAttribute('aria-label')).toBe('Tap ←');
    r.technique(true, 'left');
    lane.update(r.view);
    expect(lane.current()).toBe(next);
    expect(x(next)).toBe(at);
    expect(lane.container.querySelectorAll('li:not([data-hit])')).toHaveLength(2);
    expect(lane.container.querySelector('[data-hit="perfect"]')).not.toBeNull();
    expect(lane.container.querySelector('kbd')).toBeNull();
    lane.update(r.view);
    expect(x(next)).toBe(at);
    r.advance(1.64);
    lane.update(r.view);
    expect(x(next)).toBeCloseTo(0);
  });

  it('shows a complete hold gesture before the first tap, including its paired release', async () => {
    const r = new Rhythm();
    r.plan('perch', [beat('S', 1.6), hold(2.06), release(2.62)], 0.46, () => true, 0.2);
    const lane = await show(r.view);
    const next = lane.next();
    const read = () =>
      Array.from(lane.container.querySelectorAll('li:not([data-hit]) small'), (e) => e.textContent);
    expect(read()).toEqual(['Tap', 'Hold']);
    expect(next.style.opacity).toBe('1');
    expect(next.getAttribute('aria-label')).toBe('Hold →');
    r.advance(1.25);
    lane.update(r.view);
    expect(read()).toEqual(['Tap', 'Hold', 'Release']);
    expect(lane.container.querySelector('.tf-beat-hold')).not.toBeNull();
    r.advance(1.75);
    lane.update(r.view);
    const before = x(next);
    r.technique(true, 'left');
    lane.update(r.view);
    expect(lane.current()).toBe(next);
    expect(x(next)).toBe(before);
    expect(read()).toEqual(['Hold', 'Release']);
  });

  it('gives even the fastest follow-ups a full second in view and keeps them sliding through late inputs', async () => {
    const r = new Rhythm();
    const notes = [beat('X', 1.6), beat('A', 1.96), beat('W', 2.32), hold(2.68), release(3.08)];
    r.plan('barrel', notes, 0.36, () => true, 0.2);
    const lane = await show(r.view);
    const firstSeen = new Map<number, number>();
    const prev = new Map<number, number>();
    const labels = ['Tap', 'Tap', 'Tap', 'Hold', 'Release'];
    for (let f = 0; f <= 192; f++) {
      const t = f / 60;
      r.advance(t);
      const note = notes[r.view.index]!;
      if (t >= note.at + 0.14) {
        const button = buttonOf(note);
        if (button === 'both') throw Error('Unexpected simultaneous press');
        r.technique(true, button);
        if (note.kind !== 'hold') r.technique(false, button);
      }
      lane.update(r.view);
      lane.container.querySelectorAll<HTMLElement>('li').forEach((el, i) => {
        if (el.hasAttribute('data-hit')) return;
        const pos = x(el);
        const before = prev.get(i) ?? pos;
        expect(pos).toBeGreaterThanOrEqual(before);
        expect(pos - before).toBeLessThan(0.13);
        prev.set(i, pos);
        if (el.style.opacity !== '1' || firstSeen.has(i)) return;
        expect(el.querySelector('small')?.textContent).toBe(labels[i]);
        firstSeen.set(i, notes[i]!.at - t);
      });
    }
    expect(firstSeen.size).toBe(notes.length);
    expect(Math.min(...firstSeen.values())).toBeGreaterThanOrEqual(1);
    expect(r.view.index).toBe(4);
    r.advance(3.22);
    r.technique(false, 'right');
    expect(r.view.last?.grade).toBe('good');
  });

  it('updates the form and first button together before the dive clock starts', async () => {
    const session = await createLanguageSession({
      saved: 'en',
      languages: ['en'],
      save: () => true,
    });
    let frame: FrameRequestCallback;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frame = callback;
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const dive = new DiveSequence();
    const choose = (form: DiveForm): AircraftActionStatus => {
      dive.reset(form);
      return {
        busy: false,
        following: true,
        activeExperience: 'dive',
        elapsedSeconds: 0,
        diveForm: form,
        diveStage: 'ready',
        rhythm: dive.view(0, 1.12, 0.032),
      };
    };
    let status = choose('doublePike');
    const handle = { getAircraftAction: () => status } as FlightRuntime;
    const { container } = render(
      <LanguageProvider session={session}>
        <DiveCue handle={handle} status={status} />
      </LanguageProvider>,
    );
    act(() => frame(0));
    for (const [form, side, multiplier] of [
      ['tripleTuck', 'left', '1.8'],
      ['triplePike', 'right', '2.0'],
    ] as const) {
      status = choose(form);
      act(() => frame(16));
      expect(container.textContent).toContain('×' + multiplier);
      expect(
        container.querySelector('[aria-current] [data-target]')?.getAttribute('data-target'),
      ).toBe(side);
    }
  });

  it('previews a turn using its own timing width while the dive is still on the fold', async () => {
    const dive = new DiveSequence();
    dive.reset('triplePike');
    const lane = await show(dive.view(0, 1.12, 0.032));
    const preview = lane.next();
    const at = x(preview);
    dive.input(true, 'right', 0, 1.12, 0.032);
    lane.update(dive.view(0, 1.12, 0.032));
    expect(lane.current()).toBe(preview);
    expect(x(preview)).toBe(at);
    expect(at).toBeCloseTo(beatPosition(-0.36, 0.18));
    expect(lane.verb()).toBe('Tap');
  });

  it('keeps the catch centred on its beat even with a short pickup and a wide two-key cap', async () => {
    const r = new Rhythm();
    r.plan('catchBar', [beat('S', 1), together(1.36)], 0.36, () => true, 0.295, true);
    const lane = await show(r.view);
    r.advance(1);
    r.technique(true, 'left');
    r.technique(false, 'left');
    for (const delta of [-0.295, -0.1, 0, 0.15, 0.295]) {
      r.advance(1.36 + delta);
      lane.update(r.view);
      expect(x(lane.current())).toBeCloseTo(delta / 0.295);
    }
  });

  it('keeps a missed opening visible without asking a late diver to keep holding', async () => {
    const dive = new DiveSequence();
    dive.reset('tuck');
    dive.input(true, 'right', 0, 0.96, 0.036);
    const lane = await show(dive.view(1.31, -0.35, 0.036));
    expect(lane.verb()).toBe('Release');
    expect(x(lane.current())).toBeGreaterThan(1);
    expect(x(lane.current())).toBeLessThan(1.5);
  });

  it('reserves Release for the real release window on a left hold', async () => {
    const r = new Rhythm();
    r.plan(
      'perch',
      [
        { ...hold(1), button: 'left' },
        { ...release(1.72), button: 'left' },
      ],
      0.72,
      () => true,
    );
    const lane = await show(r.view);
    expect(lane.verb()).toBe('Hold');
    r.advance(1);
    r.technique(true, 'left');
    lane.update(r.view);
    expect(lane.verb()).toBe('Steady');
    expect(lane.container.querySelector('.tf-beat-hold')).not.toBeNull();
    r.advance(1.42);
    lane.update(r.view);
    expect(lane.verb()).toBe('Release');
    r.technique(false, 'left');
    expect(r.view.last?.grade).toBe('good');
  });

  it('holds the double at the first contact, and swaps controller labels without moving the mark', async () => {
    const r = new Rhythm();
    r.plan('catchBar', [doubleBeat('X', 1), together(1.78)], 0.78, () => true);
    r.advance(1.03);
    const lane = await show(r.view);
    const pos = x(lane.current());
    r.technique(true);
    r.advance(1.14);
    lane.update(r.view);
    expect(x(lane.current())).toBe(pos);
    expect(lane.verb()).toBe('Again');
    for (const [id, button, pair] of [
      ['Xbox', 'RB', 'LB + RB'],
      ['DualSense Wireless Controller', 'R1', 'L1 + R1'],
    ] as const) {
      act(() =>
        noteGamepad({ index: 0, id, buttons: [], axes: [0.78, 0, 0, 0] } as unknown as Gamepad),
      );
      expect(lane.current().getAttribute('aria-label')).toBe('Double ' + button);
      expect(lane.next().getAttribute('aria-label')).toBe('Both ' + pair);
      expect(
        Array.from(lane.container.querySelectorAll('button'), (el) =>
          el.getAttribute('aria-label'),
        ),
      ).toEqual(pair.split(' + '));
      expect(x(lane.current())).toBe(pos);
    }
    r.technique(false);
    r.technique(true);
    r.technique(false);
    r.advance(1.78);
    r.technique(true, 'left');
    lane.update(r.view);
    expect(lane.next()).toBeNull();
    expect(lane.current().querySelectorAll('[data-struck]')).toHaveLength(1);
    expect(lane.current().querySelectorAll('.tf-beat-mark > span')).toHaveLength(2);
  });

  it('does not hold back the following key during the second half of a double', async () => {
    const r = new Rhythm();
    r.plan('doubleRoll', [doubleBeat('X', 1), together(1.56)], 0.56, () => true);
    r.advance(1);
    r.technique(true);
    r.technique(false);
    r.advance(1.29);
    const lane = await show(r.view);
    const preview = lane.next();
    const before = x(preview);
    expect(x(lane.current())).toBe(0);
    r.technique(true);
    lane.update(r.view);
    expect(lane.current()).toBe(preview);
    expect(x(preview)).toBeCloseTo(before);
  });

  it('names touch zones and upcoming notes by side on a coarse pointer', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' }));
    const r = new Rhythm();
    r.plan('drive', [beat('W', 1), hold(1.7), release(2.4)], 0.7, () => true);
    r.advance(0.82);
    const lane = await show(r.view);
    expect(lane.current().getAttribute('aria-label')).toBe('Tap Left side');
    expect(lane.next().getAttribute('aria-label')).toBe('Hold Right side');
    expect(
      Array.from(lane.container.querySelectorAll('button'), (el) => el.getAttribute('aria-label')),
    ).toEqual(['Left side', 'Right side']);
  });

  it('separates mouse buttons from target position and clears a hold on blur', async () => {
    const r = new Rhythm();
    r.plan('drive', [beat('W', 1), hold(1.7), release(2.4)], 0.7, () => true);
    const lane = await show(r.view);
    const leftZone = lane.container.querySelector('button')!;
    expect(leftZone.getAttribute('aria-label')).toBe('Left mouse button');
    fireEvent.mouseDown(leftZone, { button: 2 });
    expect(lane.input).toHaveBeenCalledWith('technique', true);
    fireEvent.blur(window);
    expect(lane.input).toHaveBeenLastCalledWith('technique', false);
  });
});
