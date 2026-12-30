import { ActionKey, DirectionKeys, Keycap, SprintKey } from './Keycap';
import { HintText } from './HintText';
import { useActionHints, useCoarsePointer } from '@/ui/use-input-source';
import { FLIGHT_KEYS, SPORT_KEYS, SPORT_PAD, padLabel, keycap } from '@/config/flight-controls';
import type { FlightRuntime } from '@/contracts';
import type { AircraftActionStatus, ActionPrompt, LocalizedText } from '@/gameplay/aircraft-action';
import { Readings } from './park/Readings';
import { BridgeHud } from './park/BridgeHud';
import { bridgeControls } from './park/bridge-controls';
import { useUi } from '@/i18n/LanguageProvider';
import { Button } from '@ui-sdk/react/button';
import { deckCopy } from '@/i18n/deck';
import { Video } from 'lucide-react';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { DestinationPicker } from './park/DestinationPicker';
import { DeckHud } from './deck/DeckHud';
import { PoolControls } from './PoolControls';
import { ChallengeCue, LiveScore, ScorePulse, SwimCue } from './park/ChallengeCue';
import { TrickKey } from './park/BeatKey';
import { RhythmCue } from './park/RhythmCue';
import { useRhythmStatus } from './park/use-rhythm-status';
import { DiveCue } from './park/DiveCue';
import { MoveCue } from './MoveCue';
import './activity.css';

const actionId = 'tf-aircraft-action';

function releasePointer(event: MouseEvent<HTMLElement>) {
  if (event.detail > 0) event.currentTarget.blur();
}

function isWalk(id?: string) {
  return id === 'pool' || id === 'promenade' || id === 'quarters';
}

function useInstructions(status: AircraftActionStatus) {
  const { t } = useUi();
  const controls = useActionHints(status.prompt);
  const coarse = useCoarsePointer();
  if (!controls.gamepad && coarse && controls.hint && isWalk(status.activeExperience))
    return { ...controls, hint: t('keys.drag') + ' · ' + t('keys.look') };
  return controls;
}

export function QuickAction({
  handle,
  status,
  paused,
}: {
  handle: FlightRuntime;
  status: AircraftActionStatus;
  paused: boolean;
}) {
  const { locale } = useUi();
  const { cap, hint } = useInstructions(status);
  if (!status.prompt || status.prompt.passive || status.destinations) return null;
  const { label } = status.prompt;
  const title = label[locale] ?? label.en;
  const key = keycap(FLIGHT_KEYS.aircraftAction);
  const primary = cap(key, 'aircraftAction');
  const disabled = paused || status.busy;
  return (
    <Button
      id={actionId}
      className="tf-quick-action"
      disabled={disabled}
      title={
        hint?.includes('WASD')
          ? undefined
          : (hint ?? (disabled ? title : title + ' (' + primary + ')'))
      }
      aria-label={title}
      aria-description={hint}
      aria-keyshortcuts={disabled ? undefined : key}
      onClick={(e) => {
        releasePointer(e);
        handle.triggerAircraftAction();
      }}
    >
      <span>{title}</span>
      {!disabled && (
        <Keycap keys={key} pad="aircraftAction" hidden>
          {primary}
        </Keycap>
      )}
    </Button>
  );
}

interface HudProps {
  handle: FlightRuntime;
  status: AircraftActionStatus;
  prompt: ActionPrompt;
  visible: boolean;
  muted: boolean;
  openSetup?: (() => void) | undefined;
}

function ActivityScore(props: Pick<HudProps, 'status' | 'handle'>) {
  const timed = !!props.status.rhythm && props.status.diveStage !== 'ready';
  const status = useRhythmStatus(props, timed);
  const { challenge: run, rhythm } = status;
  const playing = !!run?.started && !run.finished;
  const award = rhythm?.last && rhythm.clock - rhythm.last.at < 1.68;
  return (
    <>
      {playing && <LiveScore run={run} rhythm={rhythm} />}
      {playing && !award && <ScorePulse run={run} />}
      {timed && <RhythmCue status={status} handle={props.handle} />}
    </>
  );
}

