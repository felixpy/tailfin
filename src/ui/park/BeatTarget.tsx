import { buttonContacts } from '@/simulation/character-button-adapter';
import { useMemo, useEffect } from 'react';
import { Button } from '@ui-sdk/react/button';
import type { FlightRuntime } from '@/contracts';
import type { TrickButton } from '@/gameplay/challenges/rhythm';
import { SPORT_KEYS } from '@/config/flight-controls';
import { useBeatNames } from './BeatKey';

const sides = ['left', 'right'] as const;

export function BeatTarget({ handle }: { handle: FlightRuntime }) {
  const names = useBeatNames('target');
  const { consumed, extraDown, extraUp } = useMemo(
    () => buttonContacts(handle.characterButton),
    [handle],
  );
  const begin = (id: string, side: TrickButton) =>
    extraDown(id, side === 'left' ? 'trickLeft' : 'technique');
  useEffect(() => {
    const up = (e: MouseEvent) => extraUp('m' + e.button);
    const lift = (e: PointerEvent) => extraUp('p' + e.pointerId);
    const clear = () => {
      for (const id of consumed.keys()) extraUp(id);
    };
    window.addEventListener('mouseup', up);
    window.addEventListener('pointerup', lift);
    window.addEventListener('pointercancel', lift);
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);
    return () => {
      window.removeEventListener('mouseup', up);
      window.removeEventListener('pointerup', lift);
      window.removeEventListener('pointercancel', lift);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', clear);
      clear();
    };
  }, [extraUp, consumed]);
  return (
    <div className="tf-beat-target">
      {sides.map((side) => (
        <Button
          key={side}
          type="button"
          aria-keyshortcuts={SPORT_KEYS[side]}
          aria-label={names[side]}
          onPointerDown={(event) => {
            if (event.pointerType === 'mouse') return;
            event.preventDefault();
            begin('p' + event.pointerId, side);
          }}
          onMouseDown={(event) => {
            event.preventDefault();
            if (event.button === 0 || event.button === 2)
              begin('m' + event.button, event.button === 0 ? 'left' : 'right');
          }}
          onContextMenu={(event) => event.preventDefault()}
          onKeyDown={(event) => {
            if (event.code !== 'Enter') return;
            event.preventDefault();
            if (!event.repeat) begin('enter', side);
          }}
          onKeyUp={(event) => {
            if (event.code === 'Enter') extraUp('enter');
          }}
          onBlur={() => extraUp('enter')}
          onClick={(event) => {
            if (
              event.detail ||
              ('pointerType' in event.nativeEvent && event.nativeEvent.pointerType)
            )
              return;
            begin('activation', side);
            extraUp('activation');
          }}
        />
      ))}
    </div>
  );
}
