import { useState, type ReactElement } from 'react';
import { Button } from '@ui-sdk/react/button';
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaThumb,
  ColorPickerInput,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatches,
  ColorPickerSwatchItem,
} from '@ui-sdk/react/color-picker';
import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import { Check, RotateCcw, Waves, Wind } from 'lucide-react';
import {
  decodeOutfit,
  defaultOutfit,
  gearKits,
  wardrobe,
  type Outfit,
  type Profile,
} from '@/gameplay/wardrobe';
import { useUi } from '@/i18n/LanguageProvider';
import { labels } from './labels';
import { GearViewport, type Inspection } from './GearViewport';
import './wardrobe.css';

const kits = gearKits.filter((kit) => kit.id === 'air' || kit.id === 'swim');
type Kit = (typeof kits)[number];
type Piece = Kit['slots'][number];
type Colors = Pick<Required<Outfit>, Piece>;

const icons = { air: Wind, swim: Waves };
const sets: readonly Colors[] = [
  defaultOutfit,
  {
    suit: '#0ebba6',
    canopy: '#fed95a',
    helmet: '#e4fff1',
    pack: '#133f50',
    swimsuit: '#0ebba6',
    goggles: '#fed95a',
  },
  {
    suit: '#317ddc',
    canopy: '#8ce6ff',
    helmet: '#fcf9ee',
    pack: '#182854',
    swimsuit: '#317ddc',
    goggles: '#8ce6ff',
  },
  {
    suit: '#a585eb',
    canopy: '#ff739e',
    helmet: '#f8cedd',
    pack: '#432754',
    swimsuit: '#a585eb',
    goggles: '#ff739e',
  },
  {
    suit: '#df3243',
    canopy: '#ffaf3e',
    helmet: '#252635',
    pack: '#591b37',
    swimsuit: '#df3243',
    goggles: '#ffaf3e',
  },
  {
    suit: '#303942',
    canopy: '#e4edeb',
    helmet: '#101823',
    pack: '#9faeb6',
    swimsuit: '#303942',
    goggles: '#e4edeb',
  },
];

const swatches = [
  '#f0f2ef',
  '#383b44',
  '#eb354b',
  '#ff710d',
  '#ffcf36',
  '#9ccc48',
  '#0ebba6',
  '#378cf1',
  '#a585eb',
  '#fb81bd',
];

function Palette({ colors, parts }: { colors: Colors; parts: readonly Piece[] }) {
  return (
    <svg viewBox="0 0 90 40" preserveAspectRatio="none" aria-hidden="true">
      {parts.map((part, index) => {
        if (!index) return <rect key={part} width="90" height="40" fill={colors[part]} />;
        const split = 53 + ((index - 1) * 40) / (parts.length - 1);
        return (
          <path key={part} d={'M' + split + ' 0H90V40H' + (split - 20) + 'Z'} fill={colors[part]} />
        );
      })}
    </svg>
  );
}

interface ProfileProps extends Inspection {
  profile: Profile;
  activity?: string | undefined;
  onChange: (next: Profile) => boolean;
}
interface OutfitProps extends Inspection {
  outfit: Outfit;
  onChange: (next: Outfit) => boolean;
}

