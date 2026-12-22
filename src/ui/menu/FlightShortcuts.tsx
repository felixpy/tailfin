import type { AircraftCommand, FlightSystems } from '@/config/fleet.catalog';
import { useSyncExternalStore } from 'react';
import { Tabs, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs';
import { Gamepad2, Keyboard } from 'lucide-react';
import { appShortcuts, flightShortcuts, gamepadShortcuts } from '@/config/flight-controls';
import { useUi } from '@/i18n/LanguageProvider';
import { MenuDialog } from '../MenuDialog';

function watchGamepads(notify: () => void) {
  window.addEventListener('gamepadconnected', notify);
  window.addEventListener('gamepaddisconnected', notify);
  return () => {
    window.removeEventListener('gamepadconnected', notify);
    window.removeEventListener('gamepaddisconnected', notify);
  };
}

interface ShortcutProps {
  systems: FlightSystems;
  canWave: boolean;
  primary?: string;
  action?: AircraftCommand | null;
  shots: readonly { id: number }[];
  getGamepadConnected: () => boolean;
  dismiss: () => void;
}

export function FlightShortcuts({
  systems,
  canWave,
  primary,
  action,
  shots,
  getGamepadConnected,
  dismiss,
}: ShortcutProps) {
  const { t } = useUi();
  const connected = useSyncExternalStore(watchGamepads, getGamepadConnected);
  const keyboard = [
    ...flightShortcuts(systems, action, canWave),
    [t('keys.drag'), 'keys.look'],
    [t('keys.scroll'), 'keys.zoom'],
    [shots.map(({ id }) => id).join(' '), 'keys.views'],
    ...appShortcuts(),
  ] as const;
  const gamepad = gamepadShortcuts(systems, action);
  function bindings(rows: typeof keyboard | typeof gamepad) {
    return (
      <dl className="tf-keys">
        {rows.map(([key, label]) => (
          <div key={label}>
            <dt>
              {label === 'action.primary'
                ? primary
                : label === 'keys.throttle' && !systems.flaps
                  ? t('riding.speed')
                  : t(label)}
            </dt>
            <dd>
              <kbd>{key}</kbd>
            </dd>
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
      <Tabs className="tf-input-tabs" defaultValue={connected ? 'gamepad' : 'keyboard'}>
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
            <span>{t('keys.sticks')}</span>
            <output data-connected={connected || undefined}>
              {t(connected ? 'keys.connected' : 'keys.disconnected')}
            </output>
          </p>
          {bindings(gamepad)}
        </TabsPanel>
      </Tabs>
    </MenuDialog>
  );
}
