import type { AircraftActionStatus } from '../aircraft-action';
import type { Opportunity, ParkActivity, RunResult, RunView } from './catalog';
import { judgeFor, type Judge } from './activities';
import { Score } from './score';

function playing(id: ParkActivity, state: AircraftActionStatus) {
  const { phase, travelM = 0 } = state;
  switch (id) {
    case 'skydive':
    case 'wingsuit':
      return phase === 'flight' || phase === 'opening' || phase === 'canopy';
    case 'swing':
      return phase === 'swing';
    case 'bungee':
      return (
        phase === 'fall' || phase === 'compression' || phase === 'rebound' || phase === 'settling'
      );
    case 'pool':
      return travelM > 0 || !!state.pool?.swimming;
    case 'dive':
      return phase === 'flight' || phase === 'water';
    case 'promenade':
      return travelM > 0 || !!state.overlook;
    case 'quarters':
      return (
        !state.transitioning &&
        phase !== 'lift' &&
        (travelM > 0 || !!state.atWindow || phase === 'gallery')
      );
    case 'elevator':
      return phase === 'ascending' || phase === 'descending' || phase === 'closing';
  }
}

function terminal(id: ParkActivity, { phase, result }: AircraftActionStatus) {
  switch (id) {
    case 'wingsuit':
    case 'skydive':
      return !!result;
    case 'swing':
      return phase === 'complete';
    case 'bungee':
      return phase === 'net' || phase === 'complete';
    case 'dive':
      return phase === 'finish';
    case 'elevator':
      return phase === 'docked';
    case 'pool':
    case 'promenade':
    case 'quarters':
      return false;
  }
}

export class ParkRun {
  private readonly score: Score;
  private readonly judge: Judge;
  private started = false;
  private trickAward: RunView['trickAward'];
  private hint: Opportunity | undefined;
  private result: RunResult | undefined;
  private remaining: number | undefined;

  constructor(readonly activity: ParkActivity) {
    this.score = new Score(activity);
    this.judge = judgeFor(activity);
  }

  get view(): RunView {
    return {
      ...this.score.stats(),
      started: this.started,
      finished: !!this.result,
      hint: this.hint,
      event: this.score.event,
      chain: this.score.chain,
      ...(this.trickAward && { trickAward: this.trickAward }),
    };
  }

  replay(state: AircraftActionStatus) {
    return (
      !!this.result &&
      (playing(this.activity, state) || (this.activity === 'dive' && state.phase === 'ready'))
    );
  }

  observe(state: AircraftActionStatus, elapsed: number) {
    if (this.result || !state.following || state.resting) return;
    const { prompt, result, travelM } = state;
    const done = terminal(this.activity, state);
    if (!this.started && !playing(this.activity, state) && !done) {
      this.hint = this.activity === 'dive' && state.phase === 'ready' ? 'form' : undefined;
      return;
    }
    const dt = Math.max(0, elapsed);
    this.started = true;
    const s = this.score;
    s.seconds += dt;
    const speed = result?.maxSpeedMps ?? prompt?.maxSpeedMps ?? prompt?.speedMps ?? 0;
    if (Number.isFinite(speed)) s.topSpeedMps = Math.max(s.topSpeedMps, speed);
    const distance =
      this.activity === 'dive' ? undefined : (travelM ?? result?.distanceM ?? prompt?.distanceM);
    if (distance !== undefined && Number.isFinite(distance)) {
      this.remaining ??= distance;
      s.distanceM = Math.max(
        s.distanceM,
        this.activity === 'elevator' ? this.remaining - distance : distance,
      );
    }
    const last = state.rhythm?.last;
    const before = last && last.id > (this.trickAward?.id ?? 0) ? s.stats().moves : undefined;
    this.hint = this.judge(s, state, dt);
    if (last && before) this.trickAward = s.timing(last, before);
    if (done) return this.finish('complete');
    return undefined;
  }

  finish(end: RunResult['end'] = 'early'): RunResult | undefined {
    if (!this.started) return;
    this.hint = undefined;
    return (this.result ??= { ...this.score.stats(), end });
  }
}
