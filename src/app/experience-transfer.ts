import type { ThreeWebGPUContext } from '@engine/three/ThreeWebGPUViewport';
import { createFleet } from '@/aircraft/fleet';
import type { AircraftEnvironment } from '@/aircraft/runtime';
import { createModelLibrary, createTextureLibrary } from '@/aircraft/model-library';
import { resolveCamera } from '@/config/camera-profiles';
import { FLEET, flightDefaults } from '@/config/fleet.catalog';
import type { AircraftId, AtmosphereCloudsHandle, FlightSettings, FlightEvents } from '@/contracts';
import type { ExtendedFlightDynamicsHandle } from '@/simulation/flight-dynamics';
import type { GlobalTerrainWorldHandle } from '@/world/terrain-world';
import { createWardrobe } from './action-view';
import type { SceneDirectorState } from './scene-director';

export function createPlayerFleet(
  { disposables, renderer }: ThreeWebGPUContext,
  params: FlightSettings,
  terrain: GlobalTerrainWorldHandle,
  atmosphere: AtmosphereCloudsHandle,
  callbacks?: FlightEvents,
) {
  const wardrobe = createWardrobe();
  const reflectSky: NonNullable<AircraftEnvironment['reflectSky']> = (at, ray, surface) => {
    if (surface === 'orbit') return atmosphere.orbitalRadiance(ray);
    if (surface === 'glazing' && atmosphere.reflectGlazing) return atmosphere.reflectGlazing(ray);
    return atmosphere.reflectSky(
      at,
      ray,
      surface === 'terrain' ? terrain.sampleGround(at, ray) : undefined,
    );
  };
  const environment = {
    outfit: wardrobe.getOutfit,
    character: () => wardrobe.getProfile().characterId,
    loadAsset: createModelLibrary(disposables),
    loadTexture: createTextureLibrary(disposables),
    params,
    sampleElevation: (x: number, z: number) => terrain.sampleElevation(x, z),
    sampleCloudDensity: atmosphere.sampleCloudDensityCPU,
    airflow: {
      wind: atmosphere.windVelocity,
      get cloudCoverage() {
        return params.cloudCoverage;
      },
      visible: true,
    },
    reflectSky,
    getSatelliteMapSource: () => terrain.getSatelliteMapSource(),
  };
  const fleet = createFleet({
    ...environment,
    initialRider: callbacks?.initialRider,
    disposables,
    renderer,
  });
  return { fleet, environment, wardrobe };
}

export function syncAircraft(
  params: FlightSettings,
  id: AircraftId,
  callbacks?: FlightEvents,
  targetAltitudeMeters?: number,
) {
  const cameraMode = resolveCamera(FLEET[id].camera, params.cameraMode);
  if (
    targetAltitudeMeters === undefined &&
    id === params.aircraft &&
    cameraMode === params.cameraMode
  )
    return;
  const settings = {
    ...(targetAltitudeMeters === undefined
      ? id === params.aircraft
        ? {}
        : flightDefaults(id)
      : { aircraft: id, targetAltitudeMeters }),
    cameraMode,
  };
  Object.assign(params, settings);
  callbacks?.onParamsSync?.(settings);
}

type Fleet = Pick<
  ReturnType<typeof createFleet>,
  'preload' | 'mountExterior' | 'select' | 'action'
>;
type Flight = Pick<
  ExtendedFlightDynamicsHandle,
  | 'getAltitudeState'
  | 'attachAircraft'
  | 'getTelemetry'
  | 'teleportToGlobalSpawn'
  | 'applyOriginShift'
  | 'getMotion'
>;
type Station = 'sky-gate' | 'corona' | 'nadir' | 'selene';
function isPark(id?: string) {
  return id === 'sky-gate' || id === 'corona' || id === 'nadir';
}

interface TransferOptions {
  fleet: Fleet;
  flightDynamics: Flight;
  params: FlightSettings;
  state: Pick<SceneDirectorState, 'currentTargetAltM' | 'locationLabel'>;
  terrain: Pick<GlobalTerrainWorldHandle, 'getGeoAtWorld'>;
  callbacks: FlightEvents | undefined;
  paused: () => boolean;
  disposed: () => boolean;
  showExperienceMenu: () => boolean;
  reset: (id: AircraftId) => void;
  present: () => void;
}

interface Ride {
  unmount?: () => void;
  id: Station;
  elapsed: number;
  departure: number;
  pending: boolean;
  loaded: boolean;
  failures: number;
  delay: number;
}

