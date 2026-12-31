import { useEffect, useState } from 'react';
import type { FlightRuntime } from '@/contracts';
import type { AircraftActionStatus } from '@/gameplay/aircraft-action';
import type { RhythmView } from '@/gameplay/challenges/rhythm';

type Props = { handle: FlightRuntime; status: AircraftActionStatus };

export function useRhythmStatus({ handle, status }: Props, enabled = true) {
  const [sample, setSample] = useState<AircraftActionStatus>();
  const id = status.activeExperience;
  useEffect(() => {
    if (!enabled || !handle.getAircraftAction || !window.requestAnimationFrame) return;
    let frame = 0;
    let previous: RhythmView | undefined;
    let form: AircraftActionStatus['diveForm'];
    let score: number | undefined;
    const poll = () => {
      frame = window.requestAnimationFrame(poll);
      const next = handle.getAircraftAction();
      if (!next || next.activeExperience !== id) return;
      const r = next.rhythm;
      if (
        r &&
        previous &&
        form === next.diveForm &&
        score === next.challenge?.score &&
        r.streak === previous.streak &&
        r.clock === previous.clock &&
        r.held === previous.held &&
        r.fallRisk === previous.fallRisk &&
        r.index === previous.index &&
        r.partial === previous.partial &&
        r.grade === previous.grade &&
        r.last?.id === previous.last?.id &&
        r.phrase?.trick === previous.phrase?.trick &&
        r.moving === previous.moving
      )
        return;
      if (r || previous) setSample(next);
      form = next.diveForm;
      score = next.challenge?.score;
      previous = r;
    };
    frame = window.requestAnimationFrame(poll);
    return () => window.cancelAnimationFrame(frame);
  }, [enabled, handle, id]);
  if (!enabled || !sample || sample.activeExperience !== id) return status;
  if (status.diveStage === 'ready') return sample.diveStage === 'ready' ? sample : status;
  if (sample.diveStage === 'ready' || sample.diveForm !== status.diveForm) return status;
  return (sample.rhythm?.clock ?? 0) >= (status.rhythm?.clock ?? 0) ? sample : status;
}
