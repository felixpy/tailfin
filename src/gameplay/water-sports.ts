import {
  beat,
  buttonOf,
  hold,
  release,
  type TrickButton,
  type Hit,
  type Beat,
  type RhythmView,
  type Verdict,
} from './challenges/rhythm';

export const strokes = ['crawl', 'breast', 'butterfly'] as const;
export const swimLegM = 3;
export const diveForms = [
  'layout',
  'pike',
  'tuck',
  'doublePike',
  'tripleTuck',
  'triplePike',
] as const;
export type DiveForm = (typeof diveForms)[number];
export type DiveStage = 'ready' | 'hold' | 'release' | 'trim' | 'water' | 'finish';
export const diveDifficulty = {
  layout: 1,
  pike: 1.2,
  tuck: 1.4,
  doublePike: 1.6,
  tripleTuck: 1.8,
  triplePike: 2,
} as const satisfies Record<DiveForm, number>;
export const diveShape = {
  layout: 'layout',
  pike: 'pike',
  tuck: 'tuck',
  doublePike: 'pike',
  tripleTuck: 'tuck',
  triplePike: 'pike',
} as const satisfies Record<DiveForm, 'layout' | 'pike' | 'tuck'>;
export type DiveTiming = 'early' | 'onMark' | 'late' | 'missedFold';

const turns: Record<DiveForm, readonly Beat[]> = {
  layout: [],
  pike: [],
  tuck: [],
  doublePike: [beat('A', 0.48)],
  tripleTuck: [beat('D', 0.48)],
  triplePike: [beat('A', 0.36), beat('D', 0.76)],
};
const holdWindow = 0.3;
const turnWindow = 0.18;
const turnPerfect = 0.1;
const epsilon = 1e-8;
export const diveTakeoff = 0.14;
export const divePreparation = 0.64;
const recoveryWindow = (gold: number) => 2.5 * gold;

export class DiveSequence {
  private form: DiveForm = 'layout';
  private index = 0;
  private readonly variations = new Map<DiveForm, number>();
  private line: readonly Beat[] = [];

  private readonly random: () => number;
  private hits: readonly Hit[] = [];
  private readonly buttons = new Set<TrickButton>();
  private shownAt = 0;
  private streak = 0;
  private id = 0;
  private offBeat: 'early' | 'late' | undefined;
  private miss: Verdict['reason'];
  private last: Verdict | undefined;
  held = false;
  timing: DiveTiming | undefined;
  twistAt: number | undefined;

  constructor(random = Math.random) {
    this.random = random;
  }

  reset(form: DiveForm) {
    this.form = form;
    const variation = this.variations.get(form) ?? 0;
    const mirror = variation % 2 === 1;
    const offset = [0, 0.04, -0.04][Math.floor(variation / 2)]!;
    this.line = turns[form].map((n) => ({
      ...beat(mirror ? (n.key === 'A' ? 'D' : 'A') : n.key, n.at + offset),
      window: turnWindow,
    }));
    this.offBeat = undefined;
    this.held = false;
    this.shownAt = this.index = 0;
    this.hits = [];
    this.buttons.clear();
    this.last = this.miss = this.timing = this.twistAt = undefined;
  }
  get twisting() {
    return this.line.length > 0;
  }
  get side() {
    return this.line[0]?.key === 'A' ? -1 : 1;
  }
  get overtwist() {
    return this.twistAt !== undefined && !!this.nextTurn;
  }
  get brakeDeadline() {
    const brake = this.line[1];
    return brake ? brake.at + turnWindow : 0;
  }
  private get nextTurn() {
    return this.line[this.index - 1];
  }

