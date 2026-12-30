import { FLIGHT_KEYS as keys, SPORT_KEYS, STANDARD_PAD } from '@/config/flight-controls';
import type { MotionControls } from '@/config/vehicle-motion';
import { clamp } from './flight-atmosphere';
import type { GamepadState } from './gamepad-input';

export type CharacterMode = 'walk' | 'swim';
export const diveKey = 'KeyC';
export const riseKey = 'KeyR';
const movementCodes = {
  forward: keys.up[0],
  rise: riseKey,
  dive: diveKey,
  W: keys.up[0],
  S: keys.down[0],
  A: keys.left[0],
  D: keys.right[0],
} as const;

export function movementContacts(getTarget?: () => object | undefined) {
  const contacts = new Set<{ code: string; target: object | undefined; beat: boolean }>();
  const hold = (direction: keyof typeof movementCodes) => {
    const contact = {
      code: movementCodes[direction],
      target: getTarget?.(),
      beat: direction.length === 1,
    };
    contacts.add(contact);
    return () => {
      contacts.delete(contact);
    };
  };
  function merge(physical: ReadonlySet<string>, mode?: CharacterMode) {
    if (!contacts.size) return physical;
    const target = getTarget?.();
    const down = new Set(physical);
    for (const contact of contacts) {
      if (
        target !== contact.target ||
        (!contact.beat && (!mode || (mode !== 'swim' && contact.code !== keys.up[0])))
      )
        contacts.delete(contact);
      else down.add(contact.code);
    }
    return down;
  }
  return { hold, merge, clear: () => contacts.clear() };
}

export const actions = {
  [diveKey]: 'absorb',
  [SPORT_KEYS.light]: 'light',
  [SPORT_KEYS.alternate]: 'technique',
  KeyZ: 'perspective',
  KeyB: 'back',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
} as const;

export function readCharacterInput(
  mode: CharacterMode,
  down: ReadonlySet<string>,
  gamepad: GamepadState,
  tricks = false,
) {
  const axis = (positive: string, negative: string, analog: number) =>
    clamp(Number(down.has(positive)) - Number(down.has(negative)) + analog, -1, 1);
  const movement = (
    positive: readonly [string, string],
    negative: readonly [string, string],
    analog: number,
  ) => {
    const held = (pair: readonly [string, string]) =>
      down.has(pair[0]) || (tricks && down.has(pair[1]));
    return clamp(Number(held(positive)) - Number(held(negative)) + analog, -1, 1);
  };
  const controls: MotionControls = {
    level: false,
    sprint:
      keys.shift.some((key) => down.has(key)) ||
      !!gamepad.buttons?.includes(STANDARD_PAD.sprint.button),
    rollAxis: movement(keys.right, keys.left, gamepad.rollAxis),
    pitchAxis: movement(keys.up, keys.down, -gamepad.pitchAxis),
    rudderAxis: axis(keys.yawRight, keys.yawLeft, gamepad.rudderAxis),
    throttleAxis: mode === 'swim' ? axis(riseKey, diveKey, gamepad.throttleAxis) : 0,
  };
  return {
    controls,
    lookX: tricks ? gamepad.lookX : axis(keys.right[1], keys.left[1], gamepad.lookX),
    lookY: tricks ? gamepad.lookY : axis(keys.down[1], keys.up[1], gamepad.lookY),
  };
}
