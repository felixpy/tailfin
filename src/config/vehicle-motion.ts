import type { TurnResponse, WeatherPreset } from '@/contracts';

/** Scene metres and seconds. Y is up, north is -Z. Right banks are positive. */
export interface MotionPose {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yawRad: number;
  pitchRad: number;
  bankRightRad: number;
}

export interface MotionControls {
  readonly rollAxis: number;
  readonly pitchAxis: number;
  /** Request a faster manual pitch response within this vehicle's attitude limits. */
  readonly rapidPitch?: boolean;
  readonly rudderAxis: number;
  readonly throttleAxis: number;
  readonly level: boolean;
}

export interface MotionStep extends MotionControls {
  readonly actionClimbM?: number;
  readonly dt: number;
  readonly elapsed: number;
  readonly weather: WeatherPreset;
  readonly inCloud: number;
  readonly turnResponse: TurnResponse;
  readonly autoLevel: boolean;
}

export interface GuidanceStep extends MotionStep {
  readonly autopilot: boolean;
  readonly gustYawRad: number;
  readonly gustPitchRad: number;
  readonly heaveM: number;
}

/** A continuous animation clock shared by the solver, artist rig and sound. */
export interface MotionCycle {
  readonly phaseRad: number;
  readonly angularSpeedRadS?: number;
  readonly intensity: number;
}

export interface MotionReset {
  readonly pose: Readonly<MotionPose>;
  readonly trackYawRad: number;
  readonly verticalMode: 'altitude' | 'pitch';
  readonly flaps: number;
  readonly flapsTarget: number;
  readonly elevator: number;
  readonly rpm?: number;
}

/** Optional outputs for instruments, animations and audio. Each flight owns its driver. */
export interface MotionOutput {
  readonly throttle?: number;
  readonly cycle?: MotionCycle;
  readonly stalled?: boolean;
  readonly loadFactor?: number;
  readonly aileron?: number;
  readonly elevator?: number;
  readonly rudder?: number;
  readonly rpm?: number;
  readonly flapsActual?: number;
  readonly flapsTarget?: number;
  setFlaps?(target: number): void;
}

export interface IntegratedStep extends GuidanceStep {
  /** Null for manual flight and driver-owned navigation. Positive bank turns right. */
  readonly targetBankRad: number | null;
  readonly targetAltitudeM: number;
  readonly altitudeHold: boolean;
  readonly groundM: number;
  readonly sampleElevation: (x: number, z: number) => number;
}

/** Own position, velocity and attitude. Keep additional state in this instance. */
export interface IntegratedDriver extends MotionOutput {
  reset?(state: MotionReset): void;
  advance(input: IntegratedStep, pose: MotionPose): void;
  rebase?(shiftX: number, shiftZ: number): void;
}

/** Split-track compatibility driver. The host integrates track, then requests height. */
export interface MotionDriver extends MotionOutput {
  readonly trackYawRad: number;
  readonly yawRad: number;
  readonly bankRightRad: number;
  readonly speedMps: number;
  readonly throttle: number;
  readonly loadFactor: number;
  readonly aileron: number;
  readonly elevator: number;
  readonly rudder: number;
  verticalMode: 'altitude' | 'pitch';
  reset(state: MotionReset): void;
  /** Return the mean ground track over this step. The bank request uses the latest speed. */
  advanceTrack(
    input: GuidanceStep,
    pose: Readonly<MotionPose>,
    targetBank: () => number | null,
  ): number;
  advanceHeight(
    input: GuidanceStep,
    pose: Pick<MotionPose, 'y' | 'vy' | 'pitchRad'>,
    altitudeM: number,
  ): void;
}
