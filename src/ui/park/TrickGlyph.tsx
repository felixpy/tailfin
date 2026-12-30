import type { Trick } from '@/gameplay/challenges/rhythm';

function roll(reverse: boolean, twice: boolean) {
  return (
    <g transform={reverse ? 'scale(-1,1)' : undefined}>
      <path
        d="M-19 -2L-4 0 Q-3 -4 0 -4 Q3 -4 4 0L19 -2 19 0 4 3 Q0 8 -4 3 L-19 0Z"
        transform="rotate(-24)"
        fill="currentColor"
      />
      <path stroke="var(--hot)" d="M-14 1C-14-16 5-19 12-9 M14 -1C14 14 -3 20 -12 9" />
      <path fill="var(--hot)" d="M12-15l2 9-9-2zM-11 15l-3-9 9 2z" />
      {twice && <path stroke="var(--hot)" d="M-10 -1Q-8 -12 3 -10 M10 1Q8 12 -3 10" />}
    </g>
  );
}

function glyph(trick: Trick) {
  switch (trick) {
    case 'barrel':
    case 'reverseRoll':
    case 'switchRoll':
    case 'doubleRoll':
      return roll(
        trick === 'reverseRoll' || trick === 'switchRoll',
        trick === 'doubleRoll' || trick === 'switchRoll',
      );
    case 'twistingDive':
      return (
        <>
          <path stroke="var(--hot)" d="M-17-13Q-2-22 6-3M-17 13q4 -3 8 0t8 0t8 0t8 0" />
          <path fill="currentColor" d="M-10-6L-1-10 8 0 14 9 5 3-2-5-12-2Z" />
          <circle cx="10" cy="-4" r="3.4" fill="currentColor" />
        </>
      );
    case 'kneeRaise':
    case 'drive':
    case 'swingTurn':
    case 'switchTurn':
    case 'lSit':
    case 'leanOut':
    case 'perch':
    case 'standBar':
    case 'catchBar':
    case 'pikeLift':
      return (
        <>
          <path stroke="var(--hot)" d="M-17 1Q-4 23 16 5" />
          <path d="M12 3l7-1-3 7Z" fill="var(--hot)" />
          <path stroke="currentColor" d="M-3-16L5-2L1 6M5-2L14 0M-1 6L16 0" />
          <circle cx="-3" cy="-16" r="3" fill="currentColor" />
        </>
      );
    case 'flyaway':
    case 'backFlip':
    case 'cork':
    case 'doubleBack':
    case 'frontFlip':
    case 'fullIn':
    case 'fullTwist':
      return (
        <g transform={trick === 'frontFlip' ? 'scale(-1,1)' : undefined}>
          <path stroke="var(--hot)" d="M10 6a13 13 0 1 0-18 1" />
          <path d="M-14 8l9 2-1-9Z" fill="var(--hot)" />
          <circle cx="-4" cy="-6" r="3.3" fill="currentColor" />
          <path stroke="currentColor" d="M1-7q11 6 1 10l-4-5-3 5M-16 15h32" />
        </g>
      );
  }
}
export function TrickGlyph({ trick }: { trick: Trick }) {
  return (
    <svg
      className="tf-trick-glyph"
      aria-hidden="true"
      viewBox="-20 -20 40 40"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.5"
    >
      {glyph(trick)}
    </svg>
  );
}
