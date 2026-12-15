interface SpeedEnvelope {
  readonly minimumKt: number;
  readonly cruiseKt: number;
  readonly maximumKt: number;
}

interface AttitudeResponse {
  readonly rate: number;
  readonly acceleration: number;
  readonly ramp: number;
  readonly gain: number;
  readonly lag: number;
  readonly autopilot: number;
}

/** Assisted flying parameters. Angles are in degrees and time constants in seconds. */
export interface FixedWingProfile extends SpeedEnvelope {
  readonly model: 'fixed-wing';
  readonly fullFlaps: SpeedEnvelope;
  readonly speedResponse: number;
  readonly turbulence: number;
  readonly throttle: {
    readonly idle: number;
    readonly range: number;
    readonly trim?: number;
    readonly reference: 'clean' | 'flap-limited';
  };
  readonly rpm: {
    readonly initial: number;
    readonly base: number;
    readonly throttleGain: number;
    readonly climbGain: number;
    readonly speedGain: number;
    readonly minimum: number;
    readonly maximum: number;
  };
  readonly pitch:
    | { readonly curve: 'path'; readonly trimRad: number }
    | {
        readonly curve: 'assisted';
        readonly climbDeg: number;
        readonly descentDeg: number;
        readonly exponent: number;
      };
  readonly longitudinal: AttitudeResponse & {
    readonly noseUp: number;
    readonly noseDown: number;
  };
  readonly lateral: AttitudeResponse & {
    readonly bank: number;
    readonly pedal: number;
  };
}

export type FlightProfile = FixedWingProfile;

export const LIGHT_CRUISE = {
  model: 'fixed-wing',
  minimumKt: 165,
  cruiseKt: 213,
  maximumKt: 240,
  fullFlaps: { minimumKt: 143, cruiseKt: 181, maximumKt: 202 },
  speedResponse: 0.95,
  turbulence: 1,
  throttle: { idle: 0.32, range: 0.64, reference: 'clean' },
  rpm: {
    initial: 2500,
    base: 1980,
    throttleGain: 540,
    climbGain: 1050,
    speedGain: 0.35,
    minimum: 1820,
    maximum: 2700,
  },
  pitch: { curve: 'assisted', climbDeg: 8.5, descentDeg: 6.2, exponent: 0.55 },
  longitudinal: {
    noseUp: 27,
    noseDown: 21,
    rate: 22,
    acceleration: 76,
    ramp: 0.48,
    gain: 3.4,
    lag: 0.075,
    autopilot: 9,
  },
  lateral: {
    bank: 30,
    rate: 22,
    acceleration: 88,
    ramp: 0.52,
    gain: 3.2,
    lag: 0.068,
    pedal: 2.5,
    autopilot: 7,
  },
} as const satisfies FlightProfile;

export const HEAVY_CRUISE = {
  model: 'fixed-wing',
  minimumKt: 295,
  cruiseKt: 488,
  maximumKt: 522,
  fullFlaps: { minimumKt: 235, cruiseKt: 295, maximumKt: 310 },
  speedResponse: 0.083,
  turbulence: 0.48,
  throttle: { idle: 0.24, range: 0.76, trim: 0.886, reference: 'flap-limited' },
  rpm: {
    initial: 2500,
    base: 708,
    throttleGain: 1810,
    climbGain: 0,
    speedGain: 0,
    minimum: 708,
    maximum: 2518,
  },
  pitch: { curve: 'path', trimRad: 0.024 },
  longitudinal: {
    noseUp: 16,
    noseDown: 12,
    rate: 8,
    acceleration: 24,
    ramp: 0.72,
    gain: 2.3,
    lag: 0.11,
    autopilot: 5,
  },
  lateral: {
    bank: 25,
    rate: 10.5,
    acceleration: 32,
    ramp: 0.7,
    gain: 2.25,
    lag: 0.094,
    pedal: 1.2,
    autopilot: 4.5,
  },
} as const satisfies FlightProfile;
