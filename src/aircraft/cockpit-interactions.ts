import { acceptsShortcut } from '@/platform/keyboard';
import { APP_KEYS } from '@/config/flight-controls';
import type { DisposableBag } from '@engine/core/disposable';

export function registerFlightShortcuts(params: {
  disposables: DisposableBag;
  cycleWeather: () => void;
  cycleTimeOfDay: () => void;
  cycleRadio: () => void;
}): void {
  const { disposables, cycleWeather, cycleTimeOfDay, cycleRadio } = params;
  disposables.listen(window, 'keydown', (event: KeyboardEvent) => {
    if (event.repeat || !acceptsShortcut(event)) return;
    if (event.code === APP_KEYS.weather) {
      cycleWeather();
    } else if (event.code === APP_KEYS.time) {
      cycleTimeOfDay();
    } else if (event.code === APP_KEYS.radio) {
      cycleRadio();
    }
  });
}
