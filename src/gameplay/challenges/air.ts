import type { AircraftActionStatus } from '../aircraft-action';
import type { Opportunity } from './catalog';
import type { Score } from './score';

const arc = Math.PI * 0.28;

export function airLine() {
  let heading: number | undefined,
    bank = 0,
    side = 0,
    lastArc = -Infinity,
    rolls = 0;
  let dive = 0,
    recoverBy = -Infinity,
    flare = 0;
  let previousPhase: string | undefined;
  return function fly(
    score: Score,
    state: AircraftActionStatus,
    dt: number,
  ): Opportunity | undefined {
    const { aerial: air, phase, prompt } = state;
    if (!air) return;
    const time = score.seconds;
    const altitude = prompt?.altitudeM ?? Infinity;
    const canopy = phase === 'canopy';
    if (air.manualM !== undefined) {
      if (air.manualM >= 1000 && air.manualM <= 1200) score.award('precision', 300);
      else score.award('manual', 65);
    }
    if (air.rolls > rolls) {
      score.award(
        'roll',
        score.activity === 'skydive' ? 160 : 120,
        Infinity,
        true,
        air.rolls - rolls,
      );
      rolls = air.rolls;
    }
    if (phase !== previousPhase) {
      bank = side = 0;
      lastArc = -Infinity;
      flare = dive = 0;
      recoverBy = -Infinity;
      heading = air.yaw;
      previousPhase = phase;
    }
    if (!canopy && phase !== 'flight') return;
    const delta = (heading ?? air.yaw) - air.yaw;
    heading = air.yaw;
    if (air.rolling) {
      bank = dive = flare = 0;
      recoverBy = -Infinity;
      return;
    }
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
    if (Math.abs(turn) > dt * 0.045) {
      if (turn * bank < 0) bank = 0;
      bank += turn;
      if (Math.abs(bank) >= arc && Math.sign(bank) !== side) {
        const linked = side !== 0 && time - lastArc <= 8;
        if (canopy) score.award('canopyTurn', linked ? 90 : 50, 8, true);
        else if (linked) score.award('switchback', 180, Infinity, true);
        else score.award('carve', 80, Infinity, true);
        side = Math.sign(bank);
        lastArc = time;
        bank = 0;
      }
    }
    if (canopy) {
      flare = air.brake > 0.6 && altitude <= 400 ? flare + dt : 0;
      if (flare >= 0.55) score.award('brake', 120);
      if (altitude <= 400 && !score.count('brake')) return 'brake';
      if (!score.count('canopyTurn')) return 'canopy';
      if (time - lastArc < 8) return side > 0 ? 'bankLeft' : 'bankRight';
      return;
    }
    dive = air.pitch < -0.65 ? dive + dt : 0;
    if (dive >= 0.8) recoverBy = time + 4;
    flare = air.brake > 0.52 && time < recoverBy ? flare + dt : 0;
    if (flare >= 0.4) {
      score.award('pullout', 150, Infinity, true);
      recoverBy = -Infinity;
      flare = 0;
    }
    if (altitude <= 1500) return 'open';
    if (time < recoverBy) return 'recover';
    if (time - lastArc < 7 && !score.count('switchback'))
      return side > 0 ? 'bankLeft' : 'bankRight';
    if (time < 1.2) return;
    if (time < 5 && !side) return 'turn';
    if (time < 10 && air.canRoll && !rolls) return 'roll';
    const leg = Math.floor((time - 10) / 9) % 4;
    if (leg === 0) return 'dive';
    if (leg === 1) return side > 0 ? 'bankLeft' : 'bankRight';
    if (leg === 2 && air.canRoll) return 'roll';
    return 'turn';
  };
}
