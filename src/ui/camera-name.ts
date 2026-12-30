import { cameraLabel } from '@/config/camera-profiles';
import { aircraftDefinition } from '@/config/fleet.catalog';
import type { AircraftId, CameraMode } from '@/contracts';

export function cameraName(aircraft: AircraftId, mode: CameraMode) {
  const { camera, category } = aircraftDefinition(aircraft);
  const label = cameraLabel(camera, mode);
  return category === 'skypark' && label === 'cockpit' ? 'controlRoom' : label;
}
