import { useSyncExternalStore, type ReactNode } from 'react';
import { pressing, watchPress, type PadHint } from './input-feedback';
import { FLIGHT_KEYS, SPORT_PAD, keycap } from '@/config/flight-controls';
import { useInputHints, useInputSource } from './use-input-source';
import { PadKey } from './PadKey';
import './keycap.css';

export function usePress(keys: string, pad?: PadHint) {
  const gamepad = useInputSource() === 'gamepad';
  return useSyncExternalStore(
    watchPress,
    () => (gamepad ? !!pad && pressing(keys, pad) : pressing(keys)),
    () => false,
  );
}

export function MouseKey({
  button,
  label,
  keys = '',
}: {
  button: 'LMB' | 'RMB';
  label: string;
  keys?: string;
}) {
  const active = usePress(button + ' ' + keys);
  return (
    <kbd className="tf-mouse-key" aria-label={label} title={label} data-down={active || undefined}>
      <svg width="24" height="30" viewBox="0 0 24 30" fill="none" aria-hidden="true">
        <rect
          x="3"
          y="1.2"
          width="18"
          height="27.6"
          rx="8.3"
          stroke="currentColor"
          strokeWidth="1.9"
        />
        <path d="M12 2v11H3m9 0h9" stroke="currentColor" strokeWidth="1.3" />
        <path
          transform={button === 'LMB' ? 'translate(24 0) scale(-1 1)' : undefined}
          d="M13.3 2.2Q20 3 20 10v1.9h-6.7Z"
          fill="currentColor"
        />
      </svg>
    </kbd>
  );
}
export function Keycap({
  keys,
  pad,
  children,
  hidden,
}: {
  keys: string;
  pad?: PadHint | undefined;
  children: ReactNode;
  hidden?: boolean | undefined;
}) {
  const active = usePress(keys, pad);
  const gamepad = useInputSource() === 'gamepad';
  if (gamepad && pad)
    return (
      <PadKey control={pad} active={active} hidden={hidden}>
        {children}
      </PadKey>
    );
  return (
    <kbd aria-hidden={hidden} data-down={active || undefined}>
      {children}
    </kbd>
  );
}
const { up, left, down, right } = FLIGHT_KEYS;
const directions = {
  move: [up[0], down[0], left[0], right[0]],
  horizontal: [left[0], right[0]],
  vertical: [up[0], down[0]],
  lateralArrows: [left[1], right[1]],
  floors: [up[1], down[1]],
  yaw: [FLIGHT_KEYS.yawLeft, FLIGHT_KEYS.yawRight],
} as const;

export function DirectionKeys({
  layout,
  hidden,
}: {
  layout: Exclude<keyof typeof directions, 'lateralArrows'>;
  hidden?: boolean;
}) {
  const { gamepad, cap } = useInputHints();
  if (gamepad) {
    if (layout === 'yaw')
      return (
        <span className="tf-pair" aria-hidden={hidden}>
          <Keycap keys="" pad="yawLeft">
            {cap('', 'yawLeft')}
          </Keycap>
          <Keycap keys="" pad="yawRight">
            {cap('', 'yawRight')}
          </Keycap>
        </span>
      );
    const axis = layout === 'move' ? 'flight' : layout === 'floors' ? 'vertical' : layout;
    const suffix = layout === 'horizontal' ? ' ↔' : layout === 'vertical' ? ' ↕' : '';
    return (
      <Keycap keys="" pad={axis} hidden={hidden}>
        {cap('', 'flight') + suffix}
      </Keycap>
    );
  }
  return <KeyboardDirections layout={layout} hidden={hidden} />;
}

export function KeyboardDirections({
  layout,
  hidden,
}: {
  layout: keyof typeof directions;
  hidden?: boolean | undefined;
}) {
  return (
    <span className="tf-directions" data-layout={layout} aria-hidden={hidden}>
      {directions[layout].map((code) => (
        <Keycap key={code} keys={code}>
          {keycap(code)}
        </Keycap>
      ))}
    </span>
  );
}

export function ActionKey({ sport = false }: { sport?: boolean }) {
  const input = sport ? SPORT_PAD.use : 'aircraftAction';
  const { cap } = useInputHints();
  return (
    <Keycap keys={FLIGHT_KEYS.aircraftAction} pad={input}>
      {cap(keycap(FLIGHT_KEYS.aircraftAction), input)}
    </Keycap>
  );
}

export function SprintKey() {
  const { cap } = useInputHints();
  return (
    <Keycap keys={FLIGHT_KEYS.shift.join(' ')} pad="sprint">
      {cap(keycap(FLIGHT_KEYS.shift[0]), 'sprint')}
    </Keycap>
  );
}
