import { SportRhythm, shuffleBag } from './phrasing';
import { MathUtils } from 'three/webgpu';
import { beat, doubleBeat, hold, release, type TrickButton } from '@/plugins/sdk/rhythm';
import { gravity, stance, wall } from './bungee-bed';
import type { Fall } from './bungee-motion';

const { smoothstep } = MathUtils;
const turns = ['front', 'back', 'twist', 'cork', 'pike', 'star', 'stride'] as const;
type Figure = (typeof turns)[number] | 'doubleBack' | 'fullIn';
const duration: Record<Figure, number> = {
  front: 0.91,
  back: 0.96,
  twist: 0.73,
  cork: 1.12,
  pike: 0.77,
  star: 0.72,
  stride: 1.23,
  doubleBack: 1.37,
  fullIn: 1.4,
};
const tau = 2 * Math.PI;
const opening = 0.54;

export function doubleFlip(figure: Figure | undefined) {
  return figure === 'doubleBack' || figure === 'fullIn';
}

function rotation(u: number) {
  const ramp = 0.21;
  const edge = Math.min(u, 1 - u);
  const t = edge / ramp;
  const distance = edge < ramp ? ramp * t ** 3 * (1 - 0.5 * t) : edge - 0.5 * ramp;
  const fraction = distance / (1 - ramp);
  return u < 0.5 ? fraction : 1 - fraction;
}

export function aerialState() {
  return {
    figure: undefined as Figure | undefined,
    windup: 0,
    flip: { angle: 0, tuck: 0, count: 0 },
    twist: { angle: 0, tuck: 0, count: 0 },
    pike: 0,
    star: 0,
    poses: 0,
    airwalk: 0,
    stepAngle: 0,
    steps: 0,
  };
}

