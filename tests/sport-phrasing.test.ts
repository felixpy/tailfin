import { describe, expect, it } from 'vitest';
import {
  beat,
  buttonOf,
  doubleBeat,
  hold,
  release,
  together,
  type Beat,
} from '@/plugins/sdk/rhythm';
import { SportRhythm, shuffleBag } from '@/plugins/builtin/skypark/phrasing';
import { createAirRoutines } from '@/plugins/builtin/skypark/air-routines';
import { DiveSequence } from '@/gameplay/water-sports';

function generator(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

const fingers = (line: readonly Beat[]) => line.map((n) => buttonOf(n) + (n.kind ?? '')).join(' ');
const gaps = (line: readonly Beat[]) =>
  line.slice(1).map((n, i) => Math.round(1000 * (n.at - line[i]!.at)));

describe('Endless sport phrases', () => {
  it('draws one of each figure without repeating at the join', () => {
    for (const rand of [generator(99), () => 0, () => 0.999]) {
      const next = shuffleBag(6, rand);
      let last = -1;
      for (let i = 0; i < 9; i++) {
        const lap = Array.from({ length: 6 }, next);
        expect(new Set(lap).size).toBe(6);
        expect(lap[0]).not.toBe(last);
        last = lap.at(-1)!;
      }
    }
  });

  it('varies the hands, pickup and rests without moving the physical finish or redrawing during a pause', () => {
    const rhythm = new SportRhythm(generator(1996));
    const keys = new Set<string>(),
      times = new Set<string>();
    const source = [beat('X', 1.4), beat('A', 1.85), beat('W', 2.3), hold(2.75), release(3.2)];
    let previous = '';
    for (let i = 0; i < 80; i++) {
      rhythm.plan('barrel', source, 0.45, () => true);
      const { phrase } = rhythm.view;
      const n = phrase!.notes;
      expect(n[0]!.at).toBeGreaterThanOrEqual(1.4 - 1e-8);
      expect(n.at(-1)!.at).toBe(3.2);
      expect(buttonOf(n[1]!)).toBe('left');
      expect(buttonOf(n[3]!)).toBe(buttonOf(n[4]!));
      expect(Math.min(...gaps(n))).toBeGreaterThanOrEqual(360);
      const key = fingers(n);
      expect(key).not.toBe(previous);
      previous = key;
      keys.add(key);
      times.add(gaps(n).join(','));
      rhythm.advance(0);
      expect(rhythm.view.phrase).toBe(phrase);
    }
    expect(times.size).toBeGreaterThanOrEqual(6);
    expect(keys.size).toBeGreaterThanOrEqual(4);
    expect(source[0]?.button).toBeUndefined();
    expect(gaps(source)).toEqual([450, 450, 450, 450]);
  });

  it('reserves time after a double, keeps directional loads and never splits a two-hand catch', () => {
    const r = new SportRhythm(generator(777));
    r.plan('drive', [beat('W', 2)], 0.45, () => true);
    for (let i = 0; i < 20; i++) {
      const direction = i % 2 ? 'A' : 'D';
      r.plan(
        'switchRoll',
        [doubleBeat('X', 1.4), beat(direction, 1.83), hold(2.26), release(2.69)],
        0.43,
        () => true,
      );
      const n = r.view.phrase!.notes;
      expect(gaps(n)[0]).toBeGreaterThanOrEqual(550);
      expect(buttonOf(n[0]!)).not.toBe(buttonOf(n[1]!));
      expect(buttonOf(n[1]!)).toBe(direction === 'A' ? 'left' : 'right');
      expect(gaps(n)[2]).toBeGreaterThanOrEqual(400);
      r.plan('catchBar', [beat('S', 2), together(2.44)], 0.44, () => true, 0.295, true);
      expect(r.view.phrase!.notes[1]).toEqual(together(2.44));
    }
  });

  it.each([24, 60, 144])('lands varied long chains at %i Hz on both suits', (hz) => {
    for (const wingsuit of [true, false]) {
      const dt = 1 / hz;
      const state = {
        phase: 'flight' as const,
        wingsuit,
        time: 0,
        deployment: 0,
        turn: 0,
        pitch: 0,
        brake: 0,
        vy: -45,
        dt,
      };
      const air = createAirRoutines(state, generator(876));
      let last = 0,
        minLead = Infinity;
      const grades: string[] = [];
      const advanced = new Set<string>(),
        rolls = new Set<string>();
      for (let frame = 0; frame < 210 * hz && last < 24; frame++) {
        state.time += dt;
        air.check(10000);
        air.advance(dt);
        const { clock, phrase, index, last: result, partial } = air.rhythm!;
        if (result && last !== result.id) {
          last = result.id;
          grades.push(result.grade + '-' + result.streak);
          if (last > 6) rolls.add(result.trick);
        }
        const n = phrase?.notes[index];
        if (phrase && n && index === 0 && phrase.announcedAt !== undefined)
          minLead = Math.min(minLead, n.at - phrase.announcedAt);
        if (!phrase || !n || clock < n.at || (partial && clock - partial.at < 0.14)) continue;
        const key = buttonOf(n);
        if (key === 'both') throw Error('No chords during freefall');
        if (index === 0 && last >= 6)
          advanced.add(fingers(phrase.notes) + gaps(phrase.notes).join(','));
        air.technique(n.kind !== 'release', key);
        if (n.kind !== 'hold') air.technique(false, key);
      }
      expect(grades).toEqual(Array.from({ length: 24 }, (_, i) => 'perfect-' + (i + 1)));
      expect(minLead).toBeGreaterThanOrEqual(1.55 - 1e-8);
      expect(rolls.size).toBe(3);
      expect(advanced.size).toBeGreaterThan(12);
    }
  });

  it('mirrors a twisting dive only after a result and keeps the preview on form changes', () => {
    const seq = new DiveSequence(generator(743));
    const variants = new Set<string>();
    for (let i = 0; i < 26; i++) {
      seq.reset('triplePike');
      const line = seq.view(0, 1.2, 0.06).phrase!.notes;
      seq.reset('tuck');
      seq.reset('triplePike');
      expect(seq.view(0, 1.2, 0.06).phrase!.notes).toEqual(line);
      variants.add(fingers(line) + gaps(line).join(','));
      expect(line[1]!.key).toBe(seq.side === 1 ? 'D' : 'A');
      for (const n of line) {
        const key = buttonOf(n);
        if (key === 'both') throw Error('No chords on the board');
        seq.input(true, key, n.at, 1.2 - n.at, 0.06);
        seq.input(false, key, n.at, 1.2 - n.at, 0.06);
      }
      expect(seq.settle(1.75, 100)).toBe(100);
    }
    expect(variants.size).toBe(6);
  });
});
