import type { AircraftActionStatus } from '../aircraft-action';

type Round = Omit<NonNullable<AircraftActionStatus['trampoline']>, 'score'>;

export function trampolineMarks(t: Round) {
  return [
    ['rebound', Math.min(t.bounces, 3), 25],
    ['wallStep', Math.min(t.wallSteps ?? 0, 12), 35],
    ['kick', Math.min(t.wallKicks, 3), 120],
    ['flip', t.flips, 100],
    ['twist', t.twists, 75],
    ['pose', t.poses ?? 0, 60],
    ['stride', t.steps, 15],
    ['landing', Number(t.landed), 500],
  ] as const;
}
export function trampolineScore(t: Round) {
  return trampolineMarks(t).reduce((sum, [, count, points]) => sum + count * points, 0);
}
