import {
  applyMilestone,
  awards,
  carriers,
  diveEntry,
  launchSites,
  measures,
  modes,
  validMeasure,
  type ActivityRecords,
  type Award,
  type Milestone,
  type Progress,
} from '@/gameplay/achievements';
import type { ActionResult } from '@/gameplay/aircraft-action';
import type { RunResult } from '@/gameplay/challenges/catalog';
import { appendRun } from '@/gameplay/challenges/log';
import { diveForms } from '@/gameplay/water-sports';
import { asList, isRecord } from '../records';
import { storageCatalog } from './catalog';
import { jsonSlot } from './json-slot';
import { readRun, readRunLog } from './run-log';

function distance(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}

function knownValues<T extends string>(value: unknown, allowed: readonly T[]): T[] {
  const result = new Set<T>();
  for (const entry of asList(value)) {
    const known = allowed.find((option) => option === entry);
    if (known !== undefined) result.add(known);
    if (result.size === allowed.length) break;
  }
  return [...result];
}

function readActivities(raw: unknown): ActivityRecords | undefined {
  if (!isRecord(raw)) return;
  const result: ActivityRecords = { stations: knownValues(raw['stations'], carriers) };
  const platform = raw['platform'];
  if (isRecord(platform)) {
    const entry = diveEntry(platform['score'], platform['errorDeg']);
    if (entry) result.platform = entry;
  }
  const figures = raw['figures'];
  if (isRecord(figures))
    for (const form of diveForms) {
      const row = figures[form];
      if (!isRecord(row)) continue;
      const value = diveEntry(row['score'], row['errorDeg']);
      if (value) (result.figures ??= {})[form] = value;
    }
  for (const key of measures) {
    const value = raw[key];
    if (validMeasure(key, value)) result[key] = value;
  }
  return result;
}

function decode(raw: unknown): Progress {
  const data = isRecord(raw) ? raw : {};
  const { jumps, best, unlocked } = data;
  const times: Progress['unlocked'] = {};
  if (isRecord(unlocked)) {
    for (const id of awards) {
      const time = unlocked[id];
      if (typeof time === 'number' && time > 0 && new Date(time).getTime() === time)
        times[id] = time;
    }
  }
  const activities = readActivities(data['activities']);
  const runs = readRunLog(data['runs']);
  return {
    ...(activities && { activities }),
    ...(runs && { runs }),
    unlocked: times,
    jumps: typeof jumps === 'number' && Number.isSafeInteger(jumps) && jumps >= 0 ? jumps : 0,
    best: {
      wing: isRecord(best) ? distance(best['wing']) : 0,
      dive: isRecord(best) ? distance(best['dive']) : 0,
    },
    modes: knownValues(data['modes'], modes),
    exits: knownValues(data['exits'], launchSites),
    bridges: knownValues(data['bridges'], carriers),
  };
}

const slot = jsonSlot(storageCatalog.settings.achievements, decode);
const recorded = new WeakSet<ActionResult>();
const recordedRuns = new WeakSet<RunResult>();
let saved = true;

export function readProgress(): Progress {
  return slot.read();
}

export function recordRun(aircraft: string, run: RunResult) {
  const progress = readProgress();
  const duplicate = recordedRuns.has(run);
  const entry = duplicate ? undefined : readRun({ ...run, aircraft, at: Date.now() });
  if (!entry)
    return {
      progress,
      saved: duplicate && saved,
      personalBest: false,
      previousBest: 0,
      firstMastery: false,
    };
  recordedRuns.add(run);
  const log = (progress.runs ??= { best: {}, mastered: {}, recent: [] });
  const result = appendRun(log, entry);
  saved = slot.write(progress);
  return { progress, ...result, saved };
}

export function recordMilestone(event: Milestone): {
  progress: Progress;
  earned: Award[];
  personalBest: boolean;
  previousBest: number;
  saved: boolean;
} {
  const progress = readProgress();
  if (event.type === 'jump') {
    if (recorded.has(event.result))
      return { progress, earned: [], personalBest: false, previousBest: 0, saved };
    recorded.add(event.result);
  }
  const { changed, ...result } = applyMilestone(progress, event, Date.now());
  if (changed) saved = slot.write(progress);
  return { progress, ...result, saved };
}
