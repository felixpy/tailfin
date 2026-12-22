import {
  isLiveryChoice,
  ridersEnabled,
  supportsCamera,
  type RiderId,
} from '@/config/fleet.catalog';
import { CAMERA_MODE_BY_SHOT, CAMERA_SHOTS } from '@/config/constants';
import type {
  FlightView,
  AircraftId,
  FlightSettings,
  FlightRuntime,
  FlightTelemetry,
  WeatherPreset,
} from '@/contracts';

export interface FlightFrame {
  view?: FlightView;
  lat: number;
  lon: number;
  altM: number;
  headingDeg: number;
  locationLabel: string;
  locationTag: string;
  aircraft: AircraftId;
  rider?: RiderId | null;
  livery?: string;
  shotId: number;
  weather: WeatherPreset;
  sunElevation: number;
  sunAzimuth: number;
  cloudCoverage: number;
}

export function describeFrame(
  p: FlightSettings,
  f: FlightTelemetry,
  rider?: RiderId | null,
  livery?: string,
): FlightFrame {
  const { lat, lon, locationLabel, locationTag, headingDeg } = f;
  const { aircraft, weather, sunElevation, sunAzimuth, cloudCoverage } = p;
  const shotId = CAMERA_SHOTS.find((shot) => shot.mode === p.cameraMode)?.id ?? 1;
  return {
    lat,
    lon,
    altM: f.posY,
    headingDeg,
    locationLabel,
    locationTag,
    aircraft,
    ...(isLiveryChoice(aircraft, livery) && { livery }),
    ...(rider !== undefined && ridersEnabled(aircraft) && { rider }),
    weather,
    sunElevation,
    sunAzimuth,
    cloudCoverage,
    shotId,
  };
}

export type RevisitControls = Pick<
  FlightRuntime,
  | 'setAircraft'
  | 'setRider'
  | 'setLivery'
  | 'setShot'
  | 'teleportToLocation'
  | 'setCloudCoverage'
  | 'setWeather'
  | 'setTimeOfDay'
> & { getMetrics: () => { aircraft: AircraftId } };

export async function restoreFrame(handle: RevisitControls, photo: FlightFrame) {
  if (handle.getMetrics().aircraft !== photo.aircraft) {
    await handle.setAircraft(photo.aircraft);
    if (handle.getMetrics().aircraft !== photo.aircraft)
      throw new Error('Aircraft selection was superseded');
  }
  if (photo.rider !== undefined) {
    const seated = await handle.setRider(photo.aircraft, photo.rider, { persist: false });
    if (!seated || handle.getMetrics().aircraft !== photo.aircraft)
      throw new Error('Rider selection was superseded');
  }
  restoreView(handle, photo);
}

export function restoreView(
  handle: Omit<RevisitControls, 'setAircraft' | 'setRider' | 'getMetrics'>,
  photo: FlightFrame,
) {
  if (photo.livery !== undefined) handle.setLivery(photo.aircraft, photo.livery);
  // A link can name a view this airframe does not have, such as a cockpit without an interior.
  const mode = CAMERA_MODE_BY_SHOT[photo.shotId];
  handle.setShot(mode && !supportsCamera(photo.aircraft, mode) ? 1 : photo.shotId);
  handle.teleportToLocation({
    ...(photo.view && { view: photo.view }),
    label: photo.locationLabel,
    regionTag: photo.locationTag,
    lat: photo.lat,
    lon: photo.lon,
    headingDeg: photo.headingDeg,
    recommendedAltM: photo.altM,
    exactAltitude: true,
  });
  handle.setCloudCoverage(photo.cloudCoverage);
  handle.setWeather(photo.weather);
  handle.setTimeOfDay(photo.sunElevation, photo.sunAzimuth);
}
