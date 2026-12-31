import { useInputHints } from '@/ui/use-input-source';
import { Button } from '@ui-sdk/react/button';
import {
  ArrowLeftRight,
  Gamepad2,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  Undo2,
} from 'lucide-react';
import { useId, useLayoutEffect, useState } from 'react';
import { APP_KEYS, FLIGHT_KEYS, keycap } from '@/config/flight-controls';
import type { FlightRuntime } from '@/contracts';
import type { ActionChoice, ExperienceSpec } from '@/gameplay/aircraft-action';
import { deckCopy } from '@/i18n/deck';
import type { RunView } from '@/gameplay/challenges/catalog';
import type { RhythmView } from '@/gameplay/challenges/rhythm';
import { challengeCopy } from '@/i18n/challenges';
import { photoCopy } from '@/i18n/photo';
import { rhythmCopy } from '@/i18n/rhythm';
import { ActionKey, DirectionKeys, Keycap } from '../Keycap';
import { WalkHints } from './WalkHints';
import type { BridgeControls } from './bridge-controls';
import { beatAction, BeatKey } from './BeatKey';
import { HintKey, guideKeys } from './HintKey';
import { useUi } from '@/i18n/LanguageProvider';
import { settingsTitle } from '../menu/Settings';
import { usePausedDialog } from '../use-paused-dialog';
import { directions, moveFocus, useMenuPad } from './park-navigation';
import './pause.css';

interface PauseProps {
  activity: ExperienceSpec;
  returnExperience?: 'swing' | undefined;
  aircraft: string;
  handle: FlightRuntime;
  phase: string | undefined;
  bridge?: BridgeControls | undefined;
  scope?: boolean;
  run?: RunView | undefined;
  rhythm?: RhythmView | undefined;
  finish?: () => void;
  jumpSetup: readonly ActionChoice[] | undefined;
  onSelect: (axis: ActionChoice['axis'], index: 0 | 1) => void;
  cover: string;
  returnTo: 'resume' | 'activities' | 'settings';
  close: () => void;
  choose: () => void;
  settings: () => void;
}

function RhythmGuide({ rhythm }: { rhythm: RhythmView }) {
  const { locale } = useUi();
  const text = rhythmCopy(locale);
  const { phrase, index } = rhythm;
  const beat = phrase?.notes[index];
  if (!beat || !phrase) return null;
  return (
    <>
      <strong>{text(phrase.trick)}</strong>
      <span>
        <BeatKey note={beat} />
        {text(beatAction(phrase, index))}
      </span>
    </>
  );
}

type GuideProps = Pick<
  PauseProps,
  'activity' | 'phase' | 'bridge' | 'scope' | 'run' | 'rhythm' | 'jumpSetup'
>;

