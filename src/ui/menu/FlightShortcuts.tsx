import { useInputHints } from '@/ui/use-input-source';
import type { AircraftCommand, FlightSystems } from '@/config/fleet.catalog';
import { useSyncExternalStore } from 'react';
import { Tabs, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs';
import { Gamepad2, Keyboard } from 'lucide-react';
import {
  APP_KEYS,
  FLIGHT_KEYS,
  SPORT_KEYS,
  SPORT_PAD,
  STANDARD_PAD,
  appShortcuts,
  flightShortcuts,
  gamepadShortcuts,
  keycap,
  padLabel,
  type PadControl,
} from '@/config/flight-controls';
import { PadKey } from '../PadKey';
import {
  photoAction,
  type ActionChoice,
  type AircraftActionStatus,
} from '@/gameplay/aircraft-action';
import { deckCopy } from '@/i18n/deck';
import { useUi } from '@/i18n/LanguageProvider';
import { DirectionKeys, KeyboardDirections } from '../Keycap';
import { Options } from '../Controls';
import { MenuDialog } from '../MenuDialog';
import { bridgeControls } from '../park/bridge-controls';
import type { cameraName } from '../camera-name';

const indices = [0, 1] as const;
const keys = {
  roll: [FLIGHT_KEYS.left, FLIGHT_KEYS.right],
  pitch: [FLIGHT_KEYS.up, FLIGHT_KEYS.down],
} as const;
const stick = { roll: ['←', '→'], pitch: ['↓', '↑'] } as const;
const padAxis = { roll: ['left', 'right'], pitch: ['down', 'up'] } as const;

const padActions: Partial<Record<string, PadControl>> = {
  'flight.auto': 'autopilot',
  'keys.gear': 'gear',
  'flight.flaps': 'flaps',
  'keys.look': 'look',
  'keys.views': 'views',
  'menu.photograph': 'photograph',
};
const flightOnly = new Set([
  'keys.throttle',
  'flight.auto',
  'keys.gear',
  'flight.flaps',
  'flight.reset',
  'riding.wave',
]);
const airAxes = new Set(['keys.level', 'keys.rudder', 'keys.rapidPitch']);

function KeyboardBinding({ action, value }: { action: string; value: string }) {
  if (action === 'keys.pitch' || action === 'keys.bank') {
    const pitch = action === 'keys.pitch';
    return (
      <>
        <KeyboardDirections layout={pitch ? 'vertical' : 'horizontal'} />
        {' / '}
        <KeyboardDirections layout={pitch ? 'floors' : 'lateralArrows'} />
      </>
    );
  }
  if (action === 'keys.rapidPitch')
    return (
      <>
        <kbd>{keycap(FLIGHT_KEYS.shift[0])}</kbd> + <KeyboardDirections layout="vertical" />
      </>
    );
  if (action === 'keys.rudder') return <KeyboardDirections layout="yaw" />;
  if (action === 'keys.views') {
    const ids = value.split(' ');
    if (ids.length > 4 && ids.every((id, i) => Number(id) === Number(ids[0]) + i))
      return (
        <>
          <kbd>{ids[0]}</kbd>–<kbd>{ids.at(-1)}</kbd>
        </>
      );
    return ids.map((id) => <kbd key={id}>{id}</kbd>);
  }
  if (action === 'keys.throttle')
    return (
      <>
        <kbd>{keycap(FLIGHT_KEYS.increase)}</kbd> <kbd>{keycap(FLIGHT_KEYS.decrease)}</kbd>
      </>
    );
  if (action === 'hud.shutter')
    return (
      <>
        <kbd>{keycap(FLIGHT_KEYS.shift[0])}</kbd> + <kbd>{keycap(APP_KEYS.photograph)}</kbd>
      </>
    );
  const [primary, alternative] = value.split(' / ');
  return (
    <>
      <kbd>{primary}</kbd>
      {alternative && (
        <>
          {' '}
          / <kbd>{alternative}</kbd>
        </>
      )}
    </>
  );
}

export function ActionOptions({
  choices,
  disabled,
  onSelect,
}: {
  choices: readonly ActionChoice[];
  disabled: boolean;
  onSelect: (axis: ActionChoice['axis'], index: 0 | 1) => void;
}) {
  const { locale } = useUi();
  return choices.map(({ axis, label, options, selected }) => {
    const title = label[locale] ?? label.en;
    return (
      <div key={axis} className="tf-field tf-action-choice">
        <span>
          {title}
          <DirectionKeys layout={axis === 'roll' ? 'horizontal' : 'vertical'} />
        </span>
        <Options
          label={title}
          options={indices.map((id) => ({ id, label: options[id][locale] ?? options[id].en }))}
          value={selected}
          disabled={disabled}
          onChange={(id) => onSelect(axis, id)}
        />
      </div>
    );
  });
}

function watchGamepads(notify: () => void) {
  window.addEventListener('gamepadconnected', notify);
  window.addEventListener('gamepaddisconnected', notify);
  return () => {
    window.removeEventListener('gamepadconnected', notify);
    window.removeEventListener('gamepaddisconnected', notify);
  };
}

export function FeedKeys({ gamepad }: { gamepad: boolean }) {
  return gamepad ? (
    <>
      <PadKey control="dpadLeft">{padLabel('dpadLeft')}</PadKey>
      <PadKey control="dpadRight">{padLabel('dpadRight')}</PadKey>
    </>
  ) : (
    <>
      <kbd>{keycap(FLIGHT_KEYS.previousFeed)}</kbd>
      <kbd>{keycap(FLIGHT_KEYS.nextFeed)}</kbd>
    </>
  );
}

interface ShortcutProps {
  systems: FlightSystems;
  monitorFeed?: boolean;
  inspectExterior?: boolean;
  canWave: boolean;
  primary?: string;
  action?: AircraftCommand | null;
  status?: AircraftActionStatus | null;
  shots: readonly { id: number; name?: ReturnType<typeof cameraName> }[];
  getGamepadConnected: () => boolean;
  dismiss: () => void;
}

export function FlightShortcuts({
  systems,
  monitorFeed = false,
  inspectExterior = false,
  canWave,
  primary,
  action,
  status,
  shots,
  getGamepadConnected,
  dismiss,
}: ShortcutProps) {
  const { t, locale } = useUi();
  const { gamepad: usingPad, layout } = useInputHints();
  const connected = useSyncExternalStore(watchGamepads, getGamepadConnected);
  const deck = deckCopy(locale);
  const choices = status?.prompt?.choices ?? [];
  const activity = status?.following && status.activeExperience ? status : undefined;
  const bridge = bridgeControls(activity);
  const monitor = bridge?.monitor;
  const photography = photoAction(status);
  const smoke = activity?.smoke !== undefined;
  const locked =
    monitor ||
    activity?.habitat?.scope ||
    activity?.habitat?.floor ||
    activity?.destinations?.length;
  const perspective = activity?.perspective && !locked && !activity.result;
  const moving =
    activity &&
    !locked &&
    !activity.resting &&
    !activity.pool?.lounger &&
    (bridge ||
      activity.travelM !== undefined ||
      activity.phase === 'deck' ||
      activity.phase === 'walk');
  const views = bridge ? [] : activity ? (activity.views ?? []) : shots;
  const cameras = [...(perspective ? ['Z'] : []), ...views.map(({ id }) => id)].join(' ');
  const room = !activity && shots.find(({ name }) => name === 'controlRoom');
  const keyboard = [
    ...flightShortcuts(systems, bridge ? null : action, canWave),
    [t('keys.drag'), 'keys.look'],
    [t('keys.scroll'), 'keys.zoom'],
    ...(inspectExterior && !activity
      ? ([
          [t('keys.doubleClick'), 'keys.inspectHull'],
          [t('keys.rightDrag'), 'keys.panHull'],
        ] as const)
      : []),
    [cameras, 'keys.views'],
    ...(room ? ([[String(room.id), 'camera.controlRoom']] as const) : []),
    ...appShortcuts(),
  ] as const;
  const gamepad = gamepadShortcuts(systems, bridge ? null : action, layout);
  const pitch = choices.some(({ axis }) => axis === 'pitch');
  const roll = choices.some(({ axis }) => axis === 'roll');
  const glyph = (control: PadControl) => (
    <PadKey control={control}>{padLabel(control, layout)}</PadKey>
  );
  function padBinding(id: string, value: string) {
    if (id === 'keys.views' && perspective) return glyph('perspective');
    if (id === 'keys.pitch' || id === 'keys.bank')
      return <PadKey control={id === 'keys.pitch' ? 'vertical' : 'horizontal'}>{value}</PadKey>;
    if (id === 'keys.throttle')
      return (
        <>
          {glyph('increase')} {glyph('decrease')}
        </>
      );
    if (id === 'keys.rudder' && activity?.aerial && activity.phase === 'flight')
      return (
        <>
          {glyph('dpadLeft')} {glyph('dpadRight')}
        </>
      );
    if (id === 'keys.rudder')
      return (
        <>
          {glyph('yawLeft')} {glyph('yawRight')}
          {!monitorFeed && (
            <>
              {' / '}
              {glyph('dpadLeft')} {glyph('dpadRight')}
            </>
          )}
        </>
      );
    if (id === 'flight.flaps' && !systems.retractableGear)
      return (
        <>
          {glyph('flaps')}
          {' / '}
          {glyph('gear')}
        </>
      );
    const button = id.startsWith('action.') ? 'aircraftAction' : padActions[id];
    return button ? glyph(button) : <kbd>{value}</kbd>;
  }
  function bindings(rows: typeof keyboard | typeof gamepad, pad = false) {
    type Label = (typeof rows)[number][1];
    function visible([, label]: readonly [string, Label]) {
      if (pitch && (label === 'keys.pitch' || label === 'keys.rapidPitch')) return false;
      if (roll && label === 'keys.bank') return false;
      if (!activity) return true;
      if (flightOnly.has(label)) return false;
      if (monitor && (label === 'keys.look' || label === 'keys.zoom')) return false;
      if (airAxes.has(label)) return !!activity.aerial;
      if (label === 'keys.pitch' || label === 'keys.bank') return !!(moving || activity.aerial);
      if (label === 'keys.views') return pad ? !!perspective : !!cameras;
      if (label === 'menu.photograph') return !!photography;
      if (label === 'hud.shutter') return photography === 'capture';
      if (label === 'sky.time') return !smoke;
      return true;
    }
    function caption(label: Label) {
      if (label === 'action.primary') return primary;
      if (moving && label === 'keys.pitch') return deck('foreAft');
      if (moving && label === 'keys.bank') return deck('strafe');
      if (label === 'keys.throttle' && !systems.flaps) return t('riding.speed');
      if (label === 'menu.photograph' && photography === 'frame') return t('keys.activityPhoto');
      return t(label);
    }
    function binding(label: Label, key: string) {
      if (pad) return padBinding(label, key);
      if (monitor && label === 'menu.title') return <kbd>{keycap(APP_KEYS.menu)}</kbd>;
      if (label === 'menu.title' && (activity?.pool?.swimming || activity?.trampoline))
        return <kbd>Esc</kbd>;
      if (moving && label === 'keys.pitch') return <KeyboardDirections layout="vertical" />;
      if (moving && label === 'keys.bank') return <KeyboardDirections layout="horizontal" />;
      return <KeyboardBinding action={label} value={key} />;
    }
    return (
      <dl className="tf-keys">
        {monitorFeed && (
          <div>
            <dt>{t('keys.monitorFeed')}</dt>
            <dd>
              <FeedKeys gamepad={pad} />
            </dd>
          </div>
        )}
        {bridge?.channels && (
          <div>
            <dt>{deck('cameras')}</dt>
            <dd>
              {pad ? (
                <>
                  {glyph('dpadLeft')} {glyph('dpadRight')}
                </>
              ) : (
                <>
                  <KeyboardDirections layout="lateralArrows" />
                  {' / '}
                  {bridge.channels.views.map(({ id }) => (
                    <kbd key={id}>{id}</kbd>
                  ))}
                </>
              )}
            </dd>
          </div>
        )}
        {bridge?.action && (
          <div>
            <dt>{bridge.action[locale] ?? bridge.action.en}</dt>
            <dd>
              {pad ? glyph(SPORT_PAD.use) : <kbd>{keycap(FLIGHT_KEYS.aircraftAction)}</kbd>}
              {monitor && (
                <>
                  {' / '}
                  {pad ? (
                    glyph('flaps')
                  ) : (
                    <>
                      <kbd>{keycap(APP_KEYS.back)}</kbd>
                      {' / '}
                      <kbd>Esc</kbd>
                    </>
                  )}
                </>
              )}
            </dd>
          </div>
        )}
        {bridge && !monitor && (
          <>
            <div>
              <dt>{deck('run')}</dt>
              <dd>{pad ? glyph('sprint') : <kbd>{keycap(FLIGHT_KEYS.shift[0])}</kbd>}</dd>
            </div>
            <div>
              <dt>{t('park.back')}</dt>
              <dd>{pad ? glyph('flaps') : <kbd>{keycap(APP_KEYS.back)}</kbd>}</dd>
            </div>
          </>
        )}
        {smoke && (
          <div>
            <dt>{t('records.smoke')}</dt>
            <dd>{pad ? glyph(SPORT_PAD.light) : <kbd>{keycap(SPORT_KEYS.light)}</kbd>}</dd>
          </div>
        )}
        {choices.flatMap(({ axis, options }) =>
          indices.map((id) => (
            <div key={axis + id}>
              <dt>{options[id][locale] ?? options[id].en}</dt>
              <dd>
                {pad ? (
                  <PadKey control={padAxis[axis][id]}>
                    {STANDARD_PAD.flight.name} {stick[axis][id]}
                  </PadKey>
                ) : (
                  <>
                    <kbd>{keycap(keys[axis][id][0])}</kbd>
                    {' / '}
                    <kbd>{keycap(keys[axis][id][1])}</kbd>
                  </>
                )}
              </dd>
            </div>
          )),
        )}
        {rows.filter(visible).map(([key, label]) => (
          <div key={label}>
            <dt>{caption(label)}</dt>
            <dd>{binding(label, key)}</dd>
          </div>
        ))}
      </dl>
    );
  }

  return (
    <MenuDialog
      name="tf-shortcuts"
      title={t('keys.title')}
      dismiss={dismiss}
      initialFocus="[role=tab][aria-selected=true]"
    >
      <Tabs className="tf-input-tabs" defaultValue={usingPad ? 'gamepad' : 'keyboard'}>
        <TabsList className="tf-tab-strip" aria-label={t('keys.title')}>
          <TabsTab value="keyboard">
            <Keyboard size={17} />
            {t('keys.keyboard')}
          </TabsTab>
          <TabsTab value="gamepad">
            <Gamepad2 size={17} />
            {t('keys.gamepad')}
          </TabsTab>
        </TabsList>
        <TabsPanel value="keyboard">{bindings(keyboard)}</TabsPanel>
        <TabsPanel value="gamepad">
          <p className="tf-pad-info tf-note">
            <span className="tf-stick-legend">
              {t('keys.sticks')
                .split(/(LS|RS)/)
                .map((part) =>
                  part === 'LS' || part === 'RS' ? (
                    <PadKey key={part} control={part === 'LS' ? 'flight' : 'look'}>
                      {part}
                    </PadKey>
                  ) : (
                    part
                  ),
                )}
            </span>
            <output data-connected={connected || undefined}>
              {t(connected ? 'keys.connected' : 'keys.disconnected')}
            </output>
          </p>
          {bindings(gamepad, true)}
        </TabsPanel>
      </Tabs>
    </MenuDialog>
  );
}
