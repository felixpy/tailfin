import { Button } from '@ui-sdk/react/button';
import { ArrowUpDown, ArrowRight, Check, ScanEye } from 'lucide-react';
import { preload } from 'react-dom';
import type { FlightRuntime } from '@/contracts';
import type { AircraftActionStatus } from '@/gameplay/aircraft-action';
import { photoCopy } from '@/i18n/photo';
import { APP_KEYS, keycap } from '@/config/flight-controls';
import { DirectionKeys, Keycap, usePress } from '../Keycap';
import { MoveCue } from '../MoveCue';
import { Key, useDeck } from './DeckKeys';
import { DeckActions, DeckTool } from './DeckActions';
import './deck.css';

type Props = { status: AircraftActionStatus; handle: FlightRuntime };
function revealFloor(button: HTMLButtonElement | null) {
  button?.scrollIntoView?.({ block: 'nearest' });
}
function Lift({ handle, status }: Props) {
  const { text, locale, bind, tap, onPad } = useDeck(handle);
  const { floor, floors, closing } = status.habitat!;
  const destinations = floors?.map((id) => status.experiences?.find((d) => d.id === id));
  if (closing)
    return (
      <output className="tf-level-change">
        <ArrowUpDown size={17} />
        {text('traveling')}
      </output>
    );
  return (
    <div className="tf-deck-modal" data-pad={onPad || undefined}>
      <section className="tf-deck-lift">
        <h2>
          <ArrowUpDown size={23} />
          {text('choose')}
          <DirectionKeys layout="floors" hidden />
        </h2>
        <div>
          {destinations?.map(
            (d, i) =>
              d && (
                <Button
                  key={d.id}
                  ref={floor === d.id ? revealFloor : null}
                  aria-pressed={d.id === floor}
                  onClick={(event) => {
                    event.currentTarget.blur();
                    if (d.id === floor) tap('use');
                    else handle.chooseDestination?.(d.id);
                  }}
                >
                  <img src={d.image} alt="" draggable="false" />
                  <small>{String(i + 1).padStart(2, '0')}</small>
                  <strong>{d.title[locale] ?? d.title.en}</strong>
                  {floor === d.id && <Check size={17} />}
                </Button>
              ),
          )}
        </div>
        <footer>
          <Key binding={bind('back')} go={() => tap('back')}>
            {text('back')}
          </Key>
          <Key binding={bind('use')} go={() => tap('use')} accent>
            {text('enter')} <ArrowRight size={16} />
          </Key>
        </footer>
      </section>
    </div>
  );
}
function Survey({ handle, status }: Props) {
  const { locale, bind, tap, text, onPad, cap, look, lookLabel } = useDeck(handle);
  const room = status.habitat!;
  const changing = usePress('Wheel');
  if (!status.prompt) return null;
  const { label, detail, gamepadDetail } = status.prompt;
  const hint = onPad && room.place !== 'gallery' ? gamepadDetail : detail;
  const name = label[locale] ?? label.en;
  const zoom = room.scope;
  const target = zoom ? 'observe' : room.interaction;
  const leave = room.place === 'room' && !target && !!handle.endExperience;
  const actionable = !status.busy && !status.prompt.passive && (target || leave);
  const entrance = status.activeView === 1 && room.z > 0 && Math.cos(room.heading) > 0.5;
  const description = hint?.[locale] ?? hint?.en;
  const camera = (
    <span>
      <Keycap keys="ArrowUp ArrowDown ArrowLeft ArrowRight" pad="look">
        {look}
      </Keycap>
      {lookLabel}
    </span>
  );
  const hints = zoom ? (
    <>
      {onPad ? camera : <span>{text('fov')}</span>}
      <span>
        <Keycap keys={APP_KEYS.photograph} pad="photograph">
          {cap(keycap(APP_KEYS.photograph), 'photograph')}
        </Keycap>
        {photoCopy(locale)('mode')}
      </span>
    </>
  ) : (
    <MoveCue>
      {text('move')}
      {entrance && <small>{text('rail')}</small>}
      {room.place === 'gallery' && <small>{description ?? text('gallery')}</small>}
    </MoveCue>
  );
  return (
    <>
      {!!zoom && (
        <div className="tf-observe">
          <span data-changing={changing || undefined} title={onPad ? undefined : text('fov')}>
            <ScanEye size={17} /> {zoom.toFixed(1)} ×
          </span>
          <i />
        </div>
      )}
      <DeckActions
        target={target}
        hints={hints}
        prompt={
          actionable && (
            <Key
              binding={leave ? undefined : bind('use')}
              primary={name}
              description={description}
              go={leave ? () => handle.endExperience?.() : () => tap('use')}
            >
              {name}
            </Key>
          )
        }
      >
        {!zoom && (
          <DeckTool
            label={text('view')}
            binding={bind('perspective')}
            go={() => tap('perspective')}
          />
        )}
      </DeckActions>
    </>
  );
}
export function DeckHud(props: Props) {
  const { habitat, busy, activeExperience, experiences } = props.status;
  if (habitat?.floor) return <Lift {...props} />;
  if (!busy && habitat?.interaction === 'lift') {
    for (const { id, image } of experiences ?? []) {
      if (image && id !== activeExperience) preload(image, { as: 'image', fetchPriority: 'low' });
    }
  }
  return <Survey {...props} />;
}