export function Wardrobe(props: ProfileProps): ReactElement;
export function Wardrobe(props: OutfitProps): ReactElement;
export function Wardrobe(props: ProfileProps | OutfitProps) {
  const { t, locale } = useUi();
  const words = labels[locale];
  const [kit, setKit] = useState<Kit>(() => {
    if (!('profile' in props) || !props.activity) return gearKits[0];
    const slots = wardrobe.slotsFor(props.activity);
    return kits.find((item) => item.slots.some((id) => slots.includes(id))) ?? gearKits[0];
  });
  const parts: readonly Piece[] = kit.slots;
  const [part, setPart] = useState<Piece>(kit.slots[0]);
  const [current, setCurrent] = useState(() =>
    'profile' in props ? props.profile.outfit : decodeOutfit(props.outfit),
  );
  const [preview, setPreview] = useState<string>();
  const [saved, setSaved] = useState<boolean>();
  const gear = preview ? { ...current, [part]: preview } : current;
  const selected = sets.findIndex((colors) => parts.every((id) => colors[id] === gear[id]));
  const paletteName = (index: number) =>
    index === 0 && kit.id !== 'air' ? words.ocean : (words.sets[index] ?? words.custom);

  function commit(next: Profile['outfit']) {
    setPreview(undefined);
    if (parts.every((id) => next[id] === current[id])) return;
    setCurrent(next);
    setSaved(
      'profile' in props
        ? props.onChange({ ...props.profile, outfit: next })
        : props.onChange(next),
    );
  }

  function apply(colors: Colors) {
    const changed: Record<string, string> = {};
    for (const id of parts) changed[id] = colors[id];
    commit({ ...current, ...changed });
  }

  return (
    <section className="tf-kit" aria-label={words.gear}>
      <div className="tf-kit-layout">
        <div className="tf-kit-heading">
          <h2>{words[part]}</h2>
          <span style={{ backgroundColor: gear[part] }} aria-hidden="true" />
        </div>
        <SegmentedControl
          className="tf-kit-groups"
          aria-label={words.gear}
          value={kit.id}
          onValueChange={(value) => {
            const next = kits.find((item) => item.id === value);
            if (!next) return;
            setPreview(undefined);
            setKit(next);
            setPart(next.slots[0]);
          }}
        >
          {kits.map(({ id }) => {
            const Icon = icons[id];
            return (
              <SegmentedControlItem key={id} value={id}>
                <Icon size={17} aria-hidden="true" />
                {words[id]}
              </SegmentedControlItem>
            );
          })}
        </SegmentedControl>
        <figure className="tf-kit-figure">
          <GearViewport
            key={part === 'goggles' ? 'platform' : kit.id}
            inspect={props.inspect}
            kit={part === 'goggles' ? 'platform' : kit.id}
            part={part}
            label={words[part]}
            outfit={gear}
          />
          <figcaption aria-live="polite">
            {saved === false ? (
              <span className="tf-warning">{t('studio.session')}</span>
            ) : (
              words.shared
            )}
          </figcaption>
        </figure>
        <div className="tf-kit-tools">
          <div>
            <header>
              <h2>
                {words.colors} <small>{paletteName(selected)}</small>
              </h2>
              <Button
                className="tf-link"
                onClick={() => apply(defaultOutfit)}
                disabled={selected === 0}
              >
                <RotateCcw size={15} />
                {t('studio.factory')}
              </Button>
            </header>
            <fieldset className="tf-kit-palettes" aria-label={words.colors}>
              {sets.map((colors, index) => (
                <Button
                  key={colors.suit}
                  aria-pressed={index === selected}
                  aria-label={paletteName(index)}
                  title={paletteName(index)}
                  onClick={() => apply(colors)}
                >
                  <Palette colors={colors} parts={parts} />
                  {index === selected && <Check size={16} aria-hidden="true" />}
                </Button>
              ))}
            </fieldset>
          </div>
          <SegmentedControl
            className="tf-kit-parts"
            aria-label={words[kit.id]}
            value={part}
            onValueChange={(value) => {
              const next = parts.find((id) => id === value);
              if (next) {
                setPreview(undefined);
                setPart(next);
              }
            }}
          >
            {parts.map((id) => (
              <SegmentedControlItem key={id} value={id}>
                <span
                  aria-hidden="true"
                  className="tf-kit-thread"
                  style={{ backgroundColor: gear[id] }}
                />
                <span>{words[id]}</span>
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
          <ColorPicker
            key={part}
            className="tf-kit-picker"
            aria-label={words[part]}
            value={gear[part]}
            format="hex"
            onValueChange={(color) => setPreview(color.slice(0, 7).toLowerCase())}
            onValueCommit={(color) =>
              commit({ ...current, [part]: color.slice(0, 7).toLowerCase() })
            }
          >
            <div className="tf-kit-samples">
              <ColorPickerSwatches aria-label={words[part]}>
                {swatches.map((value) => (
                  <ColorPickerSwatchItem
                    key={value}
                    value={value}
                    aria-label={value}
                    title={value}
                  />
                ))}
              </ColorPickerSwatches>
              <ColorPickerInput aria-label={words[part] + ' HEX'} />
            </div>
            <ColorPickerArea className="tf-kit-area">
              <ColorPickerAreaThumb aria-label={words.shade} />
            </ColorPickerArea>
            <ColorPickerSlider className="tf-kit-hue" channel="hue">
              <ColorPickerSliderThumb aria-label={words.hue} />
            </ColorPickerSlider>
          </ColorPicker>
        </div>
      </div>
    </section>
  );
}
