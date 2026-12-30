import { FLIGHT_BUDGETS, QUALITY_LEVELS, type QualityStatus } from '@engine/core/flight-quality';
import { useFlightContext } from '@engine/core/FlightContext';
import { useViewportControls } from '@engine/core/viewport-controls';
import { Button } from '@ui-sdk/react/button';
import { Radio, RadioGroup } from '@ui-sdk/react/radio';
import { ArrowUpRight, Check } from 'lucide-react';
import type { FlightRuntime } from '@/contracts';
import { useUi } from '@/i18n/LanguageProvider';
import { messages } from '@/i18n/messages/en';
import { preferences } from '@/platform/storage/preferences';
import { SectionTitle, Toggle } from '../Controls';

function isLayer(id: string): id is keyof typeof messages.layers {
  return Object.hasOwn(messages.layers, id);
}

export function Graphics({ handle, quality }: { handle: FlightRuntime; quality: QualityStatus }) {
  const { t, format } = useUi();
  const { viewportControls, chrome } = useFlightContext();
  const vp = useViewportControls(viewportControls);
  const budget = FLIGHT_BUDGETS[quality.level];
  const canvas = viewportControls.getCanvas();
  const width = canvas?.width ?? 0,
    height = canvas?.height ?? 0;
  const cap = Math.min(
    budget.clouds.raw,
    Math.round(Math.max(width, height) * budget.clouds.scale),
  );
  return (
    <div className="tf-split">
      <section className="tf-panel">
        <SectionTitle
          title={t('graphics.title')}
          side={<span className="tf-tag">{handle.getMetrics().isWebGPU ? 'WebGPU' : 'WebGL'}</span>}
        />
        <RadioGroup
          className="tf-quality"
          aria-label={t('graphics.title')}
          value={quality.mode}
          onValueChange={(mode) => {
            if (mode) {
              handle.setQuality(mode);
              preferences.quality.write(mode);
            }
          }}
        >
          {(['auto', ...QUALITY_LEVELS] as const).map((mode) => (
            <Radio value={mode} key={mode}>
              <span>
                {t(`quality.${mode}`)}
                <small>{t(`qualityHint.${mode}`)}</small>
              </span>
              {mode === 'auto' && quality.mode === mode && (
                <span>{t(`quality.${quality.level}`)}</span>
              )}
              {mode === quality.mode && <Check size={17} />}
            </Radio>
          ))}
        </RadioGroup>
      </section>
      <section className="tf-panel">
        <SectionTitle
          title={t('graphics.rendering')}
          side={
            <Button className="tf-link" onClick={chrome?.toggleFullscreen}>
              {t(chrome?.isFullscreen ? 'graphics.exit' : 'keys.fullscreen')}
              <ArrowUpRight size={14} />
            </Button>
          }
        />
        <dl className="tf-instruments">
          <div>
            <dt>{t('graphics.display')}</dt>
            <dd>
              {width} × {height}
            </dd>
          </div>
          <div>
            <dt>{t('graphics.clouds')}</dt>
            <dd>{cap} px</dd>
          </div>
          <div>
            <dt>{t('graphics.frame')}</dt>
            <dd>
              {quality.measuredMs
                ? format.decimal(quality.measuredMs) + ' ms'
                : t('graphics.sampling')}
            </dd>
          </div>
        </dl>
        <div className="tf-separator" />
        <SectionTitle title={t('graphics.layers')} />
        {vp.layerToggles.map((layer) => (
          <Toggle
            key={layer.id}
            label={isLayer(layer.id) ? t(`layers.${layer.id}`) : layer.label}
            checked={layer.visible}
            onChange={(value) => viewportControls.setLayerVisible(layer.id, value)}
          />
        ))}
      </section>
    </div>
  );
}
