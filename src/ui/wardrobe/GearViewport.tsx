import { Button } from '@ui-sdk/react/button';
import { LoaderCircle, Minus, Plus, Scan } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FlightRuntime, GearPreview } from '@/contracts';
import type { GearPart, GearSubject, Outfit } from '@/gameplay/wardrobe';
import { useUi } from '@/i18n/LanguageProvider';
import { OrbitCanvas } from '../OrbitCanvas';

export interface Inspection {
  inspect?: FlightRuntime['inspectGear'];
}
interface Props extends Inspection {
  kit: GearSubject;
  part: GearPart;
  outfit: Outfit;
  label: string;
}

export function GearViewport({ inspect, kit, part, outfit, label }: Props) {
  const { t } = useUi();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [model, setModel] = useState<GearPreview | null>();
  useEffect(() => {
    if (!inspect) return;
    const controller = new AbortController();
    const { signal } = controller;
    void inspect(kit, canvas.current!, signal).then(
      (preview) => {
        if (!signal.aborted) setModel(preview ?? null);
      },
      () => {
        if (!signal.aborted) setModel(null);
      },
    );
    return () => controller.abort();
  }, [inspect, kit]);
  useEffect(() => {
    model?.paint(outfit);
  }, [model, outfit]);
  useEffect(() => {
    model?.focus(part);
  }, [model, part]);
  function reset() {
    model?.focus(part);
  }
  return (
    <div className="tf-kit-viewport">
      <OrbitCanvas
        canvas={canvas}
        gear={part}
        label={label}
        ready={!!model}
        orbit={(dx, dy) => model?.orbit(dx, dy)}
        zoom={(factor) => model?.zoom(factor)}
        reset={reset}
      />
      {model ? (
        kit !== 'character' && (
          <div className="tf-kit-camera">
            <Button
              title={t('studio.zoomOut')}
              aria-label={t('studio.zoomOut')}
              onClick={() => model.zoom(1 / 1.25)}
            >
              <Minus size={17} />
            </Button>
            <Button title={t('studio.overview')} aria-label={t('studio.overview')} onClick={reset}>
              <Scan size={17} />
            </Button>
            <Button
              title={t('studio.zoomIn')}
              aria-label={t('studio.zoomIn')}
              onClick={() => model.zoom(1.25)}
            >
              <Plus size={17} />
            </Button>
          </div>
        )
      ) : (
        <output className="tf-kit-note">
          {model === null || !inspect ? (
            t('riding.error')
          ) : (
            <>
              <LoaderCircle size={19} />
              {t('riding.preparing')}
            </>
          )}
        </output>
      )}
    </div>
  );
}