function ActivityGuide({
  activity: { id },
  phase,
  bridge,
  scope,
  run,
  rhythm,
  jumpSetup,
}: GuideProps) {
  const { locale, t } = useUi();
  const { gamepad, cap } = useInputHints();
  const text = deckCopy(locale);
  const copy = challengeCopy(locale);
  const jump = id === 'wingsuit' || id === 'skydive';

  if (bridge?.monitor) {
    const { channels, action } = bridge;
    return (
      <>
        {channels && (
          <span>
            <Keycap keys={FLIGHT_KEYS.left[1]} pad="dpadLeft">
              {cap('←', 'dpadLeft')}
            </Keycap>
            <Keycap keys={FLIGHT_KEYS.right[1]} pad="dpadRight">
              {cap('→', 'dpadRight')}
            </Keycap>
            {!gamepad && (
              <kbd>
                {channels.views[0]!.id}–{channels.views.at(-1)!.id}
              </kbd>
            )}
            {text('cameras')}
          </span>
        )}
        {action && (
          <span>
            <ActionKey sport />
            {action[locale] ?? action.en}
          </span>
        )}
        <span>
          <Keycap keys={APP_KEYS.photograph} pad="photograph">
            {cap(keycap(APP_KEYS.photograph), 'photograph')}
          </Keycap>
          {photoCopy(locale)('mode')}
        </span>
      </>
    );
  }

  if (scope)
    return (
      <>
        <span>
          <Keycap keys="ArrowLeft ArrowRight ArrowDown ArrowUp" pad="look">
            {cap(t('keys.drag'), 'look')}
          </Keycap>
          {t('keys.look')}
        </span>
        {!gamepad && <span>{text('fov')}</span>}
        <span>
          <HintKey hint="lower" />
          {copy.hint('lower')}
        </span>
      </>
    );

  if (
    jumpSetup?.length ||
    phase === 'walk' ||
    (jump && phase === 'deck') ||
    (id === 'swing' && (phase === 'ready' || phase === 'complete')) ||
    (id === 'bungee' && (phase === 'deck' || phase === 'complete' || phase === 'net')) ||
    id === 'promenade' ||
    id === 'bridge' ||
    id === 'quarters'
  )
    return (
      <>
        <WalkHints jump={jump} />
        {bridge?.action && (
          <span>
            <ActionKey sport />
            {bridge.action[locale] ?? bridge.action.en}
          </span>
        )}
        <span>
          <Keycap keys="Z" pad="perspective">
            {cap('Z', 'perspective')}
          </Keycap>
          {text('view')}
        </span>
      </>
    );

  if (
    run?.finished ||
    phase === 'settling' ||
    phase === 'locking' ||
    phase === 'water' ||
    phase === 'finish'
  )
    return null;

  if (id === 'dive' && phase === 'ready')
    return (
      <>
        <span>
          <HintKey hint="form" />
          {copy.hint('form')}
        </span>
        <span>
          <ActionKey sport />
          {copy.label('start')}
        </span>
        {rhythm?.phrase && (
          <span>
            <BeatKey note={rhythm.phrase.notes[0]!} />
            {copy.label('fold')}
          </span>
        )}
      </>
    );

  if (rhythm?.phrase?.notes[rhythm.index]) return <RhythmGuide rhythm={rhythm} />;

  if (id === 'bungee')
    return (
      <>
        <span>
          <HintKey hint="trick" />
          {t('park.trick')}
        </span>
        <span>
          <HintKey hint="settle" />
          {t('park.absorb')}
        </span>
      </>
    );

  if (id === 'dive' && phase !== 'swim')
    return phase === 'flight' ? (
      <>
        <span>
          <DirectionKeys layout="vertical" />
          {copy.label('trim')}
        </span>
        <span>
          <DirectionKeys layout="horizontal" />
          {copy.label('balance')}
        </span>
      </>
    ) : null;

  const guide =
    phase === 'canopy'
      ? (['canopy', 'brake'] as const)
      : run && guideKeys[phase === 'swim' ? 'pool' : run.activity];
  return guide?.map((key) => (
    <span key={key}>
      <HintKey hint={key} />
      {copy.hint(key)}
    </span>
  ));
}

