import { Button } from '@ui-sdk/react/button';
import { altitudeScale, flightEnvelope } from '@/config/flight-envelope';
import type { FlightProfile } from '@/config/flight-profiles';
import { useUi } from '@/i18n/LanguageProvider';
import { Range } from '../Controls';
import { flightInstruments } from '../flight-instruments';

export function AltitudeSelector({
  profile,
  label: selectedLabel,
  targetM,
  onSelect,
}: {
  profile: FlightProfile;
  label?: string;
  targetM: number;
  onSelect: (meters: number) => void;
}) {
  const { t, format } = useUi();
  const envelope = flightEnvelope(profile);
  const scale = altitudeScale(envelope);
  const display = flightInstruments(profile, format.number);
  const index = scale.nearest(targetM);
  const selectedM = scale.at(index);
  const levels = [
    [t('flight.minimum'), envelope.minimumM],
    [t('flight.cruise'), envelope.cruiseM],
    [t('flight.maximum'), envelope.maximumM],
  ] as const;
  return (
    <div className="tf-altitude">
      <Range
        label={selectedLabel ?? t('flight.selected')}
        value={index}
        min={0}
        max={scale.last}
        step={1}
        display={display.selection(selectedM)}
        onValue={(next) => onSelect(scale.at(next))}
      />
      <div className="tf-altitude-levels">
        {levels.map(([label, meters]) => (
          <Button
            key={label}
            aria-label={label + ' ' + display.altitude(meters)}
            aria-current={meters === selectedM || undefined}
            onClick={() => onSelect(meters)}
          >
            <span>{label}</span>
            <strong>{display.altitude(meters)}</strong>
          </Button>
        ))}
      </div>
    </div>
  );
}
