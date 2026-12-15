import { CAMERA_SHOTS } from '@/config/constants';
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
  shotId: number;
  weather: WeatherPreset;
  sunElevation: number;
  sunAzimuth: number;
  cloudCoverage: number;
}

export function describeFrame(p: FlightSettings, f: FlightTelemetry): FlightFrame {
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
  handle.setShot(photo.shotId);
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
