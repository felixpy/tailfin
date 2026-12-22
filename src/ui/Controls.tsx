import { useUi } from '@/i18n/LanguageProvider';
import { withBaseUrl } from '@engine/core/asset-url';
import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import type { ReactNode } from 'react';
import { ASSET_BASE } from '@/config/constants';
import { TAILFIN_SYMBOL, TAILFIN_TRAIL } from '@/config/brand';
import { FY_FORK, FY_TIP, FY_WING } from '@/aircraft/felix-signature';

export const artwork = (name: string) => withBaseUrl(ASSET_BASE + '/' + name + '.webp');

export function Signature() {
  return (
    <svg aria-hidden="true" viewBox="0 0 116 74" className="tf-monogram">
      <path d={FY_WING} fill="currentColor" />
      <path d={FY_FORK + ' ' + FY_TIP} fill="var(--tf-accent)" />
    </svg>
  );
}

export function Brand({ children }: { children?: ReactNode }) {
  const { t } = useUi();
  return (
    <span className="tf-brand">
      <svg aria-hidden="true" className="tf-monogram" viewBox="5 8 54 48">
        <path fill="currentColor" d={TAILFIN_SYMBOL} />
        <path fill="var(--tf-accent)" d={TAILFIN_TRAIL} />
      </svg>
      <span>
        <strong>
          TAIL<span>FIN</span>
        </strong>
        {children ?? <small>{t('menu.brand')}</small>}
      </span>
    </span>
  );
}

export function Range({
  label,
  display,
  value,
  min = 0,
  max = 1,
  step = 0.01,
  onValue,
  disabled = false,
}: {
  label: string;
  display: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onValue: (value: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="tf-range" data-disabled={disabled || undefined}>
      <div>
        <span>{label}</span>
        <output>{display}</output>
      </div>
      <Slider
        min={min}
        max={max}
        value={value}
        format={() => display}
        step={step}
        aria-label={label}
        disabled={disabled}
        onValueChange={(next) => onValue(typeof next === 'number' ? next : (next[0] ?? value))}
      >
        <SliderControl className="tf-rail">
          <SliderTrack className="tf-track">
            <SliderIndicator className="tf-meter" />
            <SliderThumb className="tf-knob" aria-label={label} />
          </SliderTrack>
        </SliderControl>
      </Slider>
    </div>
  );
}

export function Toggle({
  label,
  accessibleLabel = label,
  detail,
  checked,
  onChange,
}: {
  label: string;
  accessibleLabel?: string;
  detail?: ReactNode;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="tf-toggle">
      <span>
        {label}
        {detail && <small>{detail}</small>}
      </span>
      <Switch
        className="tf-switch"
        aria-label={accessibleLabel}
        checked={checked}
        onCheckedChange={onChange}
      >
        <SwitchThumb />
      </Switch>
    </label>
  );
}

export function Options<T extends string | number>({
  label,
  options,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  options: readonly { id: T; label: string }[];
  value: T | undefined;
  disabled?: boolean;
  onChange: (id: T) => void;
}) {
  return (
    <SegmentedControl
      className="tf-options"
      disabled={disabled}
      aria-label={label}
      value={value === undefined ? null : String(value)}
      onValueChange={(next) => {
        const option = options.find((item) => String(item.id) === next);
        if (option) onChange(option.id);
      }}
    >
      {options.map((option) => (
        <SegmentedControlItem key={option.id} value={String(option.id)}>
          {option.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}

export function SectionTitle({ title, side }: { title: string; side?: ReactNode }) {
  return (
    <div className="tf-section-title">
      <h2>{title}</h2>
      {side}
    </div>
  );
}

export function Attribution() {
  return (
    <div className="tf-credit">
      <a
        href="https://www.esri.com/en-us/arcgis/products/arcgis-living-atlas/explore"
        target="_blank"
        rel="noreferrer"
      >
        Esri World Imagery
      </a>
      <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noreferrer">
        AWS Terrain
      </a>
      <a href="https://earthdata.nasa.gov/" target="_blank" rel="noreferrer">
        NASA VIIRS
      </a>
      <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">
        OpenFreeMap
      </a>
      <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">
        © OpenMapTiles
      </a>
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
        © OpenStreetMap contributors
      </a>
    </div>
  );
}
