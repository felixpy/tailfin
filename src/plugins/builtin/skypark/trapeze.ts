import { SportRhythm, shuffleBag } from './phrasing';
import { MathUtils } from 'three/webgpu';
import {
  beat,
  doubleBeat,
  hold,
  release,
  together,
  type Beat,
  type Trick,
} from '@/plugins/sdk/rhythm';

const { smootherstep: ramp } = MathUtils;
const pi = Math.PI;
type Event = 'pass' | 'crest';
type Stage = 'fall' | 'bottom' | 'pull' | 'balance' | 'flyaway' | 'turn' | 'catch';
type Plan = { stage: Stage; at: number };

export function trapeze(predict: (event: Event) => number, drive: () => void) {
  const rhythm = new SportRhythm();
  const variation = shuffleBag(3, Math.random);
  const slide = (elapsed: number, duration: number) => MathUtils.clamp(elapsed / duration, 0, 1);
  const pose = {
    mount: 0,
    rise: 0,
    pike: 0,
    tuck: 0,
    swivel: 0,
    lean: 0,
    flip: 0,
    fold: 0,
    reaching: 0,
  };
  let queue: Plan[] = [],
    lastPass = -1,
    previous = 0,
    verdict = 0;
  let start = -10,
    turnStart = -10,
    from = 0,
    spin = 0,
    length = 1;
  let goingUp = -10,
    rising = -10,
    back = -10,
    stood = false,
    sitting = false,
    atRisk = false;
  let takeoff = -10,
    catchAt = -10,
    caught = -10;
  let mark: Trick = 'kneeRaise',
    lost = false,
    releasing = -10,
    pendingUntil = 0,
    now = 0;
  function reset() {
    rhythm.reset();
    queue = [];
    lastPass = -1;
    previous = verdict = from = spin = now = 0;
    goingUp = rising = back = start = turnStart = releasing = -10;
    sitting = stood = atRisk = lost = false;
    takeoff = catchAt = caught = -10;
    mark = 'kneeRaise';
    Object.assign(pose, {
      mount: 0,
      rise: 0,
      pike: 0,
      tuck: 0,
      swivel: 0,
      lean: 0,
      flip: 0,
      fold: 0,
      reaching: 0,
    });
  }
  function cue({ stage, at }: Plan) {
    const level = rhythm.level;
    const step = level === 1 ? 0.62 : level === 2 ? 0.52 : 0.44;
    const pattern = (trick: Trick, notes: Beat[], done: () => void, window?: number) => {
      rhythm.plan(
        trick,
        notes,
        step,
        () => {
          done();
          const duration =
            trick === 'perch'
              ? 2.12
              : trick === 'standBar'
                ? 1.66
                : trick === 'catchBar'
                  ? 2.91
                  : stage === 'turn'
                    ? length
                    : 0.54;
          pendingUntil = now + duration;
          return 'pending';
        },
        window,
        trick === 'catchBar',
      );
    };
    const power = (trick: Trick) => {
      start = now;
      mark = trick;
      if (trick === 'drive') drive();
    };
    const load = () => {
      if (level === 3 && rhythm.view.streak >= 6) {
        const next = variation();
        if (next === 0) return [doubleBeat('W', at - 2 * step), beat('X', at)];
        if (next === 1) return [beat('W', at - 2 * step), beat('S', at - step), beat('X', at)];
      }
      return [beat('W', at - 2 * step), hold(at - step), release(at)];
    };
    switch (stage) {
      case 'fall': {
        const move = level === 1 ? 'kneeRaise' : level === 2 ? 'lSit' : 'pikeLift';
        const line = level === 1 ? [beat('W', at - step), beat('X', at)] : load();
        pattern(move, line, () => power(move));
        break;
      }
      case 'bottom':
        pattern('drive', level === 1 ? [beat('W', at - step), beat('X', at)] : load(), () =>
          power('drive'),
        );
        break;
      case 'pull':
        pattern('perch', load(), () => {
          sitting = true;
          goingUp = now;
          rising = back = -10;
        });
        break;
      case 'balance':
        if (sitting) {
          pattern(
            'standBar',
            [beat(lastPass % 2 ? 'A' : 'D', at - 2 * step), hold(at - step), release(at)],
            () => {
              stood = true;
              rising = now;
              atRisk = false;
            },
            0.21,
          );
        }
        break;
      case 'flyaway':
        pattern(
          'flyaway',
          [beat('S', at - 1.12), together(at)],
          () => {
            caught = Math.max(now, catchAt);
            atRisk = false;
          },
          0.26,
        );
        break;
      case 'turn': {
        const full = (Math.round(pose.swivel / pi) + lastPass) % 2 !== 0;
        pattern(
          full ? 'switchTurn' : 'swingTurn',
          [full ? doubleBeat('X', at) : beat('X', at)],
          () => {
            turnStart = now;
            from = pose.swivel;
            const sign = Math.abs(pose.lean) > 0.15 ? Math.sign(pose.lean) : lastPass % 2 ? -1 : 1;
            spin = sign * (full ? 2 : 1) * pi;
            length = full ? 2.1 : 1.32;
          },
          0.37,
        );
        break;
      }
      case 'catch':
        if (stood) {
          atRisk = true;
          pattern(
            'catchBar',
            [beat('S', at - step), together(at)],
            () => {
              back = now;
              stood = sitting = atRisk = false;
            },
            0.295,
          );
        } else if (sitting) {
          back = now;
          sitting = false;
        }
        break;
    }
  }
  function advance(time: number, pass: number, right: number) {
    now = time;
    const dt = Math.max(0, now - previous);
    previous = now;
    if (lastPass !== pass) {
      const elapsed = lastPass < 0 ? 0 : now;
      const bottom = now + predict('pass');
      const crest = now + predict('crest');
      const gap = bottom - elapsed;
      if (sitting) queue.push({ stage: 'catch', at: elapsed + 3.9 });
      else if (gap > 6) {
        if (pass % 2) queue.push({ stage: 'flyaway', at: elapsed + 4.84 });
        else queue.push({ stage: 'fall', at: elapsed + gap * 0.4 });
      }
      queue.push({ stage: 'bottom', at: bottom });
      if (crest - bottom > 10.05) {
        queue.push({ stage: 'pull', at: crest - 7.68 }, { stage: 'balance', at: crest - 3.04 });
      }
      queue.push({ stage: 'turn', at: crest });
      lastPass = pass;
    }
    if (rhythm.pending && now >= pendingUntil) rhythm.commit(true);
    if (!rhythm.active && !rhythm.pending && queue[0] && queue[0].at - time < 3.42)
      cue(queue.shift()!);
    rhythm.advance(now);
    const current = rhythm.view;
    if (current.phrase?.trick === 'flyaway' && current.index === 1 && !atRisk) {
      takeoff = now;
      catchAt = current.phrase.notes[1]!.at;
      caught = -10;
      atRisk = true;
    }
    const balancing = current.phrase?.trick === 'standBar' && current.index > 0;
    if (balancing && current.held && current.index === 2) atRisk = true;
    const last = rhythm.view.last;
    if (last && verdict !== last.id) {
      if (
        last.grade === 'miss' &&
        atRisk &&
        (last.trick === 'standBar' || last.trick === 'catchBar' || last.trick === 'flyaway')
      )
        releasing = last.trick === 'flyaway' ? catchAt : now;
      verdict = last.id;
    }
    const since = now - start;
    const lift = ramp(since, 0, 0.54) * (1 - ramp(since, 1.42, 2.28));
    pose.pike = lift * (mark === 'pikeLift' ? 1.25 : mark === 'lSit' ? 1 : 0);
    pose.tuck = lift * Number(mark === 'kneeRaise' || mark === 'drive');
    if (takeoff >= 0) {
      const t = slide(now - takeoff, catchAt - takeoff);
      const fold = ramp(t, 0.02, 0.285) * (1 - ramp(t, 0.64, 0.94));
      pose.flip = 0.24 * t + 0.76 * ramp(t, 0.035, 0.995);
      pose.fold = fold;
      pose.tuck = Math.max(pose.tuck, fold);
      pose.reaching = ramp(t, 0.002, 0.134) * (caught < 0 ? 1 : 1 - ramp(now - caught, 0, 0.24));
      if (caught >= 0 && now >= caught + 0.24) {
        takeoff = -10;
        pose.flip = 0;
      }
    }
    const shift = balancing ? current.side * 0.66 : right;
    pose.lean += (shift - pose.lean) * -Math.expm1(-6 * dt);
    const dropping = back >= 0 ? now - back : -1;
    pose.mount =
      goingUp < 0
        ? 0
        : dropping >= 0
          ? 1 - slide(dropping - 0.99, 1.92)
          : slide(now - goingUp, 2.12);
    pose.rise =
      rising < 0 ? 0 : dropping >= 0 ? 1 - slide(dropping, 1.02) : slide(now - rising, 1.66);
    pose.swivel = from + spin * ramp(now - turnStart, 0, length);
    if (releasing >= 0 && now - releasing > 0.39) lost = true;
  }
  function separation() {
    if (takeoff < 0) return releasing < 0 ? 0 : Math.max(0, now - releasing);
    if (caught < 0 || now <= caught) return Math.max(0, now - catchAt);
    return (caught - catchAt) * (1 - ramp(now - caught, 0, 0.24));
  }
  return {
    pose,
    advance,
    reset,
    rhythm,
    get view() {
      const view = rhythm.view;
      return atRisk && (view.phrase || releasing >= 0) ? { ...view, fallRisk: true } : view;
    },
    get lost() {
      return lost;
    },
    get secondsLoose() {
      return separation();
    },
    get falling() {
      return ramp(separation(), 0, 0.39);
    },
  };
}
