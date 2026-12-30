export type Direction = 'W' | 'S' | 'A' | 'D';
export type TrickButton = 'left' | 'right';
export type Hit = 'perfect' | 'good';
export interface PartialBeat {
  readonly button: TrickButton;
  readonly at: number;
  readonly until: number;
}
export type BeatKey = Direction | 'X';
export type Grade = Hit | 'miss';
export type Trick =
  | 'swingTurn'
  | 'drive'
  | 'leanOut'
  | 'switchTurn'
  | 'kneeRaise'
  | 'lSit'
  | 'perch'
  | 'standBar'
  | 'catchBar'
  | 'flyaway'
  | 'pikeLift'
  | 'frontFlip'
  | 'backFlip'
  | 'fullTwist'
  | 'cork'
  | 'doubleBack'
  | 'fullIn'
  | 'barrel'
  | 'reverseRoll'
  | 'doubleRoll'
  | 'switchRoll'
  | 'twistingDive';

export interface Beat {
  readonly key: BeatKey;
  readonly window?: number;
  readonly at: number;
  readonly kind?: 'hold' | 'release' | 'double';
  readonly button?: TrickButton | 'both';
}
export interface Pattern {
  readonly trick: Trick;
  readonly notes: readonly Beat[];
  readonly step: number;
  readonly level: number;
  readonly window: number;
  readonly perfect?: number;
  readonly announcedAt?: number;
}
export interface Verdict {
  readonly id: number;
  readonly at: number;
  readonly trick: Trick;
  readonly grade: Grade;
  readonly streak: number;
  readonly points: number;
  readonly reason?: 'early' | 'late' | 'wrong' | 'dropped';
}
export interface RhythmView {
  readonly clock: number;
  readonly phrase?: Pattern;
  readonly index: number;
  readonly held: boolean;
  readonly shownAt?: number;
  readonly side: -1 | 1;
  readonly streak: number;
  readonly last?: Verdict;
  readonly grade?: Grade;
  readonly hits?: readonly Hit[];
  readonly partial?: PartialBeat;
  readonly moving?: Trick;
  readonly fallRisk?: boolean;
}

const epsilon = 1e-8;
export const perfectWindow = (window: number) => window * 0.52;
export function beatZone(pattern: Pattern, offset: number) {
  const error = Math.abs(offset);
  if (error > pattern.window + epsilon) return 'wait';
  return error > (pattern.perfect ?? perfectWindow(pattern.window)) + epsilon ? 'good' : 'perfect';
}
export function buttonOf(note: Beat) {
  return note.button ?? (note.key === 'D' || note.key === 'X' ? 'right' : 'left');
}
export const beat = (key: BeatKey, at: number, button?: TrickButton): Beat => ({
  key,
  at,
  ...(button && { button }),
});
export const doubleBeat = (key: BeatKey, at: number): Beat => ({ key, at, kind: 'double' });
export const together = (at: number): Beat => ({ key: 'X', at, button: 'both' });
export const hold = (at: number): Beat => ({ key: 'X', kind: 'hold', at });
export const release = (at: number): Beat => ({ key: 'X', kind: 'release', at });

type Finish = (side: -1 | 1, grade: Exclude<Grade, 'miss'>) => boolean | 'pending';

export class Rhythm {
  private now = 0;
  private offset = 0;
  private shownAt = 0;
  private pressed = new Set<TrickButton>();
  private partial: PartialBeat | undefined;
  private hits: readonly Hit[] = [];
  private chain = 0;
  private id = 0;
  private progress = 0;
  private index = 0;
  private started = false;
  private required = false;
  private chosen: -1 | 1 = 1;
  private grade: Grade | undefined;
  private phrase: Pattern | undefined;
  private result: Verdict | undefined;
  private finish: Finish | undefined;
  private waiting: Pattern | undefined;
  private expired: { phrase: Pattern; until: number } | undefined;

