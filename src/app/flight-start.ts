import type { FlightSettings, FlightTelemetry, FlightEvents } from '@/contracts';
import { flightEnvelope } from '@/config/flight-envelope';
import { motionFor } from '@/config/fleet.catalog';
import type { Flyby } from '@/navigation/flight-code';
import { overflight } from '@/navigation/overflight';
import { snapTargetAltitudeM, yawRadFromHeadingDeg } from '@/simulation/flight-atmosphere';
import type { GlobalSpawnOptions } from '@/simulation/flight-dynamics';
import {
  destinationAltitudeM,
  resolveInitialLocationMeta,
  type SceneDirectorState,
} from './scene-director';

function departure(params: FlightSettings, shared: Flyby): GlobalSpawnOptions {
  if (shared.kind === 'view') {
    const { lat, lon, headingDeg, locationLabel, altM, view } = shared.frame;
    return {
      lat,
      lon: lon === 180 ? -180 : lon,
      headingDeg,
      label: locationLabel,
      altM,
      exactAltitude: true,
      ...(view && { view }),
    };
  }
  const arrival = overflight(shared.place, 7);
  const altitude = destinationAltitudeM(params.aircraft, params.targetAltitudeMeters, arrival);
  return {
    ...arrival,
    headingDeg: arrival.headingDeg ?? 335,
    altM: snapTargetAltitudeM(altitude, flightEnvelope(motionFor(params.aircraft))),
  };
}

export function flightStart(params: FlightSettings, shared?: Flyby | null) {
  const initialStreaming = motionFor(params.aircraft).environment !== 'orbit';
  const spawn = initialStreaming && shared ? departure(params, shared) : undefined;
  return {
    spawn,
    terrain: {
      initialRegion: params.region,
      initialStreaming,
      initialAltitudeMeters: spawn?.altM ?? params.targetAltitudeMeters,
      ...(spawn && {
        initialLat: spawn.lat,
        initialLon: spawn.lon,
        initialLabel: spawn.label,
        initialYaw: yawRadFromHeadingDeg(spawn.headingDeg),
      }),
    },
  };
}

export function initSceneState(
  params: FlightSettings,
  lastTelemetry: FlightTelemetry,
  callbacks?: FlightEvents,
): SceneDirectorState {
  const initialLoc = resolveInitialLocationMeta(params.region);
  const state: SceneDirectorState = {
    currentRegion: params.region,
    currentTargetAltM: params.targetAltitudeMeters,
    currentRadioStation: params.radioStation,
    currentRadioVolume: params.radioVolume,
    activeLocationId: initialLoc.activeLocationId,
    locationLabel: initialLoc.locationLabel,
    locationTag: initialLoc.locationTag,
    isNavigating: false,
    cloudsVisible: true,
    weatherFxVisible: true,
    lastElapsed: 0,
    emaFps: 60,
    lastTelemetry,
  };
  callbacks?.onNavigationState?.({
    activeLocationId: state.activeLocationId,
    locationLabel: state.locationLabel,
    locationTag: state.locationTag,
    isNavigating: false,
  });
  return state;
}
