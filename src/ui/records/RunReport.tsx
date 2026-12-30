import { Button } from '@ui-sdk/react/button';
import { Check, RotateCcw } from 'lucide-react';
import { useId } from 'react';
import { APP_KEYS, FLIGHT_KEYS } from '@/config/flight-controls';
import { moves, type RunResult } from '@/gameplay/challenges/catalog';
import { useUi } from '@/i18n/LanguageProvider';
import { elapsedSeconds } from '../flight-instruments';
import { challengeCopy } from '@/i18n/challenges';
import { directions, moveFocus, useMenuPad } from '../park/park-navigation';
import { usePausedDialog } from '../use-paused-dialog';
import type { RunSummary } from './use-flight-log';
import './run.css';

export function MoveList({ run }: { run: RunResult }) {
  const { locale, format } = useUi();
  const text = challengeCopy(locale);
  if (!Object.keys(run.moves).length) return <p className="tf-flight-tag">{text.label('empty')}</p>;
  return (
    <dl className="tf-jump-stats" aria-label={text.label('moves')}>
      {moves.map((move) => {
        const tally = run.moves[move];
        return (
          tally && (
            <div key={move}>
              <dt>
                {text.move(move)} {tally.count > 1 && <small>×{format.number(tally.count)}</small>}
              </dt>
              <dd>+{format.number(tally.points)}</dd>
            </div>
          )
        );
      })}
    </dl>
  );
}

export function RunNotice({ summary }: { summary: RunSummary }) {
  const { format, locale } = useUi();
  const text = challengeCopy(locale);
  const { run, firstMastery, personalBest, saved } = summary;
  const kind = !saved ? 'temporary' : firstMastery ? 'first' : personalBest ? 'newBest' : 'saved';
  return (
    <output className="tf-run-notice">
      <strong>
        {format.number(run.score)} {text.label('points')}
      </strong>
      <span>
        {text.name(run.activity)} · {text.label(kind)}
      </span>
    </output>
  );
}

export function RunReport({
  summary,
  close,
  replay,
}: {
  summary: RunSummary;
  close: () => void;
  replay: (() => void) | undefined;
}) {
  const { format, locale } = useUi();
  const text = challengeCopy(locale);
  const { modal } = usePausedDialog();
  const title = useId();
  useMenuPad(modal, close, true);
  const { run, firstMastery, saved, previousBest, personalBest } = summary;
  return (
    <dialog
      ref={modal}
      className="tf-ui tf-debrief"
      aria-labelledby={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => {
        if (
          e.defaultPrevented ||
          e.altKey ||
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          e.nativeEvent.isComposing
        )
          return;
        const direction = directions[e.code] ?? directions[e.key];
        if (direction) moveFocus(e.currentTarget, direction);
        else if (e.code === APP_KEYS.back || e.key === 'Backspace') {
          if (!e.repeat) close();
        } else if (e.code === FLIGHT_KEYS.aircraftAction && e.target instanceof HTMLButtonElement) {
          if (!e.repeat) e.target.click();
        } else return;
        e.stopPropagation();
        e.preventDefault();
      }}
    >
      <div className="tf-debrief-body">
        <header>
          <h1 id={title}>{text.name(run.activity)}</h1>
          <span>{elapsedSeconds(run.seconds, format.number)}</span>
        </header>
        <p className="tf-flight-tag">
          {text.label(run.end)} · {text.label(saved ? 'saved' : 'temporary')}
        </p>
        <div className="tf-jump-range">
          <div>
            <span>{text.label(personalBest ? 'newBest' : 'score')}</span>
            <strong>
              {format.number(run.score)}
              <small> {text.label('points')}</small>
            </strong>
          </div>
          {previousBest > 0 && !personalBest && (
            <div className="tf-jump-best">
              <span>{text.label('best')}</span>
              <strong>{format.number(previousBest)}</strong>
            </div>
          )}
        </div>
        <MoveList run={run} />
        <div className="tf-run-goal" data-cleared={run.mastered || undefined}>
          <strong>{text.label(firstMastery ? 'first' : run.mastered ? 'clear' : 'next')}</strong>
          <span>{text.goal(run.activity)}</span>
        </div>
        <div className="tf-run-actions">
          <Button className="tf-return" onClick={close}>
            <Check size={16} />
            {text.label(summary.returnExperience ? 'backToSwing' : 'done')}
          </Button>
          {replay && (
            <Button className="tf-return" onClick={replay}>
              <RotateCcw size={16} />
              {text.label('again')}
            </Button>
          )}
        </div>
      </div>
    </dialog>
  );
}
