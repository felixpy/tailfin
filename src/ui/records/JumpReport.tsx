import { useInputHints } from '@/ui/use-input-source';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@ui-sdk/react/button';
import { useFlightContext } from '@engine/core/FlightContext';
import { aircraftName } from '@/config/fleet.catalog';
import { APP_KEYS, FLIGHT_KEYS, keycap } from '@/config/flight-controls';
import { useUi } from '@/i18n/LanguageProvider';
import { dpadDirection, pollGamepadState, sameGamepad } from '@/simulation/gamepad-input';
import { jumpSpeed } from '../flight-instruments';
import type { JumpSummary } from './use-flight-log';
import './records.css';
import { challengeCopy } from '@/i18n/challenges';
import { MoveList } from './RunReport';

function duration(time: number) {
  const seconds = Math.round(time);
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

function Profile({ result }: Pick<JumpSummary, 'result'>) {
  const { format } = useUi();
  const seconds = (value: number) => format.number(Math.round(value)) + ' s';
  const { profile, durationS, deploymentM, deploymentS } = result;
  if (!profile || profile.length < 2 || durationS <= 0) return null;
  const peak = Math.max(...profile.map(([, h]) => h), deploymentM ?? 0, 1);
  const x = (s: number) => 3 + (394 * s) / durationS;
  const y = (h: number) => 70 - (64 * h) / peak;
  const line = profile.map(([s, h]) => x(s) + ',' + y(h)).join(' ');
  const opening = deploymentM !== null && deploymentS !== undefined;
  return (
    <svg className="tf-jump-profile" viewBox="0 -16 400 108" aria-hidden="true" fill="none">
      <path d="M3 6H397 M3 38H397 M3 70H397" stroke="currentColor" opacity=".16" />
      <path d="M101.5 6V70 M200 6V70 M298.5 6V70" stroke="currentColor" opacity=".11" />
      <polyline stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" points={line} />
      {opening && (
        <g transform={'translate(' + x(deploymentS) + ' 0)'}>
          <path d="M0 4V72" stroke="currentColor" strokeDasharray="2 3" opacity=".6" />
          <circle cy={y(deploymentM)} r="3.2" fill="currentColor" />
          {deploymentS > durationS * 0.18 && deploymentS < durationS * 0.82 && (
            <text y="87" textAnchor="middle">
              {seconds(deploymentS)}
            </text>
          )}
        </g>
      )}
      <circle cx="397" cy={y(profile[profile.length - 1]![1])} r="2.1" fill="currentColor" />
      <text x="3" y="87">
        {seconds(0)}
      </text>
      <text x="397" y="87" textAnchor="end">
        {seconds(durationS)}
      </text>
      <text x="3" y="-4">
        {format.number(Math.round(peak)) + ' m'} AGL
      </text>
    </svg>
  );
}

export function JumpReport({ report, close }: { report: JumpSummary; close: () => void }) {
  const { t, locale, format } = useUi();
  const { viewportControls } = useFlightContext();
  const modal = useRef<HTMLDialogElement>(null);
  const { aircraft, result, previousBest, personalBest, progress, earned, saved } = report;
  const meters = (value: number) => format.number(Math.round(value)) + ' m';
  const { cap } = useInputHints();
  const finishM = result.profile?.at(-1)?.[1];
  const text = challengeCopy(locale);
  useLayoutEffect(() => {
    const dialog = modal.current!;
    const paused = viewportControls.state.paused;
    dialog.showModal();
    viewportControls.setPaused(true);
    return () => {
      dialog.close();
      viewportControls.setPaused(paused);
    };
  }, [viewportControls]);
  useEffect(() => {
    let last = pollGamepadState();
    let frame = 0;
    function poll() {
      const pad = pollGamepadState();
      if (
        pad &&
        sameGamepad(pad, last) &&
        (dpadDirection(pad, last) === 'down' ||
          (report.returnExperience && !last.flaps && pad.flaps)) &&
        !pad.dpadYaw &&
        document.hasFocus()
      ) {
        close();
        return;
      }
      last = pad;
      frame = requestAnimationFrame(poll);
    }
    frame = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(frame);
  }, [close, report.returnExperience]);

  return (
    <dialog
      className="tf-ui tf-debrief"
      ref={modal}
      aria-label={t('records.jump')}
      onCancel={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (
          (e.code === FLIGHT_KEYS.aircraftAction ||
            (report.returnExperience && (e.code === APP_KEYS.back || e.key === 'Backspace'))) &&
          !e.repeat &&
          !e.ctrlKey &&
          !e.altKey &&
          !e.metaKey &&
          !e.nativeEvent.isComposing
        ) {
          e.preventDefault();
          close();
        }
      }}
    >
      <div className="tf-debrief-body">
        <header>
          <h1>{t('records.report')}</h1>
          <span>#{String(progress.jumps).padStart(3, '0')}</span>
        </header>
        <p className="tf-flight-tag">
          {aircraftName(aircraft, locale)} · {t(result.wingsuit ? 'records.wing' : 'records.dive')}{' '}
          ·{' '}
          {report.returnExperience
            ? text.name(report.returnExperience)
            : t('records.exit') + ' 0' + (result.exit + 1)}
        </p>
        <div className="tf-jump-range">
          <div>
            <span>
              {t('records.range')}
              {personalBest && (
                <>
                  {' '}
                  · <span>{t('records.newBest')}</span>
                </>
              )}
            </span>
            <strong>
              {format.number(Math.floor(result.distanceM))}
              <small> m</small>
            </strong>
          </div>
          {previousBest > 0 && (
            <div className="tf-jump-best">
              <span>{t(personalBest ? 'records.previous' : 'records.best')}</span>
              <strong>{meters(Math.floor(previousBest))}</strong>
            </div>
          )}
        </div>
        {report.score && (
          <details className="tf-score-details">
            <summary>
              {format.number(report.score.run.score)} {text.label('points')}
              {report.score.firstMastery
                ? ' · ' + text.label('first')
                : report.score.personalBest
                  ? ' · ' + text.label('newBest')
                  : ''}
            </summary>
            <MoveList run={report.score.run} />
          </details>
        )}
        <Profile result={result} />
        <dl className="tf-jump-stats">
          <div>
            <dt>{t('records.duration')}</dt>
            <dd>{duration(result.durationS)}</dd>
          </div>
          <div>
            <dt>{t('records.speed')}</dt>
            <dd>{jumpSpeed(result.maxSpeedMps, format.number)}</dd>
          </div>
          <div>
            <dt>{t('records.drop')}</dt>
            <dd>{meters(result.dropM)}</dd>
          </div>
          <div>
            <dt>
              {t(
                result.deploymentM === null
                  ? 'records.deployment'
                  : result.automatic
                    ? 'records.auto'
                    : 'records.manualOpen',
              )}
            </dt>
            <dd>{result.deploymentM === null ? '—' : meters(result.deploymentM) + ' AGL'}</dd>
          </div>
          {finishM !== undefined && (
            <div>
              <dt>{t('records.finish')}</dt>
              <dd>{meters(finishM)} AGL</dd>
            </div>
          )}
        </dl>
        {earned.length > 0 && (
          <div className="tf-jump-entries">
            <span>{t('records.title')}</span>
            <ul>
              {earned.map((id) => (
                <li key={id} title={t(`records.${id}Hint`)}>
                  {t(`records.${id}`)}
                </li>
              ))}
            </ul>
          </div>
        )}
        {!saved && <p className="tf-save-warning">{t('records.sessionOnly')}</p>}
        <Button
          className="tf-return"
          aria-keyshortcuts={keycap(FLIGHT_KEYS.aircraftAction)}
          onClick={close}
        >
          <ArrowLeft size={16} />
          {report.returnExperience ? text.label('backToSwing') : t('records.return')}
          <kbd aria-hidden="true">{cap(keycap(FLIGHT_KEYS.aircraftAction), 'aircraftAction')}</kbd>
        </Button>
      </div>
    </dialog>
  );
}
