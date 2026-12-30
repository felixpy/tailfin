import { Group, Frustum, Matrix4, Sphere, type PerspectiveCamera } from 'three/webgpu';
import { loadContactView } from '@/aircraft/contact-view';
import type { AircraftEnvironment } from '@/aircraft/runtime';
import {
  maneuvers,
  type AirspaceControls,
  type AirspaceExtensions,
  type FormationPlan,
  type TrafficLevel,
} from '@/config/airspace';
import { FLEET } from '@/config/fleet.catalog';
import type { MotionPose } from '@/config/vehicle-motion';
import type { FlightTelemetry } from '@/contracts';
import { compileFormations, distance, offsetPose } from '@/gameplay/airspace/formations';
import type { FlightSession } from '@/gameplay/session';
import { airspace as catalog } from '@/plugins/catalog';
import { conflictOffset } from '@/simulation/wingman';
import type { SceneActor } from '../flight-actors';
import { Contact, type ContactSpec } from './contact';
import { createObserver } from './observer';
import { createTraffic } from './traffic';

interface Options {
  session: FlightSession<SceneActor>;
  group: Group;
  camera: PerspectiveCamera;
  environment: AircraftEnvironment;
  locate: (x: number, z: number) => { lat: number; lon: number };
  player: () => Readonly<MotionPose>;
  wind: { readonly x: number; readonly z: number };
  initialTraffic: TrafficLevel;
  cut: () => void;
  load?: typeof loadContactView;
  extensions?: AirspaceExtensions;
}

