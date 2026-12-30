import type { CSSProperties } from 'react';
import type { FlightRuntime } from '@/contracts';
import type { AircraftActionStatus } from '@/gameplay/aircraft-action';
import type { Verdict } from '@/gameplay/challenges/rhythm';
import { deckCopy } from '@/i18n/deck';
import { useUi } from '@/i18n/LanguageProvider';
import { rhythmCopy } from '@/i18n/rhythm';
import { BeatLane } from './BeatLane';
import './rhythm.css';

type Props = { handle: FlightRuntime; status: AircraftActionStatus };

function Stamp({
  hit,
  status,
  compact,
}: {
  hit: Verdict;
  status: AircraftActionStatus;
  compact: boolean;
}) {
  const { locale, format } = useUi();
  const text = rhythmCopy(locale);
  const { trick, grade, streak, reason } = hit;
  const award = status.challenge?.trickAward;
  const points =
    trick === 'twistingDive'
      ? (status.divePoints ?? 0)
      : award?.id === hit.id
        ? award.points
        : hit.points;
  const move =
    trick === 'twistingDive' && status.diveForm ? deckCopy(locale)(status.diveForm) : text(trick);
  return (
    <output className="tf-verdict" data-grade={grade}>
      <strong>{text(grade)}</strong>
      {grade !== 'miss' && points > 0 && <b>+{format.number(points)}</b>}
      {!compact && (
        <span>
          {move}
          {reason && <em>{text(reason)}</em>}
          {streak > 1 && (
            <b>
              {streak} {text('chain')}
            </b>
          )}
        </span>
      )}
    </output>
  );
}

export function RhythmCue({ status, handle }: Props) {
  const { locale } = useUi();
  const text = rhythmCopy(locale);
  const view = status.rhythm;
  if (!view || status.diveStage === 'ready') return null;
  const { last, phrase, clock, moving } = view;
  const next = phrase?.notes[view.index];
  const fall = status.fellFromBar || (view.fallRisk && !next && last?.grade === 'miss');
  const age = last ? clock - last.at : -1;
  const lifetime = next ? 0.74 : 1.28;
  const show = last && age >= 0 && age < lifetime;
  const active =
    status.phase === 'swing' ||
    status.phase === 'flight' ||
    status.diveStage === 'trim' ||
    status.diveStage === 'hold' ||
    status.diveStage === 'release' ||
    (status.trampoline &&
      (status.phase === 'fall' || status.phase === 'rebound' || status.phase === 'compression'));
  if (!next && !show && !fall && (!active || status.diveForm === 'layout')) return null;
  return (
    <div
      className="tf-rhythm"
      data-combined={(show && !!next) || undefined}
      data-aerial={!!status.aerial || undefined}
      style={
        show && !fall && !next
          ? ({ '--grade-opacity': Math.min(1, (lifetime - age) / 0.17) } as CSSProperties)
          : undefined
      }
      data-state={next ? 'play' : show || fall ? 'score' : moving ? 'move' : 'rest'}
    >
      <BeatLane phrase={phrase} view={view} handle={handle} form={status.diveForm} />
      {fall ? (
        <output className="tf-verdict" data-grade="miss">
          <strong>{text('miss')}</strong>
          <span>{text('fall')}</span>
        </output>
      ) : (
        show && <Stamp key={last.id} hit={last} status={status} compact={!!next} />
      )}
    </div>
  );
}
