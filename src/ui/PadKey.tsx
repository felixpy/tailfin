import type { ReactNode } from 'react';
import type { PadHint } from './input-feedback';
import './pad-key.css';

const compass = { up: 0, right: 90, down: 180, left: 270 };
const axes = {
  flight: [],
  look: [],
  sprint: [],
  perspective: [],
  up: [compass.up],
  down: [compass.down],
  left: [compass.left],
  right: [compass.right],
  horizontal: [compass.left, compass.right],
  vertical: [compass.up, compass.down],
};
const dpad = { photograph: 0, dpadRight: 90, aircraftAction: 180, dpadLeft: 270 };

function shapeFor(control: PadHint) {
  if (control in axes) return 'stick';
  if (control in dpad) return 'dpad';
  if (control === 'increase' || control === 'decrease') return 'trigger';
  if (control === 'yawLeft' || control === 'yawRight') return 'shoulder';
  return 'face';
}

function Outline({ control }: { control: PadHint }) {
  if (control in axes)
    return (
      <>
        <circle cx="18" cy="19.2" r="11.4" fill="#101d2c" stroke="currentColor" />
        <circle cx="18" cy="16.6" r="10.1" fill="currentColor" />
        {axes[control as keyof typeof axes].map((angle) => (
          <path key={angle} transform={`rotate(${angle} 18 18)`} d="M12 4 18 -2 24 4Z" />
        ))}
      </>
    );
  if (control in dpad)
    return (
      <>
        <path
          d="M12 3H24V12H33V24H24V33H12V24H3V12H12Z"
          fill="#101d2cd9"
          stroke="currentColor"
          strokeLinejoin="round"
        />
        <g transform={`rotate(${dpad[control as keyof typeof dpad]} 18 18)`}>
          <path d="M12 3H24V13L18 18 12 13Z" />
          <path d="M14 11 18 6 22 11Z" fill="#0b1928" />
        </g>
      </>
    );
  if (control === 'increase' || control === 'decrease')
    return (
      <path
        d="M3 26V15Q3 10 8 8L24 4Q33 2 33 11V26Q33 30 29 30H7Q3 30 3 26Z"
        transform={control === 'increase' ? 'translate(36 0) scale(-1 1)' : undefined}
      />
    );
  if (control === 'yawLeft' || control === 'yawRight')
    return <rect x="1" y="7" width="34" height="22" rx="6" />;
  return <circle cx="18" cy="18" r="14" />;
}

interface Props {
  control: PadHint;
  children: ReactNode;
  hidden?: boolean | undefined;
  active?: boolean;
}

export function PadKey({ control, children, hidden, active }: Props) {
  const shape = shapeFor(control);
  const mark =
    shape === 'dpad'
      ? ''
      : shape !== 'stick'
        ? children
        : control === 'look'
          ? 'R'
          : control === 'sprint'
            ? 'L3'
            : control === 'perspective'
              ? 'R3'
              : 'L';
  return (
    <kbd
      className="tf-pad-key"
      data-control={control}
      data-shape={shape}
      data-down={active || undefined}
      aria-hidden={hidden}
    >
      <svg viewBox="0 0 36 36" fill="currentColor" aria-hidden="true" focusable="false">
        <Outline control={control} />
      </svg>
      <span className="tf-pad-label">{children}</span>
      <i aria-hidden="true" data-mark={control === 'menu' ? '☰' : mark} />
    </kbd>
  );
}
