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
  aircraftAction: 'KeyV',
  wave: 'KeyJ',
} as const;

export const APP_KEYS = {
  hud: 'KeyH',
  menu: 'KeyC',
  reset: 'KeyR',
  fullscreen: 'KeyF',
  pause: 'Space',
  weather: 'KeyM',
  time: 'KeyT',
  radio: 'KeyB',
  photograph: 'KeyK',
} as const;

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
  photograph: { name: 'D-pad ↑', button: 12 },
  aircraftAction: { name: 'D-pad ↓', button: 13 },
  dpadLeft: { name: '←', button: 14 },
  dpadRight: { name: '→', button: 15 },
} as const;

const keycaps: Readonly<Record<string, string>> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Equal: '=',
  Minus: '-',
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

export function gamepadShortcuts(equipment: FlightSystems, action: AircraftCommand | null = null) {
  const p = STANDARD_PAD;
  return [
    [`${p.flight.name} ↓ ↑`, 'keys.pitch'],
    [`${p.flight.name} ← →`, 'keys.bank'],
    [
      `${p.yawLeft.name} ${p.yawRight.name} / ${p.dpadLeft.name} ${p.dpadRight.name}`,
      'keys.rudder',
    ],
    [`${p.increase.name} ${p.decrease.name}`, 'keys.throttle'],
    ...systems(equipment, p.autopilot.name, p.gear.name, p.flaps.name),
    ...actionShortcut(action, p.aircraftAction.name),
    [p.look.name, 'keys.look'],
    [p.views.name, 'keys.views'],
    [p.photograph.name, 'menu.photograph'],
  ] as const;
}

export function appShortcuts() {
  const k = APP_KEYS;
  return [
    [keycap(k.hud), 'keys.hud'],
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
