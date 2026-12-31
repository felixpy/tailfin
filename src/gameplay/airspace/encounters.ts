import type {
  AirspaceContext,
  AirspaceExtensions,
  EncounterPlan,
  TrafficLevel,
  TrafficTrack,
} from '@/config/airspace';
import { isTrafficLevel } from '@/config/airspace';

const cadence = {
  low: { first: 36, interval: 165, budget: 2 },
  normal: { first: 12, interval: 84, budget: 4 },
  high: { first: 3, interval: 34, budget: 6 },
};

export type Observer = Omit<AirspaceContext, 'level' | 'elapsed' | 'seed'>;

interface EncounterSink {
  offer(event: EncounterPlan, seed: number, budget: number): boolean;
  traffic(tracks: ReadonlyMap<string, TrafficTrack>, budget: number): void;
  fault(key: string, error: unknown): void;
}

export function mixSeed(seed: number) {
  let n = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}

export function createEncounterClock(
  extensions: AirspaceExtensions,
  sink: EncounterSink,
  initial: TrafficLevel,
  initialSeed = 0,
) {
  const providers = Object.entries(extensions.trafficProviders);
  const events = Object.entries(extensions.worldEvents);
  const blocked = new Set<string>();
  const cooldown = new Map<string, number>();
  let level = initial;
  let flightSeed = initialSeed;
  let elapsed = 0;
  let nextTraffic = 0;
  let nextEvent = 0;
  let sequence = 0;
  let seed = 0;
  let lastEvent = '';
  function restart() {
    sequence = seed = elapsed = nextTraffic = 0;
    nextEvent = level === 'off' ? Infinity : cadence[level].first;
    cooldown.clear();
    blocked.clear();
    lastEvent = '';
  }
  restart();

  function fail(key: string, error: unknown) {
    blocked.add(key);
    sink.fault(key, error);
  }

  function sample(context: AirspaceContext, budget: number) {
    const tracks = new Map<string, TrafficTrack>();
    for (const [name, provider] of providers) {
      const key = 'provider/' + name;
      if (blocked.has(key)) continue;
      try {
        const entries = provider.sample(context);
        checkList(entries, 2048, 'traffic batch');
        for (const track of entries) {
          const id = key + '/' + track.id;
          if (
            typeof track.id !== 'string' ||
            !track.id ||
            tracks.has(id) ||
            ![track.lat, track.lon, track.altitudeM, track.speedMps, track.headingDeg].every(
              Number.isFinite,
            ) ||
            Math.abs(track.lat) > 90 ||
            Math.abs(track.lon) > 180 ||
            track.speedMps < 0
          )
            throw new Error('Invalid traffic track ' + id);
          tracks.set(id, track);
        }
      } catch (error) {
        for (const id of tracks.keys()) if (id.startsWith(key + '/')) tracks.delete(id);
        fail(key, error);
      }
    }
    sink.traffic(tracks, budget);
  }

  function offer(context: AirspaceContext, budget: number) {
    const start = context.seed % Math.max(1, events.length);
    const order = [...events.slice(start), ...events.slice(0, start)];
    const repeat = order.findIndex(([id]) => id === lastEvent);
    if (repeat !== -1) order.push(...order.splice(repeat, 1));
    for (const [id, event] of order) {
      const key = 'event/' + id;
      if (blocked.has(key) || (cooldown.get(key) ?? 0) > elapsed) continue;
      try {
        const plan = event.encounter(context);
        if (!plan || !sink.offer(plan, context.seed, budget)) continue;
        lastEvent = id;
        cooldown.set(key, elapsed + event.cooldownS);
        return true;
      } catch (error) {
        fail(key, error);
      }
    }
    return false;
  }

  return {
    get level() {
      return level;
    },
    get flightSeed() {
      return flightSeed;
    },
    get elapsed() {
      return elapsed;
    },
    restart,
    select(next: TrafficLevel, variation = flightSeed) {
      if (!isTrafficLevel(next)) throw new RangeError('Invalid traffic level');
      if (!Number.isInteger(variation) || variation < 0 || variation > 0xffffffff)
        throw new RangeError('Invalid traffic seed');
      if (next === level && variation === flightSeed) return false;
      level = next;
      flightSeed = variation;
      restart();
      return true;
    },
    step(dt: number, observer: () => Observer) {
      if (level === 'off' || dt <= 0) return;
      elapsed += dt;
      if (elapsed < Math.min(nextTraffic, nextEvent)) return;
      const point = observer();
      if (!seed) {
        const region = Math.round(point.lat * 100) * 36000 + Math.round(point.lon * 100);
        seed = mixSeed(region ^ flightSeed) || 1;
      }
      const context = Object.freeze({ ...point, level, elapsed, seed: mixSeed(seed + sequence) });
      const { interval, budget } = cadence[level];
      if (elapsed >= nextTraffic) {
        nextTraffic = elapsed + 3;
        sample(context, budget);
      }
      if (elapsed >= nextEvent) {
        sequence++;
        const variation = 0.78 + (mixSeed(context.seed) / 0x100000000) * 0.44;
        nextEvent = elapsed + (offer(context, budget) ? interval * variation : 8);
      }
    },
  };
}

export function checkList(entries: readonly unknown[], maxSize: number, name: string) {
  if (!Array.isArray(entries) || entries.length > maxSize) throw new RangeError('Invalid ' + name);
}
