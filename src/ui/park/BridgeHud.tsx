import type { MouseEvent } from 'react';
import { Button } from '@ui-sdk/react/button';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { APP_KEYS, FLIGHT_KEYS, keycap } from '@/config/flight-controls';
import type { FlightRuntime } from '@/contracts';
import type { AircraftActionStatus, LocalizedText } from '@/gameplay/aircraft-action';
import { deckCopy } from '@/i18n/deck';
import { useUi } from '@/i18n/LanguageProvider';
import { ActionKey, Keycap, usePress } from '../Keycap';
import { useInputHints } from '../use-input-source';
import type { BridgeControls } from './bridge-controls';
import { WalkHints } from './WalkHints';

function release(event: MouseEvent<HTMLElement>) {
  if (event.detail > 0) event.currentTarget.blur();
}

function CameraNumber({
  id,
  selected,
  name,
  select,
}: {
  id: number;
  selected: boolean;
  name: string;
  select: (id: number) => void;
}) {
  const down = usePress('Digit' + id);
  return (
    <Button
      className="tf-monitor-index"
      aria-label={id + ' · ' + name}
      aria-keyshortcuts={String(id)}
      title={name}
      aria-pressed={selected}
      data-down={down || undefined}
      onClick={(e) => {
        release(e);
        select(id);
      }}
    >
      {id}
    </Button>
  );
}

function Cameras({
  channels: { views, selected },
  select,
}: {
  channels: NonNullable<BridgeControls['channels']>;
  select: (id: number) => void;
}) {
  const { locale } = useUi();
  const text = deckCopy(locale);
  const { gamepad, cap } = useInputHints();
  const name = (label: LocalizedText) => label[locale] ?? label.en;
  function arrow(previous: boolean) {
    const code = previous ? FLIGHT_KEYS.left[1] : FLIGHT_KEYS.right[1];
    const pad = previous ? 'dpadLeft' : 'dpadRight';
    const Icon = previous ? ChevronLeft : ChevronRight;
    const target = views[(selected + (previous ? -1 : 1) + views.length) % views.length]!;
    const title = text(previous ? 'previousCamera' : 'nextCamera') + ' · ' + name(target.label);
    return (
      <Button
        aria-label={title}
        title={title}
        aria-keyshortcuts={code}
        onClick={(e) => {
          release(e);
          select(target.id);
        }}
      >
        <Keycap keys={code} pad={pad} hidden>
          {cap(keycap(code), pad)}
        </Keycap>
        <Icon size={18} aria-hidden="true" />
      </Button>
    );
  }
  return (
    <fieldset className="tf-activity-tools tf-monitor-views" aria-label={text('cameras')}>
      {arrow(true)}
      {gamepad
        ? text('cameras')
        : views.map(({ id, label }, index) => (
            <CameraNumber
              key={id}
              id={id}
              selected={selected === index}
              name={name(label)}
              select={select}
            />
          ))}
      {arrow(false)}
    </fieldset>
  );
}

export function BridgeView({
  handle,
  perspective,
  close,
}: {
  handle: FlightRuntime;
  perspective: NonNullable<AircraftActionStatus['perspective']>;
  close?: () => void;
}) {
  const { locale } = useUi();
  const { cap } = useInputHints();
  const text = deckCopy(locale);
  return (
    <Button
      className={close ? 'tf-action tf-secondary' : 'tf-activity-view'}
      aria-label={text('view') + ' · ' + text(perspective)}
      aria-keyshortcuts="Z"
      onClick={(e) => {
        release(e);
        handle.characterButton?.('perspective', true);
        handle.characterButton?.('perspective', false);
        close?.();
      }}
    >
      <Keycap keys="Z" pad="perspective">
        {cap('Z', 'perspective')}
      </Keycap>
      {text('view')}
    </Button>
  );
}

export function BridgeHud({
  handle,
  status,
  controls: { monitor, channels, action },
}: {
  handle: FlightRuntime;
  status: AircraftActionStatus;
  controls: BridgeControls;
}) {
  const { locale, t } = useUi();
  const { gamepad, cap } = useInputHints();
  const label = action?.[locale] ?? action?.en;
  const use = keycap(FLIGHT_KEYS.aircraftAction);
  const shortcuts = monitor ? [use, keycap(APP_KEYS.back), 'Escape'].join(' ') : use;
  return (
    <aside className="tf-activity" aria-label={t('hud.title')} data-pad={gamepad || undefined}>
      <div className="tf-activity-cue">
        {label &&
          (status.busy ? (
            <strong>{label}</strong>
          ) : (
            <Button
              aria-label={label}
              aria-keyshortcuts={shortcuts}
              onClick={(e) => {
                release(e);
                handle.triggerAircraftAction();
              }}
            >
              <ActionKey sport />
              {monitor && (
                <>
                  <span className="tf-monitor-or" aria-hidden="true">
                    /
                  </span>
                  <Keycap keys={'Escape ' + APP_KEYS.back + ' Backspace'} pad="flaps">
                    {cap('Esc', 'flaps')}
                  </Keycap>
                </>
              )}
              {label}
            </Button>
          ))}
        {!monitor && !label && (
          <span className="tf-instructions tf-bridge-walk">
            <WalkHints />
          </span>
        )}
      </div>
      {channels && (
        <Cameras channels={channels} select={(id) => handle.selectExperienceView?.(id)} />
      )}
      {!monitor && status.perspective && (
        <div className="tf-activity-tools">
          <BridgeView handle={handle} perspective={status.perspective} />
        </div>
      )}
    </aside>
  );
}
