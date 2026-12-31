import { useState } from 'react';
import { aircraftModel, FLEET, type AircraftId } from '@/config/fleet.catalog';
import {
  awards,
  carriers,
  modes,
  progressOf,
  type Award,
  type Progress,
} from '@/gameplay/achievements';
import { readProgress } from '@/platform/storage/achievements';
import { useUi } from '@/i18n/LanguageProvider';
import { elapsedSeconds, jumpSpeed } from '../flight-instruments';
import { diveForms } from '@/gameplay/water-sports';
import { deckCopy } from '@/i18n/deck';
import { moves, parkActivities } from '@/gameplay/challenges/catalog';
import type { RunLog } from '@/gameplay/challenges/log';
import { challengeCopy } from '@/i18n/challenges';
import './records.css';

const sections = [
  ['training', ['first', 'both', 'fleet', 'exits']],
  ['mastery', ['manual', 'precision', 'distance', 'ten']],
  ['explore', ['bridges', 'quarters', 'window', 'photo']],
] as const;

function ActivityRecords({ log }: { log: Progress }) {
  const { t, format, locale } = useUi();
  const { platform, figures, swingSpeedMps, trampolineScore, stations = [] } = log.activities ?? {};
  const copy = deckCopy(locale);
  const stops = stations.map((id) =>
    Object.hasOwn(FLEET, id) ? aircraftModel(id as AircraftId, locale) : id,
  );
  const entries = [
    [
      'platform',
      platform &&
        format.number(platform.score) + ' / 100 · ' + format.number(platform.errorDeg) + '°',
    ],
    ['trampoline', trampolineScore === undefined ? undefined : format.number(trampolineScore)],
    ['swing', swingSpeedMps === undefined ? undefined : jumpSpeed(swingSpeedMps, format.number)],
    ['elevator', format.number(stops.length) + ' / ' + format.number(carriers.length)],
  ] as const;
  return (
    <section className="tf-log-section">
      <h2>{t('records.activities')}</h2>
      <ul>
        {entries.map(([id, value]) => (
          <li key={id}>
            <h3>{t(`records.${id}`)}</h3>
            <p>
              {t(`records.${id}Hint`)}
              {id === 'platform' && figures && (
                <span className="tf-log-figures">
                  {diveForms.map((form) => {
                    const score = figures[form];
                    if (!score) return null;
                    return (
                      <span key={form}>
                        {copy(form)} <strong>{format.number(score.score)}</strong>
                      </span>
                    );
                  })}
                </span>
              )}
              {id === 'elevator' && stops.length > 0 && ' · ' + stops.join(' · ')}
            </p>
            <span
              className="tf-log-value"
              data-recorded={id === 'elevator' ? stops.length > 0 : value !== undefined}
            >
              {value ?? <span aria-label={t('records.noRecord')}>—</span>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Remaining({ id, log }: { id: Award; log: Progress }) {
  const { locale, t } = useUi();
  const missing: string[] = [];
  if (id === 'both') {
    for (const mode of modes) {
      if (!log.modes.includes(mode)) missing.push(t(`records.${mode}`));
    }
  } else if (id === 'exits' || id === 'fleet' || id === 'bridges') {
    for (const key of carriers) {
      const ship = Object.hasOwn(FLEET, key) ? aircraftModel(key as AircraftId, locale) : key;
      if (id === 'exits') {
        const exits = [0, 1].filter((n) => !log.exits.includes(key + ':' + n));
        if (exits.length) missing.push(ship + ' ' + exits.map((n) => '0' + (n + 1)).join(' / '));
      } else {
        const visited =
          id === 'bridges'
            ? log.bridges.includes(key)
            : log.exits.some((site) => site.startsWith(key + ':'));
        if (!visited) missing.push(ship);
      }
    }
  }
  if (!missing.length) return null;
  return (
    <small className="tf-log-remaining">
      {t('records.locked')} · {missing.join(' · ')}
    </small>
  );
}

function RunRecords({ log }: { log: RunLog }) {
  const { format, locale } = useUi();
  const text = challengeCopy(locale);
  const when = new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return (
    <>
      <section className="tf-log-section">
        <h2>
          {text.label('goals')}
          <small>
            {Object.keys(log.mastered).length} / {parkActivities.length}
          </small>
        </h2>
        <ul>
          {parkActivities.map((id) => {
            const best = log.best[id];
            return (
              <li key={id}>
                <h3>{text.name(id)}</h3>
                <p>
                  {text.goal(id)}
                  {log.mastered[id] !== undefined && (
                    <small className="tf-log-remaining">
                      {text.label('clear')} · {when.format(log.mastered[id])}
                    </small>
                  )}
                </p>
                <span
                  className="tf-log-value"
                  title={text.label('best')}
                  data-recorded={best !== undefined}
                >
                  {best === undefined ? '—' : format.number(best) + ' ' + text.label('points')}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      {log.recent.length > 0 && (
        <section className="tf-log-section">
          <h2>{text.label('history')}</h2>
          <ul>
            {log.recent.map((entry, index) => (
              <li key={entry.at + '-' + index}>
                <h3>
                  {text.name(entry.activity)}
                  <small className="tf-log-remaining">{text.label(entry.end)}</small>
                </h3>
                <details>
                  <summary>
                    {when.format(entry.at)} ·{' '}
                    {Object.hasOwn(FLEET, entry.aircraft)
                      ? aircraftModel(entry.aircraft as AircraftId, locale)
                      : entry.aircraft}
                  </summary>
                  <p>
                    {elapsedSeconds(entry.seconds, format.number)}
                    {entry.distanceM >= 1 &&
                      ' · ' + format.number(Math.round(entry.distanceM)) + ' m'}
                    {entry.topSpeedMps > 0 && ' · ' + jumpSpeed(entry.topSpeedMps, format.number)}
                    {entry.bestChain > 1 && ' · ' + text.label('chain') + ' ' + entry.bestChain}
                  </p>
                  <span className="tf-log-figures">
                    {moves.map((id) => {
                      const move = entry.moves[id];
                      return (
                        move && (
                          <span key={id}>
                            {text.move(id)}
                            {move.count > 1 && ' ×' + move.count}{' '}
                            <strong>+{format.number(move.points)}</strong>
                          </span>
                        )
                      );
                    })}
                  </span>
                </details>
                <span className="tf-log-value" data-recorded="true">
                  {format.number(entry.score)} {text.label('points')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export function Records() {
  const { t, format, locale } = useUi();
  const [log] = useState(readProgress);
  const completed = (id: Award) => log.unlocked[id] !== undefined;
  const date = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' });
  const fraction = (n: number, of: number) => (
    <>
      {format.number(Math.floor(n))}
      <span className="tf-log-target"> / {format.number(of)}</span>
    </>
  );

  return (
    <section className="tf-log" aria-label={t('records.title')}>
      <dl className="tf-log-summary">
        <div>
          <dt>{t('records.total')}</dt>
          <dd>{format.number(log.jumps)}</dd>
        </div>
        {modes.map((mode) => (
          <div key={mode}>
            <dt>
              {t(`records.${mode}`)} · {t('records.best')}
            </dt>
            <dd>
              {log.modes.includes(mode) ? (
                <>
                  {format.number(Math.floor(log.best[mode]))}
                  <small> m</small>
                </>
              ) : (
                <span title={t('records.noRecord')} aria-label={t('records.noRecord')}>
                  —
                </span>
              )}
            </dd>
          </div>
        ))}
        <div>
          <dt>{t('records.unlocked')}</dt>
          <dd>{fraction(awards.filter(completed).length, awards.length)}</dd>
        </div>
      </dl>
      <ActivityRecords log={log} />
      {log.runs && <RunRecords log={log.runs} />}
      {sections.map(([group, entries]) => (
        <section className="tf-log-section" key={group}>
          <h2>
            {t(`records.${group}`)}
            <small>{fraction(entries.filter(completed).length, entries.length)}</small>
          </h2>
          <ul>
            {entries.map((id) => {
              const time = log.unlocked[id];
              const { value, target } = progressOf(log, id);
              return (
                <li key={id} data-earned={time !== undefined}>
                  <h3>{t(`records.${id}`)}</h3>
                  <p>
                    {t(`records.${id}Hint`)}
                    {time === undefined && value > 0 && <Remaining id={id} log={log} />}
                  </p>
                  {time !== undefined ? (
                    <time dateTime={new Date(time).toISOString()} title={t('records.earned')}>
                      {date.format(time)}
                    </time>
                  ) : (
                    <span className="tf-log-value" title={t('records.locked')}>
                      {target > 1 ? (
                        fraction(value, target)
                      ) : (
                        <span aria-label={t('records.locked')}>—</span>
                      )}
                      {id === 'distance' && ' m'}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </section>
  );
}
