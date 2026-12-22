import { validateMotion } from '@/config/flight-profiles';
import { createGuidedFlight } from './guided-flight';
import type { MotionPose, MotionStep, MotionCycle } from '@/config/vehicle-motion';
export type { MotionPose, MotionControls, MotionStep } from '@/config/vehicle-motion';
import type { FlightProfile } from '@/config/flight-profiles';
import type { AltitudeState, FlightTelemetry, RegionPreset } from '@/contracts';

export interface MotionEnvironment {
  readonly sampleElevation: (x: number, z: number) => number;
  readonly getMaxElevationNear?: (x: number, z: number, radiusM?: number) => number;
  readonly initialRegion?: RegionPreset;
  readonly initialAutopilot?: boolean;
  readonly initialTargetAltM?: number;
}

export interface MotionSpawn {
  readonly altM: number;
  readonly headingDeg: number;
  readonly label: string;
  readonly immediate?: boolean;
  readonly exactAltitude?: boolean;
}

/** Live values are borrowed until the next command or step. Copy the pose to keep a sample. */
export interface FlightModel {
  readonly pose: Readonly<MotionPose>;
  readonly telemetry: FlightTelemetry;
  readonly autopilot: boolean;
  /** Only explicit pilot requests survive aircraft changes. Cruise and location presets are local. */
  readonly requestedAltitudeM: number | null;
  /** Remove pedal yaw for a conventional aircraft. Free translation can be sideways or backward. */
  readonly transferYawRad: number;
  readonly cycle?: MotionCycle;
  /** A manual turn can leave altitude guidance engaged. */
  readonly verticalMode: 'altitude' | 'pitch';
  readonly flapsTarget: number;
  /** Null while following the regional tour. */
  readonly headingHoldRad: number | null;
  readonly aileron: number;
  readonly rudder: number;
  readonly elevator: number;
  step(input: MotionStep): void;
  setRegion(region: RegionPreset, altitude?: 'selected' | 'cruise'): void;
  spawn(options: MotionSpawn): void;
  applyOriginShift(shiftX: number, shiftZ: number): void;
  setAutopilot(enabled: boolean): void;
  setFlaps(flaps: number): void;
  setTargetAltitude(meters: number): number;
  getAltitudeState(): AltitudeState;
}

export type FlightModelFactory = (
  profile: FlightProfile,
  environment: MotionEnvironment,
  previous?: FlightModel,
) => FlightModel;

export const createFlightModel: FlightModelFactory = (profile, environment, previous) => {
  validateMotion(profile);
  return createGuidedFlight(profile, environment, previous);
};
