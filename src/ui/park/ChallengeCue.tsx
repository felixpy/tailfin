import { Button } from '@ui-sdk/react/button';
import type { FlightRuntime } from '@/contracts';
import type { AircraftActionStatus } from '@/gameplay/aircraft-action';
import type { RunView } from '@/gameplay/challenges/catalog';
import { swimLegM } from '@/gameplay/water-sports';
import { rhythmCopy } from '@/i18n/rhythm';
import { challengeCopy } from '@/i18n/challenges';
import { useUi } from '@/i18n/LanguageProvider';
import { HintKey } from './HintKey';
import { useInputHints } from '../use-input-source';
import { Keycap, usePress } from '../Keycap';
import { MoveCue } from '../MoveCue';
import './challenge.css';

type Props = { status: AircraftActionStatus; handle: FlightRuntime };

export function SwimCue({ status, handle }: Props) {
  const { locale, format } = useUi();
  const text = challengeCopy(locale);
  const diving = usePress('C', 'decrease');
  const rising = usePress('R', 'increase');
  const hint = status.challenge?.hint;
  const stroke = status.stroke;
  const change = hint === 'stroke' && !diving && !rising;
  const edge = status.pool?.rim && !status.depthM;
  return (
    <>
      {change ? (
        <Button
          aria-keyshortcuts="X"
          onClick={(event) => {
            if (event.detail) event.currentTarget.blur();
            handle.characterButton?.('technique', true);
            handle.characterButton?.('technique', false);
          }}
        >
          <HintKey hint="stroke" />
          {text.hint('stroke')}
        </Button>
      ) : (
        hint === 'swim' &&
        stroke && (
          <span className="tf-hint-action">
            <HintKey hint="swim" />
            {text.move(stroke) + ' · ' + format.number(swimLegM) + ' m'}
          </span>
        )
      )}
      <span className="tf-hint-action tf-depth-key">
        <HintKey hint="submerge" />
        {text.hint('submerge')}
      </span>
      {!edge && (
        <span className="tf-hint-action tf-depth-key">
          <HintKey hint="rise" />
          {text.hint('rise')}
        </span>
      )}
    </>
  );
}

export function LiveScore({
  run,
  rhythm,
}: {
  run: RunView;
  rhythm: AircraftActionStatus['rhythm'];
}) {
  const { locale, format } = useUi();
  const { label } = challengeCopy(locale);
  const { activity, score, seconds } = run;
  const clock = Math.floor(seconds + 1e-8);
  const digits = (n: number) => String(n).padStart(2, '0');
  const air = activity === 'wingsuit' || activity === 'skydive';
  const chain = rhythm?.streak ?? (air ? (run.chain ?? 0) : undefined);
  return (
    <dl className="tf-live-score">
      <div>
        <dt>{label('score')}</dt>
        <dd key={score}>{format.number(score)}</dd>
      </div>
      {chain !== undefined && (
        <div data-combo={chain > 0}>
          <dt>{rhythmCopy(locale)('chain')}</dt>
          <dd key={chain}>{format.number(chain)}</dd>
        </div>
      )}
      <div>
        <dt>{label('time')}</dt>
        <dd>
          {digits(Math.floor(clock / 60))}:{digits(clock % 60)}
        </dd>
      </div>
    </dl>
  );
}

export function ScorePulse({ run }: { run: RunView }) {
  const { locale, format } = useUi();
  const { event } = run;
  if (
    !event ||
    run.seconds - event.at > 1.65 ||
    !event.points ||
    run.finished ||
    run.activity === 'dive'
  )
    return null;
  const text = challengeCopy(locale);
  return (
    <output className="tf-reward" key={event.at + '-' + event.move}>
      <strong>+{format.number(event.points)}</strong>
      <span>{text.move(event.move)}</span>
      {event.chain > 1 && <b>×{1 + (event.chain - 1) * 0.25}</b>}
    </output>
  );
}
const view = { vista: 3, display: 2, port: 1 };
export function ChallengeCue({ status, handle }: Props) {
  const { locale, format } = useUi();
  const { gamepad, cap } = useInputHints();
  const text = challengeCopy(locale);
  const run = status.challenge;
  const hint = run?.hint;
  if (!run || run.finished || status.habitat || run.activity === 'dive') return null;
  if (run.activity === 'pool' && status.pool?.swimming)
    return <SwimCue handle={handle} status={status} />;
  if (!hint) return null;
  const label = text.hint(hint);
  if (hint === 'walk' || hint === 'window' || hint === 'gallery')
    return <MoveCue key={hint}>{label}</MoveCue>;
  if (hint === 'open') {
    const m = status.prompt?.altitudeM;
    if (!status.canDeploy || m === undefined) return null;
    return (
      <span className="tf-open-target" data-range={(m >= 1000 && m <= 1200) || undefined}>
        {format.number(Math.round(m))} m <small>{text.label('open')}</small>
      </span>
    );
  }
  if (hint === 'vista' || hint === 'display' || hint === 'port') {
    const slot = view[hint];
    if (status.views && !status.views.some((v) => v.id === slot)) return null;
    return (
      <Button onClick={() => handle.selectExperienceView?.(slot)} aria-keyshortcuts={String(slot)}>
        {gamepad ? (
          <Keycap keys="" pad="views">
            {cap('', 'views')}
          </Keycap>
        ) : (
          <Keycap keys={'Digit' + slot}>{slot}</Keycap>
        )}
        {label}
      </Button>
    );
  }
  if (hint === 'roll' || hint === 'trick' || hint === 'stroke') {
    return (
      <Button
        aria-keyshortcuts={hint === 'stroke' ? 'X' : 'ArrowRight J X'}
        onClick={(event) => {
          if (event.detail) event.currentTarget.blur();
          handle.characterButton?.('technique', true);
          handle.characterButton?.('technique', false);
        }}
      >
        <HintKey hint={hint} />
        {label}
      </Button>
    );
  }
  return (
    <span className="tf-hint-action">
      <HintKey hint={hint} />
      {label}
    </span>
  );
}
