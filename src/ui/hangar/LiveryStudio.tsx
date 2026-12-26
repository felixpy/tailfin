import { Button } from '@ui-sdk/react/button';
import { DialogClose, DialogTitle } from '@ui-sdk/react/dialog';
import { Field, FieldError } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import { Check, RotateCcw, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import {
  allowsMark,
  factoryFinish,
  MARKS,
  MARK_LIMITS,
  markLength,
  readFinish,
  validMark,
  type Mark,
} from '@/aircraft/finish';
import {
  FLEET,
  supportsMarkings,
  vehicleSpec,
  type AircraftId,
  type MarkableId,
} from '@/config/fleet.catalog';
import {
  CREATOR,
  TAILFIN_MARKS,
  LIVERIES,
  type AircraftFinish,
  type Insignia,
  type PaintScheme,
} from '@/config/liveries.catalog';
import type { FlightRuntime } from '@/contracts';
import { useUi } from '@/i18n/LanguageProvider';
import { AircraftPreview } from './AircraftPreview';
import { Toggle } from '../Controls';
import { FlightDialog } from '../MenuDialog';
import './studio.css';

interface Props {
  id: AircraftId;
  handle: Pick<FlightRuntime, 'getFinish' | 'applyFinish' | 'inspectAircraft'>;
  dismiss: (stored?: boolean) => void;
}

const stripePath = {
  sweep: 'M-2 38C48 38 79 29 107 -6H126V56H-2Z',
  chevron: 'M-2 40L63 30 94 -6H126V56H-2Z',
  ribbon: 'M-2 32C51 9 58 50 113 -6H126V56H-2Z',
};

function PaintSample({ scheme }: { scheme: PaintScheme }) {
  const { motif, base, shadow, stripe, trim, foil } = scheme;
  return (
    <svg viewBox="0 0 120 50" preserveAspectRatio="none" className="tf-sample" aria-hidden="true">
      <rect width="120" height="50" fill={base} />
      <path d={stripePath[motif]} fill={stripe} transform="translate(-18 -7)" />
      <path d={stripePath[motif]} fill={trim} transform="translate(-6 -4)" />
      <path d={stripePath[motif]} fill={foil} transform="translate(-3 -2)" />
      <path d={stripePath[motif]} fill={shadow} />
    </svg>
  );
}

export function LiveryStudio(props: Props) {
  return supportsMarkings(props.id) ? (
    <MarkingStudio {...props} id={props.id} />
  ) : (
    <PresetStudio {...props} />
  );
}

function PresetStudio({ id, handle, dismiss }: Props) {
  const { t, locale } = useUi();
  const [draft, setDraft] = useState(() => handle.getFinish(id));
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const choices = vehicleSpec(id)?.liveries ?? [];
  function apply() {
    try {
      dismiss(handle.applyFinish(id, draft));
    } catch {
      setError(true);
    }
  }
  return (
    <FlightDialog
      name="tf-studio tf-riders tf-livery-picker"
      title={t('studio.edit')}
      dismiss={() => dismiss()}
    >
      <AircraftPreview handle={handle} id={id} finish={draft} onReady={setReady} />
      <DialogClose className="tf-close" aria-label={t('studio.cancel')}>
        <X size={20} />
      </DialogClose>
      <div className="tf-rider-select">
        {error && <output role="alert">{t('hangar.error')}</output>}
        <SegmentedControl
          className="tf-options"
          aria-label={t('studio.paint')}
          disabled={!ready}
          value={draft.livery}
          onValueChange={(livery) => {
            if (livery) {
              setError(false);
              setDraft({ livery });
            }
          }}
        >
          {choices.map(({ id: key, name, colors }) => (
            <SegmentedControlItem key={key} value={key} data-livery={key}>
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                <circle cx="9" cy="9" r="8" fill={colors[0]} />
                <path d="M3.34 14.66A8 8 0 0 0 14.66 3.34Z" fill={colors[1]} />
                <circle cx="9" cy="9" r="8" fill="none" stroke="white" strokeOpacity=".36" />
              </svg>
              {name[locale] ?? name.en}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        <Button
          className="tf-primary"
          aria-label={t('studio.save')}
          title={t('studio.save')}
          disabled={!ready}
          onClick={apply}
        >
          <Check size={18} />
        </Button>
      </div>
    </FlightDialog>
  );
}

function MarkingStudio({ id, handle, dismiss }: Props & { id: MarkableId }) {
  const { t } = useUi();
  const [draft, setDraft] = useState(() => readFinish(id, handle.getFinish(id)));
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [composing, setComposing] = useState<Mark>();
  const fields = MARKS.filter((field) => allowsMark(LIVERIES[draft.livery], field));
  const canEditAirline = fields.includes('airline');
  const activeSwatch = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    activeSwatch.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, []);
  const labels = { airline: t('studio.airline'), github: 'GitHub', x: 'X' };
  const invalid = (field: Mark) => draft[field].visible && !validMark(field, draft[field].text);
  const update = (field: Mark, patch: Partial<AircraftFinish[Mark]>) => {
    setDraft((prev) => ({ ...prev, [field]: { ...prev[field], ...patch } }));
  };
  const setMarks = (preset?: Insignia) =>
    setDraft((prev) => {
      const next = { ...prev };
      for (const field of fields)
        next[field] = preset?.[field] ?? { ...prev[field], visible: false };
      return next;
    });
  const hideAll = (
    <Button onClick={() => setMarks()} disabled={!fields.some((field) => draft[field].visible)}>
      {t('studio.hide')}
    </Button>
  );
  function apply() {
    try {
      const finish = { ...draft };
      const saved = readFinish(id, handle.getFinish(id));
      for (const field of MARKS) {
        if (!validMark(field, draft[field].text)) {
          finish[field] = {
            text: saved[field].text,
            visible: saved[field].visible && draft[field].visible,
          };
        }
      }
      dismiss(handle.applyFinish(id, finish));
    } catch {
      setError(true);
    }
  }
  return (
    <FlightDialog name="tf-studio" title={t('studio.edit')} dismiss={() => dismiss()}>
      <AircraftPreview handle={handle} id={id} finish={readFinish(id, draft)} onReady={setReady} />
      <section className="tf-paint" data-compact={FLEET[id].liveries.length > 4 || undefined}>
        <header>
          <DialogTitle>{t('studio.edit')}</DialogTitle>
          <DialogClose className="tf-close" aria-label={t('studio.cancel')}>
            <X size={20} />
          </DialogClose>
        </header>
        <div className="tf-paint-scroll">
          <fieldset>
            <legend>{t('studio.paint')}</legend>
            <SegmentedControl
              aria-label={t('studio.paint')}
              className="tf-swatches"
              value={draft.livery}
              onValueChange={(value) => {
                const livery = FLEET[id].liveries.find((key) => key === value);
                if (!livery) return;
                setError(false);
                setComposing(undefined);
                setDraft((prev) => ({ ...prev, livery }));
              }}
            >
              {FLEET[id].liveries.map((key) => (
                <SegmentedControlItem
                  key={key}
                  value={key}
                  data-livery={key}
                  ref={draft.livery === key ? activeSwatch : undefined}
                >
                  <PaintSample scheme={LIVERIES[key]} />
                  <span>{LIVERIES[key].name}</span>
                  {draft.livery === key && <Check aria-hidden="true" size={16} />}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </fieldset>
          {fields.length > 0 && (
            <fieldset aria-label={t('studio.marks')}>
              <legend className={canEditAirline ? undefined : 'tf-presets'}>
                {t('studio.marks')}
                {!canEditAirline && hideAll}
              </legend>
              {canEditAirline && (
                <div className="tf-presets">
                  <Button onClick={() => setMarks(TAILFIN_MARKS)}>
                    {TAILFIN_MARKS.airline.text}
                  </Button>
                  <Button onClick={() => setMarks(CREATOR)}>Felix Yang</Button>
                  {hideAll}
                </div>
              )}
              {fields.map((field) => {
                const mark = draft[field];
                const issue = composing !== field && invalid(field);
                const limit = MARK_LIMITS[field];
                return (
                  <div key={field} data-mark={field} className="tf-mark">
                    <Toggle
                      label={labels[field]}
                      accessibleLabel={t('studio.show', { label: labels[field] })}
                      checked={mark.visible}
                      onChange={(visible) => update(field, { visible })}
                    />
                    {mark.visible && (
                      <Field name={field} className="tf-mark-field" invalid={issue}>
                        <Input
                          aria-label={labels[field]}
                          value={mark.text}
                          autoComplete="off"
                          autoCorrect="off"
                          spellCheck={false}
                          autoCapitalize="none"
                          onCompositionStart={() => setComposing(field)}
                          onCompositionEnd={() => setComposing(undefined)}
                          onValueChange={(text) => update(field, { text })}
                        />
                        {issue && (
                          <FieldError match role="alert">
                            {markLength(field, mark.text) > limit
                              ? t('studio.limit', { limit: String(limit) })
                              : t('studio.invalid')}
                          </FieldError>
                        )}
                      </Field>
                    )}
                  </div>
                );
              })}
            </fieldset>
          )}
          {error && <p role="alert">{t('hangar.error')}</p>}
        </div>
        <footer>
          <Button className="tf-link" onClick={() => setDraft(factoryFinish(id))}>
            <RotateCcw size={15} />
            {t('studio.factory')}
          </Button>
          <Button
            className="tf-primary"
            disabled={!ready || !!composing || fields.some(invalid)}
            onClick={apply}
          >
            {t('studio.save')}
          </Button>
        </footer>
      </section>
    </FlightDialog>
  );
}
