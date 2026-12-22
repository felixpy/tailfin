import { DialogClose } from '@ui-sdk/react/dialog';
import { X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { compatibleRiders, FLEET, riders, type RiderId } from '@/config/fleet.catalog';
import type { AircraftId, FlightRuntime } from '@/contracts';
import { useUi } from '@/i18n/LanguageProvider';
import { Options } from '../Controls';
import { FlightDialog } from '../MenuDialog';
import { AircraftPreview } from './AircraftPreview';
import './studio.css';

export function riderName(id: RiderId | null, locale: string, empty: string) {
  if (id === null) return empty;
  const name = riders[id].name;
  return name[locale] ?? name.en;
}

export function crewLabels(id: AircraftId) {
  return FLEET[id].seat?.type === 'cockpit'
    ? ({ name: 'riding.pilot', empty: 'riding.empty', choose: 'riding.selectPilot' } as const)
    : ({ name: 'riding.rider', empty: 'riding.none', choose: 'riding.choose' } as const);
}

interface Props {
  id: AircraftId;
  handle: Pick<FlightRuntime, 'getRider' | 'setRider' | 'inspectAircraft'>;
  dismiss(stored?: boolean): void;
}

export function RiderStudio({ id, handle, dismiss }: Props) {
  const { t, locale } = useUi();
  const labels = crewLabels(id);
  const request = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => request.current?.abort(), []);
  const [selected, setSelected] = useState(() => handle.getRider(id));
  const [saved, setSaved] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);
  const markReady = useCallback(
    (done: boolean) => {
      if (done && !request.current) setSelected(handle.getRider(id));
      setReady(done);
    },
    [handle, id],
  );
  const choices: { id: RiderId | ''; label: string }[] = [...compatibleRiders(id), null].map(
    (key) => ({
      id: key ?? '',
      label: riderName(key, locale, t(labels.empty)),
    }),
  );
  async function change(key: RiderId | '') {
    const next = key || null;
    if (next === selected) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setSelected(next);
    setBusy(true);
    setError(false);
    try {
      const stored = await handle.setRider(id, next, { signal: controller.signal });
      if (!controller.signal.aborted) setSaved(stored);
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      if (!controller.signal.aborted) {
        request.current = undefined;
        setSelected(handle.getRider(id));
        setBusy(false);
      }
    }
  }
  return (
    <FlightDialog
      name="tf-studio tf-riders"
      title={t(labels.choose)}
      dismiss={() => {
        request.current?.abort();
        dismiss(saved);
      }}
    >
      <AircraftPreview handle={handle} id={id} onReady={markReady} />
      <DialogClose className="tf-close" aria-label={t('album.cancel')}>
        <X size={20} />
      </DialogClose>
      <div className="tf-rider-select" aria-busy={busy}>
        {error && <output role="alert">{t('riding.error')}</output>}
        <Options
          label={t(labels.name)}
          options={choices}
          value={selected ?? ''}
          disabled={!ready}
          onChange={(key) => void change(key)}
        />
      </div>
    </FlightDialog>
  );
}
