import { type Direction, STANDARD_PAD as pad } from '@/config/flight-controls';
import { clamp } from './flight-atmosphere';
import { noteGamepad } from './input-source';

export interface GamepadFlightAxes {
  readonly rollAxis: number;
  readonly pitchAxis: number;
  readonly rudderAxis: number;
  readonly throttleAxis: number;
}

export interface GamepadState extends GamepadFlightAxes {
  readonly index: number;
  readonly id: string;
  readonly buttons?: readonly number[];
  readonly lookX: number;
  readonly lookY: number;
  readonly autopilot: boolean;
  readonly flaps: boolean;
  readonly gear: boolean;
  readonly views: boolean;
  readonly photograph: boolean;
  readonly aircraftAction: boolean;
  readonly dpadYaw: boolean;
}

export const NO_GAMEPAD_STATE: GamepadState = {
  index: -1,
  id: '',
  rollAxis: 0,
  pitchAxis: 0,
  rudderAxis: 0,
  throttleAxis: 0,
  lookX: 0,
  lookY: 0,
  autopilot: false,
  flaps: false,
  gear: false,
  views: false,
  photograph: false,
  aircraftAction: false,
  dpadYaw: false,
};

export function dpadDirection(state: GamepadState, last?: GamepadState): Direction | undefined {
  if (state.dpadYaw) {
    const left = state.buttons?.includes(pad.dpadLeft.button);
    if (last?.buttons?.includes(left ? pad.dpadLeft.button : pad.dpadRight.button)) return;
    return left ? 'left' : 'right';
  }
  if (state.photograph === state.aircraftAction) return;
  if (state.photograph && !last?.photograph) return 'up';
  if (state.aircraftAction && !last?.aircraftAction) return 'down';
  return;
}

export function sameGamepad(state: GamepadState, last: GamepadState | null): last is GamepadState {
  return state.index === last?.index && state.id === last.id;
}

export function gamepadHeld(state: GamepadState) {
  return !!(
    state.buttons?.length ||
    state.pitchAxis ||
    state.rollAxis ||
    state.lookX ||
    state.lookY ||
    state.throttleAxis
  );
}

const STICK_DEADZONE = 0.12;
const TRIGGER_DEADZONE = 0.04;
const BUTTON_PRESS = 0.5;

function stick(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return 0;
  const magnitude = Math.abs(value);
  if (magnitude <= STICK_DEADZONE) return 0;
  return clamp(Math.sign(value) * ((magnitude - STICK_DEADZONE) / (1 - STICK_DEADZONE)), -1, 1);
}

function trigger(button: GamepadButton | undefined): number {
  const value = button?.value ?? 0;
  if (!Number.isFinite(value) || value <= TRIGGER_DEADZONE) return 0;
  return clamp((value - TRIGGER_DEADZONE) / (1 - TRIGGER_DEADZONE), 0, 1);
}

function availableGamepads(): readonly (Gamepad | null)[] {
  try {
    return globalThis.navigator?.getGamepads?.() ?? [];
  } catch {
    return [];
  }
}

function standardPad(pads: readonly (Gamepad | null)[]) {
  return pads.find((device) => device?.connected && device.mapping === 'standard');
}

export function hasStandardGamepad() {
  return !!standardPad(availableGamepads());
}

function pressed(button: GamepadButton | undefined) {
  return !!button && (button.pressed || button.value >= BUTTON_PRESS);
}

export function readGamepadState(
  pads: readonly (Gamepad | null)[] = availableGamepads(),
): GamepadState | null {
  const device = standardPad(pads);
  return device ? readDevice(device, true) : null;
}

export function pollGamepadState(dpadSteers = true): GamepadState | null {
  const device = standardPad(availableGamepads());
  const state = device ? readDevice(device, dpadSteers) : null;
  noteGamepad(device ?? undefined, state?.buttons);
  return state;
}

function readDevice(device: Gamepad, dpadSteers: boolean): GamepadState {
  const { axes, buttons } = device;
  const dpadLeft = pressed(buttons[pad.dpadLeft.button]);
  const dpadRight = pressed(buttons[pad.dpadRight.button]);
  const left = pressed(buttons[pad.yawLeft.button]) || (dpadSteers && dpadLeft);
  const right = pressed(buttons[pad.yawRight.button]) || (dpadSteers && dpadRight);

  return {
    index: device.index,
    id: device.id ?? '',
    buttons: Array.from(buttons).flatMap((b, i) => (pressed(b) ? [i] : [])),
    rollAxis: stick(axes[pad.flight.x]),
    pitchAxis: stick(axes[pad.flight.y]),
    rudderAxis: (right ? 1 : 0) - (left ? 1 : 0),
    throttleAxis: trigger(buttons[pad.increase.button]) - trigger(buttons[pad.decrease.button]),
    lookX: stick(axes[pad.look.x]),
    lookY: stick(axes[pad.look.y]),
    autopilot: pressed(buttons[pad.autopilot.button]),
    flaps: pressed(buttons[pad.flaps.button]),
    gear: pressed(buttons[pad.gear.button]),
    views: pressed(buttons[pad.views.button]),
    dpadYaw: dpadLeft || dpadRight,
    photograph: pressed(buttons[pad.photograph.button]),
    aircraftAction: pressed(buttons[pad.aircraftAction.button]),
  };
}
