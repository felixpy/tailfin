import type { ActionPrompt } from '@/gameplay/aircraft-action';
import { useUi } from '@/i18n/LanguageProvider';
import { padLabel, type PadControl } from '@/config/flight-controls';
import { useState, useSyncExternalStore } from 'react';
import { getGamepadLayout, getInputSource, watchInputSource } from '@/simulation/input-source';

export function useCoarsePointer() {
  const [pointer] = useState(() => globalThis.matchMedia?.('(pointer: coarse)'));
  return pointer?.matches ?? false;
}

export function useInputSource() {
  return useSyncExternalStore(watchInputSource, getInputSource, () => 'keyboard' as const);
}

export function useGamepadLayout() {
  return useSyncExternalStore(watchInputSource, getGamepadLayout, () => 'standard' as const);
}
export function useInputHints() {
  const gamepad = useInputSource() === 'gamepad';
  const layout = useGamepadLayout();
  const cap = (keyboard: string, button: PadControl) =>
    gamepad ? padLabel(button, layout) : keyboard;
  return { gamepad, layout, cap };
}

export function useActionHints(prompt: ActionPrompt | undefined) {
  const { locale } = useUi();
  const input = useInputHints();
  const pad = input.gamepad && prompt?.gamepadDetail;
  const detail = pad || prompt?.detail;
  let hint = detail?.[locale] ?? detail?.en;
  if (pad && input.layout !== 'standard') {
    hint = hint?.replace(/\b(LT|RT)\b/g, (token) =>
      padLabel(token === 'LT' ? 'decrease' : 'increase', input.layout),
    );
  }
  return { ...input, hint };
}
