import { Button } from '@ui-sdk/react/button';
import { LoaderCircle, Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { aircraftName, FLEET, ridersEnabled } from '@/config/fleet.catalog';
import type { VehicleFinish } from '@/config/liveries.catalog';
import type { AircraftId, FinishPreview, FlightRuntime, InspectionView } from '@/contracts';
import { useUi } from '@/i18n/LanguageProvider';

interface Props {
  handle: Pick<FlightRuntime, 'inspectAircraft'>;
  id: AircraftId;
  finish?: VehicleFinish;
  onReady: (ready: boolean) => void;
}

export function AircraftPreview({ handle, id, finish, onReady }: Props) {
  const { t } = useUi();
  const canvas = useRef<HTMLCanvasElement>(null);
  const preview = useRef<FinishPreview | undefined>(undefined);
  const [state, setState] = useState<'loading' | 'error' | 'ready'>('loading');
  const seated = ridersEnabled(id) && (!finish || FLEET[id].seat?.type !== 'cockpit');
  const initial = seated && !finish ? 'rider' : 'overview';
  const [view, setView] = useState<InspectionView | null>(initial);
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  useEffect(() => {
    const signal = new AbortController();
    const node = canvas.current!;
    function wheel(e: WheelEvent) {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      preview.current?.zoom(Math.exp(Math.max(-0.28, Math.min(0.28, -e.deltaY * 0.002))));
    }
    node.addEventListener('wheel', wheel, { passive: false });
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
      node.removeEventListener('wheel', wheel);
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
      <canvas
        ref={canvas}
        tabIndex={0}
        title={t('studio.orbit')}
        aria-label={aircraftName(id) + ' · ' + t('studio.orbit')}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
        }}
        onPointerMove={(e) => {
          const start = drag.current;
          if (!start || e.pointerId !== start.id) return;
          orbit(e.clientX - start.x, e.clientY - start.y);
          start.x = e.clientX;
          start.y = e.clientY;
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onKeyDown={(e) => {
          if (e.metaKey || e.ctrlKey || e.altKey) return;
          switch (e.key) {
            case 'ArrowLeft':
              orbit(-18, 0);
              break;
            case 'ArrowRight':
              orbit(18, 0);
              break;
            case 'ArrowUp':
              orbit(0, 18);
              break;
            case 'ArrowDown':
              orbit(0, -18);
              break;
            case '+':
            case '=':
              preview.current?.zoom(1.2);
              break;
            case '-':
              preview.current?.zoom(1 / 1.2);
              break;
            case 'Home':
              preview.current?.pose(initial);
              setView(initial);
              break;
            default:
              return;
          }
          e.preventDefault();
        }}
      />
      {!seated && (
        <div className="tf-inspect-title">
          <div className="tf-eyebrow">
            {FLEET[id].manufacturer} · {FLEET[id].tag}
          </div>
          <h2>{FLEET[id].model}</h2>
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
