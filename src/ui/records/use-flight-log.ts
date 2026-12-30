import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FLEET, type AircraftId } from '@/config/fleet.catalog';
import type { FlightRuntime, FlightSettings } from '@/contracts';
import type { AircraftActionStatus, ActionResult } from '@/gameplay/aircraft-action';
import { completedActivity, type ActivityResult, type Milestone } from '@/gameplay/achievements';
import type { RunResult } from '@/gameplay/challenges/catalog';
import { recordMilestone, recordRun } from '@/platform/storage/achievements';

type ReturnRoute = Pick<AircraftActionStatus, 'returnExperience'>;
export type RunSummary = ReturnType<typeof recordRun> & ReturnRoute & { run: RunResult };

export type JumpSummary = ReturnType<typeof recordMilestone> &
  ReturnRoute & {
    aircraft: AircraftId;
    result: ActionResult;
    score?: RunSummary;
  };

export function useFlightLog(
  { aircraft, cameraMode }: FlightSettings,
  status: AircraftActionStatus | null | undefined,
  handle: FlightRuntime,
  clean: boolean,
) {
  const result = clean ? undefined : status?.result;
  const latest = clean ? undefined : status?.lastRun;
  const last = useRef<ActionResult | undefined>(undefined);
  const [report, setReport] = useState<JumpSummary | null>(null);
  const receipt = useRef<RunSummary | undefined>(undefined);
  const [notice, setNotice] = useState<RunSummary | null>(null);
  const save = useCallback(
    (run: RunResult) => {
      if (receipt.current?.run !== run) receipt.current = { run, ...recordRun(aircraft, run) };
      return receipt.current;
    },
    [aircraft],
  );
  useLayoutEffect(() => {
    if (!latest || receipt.current?.run === latest || result) return;
    const summary = save(latest);
    if (latest.end === 'complete' || latest.score) setNotice(summary);
  }, [latest, result, save]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2800);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const bank = useCallback(() => {
    const before = handle.getAircraftAction?.();
    handle.endExperience?.();
    const run = handle.getAircraftAction?.()?.lastRun;
    if (
      clean ||
      !run ||
      !before?.challenge?.started ||
      run.activity !== before.challenge.activity ||
      (!before.challenge.finished && before.lastRun === run)
    )
      return null;
    setNotice(null);
    const summary = save(run);
    return before.returnExperience
      ? { ...summary, returnExperience: before.returnExperience }
      : summary;
  }, [clean, handle, save]);
  useLayoutEffect(() => {
    if (!result || last.current === result) return;
    last.current = result;
    const score =
      latest?.end === 'complete' &&
      (latest.activity === 'wingsuit' || latest.activity === 'skydive')
        ? save(latest)
        : undefined;
    setReport({
      aircraft,
      result,
      ...(status?.returnExperience && { returnExperience: status.returnExperience }),
      ...recordMilestone({ type: 'jump', aircraft, result }),
      ...(score && { score }),
    });
  }, [aircraft, result, latest, save, status?.returnExperience]);

  const finish = useCallback(() => {
    if (handle.triggerAircraftAction()) setReport(null);
  }, [handle]);
  const visit = useCallback(
    (event: Exclude<Milestone, { type: 'jump' }>) => {
      if (!clean) recordMilestone(event);
    },
    [clean],
  );
  const bridge =
    !!status &&
    !status.transitioning &&
    FLEET[aircraft].category === 'skypark' &&
    (status.following
      ? status.activeExperience === 'bridge' &&
        (status.phase === 'bridge' || status.phase === 'monitor')
      : cameraMode === 'cockpit');
  const cabin = aircraft === 'selene' && status?.phase === 'quarters';
  const windowView = cabin && status.atWindow;
  const lastActivity = useRef<ActivityResult['kind'] | undefined>(undefined);
  useEffect(() => {
    const activity = clean ? undefined : completedActivity(aircraft, status);
    if (activity && lastActivity.current !== activity.kind)
      recordMilestone({ type: 'activity', result: activity });
    lastActivity.current = activity?.kind;
  }, [aircraft, status, clean]);
  useEffect(() => {
    if (bridge) visit({ type: 'bridge', aircraft });
  }, [bridge, aircraft, visit]);
  useEffect(() => {
    if (cabin) visit({ type: 'quarters' });
  }, [cabin, visit]);
  useEffect(() => {
    if (windowView) visit({ type: 'window' });
  }, [windowView, visit]);
  const photo = useCallback(() => visit({ type: 'photo' }), [visit]);
  const replaying =
    status?.challenge &&
    !status.challenge.finished &&
    status.challenge.activity === notice?.run.activity;
  return { report, finish, photo, notice: replaying ? null : notice, bank };
}
