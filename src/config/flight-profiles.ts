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
  readonly realistic: RealisticResponse;
}

/**
 * Unassisted handling. The stick commands angle of attack and roll rate, and
 * speed follows thrust, drag and gravity. Lift and drag are normalized to
 * level flight at cruise speed and the reference altitude.
 */
export interface RealisticResponse {
  /** Lift-to-drag ratio in level cruise. */
  readonly glideRatio: number;
  /** Angle of attack for level flight at cruise speed and the reference altitude. */
  readonly trimAoaDeg: number;
  /** Critical angle of attack, flaps up. */
  readonly stallAoaDeg: number;
  /** Full-aileron roll rate at cruise dynamic pressure, in degrees per second. */
  readonly rollRate: number;
  /** Roll-rate time constant in seconds. */
  readonly rollLag: number;
  /** Angle-of-attack response (short-period) rate, per second. */
  readonly pitchResponse: number;
  /** Positive limit load factor. Elevator authority stops near it. */
  readonly loadLimit: number;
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
  realistic: {
    glideRatio: 10,
    trimAoaDeg: 3,
    stallAoaDeg: 15,
    rollRate: 55,
    rollLag: 0.16,
    pitchResponse: 5,
    loadLimit: 3.8,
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
  realistic: {
    glideRatio: 17,
    trimAoaDeg: 2.5,
    stallAoaDeg: 12,
    rollRate: 18,
    rollLag: 0.45,
    pitchResponse: 2.2,
    loadLimit: 2.5,
  },
} as const satisfies FlightProfile;

export const TRANSPORT_CRUISE = {
  ...HEAVY_CRUISE,
  minimumKt: 185,
  cruiseKt: 450,
  maximumKt: 490,
  fullFlaps: { minimumKt: 125, cruiseKt: 175, maximumKt: 212 },
  speedResponse: 0.119,
  turbulence: 0.57,
  throttle: { ...HEAVY_CRUISE.throttle, trim: 0.868 },
  longitudinal: { ...HEAVY_CRUISE.longitudinal, rate: 10.5, acceleration: 29, noseUp: 18 },
  lateral: { ...HEAVY_CRUISE.lateral, bank: 31, rate: 13.5, acceleration: 38 },
  realistic: { ...HEAVY_CRUISE.realistic, glideRatio: 15, stallAoaDeg: 13, rollRate: 24 },
} as const satisfies FlightProfile;
