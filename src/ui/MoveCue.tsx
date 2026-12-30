import { useSyncExternalStore, type ReactNode } from 'react';
import { FLIGHT_KEYS, keycap, padLabel } from '@/config/flight-controls';
import { pressing, watchPress } from './input-feedback';
import { Keycap } from './Keycap';
import { useInputHints } from './use-input-source';

const { up, left, right, down } = FLIGHT_KEYS;
const steps = [up[0], left[0], down[0], right[0]];
const keyboardStep = () => steps.find((code) => pressing(code));
const stickStep = () => (pressing('', 'flight') ? 'stick' : undefined);

export function MoveCue({ children }: { children: ReactNode }) {
  const { gamepad } = useInputHints();
  const active = useSyncExternalStore(
    watchPress,
    gamepad ? stickStep : keyboardStep,
    () => undefined,
  );
  const code = active ?? up[0];
  return (
    <span className="tf-hint-action tf-step">
      <Keycap keys={gamepad ? '' : code} pad="flight">
        {gamepad ? padLabel('flight') : keycap(code)}
      </Keycap>
      {children}
    </span>
  );
}
