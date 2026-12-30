import { mastery, type Breakdown, type Move, type ParkActivity, type SkillEvent } from './catalog';
import type { Trick, Verdict } from './rhythm';

const chainSeconds = 8;

const trickMoves: Partial<Record<Trick, readonly Move[]>> = {
  frontFlip: ['flip'],
  backFlip: ['flip'],
  doubleBack: ['flip'],
  fullTwist: ['twist'],
  cork: ['flip', 'twist'],
  fullIn: ['flip', 'twist'],
  barrel: ['roll'],
  reverseRoll: ['roll'],
  doubleRoll: ['roll'],
  switchRoll: ['roll'],
  catchBar: ['pump'],
};

export class Score {
  seconds = 0;
  distanceM = 0;
  topSpeedMps = 0;
  private total = 0;
  private bestChain = 0;
  private breakdown: Breakdown = {};
  private last: SkillEvent | undefined;
  constructor(readonly activity: ParkActivity) {}

  count(move: Move) {
    return this.breakdown[move]?.count ?? 0;
  }

  award(move: Move, base: number, limit = 1, link = false, quantity = 1) {
    const count = this.count(move);
    if (
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      count + quantity > limit ||
      !Number.isFinite(base) ||
      base < 0
    )
      return;
    const previous = this.last;
    const recent = link && this.chain ? previous : undefined;
    const same = recent?.move === move;
    const chain = recent && !same ? Math.min(5, recent.chain + 1) : 1;
    const points = Math.round(quantity * base * (same ? 0.25 : 1 + (chain - 1) * 0.25));
    this.bestChain = Math.max(this.bestChain, chain);
    this.total += points;
    this.last = { at: this.seconds, move, points, chain };
    this.breakdown = {
      ...this.breakdown,
      [move]: { count: count + quantity, points: (this.breakdown[move]?.points ?? 0) + points },
    };
  }

  timing(hit: Verdict, before: Breakdown) {
    const previous = this.breakdown[hit.grade];
    const points = this.activity === 'dive' ? 0 : hit.points;
    this.total += points;
    this.bestChain = Math.max(this.bestChain, Math.min(5, hit.streak));
    this.breakdown = {
      ...this.breakdown,
      [hit.grade]: { count: (previous?.count ?? 0) + 1, points: (previous?.points ?? 0) + points },
    };
    const moves = hit.grade === 'miss' ? [] : (trickMoves[hit.trick] ?? []);
    const earned = moves.reduce(
      (sum, move) => sum + (this.breakdown[move]?.points ?? 0) - (before[move]?.points ?? 0),
      points,
    );
    return { id: hit.id, points: earned };
  }

  get chain() {
    return this.last && this.seconds - this.last.at <= chainSeconds ? this.last.chain : 0;
  }

  get event() {
    return this.last;
  }

  get mastered() {
    return mastery(this.activity, this.breakdown);
  }

  stats() {
    return {
      activity: this.activity,
      seconds: this.seconds,
      distanceM: this.distanceM,
      topSpeedMps: this.topSpeedMps,
      score: this.total,
      bestChain: this.bestChain,
      moves: this.breakdown,
      mastered: this.mastered,
    };
  }
}
