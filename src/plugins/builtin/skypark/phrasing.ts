import { Rhythm, buttonOf, type Beat, type TrickButton } from '@/plugins/sdk/rhythm';

const grooves = [
  [4, 4, 3, 5],
  [3, 5, 4, 4],
  [5, 3, 5, 3],
  [4, 3, 4, 5],
  [3, 4, 5, 4],
  [5, 4, 3, 4],
  [6, 3, 3, 4],
  [3, 3, 6, 4],
] as const;

export function shuffleBag(size: number, random: () => number) {
  const pool: number[] = [];
  let last = -1;
  return () => {
    if (!pool.length) {
      for (let i = 0; i < size; i++) pool.push(i);
    }
    let pick = Math.min(pool.length - 1, Math.floor(random() * pool.length));
    if (last === pool[pick]) pick = (pick + 1) % pool.length;
    last = pool.splice(pick, 1)[0]!;
    return last;
  };
}

function signature(notes: readonly Beat[]) {
  return notes.map((n) => buttonOf(n) + (n.kind ?? '')).join('/');
}
const hands = ['LRRL', 'RLRR', 'LLRL', 'RLLR', 'LRLR', 'RRLR', 'LLRR', 'RRLL'] as const;
const flip = (side: TrickButton) => (side === 'left' ? 'right' : 'left');

function assignHands(source: readonly Beat[], pattern: string) {
  const notes: Beat[] = [];
  let held: TrickButton | undefined;
  for (const [i, note] of source.entries()) {
    const previous = notes[i - 1];
    const before = notes[i - 2];
    const fixed = note.button || note.key === 'A' || note.key === 'D';
    if (fixed) {
      const side = buttonOf(note);
      if (note.kind === 'hold' && side !== 'both') held = side;
      notes.push(note);
      continue;
    }
    let button: TrickButton = pattern[i % pattern.length] === 'L' ? 'left' : 'right';
    const next = source[i + 1];
    if (note.kind === 'release' && held) button = held;
    else if (
      note.kind === 'double' &&
      next &&
      (next.key === 'A' || next.key === 'D') &&
      buttonOf(next) === button
    )
      button = flip(button);
    else if (
      previous &&
      buttonOf(previous) === button &&
      (previous.kind === 'double' ||
        note.kind === 'double' ||
        (before && buttonOf(before) === button))
    )
      button = flip(button);
    if (note.kind === 'hold') held = button;
    notes.push({ ...note, button });
  }
  return notes;
}

function spacing(notes: Beat[], step: number, groove: readonly number[], lead: number) {
  const minimums = notes
    .slice(0, -1)
    .map((n) =>
      n.kind === 'double'
        ? 0.55
        : n.kind === 'hold' || (n.key === 'X' && n.button === 'both')
          ? 0.4
          : 0.36,
    );
  const gaps = minimums.map((minimum, i) => {
    const held = notes[i]!.kind === 'hold';
    const next = notes[i + 1]!;
    const prepare = next.kind === 'hold' || next.button === 'both';
    return Math.max(
      minimum,
      held ? 0.56 : prepare ? 0.5 : 0,
      (step * groove[i % groove.length]!) / 4,
    );
  });
  const end = notes.at(-1)!.at;
  const spare = Math.max(0, notes[0]!.at - lead);
  const available = end - notes[0]!.at + spare;
  const minimum = minimums.reduce((sum, gap) => sum + gap, 0);
  const desired = gaps.reduce((sum, gap) => sum + gap, 0);
  const stretch =
    desired > minimum ? Math.min(1, Math.max(0, (available - minimum) / (desired - minimum))) : 1;
  let at = end;
  for (let i = notes.length - 2; i >= 0; i--) {
    at -= minimums[i]! + (gaps[i]! - minimums[i]!) * stretch;
    notes[i] = { ...notes[i]!, at };
  }
}

export class SportRhythm extends Rhythm {
  private readonly groove;
  private readonly hands;
  private previous = '';
  private count = 0;

  constructor(random = Math.random) {
    super();
    this.groove = shuffleBag(grooves.length, random);
    this.hands = shuffleBag(hands.length, random);
  }

  override reset() {
    super.reset();
    this.previous = '';
    this.count = 0;
  }

  override plan(...[trick, source, step, finish, window, required]: Parameters<Rhythm['plan']>) {
    if (!this.count++) {
      this.previous = signature(source);
      return super.plan(trick, source, step, finish, window, required);
    }
    const anchor = this.view.clock + 1.55;
    let notes: Beat[] = [];
    for (let attempt = 0; attempt < hands.length; attempt++) {
      notes = assignHands(source, hands[this.hands()]!);
      const keys = signature(notes);
      if (keys !== this.previous || attempt === hands.length - 1) {
        this.previous = keys;
        break;
      }
    }
    if (notes.length > 1 && trick !== 'flyaway')
      spacing(notes, step, grooves[this.groove()]!, anchor);
    super.plan(trick, notes, step, finish, window, required);
  }
}
