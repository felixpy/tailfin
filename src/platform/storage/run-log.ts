import {
  isParkActivity,
  moves,
  parkActivities,
  type Breakdown,
} from '@/gameplay/challenges/catalog';
import { appendRun, runHistoryLimit, type LogRun, type RunLog } from '@/gameplay/challenges/log';
import { isPluginIdentifier } from '@/plugins/registry';
import { asList, isRecord } from '../records';

function measured(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
}

function whole(value: unknown): value is number {
  return measured(value) && Number.isInteger(value);
}

function timestamp(value: unknown): value is number {
  return whole(value) && value > 0 && new Date(value).getTime() === value;
}

export function readRun(raw: unknown): LogRun | undefined {
  if (!isRecord(raw)) return;
  const {
    activity,
    aircraft,
    at,
    end,
    score,
    seconds,
    distanceM,
    topSpeedMps,
    bestChain,
    mastered,
  } = raw;
  const breakdown = raw['moves'];
  if (
    typeof activity !== 'string' ||
    !isParkActivity(activity) ||
    typeof aircraft !== 'string' ||
    !isPluginIdentifier(aircraft) ||
    !timestamp(at) ||
    (end !== 'complete' && end !== 'early') ||
    !whole(score) ||
    !measured(seconds) ||
    !measured(distanceM) ||
    !measured(topSpeedMps) ||
    !whole(bestChain) ||
    bestChain > 5 ||
    typeof mastered !== 'boolean' ||
    !isRecord(breakdown)
  )
    return;
  const marks: Breakdown = {};
  for (const move of moves) {
    const mark = breakdown[move];
    if (!isRecord(mark)) continue;
    const { count, points } = mark;
    if (whole(count) && count > 0 && whole(points)) marks[move] = { count, points };
  }
  return {
    activity,
    aircraft,
    at,
    end,
    score,
    seconds,
    distanceM,
    topSpeedMps,
    bestChain,
    mastered,
    moves: marks,
  };
}

export function readRunLog(raw: unknown): RunLog | undefined {
  if (!isRecord(raw)) return;
  const log: RunLog = { best: {}, mastered: {}, recent: [] };
  const { best, mastered, recent } = raw;
  for (const id of parkActivities) {
    const score = isRecord(best) ? best[id] : undefined;
    const at = isRecord(mastered) ? mastered[id] : undefined;
    if (whole(score)) log.best[id] = score;
    if (timestamp(at)) log.mastered[id] = at;
  }
  const entries: LogRun[] = [];
  for (const entry of asList(recent)) {
    const run = readRun(entry);
    if (run) entries.push(run);
    if (entries.length === runHistoryLimit) break;
  }
  for (const entry of entries.toReversed()) appendRun(log, entry);
  return log;
}
