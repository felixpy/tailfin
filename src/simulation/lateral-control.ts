import type { FixedWingProfile } from '@/config/flight-profiles';
import { AttitudeAxis, type AttitudeStep } from './attitude-axis';
import type { TurnResponse } from '@/contracts';
import { clamp, damp, DEG_TO_RAD, GRAVITY, wrapAngleRad } from './flight-atmosphere';

const RESPONSE = { gentle: 0.7, standard: 1, quick: 1.25 };
/** A coordinated turn past this bank cannot hold altitude; it only matters after realistic flight. */
const MAX_ASSISTED_TURN_BANK_RAD = 80 * DEG_TO_RAD;

export interface DirectLateralStep {
  h: number;
  speedMps: number;
  rollAxis: number;
  rudderAxis: number;
  level: boolean;
  response: TurnResponse;
  tuning: FixedWingProfile['lateral'];
  realistic: FixedWingProfile['realistic'];
  /** Dynamic pressure relative to cruise. */
  dynamicPressure: number;
  loadFactor: number;
  flightPathRad: number;
  stalled: boolean;
  /** Roll rate imposed by turbulence or an asymmetric stall, in rad/s. */
  disturbanceRadS: number;
}

interface LateralStep extends AttitudeStep {
  speedMps: number;
  rollAxis: number;
  rudderAxis: number;
  autopilotBankRad: number | null;
  tuning: FixedWingProfile['lateral'];
}

/** Right bank and right pedal are positive. Yaw increases to the left. */
export class LateralControl {
  trackYawRad = 0;
  aileron = 0;
  rudder = 0;
  private readonly roll = new AttitudeAxis();
  private pedal = 0;
  private noseRightRad = 0;

  get yawRad() {
    return wrapAngleRad(this.trackYawRad - this.noseRightRad);
  }

  get bankRightRad() {
    return this.roll.angleRad;
  }

  get rollRateRadS() {
    return this.roll.rateRadS;
  }

  reset(trackYawRad: number, bankRightRad = 0) {
    this.trackYawRad = trackYawRad;
    this.roll.reset(bankRightRad);
    this.aileron = this.rudder = 0;
    this.pedal = this.noseRightRad = 0;
  }

  /** Advance the attitude and return the mean track for this frame's displacement. */
  step(input: LateralStep) {
    const { dt, speedMps, rudderAxis, autopilotBankRad, tuning } = input;
    if (dt <= 0) return this.trackYawRad;
    const count = Math.ceil(dt * 120);
    const h = dt / count;
    let turn = 0;
    for (let i = 0; i < count; i++) {
      this.pedal = damp(this.pedal, rudderAxis, 8, h);
      this.noseRightRad = damp(this.noseRightRad, this.pedal * tuning.pedal * DEG_TO_RAD, 5, h);
      const bank = this.bankRightRad;
      const demand = this.roll.advance(
        h,
        input,
        input.rollAxis,
        autopilotBankRad,
        this.noseRightRad * 1.8,
      );
      this.aileron = damp(this.aileron, demand, 16, h);
      this.rudder = 0.18 * this.aileron + 0.65 * this.pedal;
      const meanBank = clamp(
        (bank + this.bankRightRad) * 0.5,
        -MAX_ASSISTED_TURN_BANK_RAD,
        MAX_ASSISTED_TURN_BANK_RAD,
      );
      turn += (GRAVITY * Math.tan(meanBank) * h) / Math.max(45, speedMps);
    }
    this.trackYawRad = wrapAngleRad(this.trackYawRad - turn);
    return this.trackYawRad + turn * 0.5;
  }

  /**
   * Unassisted substep. The stick commands roll rate, the bank stays where the
   * pilot leaves it, and the lift vector's horizontal share turns the track.
   * Returns the mean track for this substep's displacement.
   */
  stepDirect(input: DirectLateralStep) {
    const { h, speedMps, rollAxis, rudderAxis, tuning, realistic } = input;
    this.pedal = damp(this.pedal, rudderAxis, 8, h);
    this.noseRightRad = damp(this.noseRightRad, this.pedal * tuning.pedal * DEG_TO_RAD, 5, h);
    const bank = this.bankRightRad;
    // The wing leveler is the only aid: it rolls toward wings level by the shorter way.
    const command =
      rollAxis !== 0 || !input.level ? rollAxis : clamp(-bank / (20 * DEG_TO_RAD), -1, 1);
    // Aileron effectiveness follows indicated airspeed.
    const authority = clamp(Math.sqrt(Math.max(0, input.dynamicPressure)), 0.2, 1.25);
    const fullRate = realistic.rollRate * RESPONSE[input.response] * authority * DEG_TO_RAD;
    // Rudder rolls the aircraft through dihedral; a stalled wing loses aileron authority.
    let rate = (command + 0.3 * this.pedal) * fullRate;
    if (input.stalled) rate *= 0.4;
    rate += input.disturbanceRadS;
    const previousRate = this.roll.rateRadS;
    this.roll.rateRadS = damp(previousRate, rate, 1 / realistic.rollLag, h);
    this.roll.angleRad = wrapAngleRad(bank + (previousRate + this.roll.rateRadS) * 0.5 * h);
    this.aileron = damp(this.aileron, clamp(command, -1, 1), 16, h);
    this.rudder = 0.18 * this.aileron + 0.65 * this.pedal;

    const speed = Math.max(20, speedMps);
    const meanBank = bank + wrapAngleRad(this.roll.angleRad - bank) * 0.5;
    const cosPath = Math.max(0.17, Math.cos(input.flightPathRad));
    // Horizontal lift turns the path; sideslip from the pedals adds a small fuselage side force.
    const turnRate =
      (GRAVITY * input.loadFactor * Math.sin(meanBank)) / (speed * cosPath) +
      (0.6 * GRAVITY * Math.sin(this.noseRightRad)) / speed;
    const turn = turnRate * h;
    this.trackYawRad = wrapAngleRad(this.trackYawRad - turn);
    return this.trackYawRad + turn * 0.5;
  }
}
