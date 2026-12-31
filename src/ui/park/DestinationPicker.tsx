import { useInputHints } from '@/ui/use-input-source';
import { DirectionKeys, Keycap } from '../Keycap';
import { Button } from '@ui-sdk/react/button';
import { ArrowDown, Check, House } from 'lucide-react';
import type { FlightRuntime } from '@/contracts';
import type { AircraftActionStatus } from '@/gameplay/aircraft-action';
import { useUi } from '@/i18n/LanguageProvider';
import { deckCopy } from '@/i18n/deck';
import { FLIGHT_KEYS, SPORT_PAD, keycap } from '@/config/flight-controls';
import './destinations.css';

interface DestinationProps {
  handle: FlightRuntime;
  status: AircraftActionStatus;
}

export function DestinationPicker({ handle, status }: DestinationProps) {
  const { t, locale } = useUi();
  const { destination, destinations = [], prompt } = status;
  const { cap } = useInputHints();
  const selected = destinations.find((item) => item.id === destination);
  const label = t('park.destination');
  const station = selected ?? destinations[0];
  const km = (m: number) => Math.round(m / 1000) + ' km';
  const name = selected && (selected.name[locale] ?? selected.name.en);
  return (
    <section className="tf-stops" aria-label={label}>
      <header>
        <h2>{label}</h2>
        {station && prompt?.altitudeM !== undefined && (
          <span>
            {km(prompt.altitudeM)} <ArrowDown size={15} /> {km(station.altitudeM)} <i />{' '}
            {t('park.duration', { seconds: station.durationS })}
          </span>
        )}
      </header>
      <fieldset className="tf-stops-grid" aria-label={label}>
        {destinations.map((item) => {
          const active = item.id === destination;
          return (
            <Button
              key={item.id}
              className="tf-stop"
              aria-pressed={active}
              onClick={(event) => {
                if (event.detail) event.currentTarget.blur();
                handle.chooseDestination?.(item.id);
              }}
            >
              <img src={item.image} alt="" draggable={false} />
              <span>{item.name[locale] ?? item.name.en}</span>
              <small>{item.code}</small>
              {active && <Check aria-hidden="true" strokeWidth={3} size={16} />}
            </Button>
          );
        })}
      </fieldset>
      <footer>
        {status.activeExperience === 'elevator' && (
          <Button
            aria-keyshortcuts="B"
            onClick={() => {
              handle.characterButton?.('back', true);
              handle.characterButton?.('back', false);
            }}
          >
            <Keycap keys="B" pad="flaps">
              {cap('B', 'flaps')}
            </Keycap>{' '}
            {deckCopy(locale)('back')}
          </Button>
        )}
        <div aria-live="polite">
          {name ? (
            <>
              <House size={17} />
              {t('park.cabin', { name })}
            </>
          ) : (
            <>
              <DirectionKeys layout="horizontal" />
              {t('park.selectCraft')}
            </>
          )}
        </div>
        <Button
          className="tf-stop-depart"
          disabled={!selected}
          onClick={() => handle.triggerAircraftAction()}
        >
          {t('park.descend')}
          <Keycap keys="F" pad={SPORT_PAD.use}>
            {cap(keycap(FLIGHT_KEYS.aircraftAction), SPORT_PAD.use)}
          </Keycap>
        </Button>
      </footer>
    </section>
  );
}