  get level() {
    return 1 + Math.floor(this.progress / 2);
  }
  get active() {
    return !!this.phrase;
  }
  get busy() {
    return !!this.waiting || (this.active && this.started);
  }
  get pending() {
    return !!this.waiting;
  }
  get view(): RhythmView {
    const current = this.phrase?.notes[this.index];
    return {
      clock: this.now,
      index: this.index,
      held:
        current?.kind === 'release' &&
        this.pressed.has(current.button === 'left' ? 'left' : 'right'),
      ...(this.partial && { partial: this.partial }),
      ...(this.hits.length && { hits: this.hits }),
      side: this.chosen,
      streak: this.chain,
      ...(this.phrase && { phrase: this.phrase, shownAt: this.shownAt }),
      ...(this.grade && { grade: this.grade }),
      ...(this.result && { last: this.result }),
      ...(this.waiting && { moving: this.waiting.trick }),
    };
  }
  reset() {
    this.cancel();
    this.result = undefined;
    this.pressed.clear();
    this.now = this.chain = this.progress = this.id = 0;
  }
  cancel() {
    this.expired = undefined;
    this.partial = undefined;
    this.hits = [];
    this.waiting = this.finish = this.phrase = this.grade = undefined;
    this.started = false;
    this.offset = this.index = 0;
  }
  plan(
    trick: Trick,
    notes: readonly Beat[],
    step: number,
    finish: Finish,
    window = [0.3, 0.245, 0.2][this.level - 1]!,
    required = false,
  ) {
    this.cancel();
    this.required = required;
    this.chosen = 1;
    this.shownAt = this.now;
    this.phrase = { trick, notes, step, level: this.level, window, announcedAt: this.now };
    this.finish = finish;
  }
  alignEnd(at: number) {
    const p = this.phrase;
    if (!p || this.started || !p.notes.length) return;
    const shift = at - p.notes.at(-1)!.at;
    this.phrase = { ...p, notes: p.notes.map((note) => ({ ...note, at: note.at + shift })) };
  }
  private judge(reason?: Verdict['reason']) {
    const phrase = this.phrase!;
    const grade = this.grade === 'good' ? 'good' : 'perfect';
    const hit = !reason && this.finish?.(this.chosen, grade);
    if (hit === 'pending') {
      this.waiting = phrase;
      this.phrase = undefined;
      return;
    }
    this.settle(phrase, !!hit, reason);
  }
  commit(success: boolean) {
    if (this.waiting) this.settle(this.waiting, success);
  }
  private settle(phrase: Pattern, hit: boolean, reason?: Verdict['reason']) {
    const grade = this.grade === 'good' ? 'good' : 'perfect';
    this.chain = hit ? this.chain + 1 : 0;
    this.progress = Math.min(4, Math.max(0, this.progress + (hit ? 1 : -2)));
    const value = (grade === 'perfect' ? 100 : 60) * phrase.level;
    this.result = {
      id: ++this.id,
      at: this.now,
      grade: hit ? grade : 'miss',
      streak: this.chain,
      trick: phrase.trick,
      points:
        hit && phrase.trick !== 'twistingDive'
          ? Math.round(value * (1 + Math.min(this.chain - 1, 4) * 0.25))
          : 0,
      ...(reason && { reason }),
      ...(hit && grade === 'good' && { reason: this.offset < 0 ? 'early' : 'late' }),
    };
    this.cancel();
  }
  technique(down: boolean, button: TrickButton = 'right') {
    if (this.pressed.has(button) === down) return true;
    if (down) this.pressed.add(button);
    else this.pressed.delete(button);
    const p = this.phrase;
    if (!p) {
      if (!down || !this.expired || this.now > this.expired.until) return false;
      this.settle(this.expired.phrase, false, 'late');
      return true;
    }
    const n = p.notes[this.index]!;
    const target = buttonOf(n);
    const first = this.partial;
    if (!down) {
      if (target === 'both' && first?.button === button) this.judge('dropped');
      if (n.kind !== 'release' || button !== target) return true;
    }
    const delta = (first?.at ?? this.now) - n.at;
    if (delta < -p.window - epsilon) {
      this.judge(down ? 'early' : 'dropped');
      return true;
    }
    if (delta > p.window + epsilon || (first && this.now > first.until + epsilon)) {
      this.judge('late');
      return true;
    }
    if ((target !== 'both' && button !== target) || (n.kind === 'release') === down) {
      this.judge('wrong');
      return true;
    }
    this.started = true;
    if (!first && (n.kind === 'double' || target === 'both')) {
      this.partial = { button, at: this.now, until: this.now + (target === 'both' ? 0.14 : 0.3) };
      return true;
    }
    if (n.key === 'A' || n.key === 'D') this.chosen = n.key === 'A' ? -1 : 1;
    this.partial = undefined;
    this.index++;
    this.shownAt = this.now;
    const timing = beatZone(p, delta) === 'perfect' ? 'perfect' : 'good';
    this.hits = [...this.hits, timing];
    if (Math.abs(delta) > Math.abs(this.offset)) this.offset = delta;
    this.grade = this.grade === 'good' ? 'good' : timing;
    if (this.index === p.notes.length) this.judge();
    return true;
  }
  advance(time: number) {
    this.now = time;
    const p = this.phrase;
    if (!p) return;
    const end = this.partial?.until ?? p.notes[this.index]!.at + p.window;
    if (time <= end + epsilon) return;
    if (!this.started && !this.required) {
      this.cancel();
      this.expired = { phrase: p, until: end + 0.18 };
    } else this.judge('late');
  }
}
