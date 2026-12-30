import { gamepadLayout, STANDARD_PAD as pad, type GamepadLayout } from '@/config/flight-controls';

export type InputSource = 'keyboard' | 'gamepad';
type PadSample = (device?: Gamepad, buttons?: readonly number[]) => void;
const padListeners = new Set<PadSample>();
export function watchPadSamples(listener: PadSample) {
  padListeners.add(listener);
  return () => padListeners.delete(listener);
}

let source: InputSource = 'keyboard';
let layout: GamepadLayout = 'standard';
let index = -1;
let id = '';
let held = 0;
const axes = new Float64Array(6);
const listeners = new Set<() => void>();

export const getInputSource = () => source;
export const getGamepadLayout = () => layout;

function publish(next: InputSource, nextLayout = layout) {
  if (source === next && layout === nextLayout) return;
  source = next;
  layout = nextLayout;
  for (const notify of listeners) notify();
}

export function keyboardInput() {
  publish('keyboard');
}

function pushed(slot: number, value = 0, threshold = 0.24) {
  if (!Number.isFinite(value)) value = 0;
  const last = axes[slot]!;
  const magnitude = Math.abs(value);
  const fresh =
    magnitude >= threshold &&
    Math.abs(value - last) >= 0.12 &&
    (last * value <= 0 || magnitude > Math.abs(last));
  if (fresh || magnitude < Math.abs(last)) axes[slot] = magnitude < threshold / 2 ? 0 : value;
  return fresh;
}

export function noteGamepad(device: Gamepad | undefined, buttons?: readonly number[]) {
  for (const observe of padListeners) observe(device, buttons);
  const nextIndex = device?.index ?? -1;
  const nextId = device?.id ?? '';
  const changed = index !== nextIndex || id !== nextId;
  if (changed) {
    index = nextIndex;
    id = nextId;
    held = 0;
    axes.fill(0);
  }
  if (!device) return publish('keyboard', 'standard');
  let mask = 0;
  for (const button of buttons ?? []) {
    if (button > pad.dpadRight.button) continue;
    if (
      (button === pad.decrease.button || button === pad.increase.button) &&
      device.buttons[button]?.value
    )
      continue;
    mask |= 1 << button;
  }
  let fresh = !!(mask & ~held);
  held = mask;
  for (let i = 0; i < 4; i++) if (pushed(i, device.axes[i])) fresh = true;
  if (pushed(4, device.buttons[pad.decrease.button]?.value, 0.16)) fresh = true;
  if (pushed(5, device.buttons[pad.increase.button]?.value, 0.16)) fresh = true;
  if (changed || fresh)
    publish(fresh ? 'gamepad' : 'keyboard', changed ? gamepadLayout(id) : layout);
}

function disconnected(event: GamepadEvent) {
  if (!event.gamepad || event.gamepad.index === index) noteGamepad(undefined);
}

function key(event: KeyboardEvent) {
  if (!event.repeat) keyboardInput();
}

let pointerX = 0;
let pointerY = 0;
function move(event: MouseEvent) {
  if (
    event.movementX ||
    event.movementY ||
    pointerX !== event.clientX ||
    pointerY !== event.clientY
  )
    keyboardInput();
  pointerX = event.clientX;
  pointerY = event.clientY;
}

const physical = ['pointerdown', 'mousedown', 'touchstart', 'wheel'] as const;

export function watchInputSource(notify: () => void = () => {}) {
  const target = window;
  listeners.add(notify);
  if (listeners.size === 1) {
    for (const name of physical)
      target.addEventListener(name, keyboardInput, { capture: true, passive: true });
    target.addEventListener('keydown', key, true);
    target.addEventListener('pointermove', move, true);
    target.addEventListener('mousemove', move, true);
    target.addEventListener('gamepaddisconnected', disconnected);
  }
  return () => {
    listeners.delete(notify);
    if (listeners.size) return;
    for (const name of physical) target.removeEventListener(name, keyboardInput, true);
    target.removeEventListener('keydown', key, true);
    target.removeEventListener('pointermove', move, true);
    target.removeEventListener('mousemove', move, true);
    target.removeEventListener('gamepaddisconnected', disconnected);
    noteGamepad(undefined);
  };
}
