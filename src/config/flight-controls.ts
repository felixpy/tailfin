import type { AircraftCommand, FlightSystems } from './fleet.catalog';

export const FLIGHT_KEYS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  shift: ['ShiftLeft', 'ShiftRight'],
  yawLeft: 'KeyQ',
  yawRight: 'KeyE',
  increase: 'Equal',
  decrease: 'Minus',
  level: 'KeyL',
  autopilot: 'KeyP',
  flaps: 'KeyX',
  gear: 'KeyG',
  aircraftAction: 'KeyF',
  wave: 'KeyJ',
  previousFeed: 'BracketLeft',
  nextFeed: 'BracketRight',
} as const;

export const APP_KEYS = {
  hud: 'KeyH',
  interface: 'KeyU',
  menu: 'KeyC',
  reset: 'KeyR',
  fullscreen: 'KeyO',
  back: 'KeyB',
  pause: 'Space',
  weather: 'KeyM',
  time: 'KeyT',
  radio: 'KeyI',
  photograph: 'KeyK',
} as const;

export type Direction = 'left' | 'right' | 'up' | 'down';

export const STANDARD_PAD = {
  flight: { name: 'LS', x: 0, y: 1 },
  look: { name: 'RS', x: 2, y: 3 },
  autopilot: { name: 'A', button: 0 },
  flaps: { name: 'B', button: 1 },
  gear: { name: 'X', button: 2 },
  views: { name: 'Y', button: 3 },
  yawLeft: { name: 'LB', button: 4 },
  yawRight: { name: 'RB', button: 5 },
  decrease: { name: 'LT', button: 6 },
  increase: { name: 'RT', button: 7 },
  menu: { name: 'Menu', button: 9 },
  sprint: { name: 'L3', button: 10 },
  perspective: { name: 'R3', button: 11 },
  photograph: { name: 'D-pad ↑', button: 12 },
  aircraftAction: { name: 'D-pad ↓', button: 13 },
  dpadLeft: { name: '←', button: 14 },
  dpadRight: { name: '→', button: 15 },
} as const;

export const SPORT_KEYS = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  trick: 'KeyJ',
  alternate: 'KeyX',
  light: APP_KEYS.time,
} as const;
export const SPORT_PAD = {
  use: 'autopilot',
  left: 'yawLeft',
  trick: 'yawRight',
  settle: 'views',
  light: 'gear',
} as const;

export type GamepadLayout = 'standard' | 'sony';
export type PadControl = keyof typeof STANDARD_PAD;

export function gamepadLayout(id: string): GamepadLayout {
  return /\b(?:sony|playstation|dualshock|dualsense|054c)\b/i.test(id) ? 'sony' : 'standard';
}

const sonyLabels: Partial<Record<PadControl, string>> = {
  autopilot: '×',
  flaps: '○',
  gear: '□',
  views: '△',
  yawLeft: 'L1',
  yawRight: 'R1',
  decrease: 'L2',
  increase: 'R2',
  menu: 'Options',
};

export function padLabel(control: PadControl, layout: GamepadLayout = 'standard') {
  const standard = STANDARD_PAD[control].name;
  return layout === 'sony' ? (sonyLabels[control] ?? standard) : standard;
}

const keycaps: Readonly<Record<string, string>> = {
  ShiftLeft: 'Shift',
  ShiftRight: 'Shift',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Equal: '=',
  Minus: '-',
  BracketLeft: '[',
  BracketRight: ']',
};

export function keycap(code: string) {
  return keycaps[code] ?? code.replace(/^Key/, '');
}

function paired(first: readonly [string, string], second: readonly [string, string]) {
  return `${keycap(first[0])} ${keycap(second[0])} / ${keycap(first[1])} ${keycap(second[1])}`;
}

function systems(equipment: FlightSystems, ap: string, gear: string, flaps: string) {
  const flapKeys = equipment.retractableGear ? flaps : `${flaps} / ${gear}`;
  return [
    ...(equipment.autopilot ? [[ap, 'flight.auto'] as const] : []),
    ...(equipment.retractableGear ? [[gear, 'keys.gear'] as const] : []),
    ...(equipment.flaps ? [[flapKeys, 'flight.flaps'] as const] : []),
  ];
}

function actionShortcut(action: AircraftCommand | null, key: string) {
  return action ? ([[key, `action.${action}`]] as const) : [];
}

export function flightShortcuts(
  equipment: FlightSystems,
  action: AircraftCommand | null = null,
  canWave = false,
) {
  const k = FLIGHT_KEYS;
  return [
    [paired(k.up, k.down), 'keys.pitch'],
    [`⇧ ${keycap(k.up[0])} / ⇧ ${keycap(k.down[0])}`, 'keys.rapidPitch'],
    [paired(k.left, k.right), 'keys.bank'],
    [`${keycap(k.yawLeft)} ${keycap(k.yawRight)}`, 'keys.rudder'],
    [`${keycap(k.increase)} ${keycap(k.decrease)}`, 'keys.throttle'],
    [keycap(k.level), 'keys.level'],
    ...systems(equipment, keycap(k.autopilot), keycap(k.gear), keycap(k.flaps)),
    ...actionShortcut(action, keycap(k.aircraftAction)),
    ...(canWave ? ([[keycap(k.wave), 'riding.wave']] as const) : []),
  ] as const;
}

export function gamepadShortcuts(
  equipment: FlightSystems,
  action: AircraftCommand | null = null,
  layout: GamepadLayout = 'standard',
) {
  const label = (control: PadControl) => padLabel(control, layout);
  return [
    [`${label('flight')} ↓ ↑`, 'keys.pitch'],
    [`${label('flight')} ← →`, 'keys.bank'],
    [
      `${label('yawLeft')} ${label('yawRight')} / ${label('dpadLeft')} ${label('dpadRight')}`,
      'keys.rudder',
    ],
    [`${label('increase')} ${label('decrease')}`, 'keys.throttle'],
    ...systems(equipment, label('autopilot'), label('gear'), label('flaps')),
    ...actionShortcut(action, label('aircraftAction')),
    [label('look'), 'keys.look'],
    [label('views'), 'keys.views'],
    [label('photograph'), 'menu.photograph'],
  ] as const;
}

export function appShortcuts() {
  const k = APP_KEYS;
  return [
    [keycap(k.hud), 'keys.hud'],
    [keycap(k.interface), 'hud.interface'],
    [keycap(k.weather), 'sky.weather'],
    [keycap(k.time), 'sky.time'],
    [keycap(k.radio), 'keys.radio'],
    [keycap(k.reset), 'flight.reset'],
    [keycap(k.photograph), 'menu.photograph'],
    [`⇧ ${keycap(k.photograph)}`, 'hud.shutter'],
    [keycap(k.pause), 'keys.pause'],
    [keycap(k.fullscreen), 'keys.fullscreen'],
    [`Esc / ${keycap(k.menu)}`, 'menu.title'],
  ] as const;
}
