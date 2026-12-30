import { Keycap, usePress } from './Keycap';
import { useInputHints } from '@/ui/use-input-source';
import { padLabel } from '@/config/flight-controls';
import type { ReactNode } from 'react';
import { HoldKey } from './HoldKey';
import { ArrowDownToLine, ArrowUpFromLine, ChevronsUp } from 'lucide-react';
import type { HoldMovement } from '@/gameplay/aircraft-action';
import type { PoolControls as Water } from '@/gameplay/water-sports';
import { deckCopy } from '@/i18n/deck';
import { useUi } from '@/i18n/LanguageProvider';
import { DeckActions } from './deck/DeckActions';
import './pool-controls.css';

type Direction = 'forward' | 'rise' | 'dive';
const shortcut = { forward: 'W', rise: 'R', dive: 'C' };

function Hold({
  direction,
  hold,
  label,
  children,
}: {
  direction: Direction;
  hold: HoldMovement;
  label: string;
  children: ReactNode;
}) {
  const input = usePress(
    shortcut[direction],
    direction === 'forward' ? 'up' : direction === 'dive' ? 'decrease' : 'increase',
  );
  return (
    <HoldKey label={label} shortcut={shortcut[direction]} hold={() => hold(direction)} down={input}>
      {children}
      <span>{label}</span>
    </HoldKey>
  );
}

interface Props {
  hold: HoldMovement | undefined;
  water?: Water | undefined;
  depth?: number | undefined;
  onPad: boolean;
}

export function PoolControls({ hold, water, depth, onPad }: Props) {
  const { layout } = useInputHints();
  const { locale } = useUi();
  const text = deckCopy(locale);
  const edge = water?.rim && depth === 0;
  return (
    <>
      {edge && (
        <DeckActions
          target="edge"
          prompt={
            <output className="tf-pool-rim">
              <Keycap keys="R" pad="increase">
                {onPad ? padLabel('increase', layout) : 'R'}
              </Keycap>{' '}
              {text('climb')}
            </output>
          }
        />
      )}
      {hold && (
        <div className="tf-pool-controls">
          <Hold direction="forward" hold={hold} label={text('move')}>
            <ChevronsUp size={22} />
          </Hold>
          {water?.swimming && (
            <div>
              <Hold direction="rise" hold={hold} label={text(edge ? 'climb' : 'rise')}>
                <ArrowUpFromLine size={19} />
              </Hold>
              <Hold direction="dive" hold={hold} label={text('dive')}>
                <ArrowDownToLine size={19} />
              </Hold>
            </div>
          )}
        </div>
      )}
    </>
  );
}
