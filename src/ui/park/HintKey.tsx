import type { Opportunity, ParkActivity } from '@/gameplay/challenges/catalog';
import type { PadHint } from '../input-feedback';
import { SPORT_PAD, padLabel, type GamepadLayout } from '@/config/flight-controls';
import { TrickKey } from './BeatKey';
import { DirectionKeys, Keycap } from '../Keycap';
import { useInputHints } from '../use-input-source';

const shortcuts: Partial<Record<Opportunity, readonly [string, PadHint]>> = {
  bankLeft: ['A', 'left'],
  bankRight: ['D', 'right'],
  dive: ['S', 'up'],
  recover: ['W', 'down'],
  open: ['F', SPORT_PAD.use],
  brake: ['W', 'down'],
  tuck: ['W', 'up'],
  extend: ['S', 'down'],
  settle: ['C', SPORT_PAD.settle],
  swim: ['W', 'up'],
  stroke: ['X', 'views'],
  submerge: ['C', 'decrease'],
  rise: ['R', 'increase'],
  trimUp: ['W', 'down'],
  trimDown: ['S', 'up'],
  form: ['X', 'views'],
  scope: ['F', SPORT_PAD.use],
  lower: ['F', SPORT_PAD.use],
  vista: ['3', 'views'],
  display: ['2', 'views'],
  port: ['1', 'views'],
};
const arrows = { horizontal: '↔', vertical: '↕', left: '←', right: '→', up: '↑', down: '↓' };
function padName(control: PadHint, layout: GamepadLayout) {
  if (control in arrows)
    return padLabel('flight', layout) + ' ' + arrows[control as keyof typeof arrows];
  return padLabel(control as Exclude<PadHint, keyof typeof arrows>, layout);
}
export function HintKey({ hint }: { hint: Opportunity }) {
  const { gamepad, layout } = useInputHints();
  if (hint === 'hold' || hint === 'release' || hint === 'trick' || hint === 'roll')
    return <TrickKey />;
  if (hint === 'walk' || hint === 'window' || hint === 'gallery')
    return <DirectionKeys layout="move" />;
  if (hint === 'turn' || hint === 'canopy') return <DirectionKeys layout="horizontal" />;
  const shortcut = shortcuts[hint];
  if (!shortcut) return null;
  const [key, pad] = shortcut;
  return (
    <Keycap keys={/^[1-3]$/.test(key) ? 'Digit' + key : key} pad={pad}>
      {gamepad ? padName(pad, layout) : key}
    </Keycap>
  );
}
export const guideKeys: Record<ParkActivity, readonly Opportunity[]> = {
  wingsuit: ['turn', 'dive', 'recover', 'roll', 'open'],
  skydive: ['turn', 'roll', 'dive', 'recover', 'open'],
  swing: ['tuck', 'extend'],
  bungee: ['trick', 'settle'],
  pool: ['swim', 'submerge', 'rise', 'stroke'],
  dive: ['form', 'hold', 'trimUp', 'trimDown'],
  promenade: ['walk', 'lookout'],
  quarters: ['walk', 'scope'],
  elevator: ['vista', 'display', 'port'],
};