function ExperienceControls({ handle, status, prompt, visible, muted, openSetup }: HudProps) {
  const { locale, t } = useUi();
  const local = (text: LocalizedText) => text[locale] ?? text.en;
  const { activeExperience: id, phase, views = [], activeView, busy } = status;
  const { choices } = prompt;
  const { gamepad, layout, cap, hint: detail } = useInstructions(status);
  const jump = id === 'wingsuit' || id === 'skydive';
  const explore = isWalk(id);
  const result = phase === 'finish' || phase === 'complete' || phase === 'net';
  const bouncing = id === 'bungee' && !result && phase !== 'deck';
  const run = status.challenge;
  const playing = !!run?.started && !run.finished;
  const liveDive = !!status.diveStage;
  const poolDeck = id === 'pool' && status.pool?.swimming === false;
  const quiet = !!(status.resting || status.pool?.lounger);
  const beat = !!(status.rhythm?.phrase || status.rhythm?.moving);
  const onBar = id === 'swing' && !!status.rhythm;
  const opportunity = run?.hint;
  const freeTrick = !beat && !status.trampoline?.figure;
  if (muted) return null;

  const hint =
    jump && phase !== 'deck' && !result && phase !== 'opening'
      ? gamepad
        ? padLabel('flight', layout)
        : t('park.steer')
      : detail;
  const moving = explore && !result;
  const action =
    !hint ||
    (!moving && !busy) ||
    (id === 'elevator' && (phase === 'descending' || phase === 'ascending'));
  const current = views.findIndex((view) => view.id === activeView);
  const next = views[current + 1] ?? views[0];
  const sport = deckCopy(locale);
  const technique =
    quiet || poolDeck || liveDive
      ? undefined
      : (status.stroke ?? (phase === 'ready' && !liveDive ? status.diveForm : undefined));
  const viewAction = status.perspectiveAction ? local(status.perspectiveAction) : sport('view');
  const switchLabel = sport(status.stroke ? 'technique' : 'form');
  const showAction =
    status.atReturnDoor ||
    (!prompt.passive &&
      (action || !!status.pool?.lounger || quiet || bouncing) &&
      (!jump || phase === 'deck' || result || !!status.canDeploy) &&
      (!playing ||
        bouncing ||
        quiet ||
        status.pool?.lounger ||
        (liveDive && phase === 'finish') ||
        opportunity === 'open'));
  const press = (key: 'perspective' | 'technique' | 'light' | 'absorb') => {
    handle.characterButton?.(key, true);
    handle.characterButton?.(key, false);
  };
  return (
    <aside
      className="tf-activity"
      aria-label={t(status.following ? 'hud.title' : 'tabs.park')}
      data-pad={gamepad || undefined}
      data-rhythm={(status.rhythm && !quiet && status.diveStage !== 'ready') || undefined}
    >
      {!quiet && <ActivityScore key={id} status={status} handle={handle} />}
      <div className="tf-activity-readings">
        {!quiet && (visible || result) && (
          <Readings status={status} prompt={prompt} visible={visible} />
        )}
      </div>
      <div className="tf-activity-cue">
        {showAction &&
          (busy ? (
            <strong>{local(prompt.label)}</strong>
          ) : (
            <label htmlFor={actionId}>
              <ActionKey sport />
              {local(prompt.label)}
            </label>
          ))}
        {bouncing && phase !== 'settling' && (
          <Button
            data-free-trick=""
            disabled={!freeTrick}
            aria-hidden={!freeTrick || undefined}
            aria-label={t('park.trick')}
            aria-keyshortcuts="ArrowRight J X"
            onClick={(e) => {
              releasePointer(e);
              press('technique');
            }}
          >
            <TrickKey />
            {t('park.trick')}
          </Button>
        )}
        {!jump &&
          choices?.map((choice) => {
            const roll = choice.axis === 'roll';
            const value = local(choice.options[choice.selected]);
            return (
              <Button
                key={choice.axis}
                aria-label={local(choice.label) + ' · ' + value}
                aria-keyshortcuts={roll ? 'A D' : 'W S'}
                disabled={busy}
                onClick={(event) => {
                  releasePointer(event);
                  handle.selectActionOption(choice.axis, choice.selected === 0 ? 1 : 0);
                }}
              >
                <DirectionKeys layout={roll ? 'horizontal' : 'vertical'} hidden />
                {value}
              </Button>
            );
          })}
        {quiet || status.atReturnDoor ? null : liveDive ? (
          <DiveCue handle={handle} status={status} />
        ) : id === 'dive' && prompt.passive && phase === 'walk' ? (
          <MoveCue>{local(prompt.label)}</MoveCue>
        ) : poolDeck ? (
          <>
            <MoveCue>{sport('move')}</MoveCue>
            <span className="tf-hint-action">
              <SprintKey />
              {sport('sprint')}
            </span>
          </>
        ) : status.pool?.swimming ? (
          <SwimCue handle={handle} status={status} />
        ) : onBar || bouncing || (beat && opportunity !== 'open') ? null : playing ? (
          <ChallengeCue handle={handle} status={status} />
        ) : (
          hint && !jump && <HintText text={hint} context={showAction ? 'action' : 'play'} />
        )}
        {jump && phase === 'deck' && !busy && !status.atReturnDoor && (
          <span className="tf-hint-action">
            <SprintKey />
            {sport('sprint')}
          </span>
        )}
      </div>
      {!quiet && !liveDive && (id === 'pool' || id === 'dive') && status.pool && (
        <PoolControls
          key={id + '-' + activeView}
          water={status.pool}
          depth={status.depthM}
          hold={handle.holdMovement}
          onPad={gamepad}
        />
      )}
      {jump && !run && phase !== 'deck' && hint && (
        <span className="tf-activity-steer">
          <HintText text={hint} />
        </span>
      )}
      {status.perspective && !status.habitat && !(jump && result) && (
        <div className="tf-activity-tools tf-sport-tools">
          {playing &&
            !showAction &&
            !quiet &&
            !prompt.passive &&
            !busy &&
            id !== 'pool' &&
            id !== 'promenade' &&
            (!jump || status.canDeploy) && (
              <Button
                aria-keyshortcuts="F"
                onClick={(event) => {
                  releasePointer(event);
                  handle.triggerAircraftAction();
                }}
              >
                <ActionKey sport />
                {local(prompt.label)}
              </Button>
            )}
          {jump && !beat && status.aerial?.canRoll && opportunity !== 'roll' && (
            <Button
              data-free-trick=""
              aria-keyshortcuts="ArrowRight J X"
              onClick={(event) => {
                releasePointer(event);
                press('technique');
              }}
            >
              <TrickKey />
              {sport('roll')}
            </Button>
          )}
          {bouncing && phase !== 'settling' && (
            <Button
              aria-label={t('park.absorb')}
              aria-keyshortcuts="C"
              onClick={(e) => {
                releasePointer(e);
                press('absorb');
              }}
            >
              <Keycap keys="C" pad={SPORT_PAD.settle}>
                {cap('C', SPORT_PAD.settle)}
              </Keycap>
              {t('park.absorb')}
            </Button>
          )}
          {status.smoke !== undefined && (
            <Button
              aria-label={t('records.smoke')}
              title={t('records.smoke')}
              aria-keyshortcuts={keycap(SPORT_KEYS.light)}
              aria-pressed={status.smoke}
              onClick={(e) => {
                releasePointer(e);
                press('light');
              }}
            >
              <Keycap keys={SPORT_KEYS.light} pad={SPORT_PAD.light}>
                {cap(keycap(SPORT_KEYS.light), SPORT_PAD.light)}
              </Keycap>
              <span>{t('records.smoke')}</span>
            </Button>
          )}
          {technique && opportunity !== 'stroke' && (
            <Button
              aria-label={switchLabel + ' · ' + sport(technique)}
              title={switchLabel}
              aria-keyshortcuts="X"
              onClick={(e) => {
                releasePointer(e);
                press('technique');
              }}
            >
              <Keycap keys="X" pad="views">
                {cap('X', 'views')}
              </Keycap>
              {sport(technique)}
            </Button>
          )}
          <Button
            className="tf-activity-view"
            aria-label={
              status.perspectiveAction ? viewAction : viewAction + ' · ' + sport(status.perspective)
            }
            aria-keyshortcuts="Z"
            title={status.perspectiveAction ? viewAction : sport(status.perspective)}
            onClick={(e) => {
              releasePointer(e);
              press('perspective');
            }}
          >
            <Keycap keys="Z" pad="perspective">
              {cap('Z', 'perspective')}
            </Keycap>
            {viewAction}
          </Button>
          {openSetup && (
            <Button
              aria-keyshortcuts="Escape"
              aria-haspopup="dialog"
              aria-label={sport('jumpSetup')}
              onClick={openSetup}
            >
              <Keycap keys="Escape" pad="menu">
                {cap('Esc', 'menu')}
              </Keycap>
              {sport('jumpSetup')}
            </Button>
          )}
        </div>
      )}
      {!status.perspective &&
        !explore &&
        id !== 'dive' &&
        current >= 0 &&
        next &&
        views.length > 1 && (
          <div className="tf-activity-tools">
            <Button
              title={t('park.views') + ' · ' + local(views[current]!.label)}
              aria-label={t('park.views') + ' · ' + local(views[current]!.label)}
              onClick={(event) => {
                releasePointer(event);
                handle.selectExperienceView?.(next.id);
              }}
            >
              <Video size={17} aria-hidden="true" />
            </Button>
          </div>
        )}
    </aside>
  );
}

