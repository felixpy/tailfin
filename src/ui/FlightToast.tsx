import { APP_KEYS, keycap } from '@/config/flight-controls';
import { Check } from 'lucide-react';
import type { CockpitToastEvent } from '@/contracts';
import { getRadioStation } from '@/config/radio.catalog';
import { flightInstruments } from './flight-instruments';
import { DEFAULT_AIRCRAFT, motionFor, type AircraftId } from '@/config/fleet.catalog';
import { formatLatLon } from '@/navigation';
import { useUi } from '@/i18n/LanguageProvider';

export type FlightNotice =
  | CockpitToastEvent
  | { type: 'flyby'; reason: 'invalid' | 'failed' }
  | { type: 'photo'; size: string | null }
  | {
      type: 'camera';
      action: 'photoError' | 'flashSettings' | 'flashWeather' | 'flashOff' | 'waiting';
    };

function describe(
  event: FlightNotice,
  { t, format }: ReturnType<typeof useUi>,
  aircraft: AircraftId,
) {
  const display = flightInstruments(motionFor(aircraft), format.number);
  switch (event.type) {
    case 'flyby':
      return { tag: 'FLYBY', label: t(`flyby.${event.reason}`), detail: null };
    case 'navigation':
      return {
        tag: 'D→ NAV',
        label: format.place(event.id, event.name),
        detail:
          event.name === formatLatLon(event.lat, event.lon, 5)
            ? display.altitude(event.altitude)
            : formatLatLon(event.lat, event.lon, 2) + ' · ' + display.altitude(event.altitude),
      };
    case 'altitude':
      return {
        tag: event.floor !== null ? 'ALT · MSA' : 'ALT SEL',
        label: display.altitude(event.selected),
        detail:
          event.floor !== null
            ? t('notice.floor', { height: display.altitude(event.floor) })
            : display.level(event.selected),
      };
    case 'weather':
      return { tag: 'WX', label: t(`weather.${event.id}`), detail: event.tag };
    case 'time':
      return {
        tag: t('sky.time'),
        label: t(`time.${event.id}`),
        detail: t('sky.elevation') + ' ' + format.number(event.elevation) + '°',
      };
    case 'radio': {
      const spec = getRadioStation(event.station);
      return {
        tag: 'COM1 ' + spec.freqMhz,
        label: spec.id === 'off' ? t('radio.off') : spec.label,
        detail: spec.callsign,
      };
    }
    case 'photo':
      return {
        tag: <Check size={17} />,
        label: t(event.size ? 'notice.saved' : 'notice.unavailable'),
        detail: event.size ?? t('notice.png'),
      };
    case 'camera': {
      const tag = t('flight.camera');
      switch (event.action) {
        case 'photoError':
          return { tag, label: t('notice.photoError'), detail: t('notice.wait') };
        case 'flashSettings':
        case 'flashWeather':
          return { tag, label: t('notice.flashUnavailable'), detail: t(`notice.${event.action}`) };
        case 'flashOff':
          return { tag, label: t('notice.flashOff'), detail: null };
        case 'waiting':
          return {
            tag,
            label: t('notice.waiting'),
            detail: t('notice.cancel', { key: keycap(APP_KEYS.photograph) }),
          };
      }
    }
  }
}

export function FlightToast({
  event,
  aircraft = DEFAULT_AIRCRAFT,
}: {
  event: FlightNotice;
  aircraft?: AircraftId;
}) {
  const content = describe(event, useUi(), aircraft);
  return (
    <output className="tf-toast">
      {typeof content.tag === 'string' ? <small>{content.tag}</small> : content.tag}
      <strong>{content.label}</strong>
      {content.detail && <span>{content.detail}</span>}
    </output>
  );
}
