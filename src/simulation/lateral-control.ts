import type { FixedWingProfile } from '@/config/flight-profiles';
import { AttitudeAxis, type AttitudeStep } from './attitude-axis';
import { damp, DEG_TO_RAD, GRAVITY, wrapAngleRad } from './flight-atmosphere';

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
      turn += (GRAVITY * Math.tan((bank + this.bankRightRad) * 0.5) * h) / Math.max(45, speedMps);
    }
    this.trackYawRad = wrapAngleRad(this.trackYawRad - turn);
    return this.trackYawRad + turn * 0.5;
  }
}