export function ActivityHud(props: HudProps) {
  const bridge = bridgeControls(props.status);
  if (bridge)
    return props.muted ? null : (
      <BridgeHud status={props.status} handle={props.handle} controls={bridge} />
    );
  if (props.status.habitat)
    return props.muted ? null : <DeckHud status={props.status} handle={props.handle} />;
  if (props.status.destinations)
    return props.muted ? null : <DestinationPicker handle={props.handle} status={props.status} />;
  if (props.status.activeExperience || props.status.experiences?.length)
    return <ExperienceControls {...props} />;
  return <ActionData {...props} />;
}

function ActionData({ status, prompt, visible, muted }: HudProps) {
  const { locale, t } = useUi();
  const { altitudeM, choices } = prompt;
  const local = (value: LocalizedText) => value[locale] ?? value.en;
  const selection = choices?.map((c) => c.selected).join('');
  const last = useRef(selection);
  const [changed, setChanged] = useState<number | null>(null);
  useEffect(() => {
    const prev = last.current;
    last.current = selection;
    if (!selection || !prev || muted || visible) {
      setChanged(null);
      return;
    }
    const index = Array.from(selection).findIndex((v, i) => v !== prev[i]);
    if (index < 0) return;
    setChanged(index);
    const id = window.setTimeout(() => setChanged(null), 1550);
    return () => window.clearTimeout(id);
  }, [selection, muted, visible]);
  if (!visible) {
    const item = changed === null ? undefined : choices?.[changed];
    return item && !muted ? (
      <output className="tf-toast">
        <small>{local(item.label)}</small>
        <strong>{local(item.options[item.selected])}</strong>
      </output>
    ) : null;
  }
  if (altitudeM === undefined && !choices?.length) return null;
  return (
    <aside aria-label={t('hud.title')} className="tf-hud tf-action-data">
      {choices?.map((item) => (
        <div key={item.axis}>
          <small>{local(item.label)}</small>
          <span>{local(item.options[item.selected])}</span>
        </div>
      ))}
      <Readings status={status} prompt={prompt} visible={visible} />
    </aside>
  );
}
