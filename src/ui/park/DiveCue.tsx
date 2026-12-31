import { Button } from '@ui-sdk/react/button';
import { HoldKey } from '../HoldKey';
import type { FlightRuntime } from '@/contracts';
import type { AircraftActionStatus } from '@/gameplay/aircraft-action';
import { diveDifficulty } from '@/gameplay/water-sports';
import { challengeCopy } from '@/i18n/challenges';
import { deckCopy } from '@/i18n/deck';
import { useUi } from '@/i18n/LanguageProvider';
import { useRhythmStatus } from './use-rhythm-status';
import { BeatStrip } from './BeatKey';
import { HintKey } from './HintKey';
import { SPORT_PAD } from '@/config/flight-controls';
import { usePress } from '../Keycap';

function Fold({ handle, release }: { handle: FlightRuntime; release: boolean }) {
  const { locale } = useUi();
  const down = usePress('ArrowRight J X RMB', SPORT_PAD.trick);
  const text = challengeCopy(locale).hint(release ? 'release' : 'hold');
  return (
    <HoldKey
      shortcut="ArrowRight J X"
      secondary
      label={text}
      down={down}
      hold={() => {
        handle.characterButton?.('technique', true);
        return () => handle.characterButton?.('technique', false);
      }}
    >
      <HintKey hint="hold" />
      {text}
    </HoldKey>
  );
}
type Props = { status: AircraftActionStatus; handle: FlightRuntime };

function DivePreview(props: Props) {
  const { locale } = useUi();
  const deck = deckCopy(locale);
  const text = challengeCopy(locale);
  const status = useRhythmStatus(props);
  const { handle } = props;
  const form = status.diveForm;
  if (!form) return null;
  const difficulty = diveDifficulty[form];
  return (
    <div className="tf-dive-preview">
      <Button
        aria-keyshortcuts="X"
        aria-label={deck('form') + ' · ' + deck(form)}
        onClick={(event) => {
          if (event.detail) event.currentTarget.blur();
          handle.characterButton?.('technique', true);
          handle.characterButton?.('technique', false);
        }}
      >
        <HintKey hint="form" />
        {deck(form)}
        <small>
          {text.label(form === 'layout' ? 'easy' : form === 'pike' ? 'medium' : 'hard')} ×
          {difficulty.toFixed(1)}
        </small>
      </Button>
      {status.rhythm?.phrase && <BeatStrip phrase={status.rhythm.phrase} />}
    </div>
  );
}

export function DiveCue({ status, handle }: Props) {
  const { locale, format } = useUi();
  const deck = deckCopy(locale);
  const text = challengeCopy(locale);
  const {
    diveForm: form,
    diveStage: stage,
    diveScore,
    divePoints,
    entryErrorDeg,
    diveCompletion,
  } = status;
  if (!form || !stage) return null;
  if (stage === 'ready') return <DivePreview status={status} handle={handle} />;
  const difficulty = diveDifficulty[form];
  if (stage === 'hold' || stage === 'release') {
    if (
      status.rhythm?.phrase ||
      status.rhythm?.grade === 'miss' ||
      status.rhythm?.last?.grade === 'miss'
    )
      return null;
    return <Fold handle={handle} release={stage === 'release' || !!status.rhythm?.held} />;
  }
  if (stage === 'trim') {
    const angle = status.trimDeg ?? 0;
    const aim = Math.abs(angle) <= 3 ? 'line' : angle > 0 ? 'trimUp' : 'trimDown';
    return (
      <span className="tf-hint-action" data-aligned={aim === 'line' || undefined}>
        <HintKey hint={aim} />
        {text.hint(aim)} <b>{Math.abs(angle)}°</b>
      </span>
    );
  }
  return (
    <output className="tf-dive-result">
      <strong>
        {format.number(divePoints ?? 0)} {text.label('points')}
      </strong>
      <span>
        {diveCompletion === 0
          ? text.label('miss')
          : text.move('entry') + ' ' + diveScore + ' / 100'}
      </span>
      <span>
        {deck(form)} ×{difficulty.toFixed(1)}
      </span>
      {status.diveTiming && <span>{deck(status.diveTiming)}</span>}
      <span>{entryErrorDeg}°</span>
    </output>
  );
}
