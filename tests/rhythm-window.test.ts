import { describe, expect, it } from 'vitest';
import {
  beat,
  buttonOf,
  beatZone,
  doubleBeat,
  hold,
  release,
  Rhythm,
  together,
  type Beat,
} from '@/gameplay/challenges/rhythm';
import { DiveSequence } from '@/gameplay/water-sports';

function cue(notes: Beat[], required = false) {
  const rhythm = new Rhythm();
  rhythm.plan('barrel', notes, 0.46, () => true, 0.2, required);
  return rhythm;
}

describe('timed tricks', () => {
  it.each([
    [-0.201, 'wait', 'early'],
    [-0.2, 'good', 'early'],
    [-0.105, 'good', 'early'],
    [-0.104, 'perfect', undefined],
    [0, 'perfect', undefined],
    [0.104, 'perfect', undefined],
    [0.105, 'good', 'late'],
    [0.2, 'good', 'late'],
    [0.201, 'wait', 'late'],
  ] as const)('matches the displayed area at offset %s', (offset, zone, reason) => {
    const r = cue([beat('A', 1)]);
    const pattern = r.view.phrase!;
    r.advance(1 + offset);
    expect(beatZone(pattern, pattern.notes[0]!.at - r.view.clock)).toBe(zone);
    expect(r.technique(true, 'left')).toBe(true);
    expect(r.view.last?.grade).toBe(zone === 'wait' ? 'miss' : zone);
    expect(r.view.last?.reason).toBe(reason);
  });

  it('does not fabricate a late miss when a free rider never pressed anything', () => {
    const r = cue([beat('D', 1)]);
    r.advance(1.45);
    expect(r.active).toBe(false);
    expect(r.technique(true)).toBe(false);
    expect(r.view.last).toBeUndefined();
    const required = cue([together(1)], true);
    required.advance(1.21);
    expect(required.view.last).toMatchObject({ grade: 'miss', reason: 'late' });
  });

  it('requires two fresh press edges for a double and keeps the grade of the first', () => {
    const r = cue([doubleBeat('S', 1)]);
    r.advance(1.13);
    r.technique(true, 'left');
    r.advance(1.24);
    r.technique(true, 'left');
    expect(r.view.index).toBe(0);
    expect(r.view.partial?.button).toBe('left');
    r.technique(false, 'left');
    r.advance(1.43);
    r.technique(true, 'left');
    expect(r.view.last).toMatchObject({ grade: 'good', reason: 'late' });
  });

  it.each(['left', 'right'] as const)('allows %s to lead a two-hand catch', (first) => {
    const r = cue([together(1)]);
    r.advance(1);
    r.technique(true, first);
    r.advance(1.14);
    r.technique(true, first === 'left' ? 'right' : 'left');
    expect(r.view.last?.grade).toBe('perfect');
  });

  it('rejects alternating taps on a catch, a delayed double and a wrong side', () => {
    const catchBar = cue([together(1)]);
    catchBar.advance(1);
    catchBar.technique(true);
    catchBar.technique(false);
    expect(catchBar.view.last?.reason).toBe('dropped');
    const repeat = cue([doubleBeat('X', 1)]);
    repeat.advance(1);
    repeat.technique(true);
    repeat.technique(false);
    repeat.advance(1.31);
    expect(repeat.view.last?.reason).toBe('late');
    const wrong = cue([beat('X', 1)]);
    wrong.advance(1);
    wrong.technique(true, 'left');
    expect(wrong.view.last?.reason).toBe('wrong');
  });

  it('keeps the hit history during a hold and commits once on landing', () => {
    const r = new Rhythm();
    r.plan('cork', [beat('W', 1), hold(1.48), release(1.96)], 0.48, () => 'pending');
    r.advance(0.8);
    r.technique(true, 'left');
    r.technique(false, 'left');
    r.advance(1.48);
    r.technique(true);
    expect(r.view).toMatchObject({ held: true, hits: ['good', 'perfect'], index: 2 });
    r.advance(1.96);
    r.technique(false);
    expect(r.pending).toBe(true);
    expect(r.view.last).toBeUndefined();
    r.commit(true);
    r.commit(false);
    expect(r.view.last).toMatchObject({ grade: 'good', reason: 'early', streak: 1 });
  });
});

describe('platform routine', () => {
  it('shows the actual left and right gestures for each twist', () => {
    const d = new DiveSequence();
    const moves = { doublePike: 'RLR', tripleTuck: 'LRL', triplePike: 'RLRL' };
    for (const name of ['doublePike', 'tripleTuck', 'triplePike'] as const) {
      d.reset(name);
      d.prepare(0.64);
      const notes = d.view(-0.64, 1.79, 0.05).phrase!.notes;
      expect(notes.map((n) => (buttonOf(n) === 'right' ? 'R' : 'L')).join('')).toBe(moves[name]);
      for (const note of notes) {
        const side = buttonOf(note);
        if (side === 'both') throw new Error('Unexpected chord');
        const view = d.view(note.at, 1.15 - note.at, 0.05);
        expect(beatZone(view.phrase!, 0)).toBe('perfect');
        d.input(true, side, note.at, 1.15 - note.at, 0.05);
        d.input(false, side, note.at, 1.15 - note.at, 0.05);
      }
      expect(d.settle(1.6, 98)).toBe(98);
    }
  });
});
