import type { TouchFlightAxes } from '@/contracts';
import { FLIGHT_KEYS as keys } from '@/config/flight-controls';
import type { GamepadFlightAxes } from './gamepad-input';
import type { MotionControls } from './flight-model';
import { clamp } from './flight-atmosphere';

export function held(down: ReadonlySet<string>, codes: readonly string[]) {
  for (const code of codes) if (down.has(code)) return 1;
  return 0;
}

export function readManualFlightAxes(
  keysDown: ReadonlySet<string>,
  gamepad?: GamepadFlightAxes | null,
  touch?: TouchFlightAxes,
): MotionControls {
  const pitch = held(keysDown, keys.up) - held(keysDown, keys.down);
  const rapidPitch =
    pitch !== 0 &&
    held(keysDown, keys.shift) &&
    (keysDown.has(keys.up[0]) || keysDown.has(keys.down[0]));
  return {
    ...(rapidPitch && { rapidPitch: true }),
    level: keysDown.has(keys.level),
    rollAxis: clamp(
      held(keysDown, keys.right) -
        held(keysDown, keys.left) +
        (gamepad?.rollAxis ?? 0) +
        (touch?.rollAxis ?? 0),
      -1,
      1,
    ),
    pitchAxis: clamp(pitch + (gamepad?.pitchAxis ?? 0) + (touch?.pitchAxis ?? 0), -1, 1),
    throttleAxis: clamp(
      Number(keysDown.has(keys.increase)) -
        Number(keysDown.has(keys.decrease)) +
        (gamepad?.throttleAxis ?? 0) +
        (touch?.throttleAxis ?? 0),
      -1,
      1,
    ),
    rudderAxis: clamp(
      Number(keysDown.has(keys.yawRight)) -
        Number(keysDown.has(keys.yawLeft)) +
        (gamepad?.rudderAxis ?? 0),
      -1,
      1,
    ),
  };
}
