import type { ActionResult, AircraftActionStatus } from './aircraft-action';
import type { RunLog } from './challenges/log';
import { diveForms, type DiveForm } from './water-sports';

export const awards = [
  'first',
  'both',
  'fleet',
  'exits',
  'manual',
  'precision',
  'distance',
  'ten',
  'bridges',
  'quarters',
  'window',
  'photo',
] as const;

export type Award = (typeof awards)[number];
export type Milestone =
  | { type: 'jump'; aircraft: string; result: ActionResult }
  | { type: 'activity'; result: ActivityResult }
  | { type: 'bridge'; aircraft: string }
  | { type: 'quarters' | 'window' | 'photo' };

export const carriers: readonly string[] = ['sky-gate', 'corona', 'nadir'];
export const launchSites: readonly string[] = carriers.flatMap((id) => [id + ':0', id + ':1']);
export const modes = ['wing', 'dive'] as const;

export const measures = ['trampolineScore', 'swingSpeedMps'] as const;
type Measure = (typeof measures)[number];
type Dive = { score: number; errorDeg: number };
export type ActivityResult =
  | { kind: 'platform'; form?: DiveForm; value: Dive }
  | { kind: 'station'; value: string }
  | { kind: Measure; value: number };

export interface ActivityRecords extends Partial<Record<Measure, number>> {
  platform?: Dive;
  figures?: Partial<Record<DiveForm, Dive>>;
  stations: string[];
}

export interface Progress {
  unlocked: Partial<Record<Award, number>>;
  jumps: number;
  best: { wing: number; dive: number };
  modes: (typeof modes)[number][];
  exits: string[];
  bridges: string[];
  activities?: ActivityRecords;
  runs?: RunLog;
}

export function diveEntry(score: unknown, errorDeg: unknown): Dive | undefined {
  if (
    typeof score === 'number' &&
    Number.isInteger(score) &&
    score >= 0 &&
    score <= 100 &&
    typeof errorDeg === 'number' &&
    Number.isFinite(errorDeg) &&
    errorDeg >= 0 &&
    errorDeg <= 180
  )
    return { score, errorDeg };
  return undefined;
}

export function validMeasure(kind: Measure, value: unknown): value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  return value > 0 && (kind === 'swingSpeedMps' ? value <= 150 : Number.isSafeInteger(value));
}

export function completedActivity(
  aircraft: string,
  status: AircraftActionStatus | null | undefined,
): ActivityResult | undefined {
  if (!status?.following) return;
  const { activeExperience, phase, destination } = status;
  if (aircraft === 'selene') {
    if (activeExperience === 'dive' && phase === 'finish') {
      const value = diveEntry(status.diveScore, status.entryErrorDeg);
      if (value) {
        const form = status.diveForm;
        return form && diveForms.includes(form)
          ? { kind: 'platform', form, value }
          : { kind: 'platform', value };
      }
    }
    if (
      activeExperience === 'elevator' &&
      phase === 'docked' &&
      destination &&
      carriers.includes(destination)
    )
      return { kind: 'station', value: destination };
  }
  if (!carriers.includes(aircraft)) return;
  if (
    activeExperience === 'swing' &&
    phase === 'complete' &&
    validMeasure('swingSpeedMps', status.swingSpeedMps)
  )
    return { kind: 'swingSpeedMps', value: status.swingSpeedMps };
  if (
    activeExperience === 'bungee' &&
    (phase === 'complete' || phase === 'net') &&
    validMeasure('trampolineScore', status.trampoline?.score)
  )
    return { kind: 'trampolineScore', value: status.trampoline.score };
  return undefined;
}

function updateActivities(records: ActivityRecords, event: ActivityResult): boolean {
  const { kind, value } = event;
  if (kind === 'station') {
    if (!carriers.includes(value) || records.stations.includes(value)) return false;
    records.stations.push(value);
  } else if (kind === 'platform') {
    const improves = (best?: Dive) =>
      !best ||
      value.score > best.score ||
      (value.score === best.score && value.errorDeg < best.errorDeg);
    const overall = improves(records.platform);
    if (overall) records.platform = value;
    if (event.form && diveForms.includes(event.form) && improves(records.figures?.[event.form])) {
      (records.figures ??= {})[event.form] = value;
      return true;
    }
    return overall;
  } else {
    const best = records[kind];
    if (best !== undefined && value <= best) return false;
    records[kind] = value;
  }
  return true;
}

function count(value: number, target: number) {
  return { value: Math.min(value, target), target };
}

export function progressOf(log: Progress, id: Award): { value: number; target: number } {
  switch (id) {
    case 'first':
      return count(log.jumps, 1);
    case 'both':
      return count(log.modes.length, modes.length);
    case 'fleet':
      return count(new Set(log.exits.map((site) => site.split(':')[0])).size, carriers.length);
    case 'exits':
      return count(log.exits.length, launchSites.length);
    case 'distance':
      return count(log.best.wing, 5000);
    case 'ten':
      return count(log.jumps, 10);
    case 'bridges':
      return count(log.bridges.length, carriers.length);
    case 'manual':
    case 'precision':
    case 'quarters':
    case 'window':
    case 'photo':
      return count(Number(log.unlocked[id] !== undefined), 1);
  }
}

export function applyMilestone(log: Progress, event: Milestone, now: number) {
  const earned: Award[] = [];
  let personalBest = false;
  let previousBest = 0;

  function unlock(id: Award) {
    if (log.unlocked[id] !== undefined) return;
    earned.push(id);
    log.unlocked[id] = now;
  }

  function check(id: Award) {
    const { value, target } = progressOf(log, id);
    if (value === target) unlock(id);
  }

  let changed = false;
  if (event.type === 'jump') {
    const { wingsuit, exit, distanceM, automatic, deploymentM } = event.result;
    const mode = wingsuit ? 'wing' : 'dive';
    const site = event.aircraft + ':' + exit;
    log.jumps = Math.min(log.jumps + 1, Number.MAX_SAFE_INTEGER);
    changed = true;
    if (!log.modes.includes(mode)) log.modes.push(mode);
    if (launchSites.includes(site) && !log.exits.includes(site)) log.exits.push(site);
    previousBest = log.best[mode];
    personalBest = Number.isFinite(distanceM) && distanceM > previousBest;
    if (personalBest) log.best[mode] = distanceM;
    check('first');
    check('both');
    check('fleet');
    check('exits');
    if (!automatic && deploymentM !== null && Number.isFinite(deploymentM) && deploymentM > 0) {
      unlock('manual');
      if (deploymentM >= 1000 && deploymentM <= 1200) unlock('precision');
    }
    check('distance');
    check('ten');
  } else if (event.type === 'activity') {
    const records = log.activities ?? { stations: [] };
    changed = updateActivities(records, event.result);
    if (changed) log.activities = records;
  } else if (event.type === 'bridge') {
    if (carriers.includes(event.aircraft) && !log.bridges.includes(event.aircraft)) {
      log.bridges.push(event.aircraft);
      changed = true;
      check('bridges');
    }
  } else {
    unlock(event.type);
    changed = earned.length > 0;
  }
  return { earned, personalBest, previousBest, changed };
}