  prepare(lead: number) {
    this.shownAt = -lead;
  }
  private get firstButton(): TrickButton {
    return this.line[0]?.key === 'D' ? 'left' : 'right';
  }
  private get openButton(): TrickButton {
    return this.line.at(-1)?.key === 'D' ? 'left' : 'right';
  }
  input(pressed: boolean, button: TrickButton, time: number, delta: number, window: number) {
    if (this.timing || this.buttons.has(button) === pressed) return;
    if (pressed) this.buttons.add(button);
    else this.buttons.delete(button);
    if (this.miss) {
      if (this.held && pressed === this.twisting && button === this.openButton)
        this.open(delta, window);
      return;
    }
    if (!this.held) {
      if (!pressed) return;
      if (button !== this.firstButton) this.miss = 'wrong';
      else this.press(time);
    } else if (!this.twisting) {
      if (button !== 'right') this.miss = 'wrong';
      else if (!pressed) this.open(delta, window);
    } else if (pressed) {
      if (this.nextTurn) this.turn(button, time);
      else if (button !== this.openButton) this.miss = 'wrong';
      else this.open(delta, window);
    }
  }
  press(time: number) {
    if (Math.abs(time) > holdWindow + epsilon) this.miss = time < 0 ? 'early' : 'late';
    else if (Math.abs(time) > diveTakeoff + epsilon) this.offBeat = time < 0 ? 'early' : 'late';
    this.hits = [this.offBeat ? 'good' : 'perfect'];
    this.held = true;
    this.index = 1;
    this.shownAt = time;
  }
  open(delta: number, window: number) {
    this.held = false;
    const onMark = Math.abs(delta) <= window + epsilon;
    this.timing = onMark ? 'onMark' : delta > 0 ? 'early' : 'late';
    if (this.nextTurn) this.miss ??= 'dropped';
    else if (Math.abs(delta) > recoveryWindow(window) + epsilon)
      this.miss ??= delta > 0 ? 'early' : 'late';
    if (!onMark) this.offBeat = delta > 0 ? 'early' : 'late';
  }
  advance(time: number, deadline: number) {
    if (this.form === 'layout' || this.timing) return;
    const note = this.nextTurn;
    if (note && time > note.at + turnWindow + epsilon) this.miss ??= 'late';
    if ((!this.held && time > holdWindow + epsilon) || time >= deadline) {
      this.timing = this.held ? 'late' : 'missedFold';
      this.held = false;
      this.miss ??= 'late';
    }
  }
  balance(input: number) {
    return this.twisting && !this.timing ? 0 : input;
  }
  private turn(button: TrickButton, time: number) {
    const note = this.nextTurn!;
    if (buttonOf(note) !== button) this.miss = 'wrong';
    else if (time < note.at - turnWindow - epsilon) this.miss = 'early';
    else if (time > note.at + turnWindow + epsilon) this.miss = 'late';
    else {
      const good = Math.abs(time - note.at) > turnPerfect + epsilon;
      this.hits = [...this.hits, good ? 'good' : 'perfect'];
      if (good) this.offBeat = time < note.at ? 'early' : 'late';
      this.twistAt ??= time;
      this.index++;
      this.shownAt = time;
    }
  }
  settle(time: number, execution: number) {
    if (this.twisting) {
      const current = this.variations.get(this.form) ?? 0;
      const next =
        current === 0 && !this.variations.has(this.form)
          ? 1
          : (current + 1 + Math.floor(this.random() * 5)) % 6;
      this.variations.set(this.form, next);
    }
    const score = this.miss || execution < 45 ? 0 : Math.min(execution, this.offBeat ? 89 : 100);
    this.streak = score ? this.streak + 1 : 0;
    this.last = {
      id: ++this.id,
      at: time,
      trick: 'twistingDive',
      grade: score >= 90 ? 'perfect' : score ? 'good' : 'miss',
      streak: this.streak,
      points: 0,
      ...((this.miss || this.offBeat) && { reason: (this.miss ?? this.offBeat)! }),
    };
    return score;
  }
  view(clock: number, releaseIn: number, window: number): RhythmView {
    const active = this.form !== 'layout' && !this.timing && !this.miss && !this.last;
    return {
      clock,
      index: active ? this.index : 0,
      held: this.held && !this.twisting,
      side: this.side,
      streak: this.streak,
      ...(active && {
        shownAt: this.shownAt,
        hits: this.hits,
        phrase: {
          trick: 'twistingDive',
          notes: this.twisting
            ? [
                { ...beat('X', 0, this.firstButton), window: holdWindow },
                ...this.line,
                {
                  ...beat('X', clock + releaseIn, this.openButton),
                  window: recoveryWindow(window),
                },
              ]
            : [
                { ...hold(0), window: holdWindow },
                { ...release(clock + releaseIn), window: recoveryWindow(window) },
              ],
          step: 0.4,
          level: this.form === 'triplePike' ? 3 : this.twisting ? 2 : 1,
          perfect: !this.held ? diveTakeoff : this.nextTurn ? turnPerfect : window,
          window: !this.held ? holdWindow : this.nextTurn ? turnWindow : recoveryWindow(window),
        },
      }),
      ...(!this.last && this.timing && !this.miss && { moving: 'twistingDive' as const }),
      ...(!this.last &&
        (this.miss || this.index > 0) && {
          grade: this.miss ? 'miss' : this.offBeat ? 'good' : 'perfect',
        }),
      ...(this.last && { last: this.last }),
    };
  }
}

export type Stroke = (typeof strokes)[number];

export interface PoolControls {
  readonly swimming: boolean;
  readonly rim: boolean;
  readonly lounger?: boolean;
}
