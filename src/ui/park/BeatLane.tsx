import type { CSSProperties } from 'react';
import type { FlightRuntime } from '@/contracts';
import {
  beatZone,
  buttonOf,
  perfectWindow,
  type Pattern,
  type RhythmView,
} from '@/gameplay/challenges/rhythm';
import type { DiveForm } from '@/gameplay/water-sports';
import { deckCopy } from '@/i18n/deck';
import { useUi } from '@/i18n/LanguageProvider';
import { rhythmCopy } from '@/i18n/rhythm';
import { beatAction, BeatMark, useBeatLabel } from './BeatKey';
import { BeatScale } from './BeatScale';
import { BeatTarget } from './BeatTarget';
import { TrickGlyph } from './TrickGlyph';

type Props = {
  phrase?: Pattern | undefined;
  view: RhythmView;
  handle: FlightRuntime;
  form?: DiveForm | undefined;
};

export function beatPosition(time: number, window: number) {
  if (time >= -window) return time / window;
  const lead = -time - window;
  const speed = 2.84;
  const travel = speed * lead - 0.28 * (1 - speed * window) * Math.expm1(-lead / (0.28 * window));
  const reach = 2.36;
  return -1 - (reach * travel) / Math.hypot(reach, travel);
}

function timing(phrase: Pattern, view: RhythmView) {
  const { index, clock, partial, held } = view;
  const { notes, window } = phrase;
  const note = notes[index]!;
  const offset = (partial?.at ?? clock) - note.at;
  const zone = beatZone(phrase, offset);
  const late = zone === 'wait' && offset > 0;
  const action =
    held && zone === 'wait' && !late
      ? 'steady'
      : partial && note.kind === 'double'
        ? 'again'
        : beatAction(phrase, index);
  const ratio = (phrase.perfect ?? perfectWindow(window)) / window;
  const positions: number[] = [];
  for (const [i, n] of notes.entries()) {
    const x = beatPosition(clock - n.at, n.window ?? window);
    const gap = buttonOf(n) === 'both' || (i && buttonOf(notes[i - 1]!) === 'both') ? 1.52 : 1.19;
    const delta = x + gap - (positions[i - 1] ?? Infinity);
    const overlap = delta > 0.2 ? delta : Math.max(0, delta + 0.2) ** 2 / 0.8;
    const spread = Math.min(1, Math.max(0, (-x - 1) / 0.4));
    positions.push(x - overlap * spread * spread * (3 - 2 * spread));
  }
  if (partial) positions[index] = beatPosition(partial.at - note.at, note.window ?? window);
  if (late) positions[index] = Math.min(1.18, positions[index]!);
  const progress = partial
    ? Math.max(0, (partial.until - clock) / (partial.until - partial.at))
    : 1;
  const holdIndex = held ? index - 1 : notes.findIndex((n, i) => i >= index && n.kind === 'hold');
  const barStart = holdIndex >= 0 ? positions[holdIndex + 1] : undefined;
  const barEnd = held ? 0 : positions[holdIndex];
  return {
    positions,
    ratio,
    zone: late ? 'late' : zone,
    action,
    progress,
    barStart,
    barEnd,
    holdPreview: holdIndex > index,
  } as const;
}

export function BeatLane({ phrase, view, handle, form }: Props) {
  const { locale } = useUi();
  const text = rhythmCopy(locale);
  const label = useBeatLabel();
  const { index, partial, held, moving, fallRisk } = view;
  const note = phrase?.notes[index];
  const cue = phrase && note ? timing(phrase, view) : undefined;
  const trick = phrase?.trick ?? moving;
  const move = form
    ? deckCopy(locale)(form)
    : trick && text(fallRisk && trick === 'flyaway' ? 'catchBar' : trick);
  return (
    <div
      className="tf-beat-lane"
      data-zone={cue?.zone ?? 'idle'}
      data-held={held || undefined}
      data-hold-preview={cue?.holdPreview || undefined}
      data-partial={partial?.button}
      data-key={note && buttonOf(note)}
      dir="ltr"
    >
      <BeatScale
        ratio={cue?.ratio ?? 0.52}
        index={index}
        hit={view.hits?.[index - 1]}
        start={cue?.barStart}
        end={cue?.barEnd}
      />
      {!cue && moving && <TrickGlyph trick={moving} />}
      {phrase && cue && (
        <>
          <ol
            key={phrase.announcedAt ?? phrase.trick}
            className="tf-beat-flow"
            aria-label={text('tapOrHold')}
          >
            {phrase.notes.map((n, i) => {
              const grade = view.hits?.[i];
              if (i < index) return <li key={i} hidden data-hit={grade} />;
              const active = i === index;
              const x = cue.positions[i]!;
              const reveal = Math.min(1, (x + 5.2) / 0.42);
              if (reveal <= 0) return null;
              const verb = active ? cue.action : beatAction(phrase, i);
              return (
                <li
                  key={i}
                  aria-label={label(phrase, i)}
                  aria-current={active ? 'step' : undefined}
                  data-next={!active || undefined}
                  data-kind={verb}
                  style={{ '--x': x, opacity: reveal } as CSSProperties}
                >
                  <small>{text(verb)}</small>
                  <BeatMark note={n} pressed={active ? partial?.button : undefined} />
                  {active && partial && n.kind === 'double' && (
                    <i style={{ transform: `scaleX(${cue.progress})` }} />
                  )}
                </li>
              );
            })}
          </ol>
          <BeatTarget handle={handle} />
        </>
      )}
      {move && (
        <div className="tf-beat-caption">
          <strong>{move}</strong>
          {fallRisk && <em> {text('risk')}</em>}
        </div>
      )}
    </div>
  );
}
