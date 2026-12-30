import type { AirspaceExtensions, TrafficLevel } from '@/config/airspace';
import { isAircraft, isLiveryChoice } from '@/config/fleet.catalog';
import type { MotionPose } from '@/config/vehicle-motion';
import type { FlightSettings } from '@/contracts';
import { createEncounterClock, mixSeed } from '@/gameplay/airspace/encounters';
import { distance } from '@/gameplay/airspace/formations';
import { encounterStations, localTrack } from '@/gameplay/airspace/routes';
import { intercept, trackIntent } from '@/simulation/wingman';
import type { Contact, ContactSpec } from './contact';

type Pose = Readonly<MotionPose>;

interface Options {
  readonly player: () => Pose;
  readonly settings: FlightSettings;
  readonly locate: (x: number, z: number) => { lat: number; lon: number };
  readonly roster: ReadonlyMap<string, Contact>;
  readonly inFrame: (actor: Contact) => boolean;
  readonly spawn: (spec: ContactSpec) => Contact;
  readonly remove: (actor: Contact) => void;
  readonly fault: (key: string, error: unknown) => void;
}

export function createTraffic(
  extensions: AirspaceExtensions,
  initial: TrafficLevel,
  options: Options,
) {
  const { player, settings, roster, remove, spawn, locate, fault } = options;
  let virtual = 0;
  function count() {
    let active = 0;
    for (const actor of roster.values()) if (actor.source !== 'formation') active++;
    return active;
  }

  const clock = createEncounterClock(
    extensions,
    {
      fault,
      offer(event, seed, budget) {
        const available = budget - count();
        if (available <= 0) return false;
        const members = encounterStations(
          event,
          seed,
          available,
          settings.aircraft,
          player(),
          extensions,
        );
        const group: Contact[] = [];
        try {
          for (const spec of members) {
            group.push(
              spawn({
                ...spec,
                source: 'encounter',
                mode: event.kind === 'cross' ? 'cross' : 'wingman',
              }),
            );
          }
        } catch (error) {
          group.forEach(remove);
          throw error;
        }
        return members.length > 0;
      },
      traffic(tracks, budget) {
        const origin = player();
        const point = locate(origin.x, origin.z);
        virtual = tracks.size;
        for (const actor of roster.values()) {
          if (actor.source !== 'traffic') continue;
          const track = tracks.get(actor.id);
          if (!track || track.vehicle !== actor.station.vehicle) {
            actor.setTrafficCourse(null, 3);
            continue;
          }
          const goal = localTrack(track, point, origin);
          actor.setTrafficCourse(intercept(actor.pose, goal), 0);
          virtual--;
        }
        let remaining = budget - count() - 1;
        if (remaining <= 0) return;
        const candidates = [];
        for (const [id, track] of tracks) {
          if (roster.has(id) || !isAircraft(track.vehicle)) continue;
          const pose = localTrack(track, point, origin);
          const range = distance(pose, origin);
          if (range > 9000 || range < 900) continue;
          if (track.livery !== undefined && !isLiveryChoice(track.vehicle, track.livery)) continue;
          candidates.push({ id, track, pose, range, vehicle: track.vehicle });
        }
        for (const { id, track, pose, vehicle } of candidates.toSorted(
          (a, b) => a.range - b.range,
        )) {
          try {
            const actor = spawn({
              station: {
                id,
                parent: 'player',
                vehicle,
                mode: 'wingman',
                offset: [0, 0, 0],
                rider: null,
                behavior: undefined,
                livery: track.livery,
                seed: mixSeed(Math.round(track.lat * 1000) * 360000 + Math.round(track.lon * 1000)),
              },
              origin: pose,
              source: 'traffic',
              duration: Infinity,
              mode: 'traffic',
            });
            actor.setTrafficCourse(track, 0);
            virtual--;
            if (--remaining <= 0) break;
          } catch (error) {
            fault(id, error);
          }
        }
      },
    },
    initial,
    Math.floor(Math.random() * 0x100000000),
  );

  function clear() {
    for (const actor of roster.values()) if (actor.source !== 'formation') remove(actor);
    virtual = 0;
  }

  return {
    clock,
    get virtual() {
      return virtual;
    },
    select(level: TrafficLevel, seed?: number) {
      if (clock.select(level, seed)) clear();
    },
    reset() {
      clear();
      clock.restart();
    },
    step(dt: number) {
      if (dt <= 0) return;
      const p = player();
      for (const actor of roster.values()) {
        if (actor.retired) remove(actor);
        else if (actor.source !== 'formation') {
          const range = distance(actor.pose, p);
          if (range > 12_000 || (actor.expired && (range > 8000 || !options.inFrame(actor))))
            remove(actor);
        }
      }
      clock.step(dt, () => ({
        ...locate(p.x, p.z),
        ...trackIntent(p),
        vehicle: settings.aircraft,
        weather: settings.weather,
        sunElevation: settings.sunElevation,
      }));
    },
  };
}