export function createAirspace(options: Options) {
  const {
    session,
    group,
    camera,
    environment,
    locate,
    player,
    wind,
    initialTraffic,
    cut,
    load = loadContactView,
    extensions: airspace = catalog,
  } = options;
  const roster = new Map<string, Contact>();
  const observer = createObserver(environment, cut, player, roster);
  let staging: Contact[] | undefined;
  let time = 0;
  const settings = environment.params;
  const frustum = new Frustum();
  const projection = new Matrix4();
  const bounds = new Sphere();
  function inFrame(actor: Contact) {
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection, camera.coordinateSystem, camera.reversedDepth);
    return frustum.intersectsSphere(bounds.set(actor.position, actor.span * 0.75));
  }

  function fault(key: string, error: unknown) {
    console.warn('[airspace] ' + key, error);
  }

  function avoid(actor: Contact) {
    const p = player();
    const self = actor.pose;
    let dy = conflictOffset(
      self,
      p,
      (actor.span + FLEET[settings.aircraft].span) * 0.67 + 26,
      self.y >= p.y,
    );
    for (const other of roster.values()) {
      if (
        other === actor ||
        Math.abs(self.x - other.pose.x) > 4200 ||
        Math.abs(self.z - other.pose.z) > 4200
      )
        continue;
      const above =
        Math.abs(self.y - other.pose.y) < 1 ? actor.id > other.id : self.y > other.pose.y;
      const offset = conflictOffset(self, other.pose, (actor.span + other.span) * 0.67 + 26, above);
      if (Math.abs(offset) > Math.abs(dy)) dy = offset;
    }
    return dy;
  }

  function remove(actor: Contact) {
    if (observer.target?.actor === actor) observer.watch();
    if (roster.get(actor.id) !== actor) return;
    roster.delete(actor.id);
    session.leave(actor);
  }

  function add(actor: Contact) {
    if (roster.has(actor.id)) throw new Error('Duplicate actor: ' + actor.id);
    session.join(actor);
    roster.set(actor.id, actor);
  }

  function create(spec: ContactSpec) {
    const { station } = spec;
    const behavior = station.behavior
      ? airspace.behaviors[station.behavior]!.create(station.seed)
      : undefined;
    try {
      return new Contact({
        ...spec,
        behavior,
        leader: () => roster.get(station.parent)?.pose ?? player(),
        ground: environment.sampleElevation,
        weather: () => settings.weather,
        avoidance: avoid,
        fault,
      });
    } catch (error) {
      behavior?.dispose?.();
      throw error;
    }
  }

  const traffic = createTraffic(airspace, initialTraffic, {
    player,
    settings,
    locate,
    roster,
    inFrame,
    remove,
    fault,
    spawn(spec) {
      const actor = create(spec);
      try {
        add(actor);
      } catch (error) {
        actor.dispose();
        throw error;
      }
      void load(actor.station, environment, actor.bag, true)
        .then((view) => {
          if (actor.bag.isDisposed) return;
          actor.view = view;
          view.attach(group);
        })
        .catch((error) => {
          if (actor.bag.isDisposed) return;
          fault(actor.id, error);
          remove(actor);
        });
      return actor;
    },
  });

  function cancelStaging() {
    staging?.forEach((actor) => actor.dispose());
    staging = undefined;
  }

  async function setFormations(plans: readonly FormationPlan[]) {
    const stations = compileFormations(plans, settings.aircraft, airspace);
    cancelStaging();
    const cast: Contact[] = [];
    staging = cast;
    const anchors = new Map<string, Contact>();
    try {
      for (const station of stations) {
        const origin = offsetPose(anchors.get(station.parent)?.pose ?? player(), station.offset);
        const actor = create({
          station,
          origin,
          source: 'formation',
          duration: Infinity,
          mode: station.mode,
        });
        cast.push(actor);
        anchors.set(actor.id, actor);
      }
      await Promise.all(
        cast.map(async (actor) => {
          actor.view = await load(actor.station, environment, actor.bag, false);
        }),
      );
      if (staging !== cast) throw new Error('Formation load superseded');
      const ready = new Group();
      for (const actor of cast) {
        const parent = anchors.get(actor.station.parent)?.pose ?? player();
        actor.place(offsetPose(parent, actor.station.offset));
        actor.view!.attach(ready);
      }
      for (const actor of roster.values()) if (actor.source === 'formation') remove(actor);
      for (const actor of cast) add(actor);
      if (ready.children.length) group.add(...ready.children);
      staging = undefined;
    } catch (error) {
      for (const actor of cast) {
        if (roster.get(actor.id) === actor) remove(actor);
        else actor.dispose();
      }
      if (staging === cast) staging = undefined;
      throw error;
    }
  }

  const controls: AirspaceControls = {
    setTraffic(level, seed) {
      traffic.select(level, seed);
    },
    getTraffic: () => traffic.clock.level,
    setFormations,
    actorCommand(id, command) {
      const actor = roster.get(id);
      if (!actor || actor.source !== 'formation' || !maneuvers.includes(command)) return false;
      return actor.command(command);
    },
    watchActor(id, mode) {
      if (id === null) return observer.watch();
      const actor = roster.get(id);
      if (!actor) throw new Error('Unknown actor: ' + id);
      observer.watch(actor, mode);
    },
    getAirspace: () => ({
      elapsed: time,
      trafficSeed: traffic.clock.flightSeed,
      virtual: traffic.virtual,
      watching: observer.target?.actor.id ?? null,
      contacts: Array.from(roster.values(), (actor) => actor.report(player(), inFrame(actor))),
    }),
  };

  function reset() {
    cancelStaging();
    for (const actor of roster.values()) remove(actor);
    traffic.reset();
    time = 0;
  }

  return {
    controls,
    observer,
    reset,
    beforeStep(dt: number) {
      time += dt;
      traffic.step(dt);
    },
    present(
      dt: number,
      elapsed: number,
      wetness: number,
      rain: number,
      region?: Pick<FlightTelemetry, 'locationTag' | 'locationLabel'>,
    ) {
      const target = observer.target;
      for (const actor of roster.values()) {
        const view = actor.view;
        if (!view) continue;
        const cockpit = target?.actor === actor && target.mode === 'cockpit';
        const { pose, pilot, position, velocity, attitude } = actor;
        const { output, pitchRate } = pilot;
        try {
          view.render(
            {
              pose,
              output,
              pitchRate,
              position,
              velocity,
              attitude,
              ...(cockpit &&
                region && {
                  navigation: {
                    ...locate(pose.x, pose.z),
                    locationTag: region.locationTag,
                    locationLabel: region.locationLabel,
                    selectedAltM: pilot.targetAltitudeM,
                  },
                }),
            },
            dt,
            elapsed,
            cockpit,
            distance(player(), pose),
            wetness,
            rain,
            camera,
            wind,
          );
        } catch (error) {
          fault(actor.id, error);
          remove(actor);
        }
      }
      observer.update(camera, dt, elapsed);
    },
    shift(dx: number, dz: number, reproject: (x: number, z: number) => { x: number; z: number }) {
      observer.target?.rig.shift(dx, dz);
      for (const actor of roster.values()) {
        try {
          actor.view?.frame.action?.rebase(reproject);
        } catch (error) {
          fault(actor.id, error);
          remove(actor);
        }
      }
    },
  };
}
