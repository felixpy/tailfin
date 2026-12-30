import { useInputHints } from '@/ui/use-input-source';
import { FLIGHT_KEYS, padLabel, keycap } from '@/config/flight-controls';
import type { AircraftActionStatus, LocalizedText } from '@/gameplay/aircraft-action';
import { useUi } from '@/i18n/LanguageProvider';
import { Button } from '@ui-sdk/react/button';
import { Radio, RadioGroup } from '@ui-sdk/react/radio';
import { ArrowRight, Play, Undo2 } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { focusSelection, reveal, useParkControls } from './park-navigation';
import './experience.css';
import './mosaic.css';

interface ExperienceHubProps {
  status: AircraftActionStatus;
  onStart: (id: string) => void;
  onResume: () => void;
  onLeave: () => void;
  onBack?: () => void;
}

function Photograph({ src, title }: { src: string; title: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return (
    <img
      src={src}
      alt={title}
      loading={title ? 'eager' : 'lazy'}
      decoding="async"
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
}

export function ExperienceHub({
  status: { experiences = [], activeExperience },
  onStart,
  onResume,
  onLeave,
  onBack,
}: ExperienceHubProps) {
  const { t, locale } = useUi();
  const local = (text: LocalizedText) => text[locale] ?? text.en;
  const [preview, setPreview] = useState<string>();
  const [filter, setFilter] = useState('');
  const { ref, controller, pointer } = useParkControls(onBack ?? onResume, experiences.length > 0);
  const { layout } = useInputHints();
  const confirm = keycap(FLIGHT_KEYS.aircraftAction);
  const list = useId();
  const heading = useId();
  const description = useId();
  const groups = new Map(experiences.map(({ category }) => [category.en, local(category)]));
  const showFilters = experiences.length >= 4 && groups.size > 1;
  const category = showFilters && groups.has(filter) ? filter : '';
  const items = category
    ? experiences.filter((item) => item.category.en === category)
    : experiences;
  const selected =
    items.find(({ id }) => id === preview) ??
    items.find(({ id }) => id === activeExperience) ??
    items[0];

  const previousCategory = useRef(category);
  useLayoutEffect(() => {
    if (previousCategory.current === category) return;
    previousCategory.current = category;
    focusSelection(ref.current);
  }, [category, ref]);

  if (!selected) return null;
  const resume = selected.id === activeExperience;
  const title = local(selected.title);
  const multiple = experiences.length > 1;
  return (
    <form
      className="tf-park"
      ref={ref}
      data-controller={controller || undefined}
      onPointerDownCapture={pointer}
      onSubmit={(event) => {
        event.preventDefault();
        if (resume) onResume();
        else onStart(selected.id);
      }}
    >
      {showFilters && (
        <fieldset className="tf-park-filters" aria-label={t('park.title')}>
          {controller && <kbd aria-hidden="true">{padLabel('yawLeft', layout)}</kbd>}
          {[['', t('records.all')] as const, ...groups].map(([id, label]) => (
            <Button
              key={id}
              type="button"
              aria-pressed={id === category}
              aria-controls={list}
              tabIndex={id === category ? 0 : -1}
              ref={id === category ? reveal : null}
              onClick={() => {
                if (id === category) focusSelection(ref.current);
                else setFilter(id);
              }}
            >
              {label}
            </Button>
          ))}
          {controller && <kbd aria-hidden="true">{padLabel('yawRight', layout)}</kbd>}
        </fieldset>
      )}
      {multiple ? (
        <RadioGroup
          id={list}
          className="tf-park-list"
          data-count={items.length}
          aria-label={t('park.title')}
          value={selected.id}
          onValueChange={(id) => {
            if (id) setPreview(id);
          }}
        >
          {items.map((item) => {
            const active = item.id === activeExperience;
            const checked = item.id === selected.id;
            const name = local(item.title);
            return (
              <Radio
                key={item.id}
                value={item.id}
                className="tf-park-item"
                ref={checked ? reveal : null}
                aria-label={name}
                aria-description={active ? t('park.current') : local(item.category)}
                aria-current={active || undefined}
                onDoubleClick={(event) => event.currentTarget.form?.requestSubmit()}
              >
                <Photograph key={item.image} src={item.image} title={checked ? name : ''} />
                {active && (
                  <span className="tf-park-current">
                    <Play size={12} fill="currentColor" />
                    {t('park.current')}
                  </span>
                )}
                <strong>{name}</strong>
              </Radio>
            );
          })}
        </RadioGroup>
      ) : (
        <div className="tf-park-scene">
          <Photograph key={selected.image} src={selected.image} title={title} />
        </div>
      )}
      <section className="tf-park-preview" aria-labelledby={heading}>
        <div className="tf-park-details">
          <span>{local(selected.category)}</span>
          <h2 id={heading}>{title}</h2>
          <p id={description} aria-live="polite">
            {local(selected.description)}
          </p>
        </div>
        <div className="tf-park-actions">
          <Button
            className="tf-primary"
            type="submit"
            aria-keyshortcuts={confirm + ' Enter'}
            aria-describedby={heading + ' ' + description}
          >
            <kbd aria-hidden="true">{controller ? padLabel('autopilot', layout) : confirm}</kbd>
            {resume ? t('park.resume') : t('park.start')}
            {resume ? <Play size={16} fill="currentColor" /> : <ArrowRight size={19} />}
          </Button>
          {activeExperience && (
            <Button type="button" className="tf-secondary" onClick={onLeave}>
              {controller ? (
                <kbd aria-hidden="true">{padLabel('gear', layout)}</kbd>
              ) : (
                <Undo2 size={16} />
              )}
              {t('park.leave')}
            </Button>
          )}
        </div>
      </section>
    </form>
  );
}
