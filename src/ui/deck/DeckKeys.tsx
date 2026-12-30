import { Button } from '@ui-sdk/react/button';
import type { ReactNode } from 'react';
import type { FlightRuntime } from '@/contracts';
import {
  APP_KEYS,
  FLIGHT_KEYS,
  SPORT_PAD,
  keycap,
  type PadControl,
} from '@/config/flight-controls';
import type { CharacterCommand } from '@/gameplay/expedition';
import { deckCopy } from '@/i18n/deck';
import { useUi } from '@/i18n/LanguageProvider';
import { Keycap } from '../Keycap';
import { useInputHints } from '../use-input-source';

const bindings = {
  use: [keycap(FLIGHT_KEYS.aircraftAction), SPORT_PAD.use],
  back: [keycap(APP_KEYS.back), 'flaps'],
  perspective: ['Z', 'perspective'],
} as const satisfies Record<string, readonly [string, PadControl]>;

export type Binding = { shortcut: string; cap: string; control: PadControl };

export function useDeck(handle: FlightRuntime) {
  const { locale, t } = useUi();
  const text = deckCopy(locale);
  const { gamepad: onPad, cap } = useInputHints();
  const bind = (key: keyof typeof bindings): Binding => {
    const [shortcut, control] = bindings[key];
    return { shortcut, control, cap: cap(shortcut, control) };
  };
  const tap = (key: CharacterCommand | 'use') => {
    if (key === 'use') handle.triggerAircraftAction();
    else {
      handle.characterButton?.(key, true);
      handle.characterButton?.(key, false);
    }
  };
  return {
    text,
    tap,
    locale,
    onPad,
    bind,
    cap,
    look: cap(t('keys.drag'), 'look'),
    lookLabel: t('keys.look'),
  };
}
export function Key({
  binding,
  children,
  go,
  accent = false,
  primary,
  description,
}: {
  binding?: Binding | undefined;
  children: ReactNode;
  go: () => void;
  accent?: boolean;
  primary?: string;
  description?: string | undefined;
}) {
  return (
    <Button
      type="button"
      className={primary ? 'tf-dkey tf-quick-action' : accent ? 'tf-dkey is-gold' : 'tf-dkey'}
      aria-label={primary}
      aria-description={description}
      aria-keyshortcuts={binding?.shortcut}
      onClick={(event) => {
        if (event.detail) event.currentTarget.blur();
        go();
      }}
    >
      {binding && (
        <Keycap keys={binding.shortcut} pad={binding.control} hidden>
          {binding.cap}
        </Keycap>
      )}
      {children}
    </Button>
  );
}
