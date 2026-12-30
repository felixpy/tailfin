import { useUi } from '@/i18n/LanguageProvider';
import { jumpSpeed } from '../flight-instruments';
import type { AircraftActionStatus, ActionPrompt } from '@/gameplay/aircraft-action';

interface Props {
  status: AircraftActionStatus;
  prompt: ActionPrompt;
  visible: boolean;
}

export function Readings({ status, prompt, visible }: Props) {
  const { format, t } = useUi();
  const {
    activeExperience: id,
    depthM,
    maxDepthM,
    diveScore,
    entryErrorDeg,
    swingSpeedMps,
    trampoline,
  } = status;
  const { altitudeM, speedMps, distanceM, dropM, maxSpeedMps } = prompt;
  const orbital = id === 'elevator';
  const metres = (n: number) => format.number(Math.round(n)) + ' m';
  const degrees = (n: number) => format.number(Math.round(n * 10) / 10) + '°';
  const readings: [string, string, string?][] = [];
  const water = id === 'pool';
  if (visible && !(water && status.phase === 'complete')) {
    if (altitudeM !== undefined && (id !== 'bungee' || (status.busy && dropM === undefined)))
      readings.push([orbital ? 'ALT' : 'AGL', metres(altitudeM)]);
    if (speedMps !== undefined && !water)
      readings.push([
        'SPD',
        orbital || id === 'dive'
          ? format.number(Math.round(speedMps * 10) / 10) + ' m/s'
          : jumpSpeed(speedMps, format.number),
        t('flight.velocity'),
      ]);
    if (distanceM !== undefined) {
      if (id === 'elevator') readings.push([t('park.remaining'), metres(distanceM)]);
      else readings.push(['DIST', metres(Math.floor(distanceM)), t('records.range')]);
    }
    if (depthM !== undefined && depthM >= 0.05)
      readings.push([t('park.depth'), format.decimal(depthM) + ' m']);
  }
  if (dropM !== undefined && (visible || maxSpeedMps !== undefined))
    readings.push([t('records.drop'), metres(dropM)]);
  if (maxSpeedMps !== undefined)
    readings.push([t('records.speed'), jumpSpeed(maxSpeedMps, format.number)]);
  if (
    maxDepthM !== undefined &&
    (status.phase === 'complete' ||
      (visible && status.phase === 'return' && maxDepthM > (depthM ?? 0) + 0.05))
  )
    readings.push([t('park.maxDepth'), format.decimal(maxDepthM) + ' m']);
  if (!prompt.detail && !status.diveStage) {
    if (diveScore !== undefined)
      readings.push([t('park.score'), format.number(diveScore) + ' / 100']);
    if (entryErrorDeg !== undefined) readings.push([t('park.error'), degrees(entryErrorDeg)]);
  }
  if (swingSpeedMps !== undefined && maxSpeedMps === undefined && status.phase === 'complete')
    readings.push([t('records.speed'), jumpSpeed(swingSpeedMps, format.number)]);
  const run = status.challenge;
  if (trampoline && status.phase !== 'deck') {
    if (visible && status.phase !== 'net' && status.phase !== 'complete')
      readings.push([t('park.height'), metres(trampoline.heightM)]);
    if (!run?.started || run.finished)
      readings.push([t('park.score'), format.number(run?.started ? run.score : trampoline.score)]);
  }
  if (run?.started && run.finished && !trampoline && id !== 'dive')
    readings.push([t('park.score'), format.number(run.score)]);
  return readings.map(([label, value, title]) => (
    <div key={label}>
      <small title={title} aria-label={title}>
        {label}
      </small>
      <span>{value}</span>
    </div>
  ));
}
