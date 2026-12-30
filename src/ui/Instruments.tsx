import { aircraftName, motionFor } from '@/config/fleet.catalog';
import { supportsAdvancedHandling } from '@/config/flight-profiles';
import { throttleLever } from '@/simulation/propulsion';
import { useUi } from '@/i18n/LanguageProvider';
import { flightInstruments } from './flight-instruments';
import type { OptionProps } from './menu/FlightOptions';

export function Instruments({ params, telemetry: f }: OptionProps) {
  const { t, format, locale } = useUi();
  const profile = motionFor(params.aircraft);
  const display = flightInstruments(profile, format.number);
  const manualAdvanced =
    params.handling === 'advanced' && !params.autopilot && supportsAdvancedHandling(profile);
  return (
    <aside aria-label={t('hud.title')} className="tf-hud">
      <div>
        <span>{format.location(f.locationLabel)}</span>
        <small>{aircraftName(params.aircraft, locale).toUpperCase()}</small>
      </div>
      <div>
        <small title={t(display.speedTitle)} aria-label={t(display.speedTitle)}>
          {display.speedLabel}
        </small>
        <span>{display.speed(f.tasKt)}</span>
      </div>
      <div>
        <small title={t('flight.heading')} aria-label={t('flight.heading')}>
          HDG
        </small>
        <span>{String(Math.round(f.headingDeg) % 360).padStart(3, '0')}°</span>
      </div>
      <div>
        <small title={t('flight.altitude')} aria-label={t('flight.altitude')}>
          ALT
        </small>
        <span>{display.altitude(f.posY)}</span>
      </div>
      <div>
        <small title={t('flight.vertical')} aria-label={t('flight.vertical')}>
          V/S
        </small>
        <span>{display.verticalSpeed(f.vsiFpm)}</span>
      </div>
      {manualAdvanced && (
        <div>
          <small title={t('flight.throttle')} aria-label={t('flight.throttle')}>
            THR
          </small>
          <span>{format.percent(throttleLever(f.throttle))}</span>
        </div>
      )}
      <span className="tf-pill">
        {!manualAdvanced && f.msaActive
          ? t('hud.terrain')
          : params.autopilot
            ? 'AP'
            : t('flight.manual')}
      </span>
    </aside>
  );
}