function journey({ params, fleet }: TransferOptions) {
  if (!fleet.action?.following) return;
  const action = fleet.action;
  const status = action.status();
  const id = status.destination;
  const pilot = action.pilot;
  if (!status.following || !pilot || status.destinations) return;
  if (status.activeExperience !== 'elevator' || !status.busy) return;
  if (id === 'selene') {
    if (!isPark(params.aircraft)) return;
  } else if (params.aircraft !== 'selene' || !isPark(id)) return;
  return { id, status, position: pilot.position, mount: pilot.recoveryMount } as const;
}

function arrive({ flightDynamics: flight, terrain, state }: TransferOptions, trip: Ride) {
  const { x, z } = flight.getMotion();
  const altM = flightDefaults(trip.id).targetAltitudeMeters;
  const headingDeg = flight.getTelemetry().headingDeg;
  flight.teleportToGlobalSpawn({
    ...terrain.getGeoAtWorld(x, z),
    altM,
    exactAltitude: true,
    immediate: true,
    headingDeg,
    label: state.locationLabel,
  });
  flight.applyOriginShift(-x, -z);
}

export function createExperienceTransfer(options: TransferOptions) {
  const { fleet, flightDynamics, params, state, callbacks, paused, disposed } = options;
  let ride: Ride | undefined;
  let menu: Station | undefined;
  let manual: object | undefined;

  function leave() {
    ride?.unmount?.();
    ride = undefined;
  }

  function openMenu() {
    if (!menu || paused() || disposed()) return;
    if (params.aircraft !== menu || fleet.action?.following || options.showExperienceMenu())
      menu = undefined;
  }

  function canArrive(trip: Ride) {
    if (disposed() || paused() || manual || trip !== ride) return false;
    const current = journey(options);
    return current?.id === trip.id && !!current.status.transferReady;
  }

  async function select(id: AircraftId, trip?: Ride) {
    const committed = await fleet.select(
      id,
      flightDynamics,
      trip ? () => canArrive(trip) : undefined,
    );
    if (!committed || disposed()) return;
    if (params.aircraft !== id) options.reset(id);
    leave();
    if (trip) arrive(options, trip);
    state.currentTargetAltM = flightDynamics.getAltitudeState().selectedAltM;
    syncAircraft(params, id, callbacks, state.currentTargetAltM);
    if (trip && !manual && !fleet.action?.startExperience?.('quarters', 'elevator')) menu = trip.id;
    options.present();
    openMenu();
  }

  async function setAircraft(id: AircraftId) {
    if (disposed()) return;
    menu = undefined;
    const request = {};
    manual = request;
    try {
      await select(id);
    } finally {
      if (manual === request) manual = undefined;
    }
  }

  async function advance(trip: Ride) {
    trip.pending = true;
    try {
      if (!trip.loaded) {
        await fleet.preload(trip.id);
        if (trip !== ride || disposed()) return;
        const mount = journey(options)?.mount;
        if (mount) {
          const release = await fleet.mountExterior(trip.id, mount);
          if (disposed() || ride !== trip || journey(options)?.mount !== mount) {
            release();
            return;
          }
          trip.unmount = release;
        }
        trip.loaded = true;
      } else await select(trip.id, trip);
    } catch {
      trip.delay = Math.min(8, 2 ** trip.failures++);
    } finally {
      trip.pending = false;
    }
  }

  function update(dt: number) {
    if (disposed()) return;
    openMenu();
    const current = journey(options);
    if (!current) {
      leave();
      return;
    }
    const { id, status, position } = current;
    const elapsed = status.elapsedSeconds;
    if (!ride || ride.id !== id || elapsed < ride.elapsed) {
      leave();
      ride = {
        id,
        departure: elapsed,
        elapsed,
        pending: false,
        loaded: false,
        failures: 0,
        delay: 0,
      };
    }
    ride.elapsed = elapsed;
    if (manual) return;
    if (!paused() && !ride.pending) {
      ride.delay -= dt;
      if (ride.delay <= 0 && (!ride.loaded || status.transferReady)) void advance(ride);
    }
    if (
      id !== 'selene' &&
      (position.y <= 85000 || elapsed - ride.departure >= 30 || status.transferReady)
    ) {
      return { x: position.x, z: position.z, altitudeM: flightDefaults(id).targetAltitudeMeters };
    }
    return undefined;
  }
  return { update, setAircraft };
}
