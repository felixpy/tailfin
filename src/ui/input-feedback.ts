import { STANDARD_PAD as pad, type PadControl } from '@/config/flight-controls';
import { acceptsShortcut } from '@/platform/keyboard';
import { keyboardInput, watchPadSamples } from '@/simulation/input-source';

const subscribers = new Set<() => void>();
const held = new Map<string, number>();
const pending = new Map<string, number>();
const minPress = 165;
let previous = 0;
let stopWatching: (() => void) | undefined;

function changed() {
  for (const notify of subscribers) notify();
}
function press(id: string) {
  if (held.has(id) && !pending.has(id)) return;
  window.clearTimeout(pending.get(id));
  pending.delete(id);
  held.set(id, performance.now());
  changed();
}
function release(id: string) {
  const start = held.get(id);
  if (start === undefined || pending.has(id)) return;
  const clear = () => {
    pending.delete(id);
    held.delete(id);
    changed();
  };
  const remaining = minPress - (performance.now() - start);
  if (remaining > 0) pending.set(id, window.setTimeout(clear, remaining));
  else clear();
}
function reset() {
  previous = 0;
  for (const timer of pending.values()) window.clearTimeout(timer);
  pending.clear();
  if (!held.size) return;
  held.clear();
  changed();
}

export function noteShortcutPress(code: string) {
  keyboardInput();
  if (subscribers.size) press(code);
}

const down = (event: KeyboardEvent) => {
  if (!event.repeat && acceptsShortcut(event)) press(event.code);
};
const up = (event: KeyboardEvent) => release(event.code);
const mouseDown = (event: MouseEvent) => {
  if (event.button === 0) press('LMB');
  else if (event.button === 2) press('RMB');
};
const mouseUp = (event: MouseEvent) => {
  if (event.button === 0) release('LMB');
  else if (event.button === 2) release('RMB');
};
const wheel = () => {
  press('Wheel');
  release('Wheel');
};

export function watchPress(notify: () => void) {
  subscribers.add(notify);
  if (subscribers.size === 1) {
    stopWatching = watchPadSamples(feedbackPad);
    window.addEventListener('keydown', down, true);
    window.addEventListener('mousedown', mouseDown, true);
    window.addEventListener('mouseup', mouseUp, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('wheel', wheel, { capture: true, passive: true });
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', reset);
  }
  return () => {
    subscribers.delete(notify);
    if (subscribers.size) return;
    stopWatching?.();
    stopWatching = undefined;
    window.removeEventListener('keydown', down, true);
    window.removeEventListener('mousedown', mouseDown, true);
    window.removeEventListener('mouseup', mouseUp, true);
    window.removeEventListener('keyup', up, true);
    window.removeEventListener('wheel', wheel, true);
    window.removeEventListener('blur', reset);
    document.removeEventListener('visibilitychange', reset);
    reset();
  };
}

const stick = 16;
function feedbackPad(device?: Gamepad, buttons?: readonly number[]) {
  if (!subscribers.size) return;
  let mask = 0;
  if (device) {
    for (const i of buttons ?? []) if (i >= 0 && i < stick) mask |= 1 << i;
    for (const { button } of [pad.decrease, pad.increase])
      if ((device.buttons[button]?.value ?? 0) > 0.15) mask |= 1 << button;
    for (let i = 0; i < 4; i++) {
      const value = device.axes[i] ?? 0;
      if (Math.abs(value) >= 0.24) mask |= 1 << (stick + i * 2 + Number(value > 0));
    }
  }
  let delta = previous ^ mask;
  previous = mask;
  while (delta) {
    const bit = 31 - Math.clz32(delta);
    if (mask & (1 << bit)) press('pad' + bit);
    else release('pad' + bit);
    delta ^= 1 << bit;
  }
}
export type PadHint = PadControl | 'left' | 'right' | 'up' | 'down' | 'horizontal' | 'vertical';
const axes = {
  flight: [16, 17, 18, 19],
  look: [20, 21, 22, 23],
  horizontal: [16, 17],
  vertical: [18, 19],
  left: [16],
  right: [17],
  up: [18],
  down: [19],
};
export function pressing(keys: string, control?: PadHint) {
  if (control) {
    if (control in axes) return axes[control as keyof typeof axes].some((n) => held.has('pad' + n));
    const slot = pad[control as PadControl];
    return 'button' in slot && held.has('pad' + slot.button);
  }
  return keys.split(/[ /]+/).some((k) => held.has(/^[A-Z]$/.test(k) ? 'Key' + k : k));
}