export function ActivityPause(props: PauseProps) {
  const {
    activity,
    aircraft,
    phase,
    run,
    finish,
    jumpSetup,
    onSelect,
    cover,
    returnTo,
    handle,
    close,
    choose,
    settings,
  } = props;
  const { t, locale, format } = useUi();
  const copy = challengeCopy(locale);
  const { modal } = usePausedDialog();
  const heading = useId();
  const title = activity.title[locale] ?? activity.title.en;
  const { cap, gamepad } = useInputHints();
  const text = deckCopy(locale);
  const [editing, setEditing] = useState<ActionChoice['axis']>();
  const selection = jumpSetup?.find((choice) => choice.axis === editing);
  const switchTo = ({ options, selected }: ActionChoice) => {
    const next = options[selected === 0 ? 1 : 0];
    return text('switchTo') + ' ' + (next[locale] ?? next.en);
  };
  const deck =
    (activity.id === 'swing' && (phase === 'locking' || phase === 'swing')) ||
    (activity.id === 'bungee' && phase !== 'deck' && phase !== 'complete');
  const restart = () => {
    if (
      deck
        ? handle.triggerAircraftAction()
        : handle.startExperience?.(props.returnExperience ?? activity.id)
    )
      close();
  };
  const leave = () => {
    if (finish && run?.started) return finish();
    handle.endExperience?.();
    close();
  };
  const exit =
    run?.started && finish ? copy.label(run.finished ? 'done' : 'finish') : t('park.exit');
  useMenuPad(modal, close, true);
  useLayoutEffect(() => {
    modal.current
      ?.querySelector<HTMLButtonElement>('[data-choice="' + returnTo + '"]')
      ?.focus({ preventScroll: true });
  }, [modal, returnTo]);
  return (
    <dialog
      className="tf-ui tf-break"
      ref={modal}
      aria-labelledby={heading}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => {
        if (
          e.defaultPrevented ||
          e.metaKey ||
          e.ctrlKey ||
          e.altKey ||
          e.shiftKey ||
          e.nativeEvent.isComposing
        )
          return;
        const direction = directions[e.code] ?? directions[e.key];
        if (direction) moveFocus(e.currentTarget, direction);
        else if (
          e.code === APP_KEYS.pause ||
          e.key === ' ' ||
          e.code === 'Escape' ||
          e.key === 'Escape' ||
          e.code === APP_KEYS.back ||
          e.key === 'Backspace'
        ) {
          if (!e.repeat) close();
        } else if (
          (e.code === FLIGHT_KEYS.aircraftAction || e.key === 'Enter') &&
          e.target instanceof HTMLButtonElement
        ) {
          if (!e.repeat) e.target.click();
        } else return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <div
        className="tf-break-content"
        onPointerMove={(event) => {
          const button = event.target instanceof Element ? event.target.closest('button') : null;
          if (event.pointerType === 'mouse' && button && button !== document.activeElement)
            button.focus({ preventScroll: true });
        }}
      >
        <header>
          <div className="tf-break-title">
            <h2 id={heading}>
              <Pause fill="currentColor" aria-hidden="true" />
              {t('park.paused')}
            </h2>
            <span>
              {run?.started ? format.number(run.score) + ' ' + copy.label('points') : aircraft}
            </span>
          </div>
          {!!jumpSetup?.length && (
            <section className="tf-jump-setup" aria-label={text('jumpSetup')}>
              {jumpSetup.map((choice) => {
                const { label, axis, options, selected } = choice;
                const next = selected === 0 ? 1 : 0;
                const name = axis === 'roll' ? text('launchPoint') : (label[locale] ?? label.en);
                const value = options[selected][locale] ?? options[selected].en;
                return (
                  <Button
                    key={axis}
                    aria-label={name + ' · ' + value}
                    aria-description={switchTo(choice)}
                    aria-keyshortcuts="Enter F"
                    onFocus={() => setEditing(axis)}
                    onBlur={() => setEditing(undefined)}
                    onClick={() => onSelect(axis, next)}
                  >
                    <span>
                      <small>{name}</small>
                      {value}
                    </span>
                    <ArrowLeftRight aria-hidden="true" />
                  </Button>
                );
              })}
            </section>
          )}
        </header>
        <div className="tf-break-grid">
          <Button
            className="tf-break-lead"
            data-choice="resume"
            onClick={close}
            aria-keyshortcuts="Space Escape B Backspace"
            aria-label={t('park.resume')}
          >
            {activity.image && <img src={activity.image} alt="" draggable={false} />}
            <span className="tf-break-hero">
              <Play size={32} fill="currentColor" aria-hidden="true" />
              <span>
                <small>{title}</small>
                {t('park.resume')}
              </span>
            </span>
          </Button>
          <Button
            className="tf-break-restart"
            onClick={restart}
            disabled={!deck && !handle.startExperience}
          >
            {deck || props.returnExperience ? <Undo2 /> : <RotateCcw />}
            <span>
              {props.returnExperience
                ? copy.label('backToSwing')
                : t(deck ? 'park.deck' : 'park.restart')}
            </span>
          </Button>
          <Button
            className="tf-break-exit"
            onClick={leave}
            disabled={!handle.endExperience}
            aria-label={exit}
          >
            <img src={cover} alt="" draggable={false} />
            <LogOut />
            <span>
              <small>
                {props.returnExperience ? copy.name(props.returnExperience) : t('park.freeFlight')}
              </small>
              {exit}
            </span>
          </Button>
          <Button data-choice="activities" onClick={choose}>
            <Gamepad2 />
            <span>{t('tabs.park')}</span>
          </Button>
          <Button data-choice="settings" onClick={settings}>
            <Settings2 />
            <span>{settingsTitle[locale]}</span>
          </Button>
        </div>
        {run && !jumpSetup?.length && (
          <p className="tf-break-goal">
            <strong>{copy.label(run.mastered ? 'clear' : 'goals')}</strong>
            {copy.goal(run.activity)}
          </p>
        )}
        <footer data-pad={gamepad || undefined}>
          <div className="tf-jump-keys">
            {selection ? (
              <span>
                <Keycap keys="Enter" pad="autopilot">
                  {cap('Enter', 'autopilot')}
                </Keycap>
                {!gamepad && <Keycap keys={FLIGHT_KEYS.aircraftAction}>F</Keycap>}
                {switchTo(selection)}
              </span>
            ) : (
              <ActivityGuide {...props} />
            )}
          </div>
          <span>
            <Keycap keys={APP_KEYS.pause} pad="menu">
              {cap('Space', 'menu')}
            </Keycap>
            <Keycap keys="Escape" pad="flaps">
              {cap('Esc', 'flaps')}
            </Keycap>
            {t('park.resume')}
          </span>
        </footer>
      </div>
    </dialog>
  );
}
