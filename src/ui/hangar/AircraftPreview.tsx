import { Button } from '@ui-sdk/react/button';
import { LoaderCircle, Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  aircraftModel,
  aircraftName,
  FLEET,
  ridersEnabled,
  vehicleSpec,
} from '@/config/fleet.catalog';
import type { VehicleFinish } from '@/config/liveries.catalog';
import type { AircraftId, FinishPreview, FlightRuntime, InspectionView } from '@/contracts';
import { OrbitCanvas } from '../OrbitCanvas';
import { useUi } from '@/i18n/LanguageProvider';

interface Props {
  handle: Pick<FlightRuntime, 'inspectAircraft'>;
  id: AircraftId;
  finish?: VehicleFinish;
  onReady: (ready: boolean) => void;
}

export function AircraftPreview({ handle, id, finish, onReady }: Props) {
  const { t, locale } = useUi();
  const canvas = useRef<HTMLCanvasElement>(null);
  const preview = useRef<FinishPreview | undefined>(undefined);
  const [state, setState] = useState<'loading' | 'error' | 'ready'>('loading');
  const seated = ridersEnabled(id) && (!finish || FLEET[id].seat?.type !== 'cockpit');
  const initial = seated && !finish ? 'rider' : 'overview';
  const [view, setView] = useState<InspectionView | null>(initial);
  useEffect(() => {
    const signal = new AbortController();
    const node = canvas.current!;
    void handle
      .inspectAircraft(id, node, signal.signal)
      .then((next) => {
        if (!next || signal.signal.aborted) return;
        preview.current = next;
        if (initial === 'overview') next.pose('overview');
        setState('ready');
        onReady(true);
      })
      .catch(() => {
        if (!signal.signal.aborted) setState('error');
      });
    return () => {
      signal.abort();
      preview.current = undefined;
    };
  }, [handle, id, onReady, initial]);
  useEffect(() => {
    if (state !== 'ready' || !finish) return;
    const timer = window.setTimeout(() => preview.current?.paint(finish), 70);
    return () => window.clearTimeout(timer);
  }, [finish, state]);

  function orbit(dx: number, dy: number) {
    preview.current?.orbit(dx, dy);
    setView(null);
  }
  return (
    <section className="tf-inspect">
      <OrbitCanvas
        canvas={canvas}
        label={aircraftName(id, locale)}
        ready={state === 'ready'}
        orbit={orbit}
        zoom={(factor) => preview.current?.zoom(factor)}
        reset={() => {
          preview.current?.pose(initial);
          setView(initial);
        }}
      />
      {!seated && (
        <div className="tf-inspect-title">
          <div className="tf-eyebrow">
            {vehicleSpec(id)?.prefixWithTag
              ? FLEET[id].tag
              : FLEET[id].manufacturer + ' · ' + FLEET[id].tag}
          </div>
          <h2>{aircraftModel(id, locale)}</h2>
        </div>
      )}
      {state !== 'ready' && (
        <output className="tf-render-note">
          {state === 'loading' ? (
            <>
              <LoaderCircle size={20} />
              {t(seated ? 'riding.preparing' : 'hangar.preparing')}
            </>
          ) : (
            t(seated ? 'riding.error' : 'hangar.error')
          )}
        </output>
      )}
      <div className="tf-inspect-actions">
        <div className="tf-inspect-views">
          {(seated
            ? (['rider', 'overview'] as const)
            : (['overview', 'profile', 'above', 'tail'] as const)
          ).map((item) => (
            <Button
              key={item}
              disabled={state !== 'ready'}
              aria-pressed={view === item}
              onClick={() => {
                preview.current?.pose(item);
                setView(item);
              }}
            >
              {item === 'rider' ? t('camera.portrait') : t(`studio.${item}`)}
            </Button>
          ))}
        </div>
        <div className="tf-zoom">
          <Button
            aria-label={t('studio.zoomOut')}
            disabled={state !== 'ready'}
            onClick={() => preview.current?.zoom(1 / 1.25)}
          >
            <Minus size={17} />
          </Button>
          <Button
            aria-label={t('studio.zoomIn')}
            disabled={state !== 'ready'}
            onClick={() => preview.current?.zoom(1.25)}
          >
            <Plus size={17} />
          </Button>
        </div>
      </div>
    </section>
  );
}
