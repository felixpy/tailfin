import type { ParkActivity, RunResult } from './catalog';

export interface LogRun extends RunResult {
  readonly at: number;
  readonly aircraft: string;
}

export interface RunLog {
  best: Partial<Record<ParkActivity, number>>;
  mastered: Partial<Record<ParkActivity, number>>;
  recent: LogRun[];
}

export const runHistoryLimit = 20;

export function appendRun(log: RunLog, run: LogRun) {
  const { activity, score, mastered, at } = run;
  const previousBest = log.best[activity] ?? 0;
  const firstMastery = mastered && log.mastered[activity] === undefined;
  log.best[activity] = Math.max(previousBest, score);
  if (firstMastery) log.mastered[activity] = at;
  log.recent.unshift(run);
  if (log.recent.length > runHistoryLimit) log.recent.length = runHistoryLimit;
  return { previousBest, personalBest: score > previousBest, firstMastery };
}