export function aerobatics(state: Fall, random: () => number) {
  const rhythm = new SportRhythm(random);
  const advanced = ['cork', 'twist', 'doubleBack', 'fullIn'] as const;
  const pick = shuffleBag(advanced.length, random);
  let request: Figure | undefined;
  let last: Figure | undefined;
  let buffered = 0,
    elapsed = 0,
    length = 0;
  let pitch = 0,
    yaw = 0;
  function clear(completed = false) {
    if (rhythm.pending) rhythm.commit(completed);
    else rhythm.cancel();
    announced = false;
    request = undefined;
    state.figure = undefined;
    state.flip.angle = state.twist.angle = state.flip.tuck = state.twist.tuck = 0;
    state.star = state.pike = state.airwalk = state.windup = 0;
    elapsed = buffered = 0;
  }
  let announced = false;
  function plan(after: number, speed: number, levelY: number) {
    const ascent = speed / gravity;
    if (levelY + 0.5 * speed * ascent < stance) return;
    const apex = state.time + after + ascent;
    const level = rhythm.level;
    const end = apex - (level === 1 ? 0.23 : level === 2 ? 0.26 : 0.37);
    if (announced) {
      rhythm.alignEnd(end);
      return;
    }
    announced = true;
    const streak = rhythm.view.streak;
    const encore = streak >= 6 ? advanced[pick()] : undefined;
    const second = encore ? encore === 'cork' || encore === 'fullIn' : streak % 2 !== 0;
    const step = level === 1 ? 0.55 : level === 2 ? 0.46 : second ? 0.4 : 0.455;
    const kicks = state.wallKicks;
    const prepare = (figure: Figure) => (side: -1 | 1) => {
      if (state.wallKicks === kicks || state.figure || state.stopping) return false;
      request = figure;
      yaw = -side;
      return 'pending' as const;
    };
    if (level === 1) {
      rhythm.plan(
        second ? 'backFlip' : 'frontFlip',
        [beat(second ? 'S' : 'W', end - step), beat('X', end)],
        step,
        prepare(second ? 'back' : 'front'),
      );
    } else if (level === 2 || encore === 'cork' || encore === 'twist') {
      const side = beat(random() < 0.5 ? 'A' : 'D', end - (second ? 1 : 2) * step);
      rhythm.plan(
        second ? 'cork' : 'fullTwist',
        second
          ? [beat('X', end - 2 * step), side, beat('S', end)]
          : [side, hold(end - step), release(end)],
        step,
        prepare(second ? 'cork' : 'twist'),
      );
    } else {
      const notes = [second ? beat('S', end - 3 * step) : doubleBeat('S', end - 2 * step)];
      if (second) notes.push(beat(random() < 0.5 ? 'A' : 'D', end - 2 * step));
      notes.push(hold(end - step), release(end));
      const figure = second ? 'fullIn' : 'doubleBack';
      rhythm.plan(figure, notes, step, prepare(figure));
    }
  }
  function launch() {
    plan(0, state.velocity.y, state.position.y);
    announced = false;
  }
  function technique(pressed: boolean, button: TrickButton = 'right') {
    if (!rhythm.technique(pressed, button) && pressed && button === 'right' && !rhythm.pending)
      ask();
  }
  function stop() {
    if (!state.figure) clear();
  }
  function ask() {
    if (
      state.standing ||
      state.stopping ||
      state.wallFoot ||
      state.figure ||
      state.load ||
      rhythm.busy
    )
      return;
    buffered = 0.18;
  }
  function advance(dt: number, seconds: number) {
    if (!state.figure || elapsed > 0.3) {
      const preparing = !state.figure && rhythm.busy;
      const windup = preparing ? (rhythm.pending || rhythm.view.held ? 1 : 0.3) : 0;
      state.windup = MathUtils.damp(state.windup, windup, 14, dt);
    }
    buffered = Math.max(0, buffered - dt);
    if (state.stopping) buffered = 0;
    if (!state.figure) {
      if (
        (!buffered && !request) ||
        state.airborne < 0.16 ||
        state.backDrop > 0.03 ||
        state.wallRun > 0.02 ||
        state.wallKick > 0.05
      )
        return;
      const toward = state.velocity.z;
      const gap = wall - state.position.z;
      const reach = toward > 0 ? (gap - 1.34) / toward : Infinity;
      const window = Math.min(seconds - opening, reach);
      let choice = request;
      if (choice) {
        if (toward >= 0 || window < (doubleFlip(choice) ? 1.25 : duration[choice])) {
          clear();
          return;
        }
        request = undefined;
      } else {
        const available = turns.filter((x) => duration[x] <= window && x !== last);
        if (!available.length) return;
        choice = available[Math.floor(random() * available.length)]!;
        yaw = random() < 0.5 ? -1 : 1;
      }
      length = Math.min(duration[choice], window);
      pitch = choice === 'front' ? -1 : 1;
      buffered = 0;
      state.figure = last = choice;
      state.stepAngle = 0;
    }
    const figure = state.figure;
    const before = elapsed;
    elapsed += dt;
    const u = Math.min(1, elapsed / length);
    const gather = smoothstep(u, 0, 0.31) * (1 - smoothstep(u, 0.61, 1));
    const double = doubleFlip(figure);
    const arc = tau * (double ? 2 * rotation(u) : u * u * (3 - 2 * u));
    const flip = double || figure === 'front' || figure === 'back' || figure === 'cork';
    const spin = figure === 'twist' || figure === 'cork' || figure === 'fullIn';
    if (flip) {
      state.flip.tuck = double
        ? smoothstep(u, 0, 0.21) * (1 - smoothstep(u, 0.69, 0.91))
        : smoothstep(u, 0, 0.28) * (1 - smoothstep(u, 0.53, 0.84));
      state.flip.angle = pitch * arc;
    }
    if (figure === 'fullIn') {
      state.twist.tuck = smoothstep(u, 0, 0.21) * (1 - smoothstep(u, 0.36, 0.57));
      state.twist.angle = yaw * tau * rotation(Math.min(1, 2 * u));
    } else if (spin) {
      state.twist.tuck = flip ? state.flip.tuck : gather;
      state.twist.angle = yaw * arc;
    }
    if (figure === 'star') state.star = gather;
    if (figure === 'pike') state.pike = gather;
    if (figure === 'stride') {
      state.airwalk = smoothstep(Math.min(u, 1 - u), 0, 0.168);
      state.stepAngle = (elapsed * Math.PI) / 0.333;
      if (Math.floor(before / 0.333) < Math.floor(elapsed / 0.333)) state.steps++;
    }
    if (u >= 1) {
      if (flip) state.flip.count += double ? 2 : 1;
      if (spin) state.twist.count++;
      if (figure === 'pike' || figure === 'star') state.poses++;
      clear(true);
    }
  }
  return {
    advance,
    rhythm,
    plan,
    launch,
    technique,
    stop,
    ask,
    clear,
    reset() {
      clear();
      rhythm.reset();
      last = undefined;
    },
  };
}
