import { Plus } from 'lucide-react';
import { buttonOf, type Beat, type Pattern, type TrickButton } from '@/gameplay/challenges/rhythm';
import { SPORT_PAD } from '@/config/flight-controls';
import { useUi } from '@/i18n/LanguageProvider';
import { rhythmCopy } from '@/i18n/rhythm';
import { Keycap } from '../Keycap';
import { useCoarsePointer, useInputHints } from '../use-input-source';

export function beatAction(phrase: Pattern, index: number) {
  const note = phrase.notes[index]!;
  if (note.kind) return note.kind;
  if (buttonOf(note) === 'both') return 'both';
  if (note.key === 'X' && phrase.trick === 'twistingDive') return index === 0 ? 'fold' : 'open';
  return 'tap';
}

export function TrickKey({ side = 'right' }: { side?: TrickButton }) {
  const { cap } = useInputHints();
  const pad = side === 'left' ? SPORT_PAD.left : SPORT_PAD.trick;
  return (
    <Keycap keys={side === 'left' ? 'ArrowLeft' : 'ArrowRight J X RMB'} pad={pad}>
      {cap(side === 'left' ? '←' : '→', pad)}
    </Keycap>
  );
}

export function BeatKey({ note }: { note: Beat }) {
  const target = buttonOf(note);
  if (target === 'both')
    return (
      <span className="tf-pair">
        <TrickKey side="left" />
        <Plus size={13} aria-hidden="true" />
        <TrickKey />
      </span>
    );
  return <TrickKey side={target} />;
}

export function BeatMark({ note, pressed }: { note: Beat; pressed?: TrickButton | undefined }) {
  const target = buttonOf(note);
  const { gamepad, cap } = useInputHints();
  const mark = (side: TrickButton) => (
    <span className="tf-beat-face" data-hand={side} data-struck={pressed === side || undefined}>
      {gamepad ? (
        <>
          <svg viewBox="0 0 56 38" className="tf-shoulder">
            <path d="M6 36Q2 36 2 32V18C2 8 14 2 33 2H48Q54 2 54 8V32Q54 36 50 36Z" />
          </svg>
          <b>{cap('', side === 'left' ? SPORT_PAD.left : SPORT_PAD.trick)}</b>
        </>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" className="tf-beat-arrow">
          <path
            d="M4 12h16M12 4l-8 8 8 8"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </span>
  );
  return (
    <span
      className="tf-beat-mark"
      data-target={target}
      data-pad={gamepad || undefined}
      aria-hidden="true"
    >
      {target === 'both' ? (
        <>
          {mark('left')}
          <Plus strokeWidth={2.3} />
          {mark('right')}
        </>
      ) : (
        mark(target)
      )}
    </span>
  );
}

export function useBeatNames(part: 'target' | 'note') {
  const text = rhythmCopy(useUi().locale);
  const { cap } = useInputHints();
  const coarse = useCoarsePointer();
  const left = coarse ? text('leftSide') : part === 'target' ? text('lmb') : '←';
  const right = coarse ? text('rightSide') : part === 'target' ? text('rmb') : '→';
  return { left: cap(left, SPORT_PAD.left), right: cap(right, SPORT_PAD.trick) };
}

export function useBeatLabel() {
  const text = rhythmCopy(useUi().locale);
  const { left, right } = useBeatNames('note');
  return (phrase: Pattern, index: number) => {
    const target = buttonOf(phrase.notes[index]!);
    const key = target === 'both' ? left + ' + ' + right : target === 'left' ? left : right;
    return text(beatAction(phrase, index)) + ' ' + key;
  };
}

export function BeatStrip({ phrase }: { phrase: Pattern }) {
  const text = rhythmCopy(useUi().locale);
  const label = useBeatLabel();
  return (
    <ol className="tf-beat-strip" dir="ltr" aria-label={text('tapOrHold')}>
      {phrase.notes.map((note, i) => (
        <li key={i} aria-label={label(phrase, i)} aria-current={i === 0 ? 'step' : undefined}>
          <BeatMark note={note} />
          <small>{text(beatAction(phrase, i))}</small>
        </li>
      ))}
    </ol>
  );
}
