import { useEffect } from 'react';
import { APP_KEYS } from '@/config/flight-controls';
import type { FlightRuntime } from '@/contracts';
import { acceptsShortcut } from '@/platform/keyboard';

export function useActivityBack(
  enabled: boolean,
  monitor: boolean,
  handle: FlightRuntime,
  backToActivity: () => void,
) {
  useEffect(() => {
    if (!enabled) return;
    function back(event: KeyboardEvent) {
      if (event.key !== 'Backspace' && (monitor || event.code !== APP_KEYS.back)) return;
      if (event.shiftKey || !acceptsShortcut(event)) return;
      event.preventDefault();
      if (event.repeat) return;
      if (monitor) {
        handle.characterButton?.('back', true);
        handle.characterButton?.('back', false);
      } else backToActivity();
    }
    window.addEventListener('keydown', back);
    return () => window.removeEventListener('keydown', back);
  }, [enabled, monitor, handle, backToActivity]);
}
