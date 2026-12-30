import type { Effort } from '@/plugins/sdk/effort';
import { plunge, type SwingMotion } from './swing-motion';
import type { Fall } from './bungee-motion';
import type { JumpPose } from './spec';

function variations(random: () => number, memory = 3) {
  const recent: Effort[] = [];
  return (...takes: [Effort, Effort, ...Effort[]]): Effort => {
    const fresh = takes.filter((take) => !recent.includes(take));
    const cue = fresh.length
      ? fresh[Math.floor(random() * fresh.length)]!
      : recent.find((take) => takes.includes(take))!;
    const prior = recent.indexOf(cue);
    if (prior >= 0) recent.splice(prior, 1);
    recent.push(cue);
    if (recent.length > memory) recent.shift();
    return cue;
  };
}

export function swingReactions(random = Math.random) {
  const say = variations(random, 8);
  let lock = 0,
    speed = 0,
    load = 0,
    time = 0,
    peak = 1,
    climb = false;
  return (ride: SwingMotion): Effort | undefined => {
    const s = ride.state;
    const wasClimbing = climb,
      previousLoad = load,
      previousSpeed = speed,
      previousLock = lock,
      elapsed = s.time - time;
    time = s.time;
    lock = s.lock;
    load = ride.load;
    speed = ride.speed;
    climb = s.angle * s.omega > 0;
    if (!climb || !wasClimbing) peak = load;
    if (ride.parked() || elapsed <= 0 || elapsed > 0.35) return;
    if (s.phase === 'locking') {
      if (previousLock < 0.95 && lock >= 0.95) return say('push', 'brace');
      return;
    }
    const stroke = s.strokeHeight / plunge;
    if (stroke < 0.12) return;
    const pace = Math.sqrt(stroke);
    if (!climb) {
      if (previousSpeed < 7 * pace && speed >= 7 * pace)
        return say('victory', 'doubleWhoop', 'laugh');
      if (previousSpeed < 48 * pace && speed >= 48 * pace)
        return s.pass < 2 || s.trim > 0.32
          ? say('thrill', 'yip', 'holler', 'whoop')
          : say('whoop', 'yip', 'shortLaugh');
      const brace = 1 + 1.65 * stroke,
        press = 1 + 2.38 * stroke;
      if (previousLoad < brace && load >= brace) return say('brace', 'push', 'doubleBreath');
      if (previousLoad < press && load >= press) return say('punch', 'chuff', 'shout');
      return;
    }
    if (!wasClimbing) return say('shout', 'punch', 'chuff');
    const unload = 1 + (peak - 1) * 0.82;
    if (previousLoad > unload && load <= unload)
      return s.trim < -0.32 || stroke < 0.45
        ? say('doubleWhoop', 'victory', 'cheer')
        : say('rise', 'soar', 'cheer');
    if (previousSpeed > 47 * pace && speed <= 47 * pace)
      return say('chuckle', 'laugh', 'shortLaugh');
    if (previousSpeed > 20 * pace && speed <= 20 * pace) return say('push', 'brace', 'chuff');
    return;
  };
}

export function bedReactions(random = Math.random) {
  const say = variations(random);
  let prior: Fall['phase'] | undefined,
    load = 0,
    kicks = 0;
  return (s: Fall): Effort | undefined => {
    const before = prior,
      previousLoad = load,
      lastKick = kicks;
    prior = s.phase;
    load = s.load;
    kicks = s.wallKicks;
    if (!before || s.stopping) return;
    if (s.phase === 'fall' && (before === 'deck' || before === 'complete'))
      return say('doubleWhoop', 'victory', 'yip');
    if (s.phase === 'compression' && previousLoad < 3 && load >= 3)
      return say('punch', 'brace', 'push', 'chuff');
    if (kicks > lastKick) {
      if (kicks < 3 || random() < 0.38) return say('victory', 'yip', 'whoop', 'doubleWhoop');
      return say('laugh', 'shout', 'shortLaugh');
    }
    if (s.phase === 'fall' && before === 'rebound' && s.height > 5 && !kicks)
      return say('laugh', 'doubleWhoop', 'shortLaugh');
    return undefined;
  };
}

export function jumpReactions(random = Math.random) {
  const say = variations(random);
  let previous: JumpPose['phase'] | undefined,
    deployed = 0,
    time = 0,
    carving = false,
    lastCall = -Infinity;
  return (s?: JumpPose): Effort | undefined => {
    const before = previous,
      opening = deployed,
      lastTime = time,
      wasCarving = carving;
    time = s?.time ?? 0;
    previous = s?.phase;
    deployed = s?.deployment ?? 0;
    if (!s || s.phase === 'deck' || s.phase === 'complete') {
      lastCall = -Infinity;
      carving = false;
      return;
    }
    const manoeuvre = Math.max(Math.abs(s.turn), -s.pitch);
    carving = manoeuvre > (wasCarving ? 0.48 : 0.78);
    if (!before) return;
    if (s.phase === 'flight' && before === 'deck') return say('push', 'shout', 'punch');
    if (time <= lastTime || time - lastTime > 0.35) return;
    if (s.phase === 'opening') {
      if (opening < 0.62 && deployed >= 0.62) return say('brace', 'punch', 'push');
      return;
    }
    if (s.phase === 'canopy' && before === 'opening') {
      lastCall = time;
      return say('chuckle', 'victory', 'shortLaugh');
    }
    if (s.phase === 'flight' && before === 'flight') {
      if (lastTime < 2.08 && time >= 2.08) return say('rise', 'holler', 'thrill', 'yip');
      if (lastTime < 5.44 && time >= 5.44) return say('chuckle', 'doubleWhoop', 'laugh');
      if (lastTime < 9.6 && time >= 9.6) {
        lastCall = time;
        return say('soar', 'cheer', 'whoop');
      }
    }
    if (time >= 10 && carving && !wasCarving && time - lastCall >= 6.5) {
      lastCall = time;
      return say('victory', 'doubleWhoop', 'holler', 'whoop');
    }
    return undefined;
  };
}
