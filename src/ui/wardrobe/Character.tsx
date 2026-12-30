import { useId, useState } from 'react';
import { Button } from '@ui-sdk/react/button';
import { Input } from '@ui-sdk/react/input';
import { ArrowRight, ChevronLeft, ChevronRight, Pencil, Shirt } from 'lucide-react';
import { characterFor, characters, type CharacterId } from '@/gameplay/characters';
import { awards } from '@/gameplay/achievements';
import { readProgress } from '@/platform/storage/achievements';
import { limitName, profileName, type Profile } from '@/gameplay/wardrobe';
import { useUi } from '@/i18n/LanguageProvider';
import { labels } from './labels';
import { GearViewport, type Inspection } from './GearViewport';
import './wardrobe.css';
import './character.css';

interface Props extends Inspection {
  profile: Profile;
  onChange?: ((next: Profile) => boolean) | undefined;
  onWardrobe?: (() => void) | undefined;
  onRecords: () => void;
}

export function Character({ profile, inspect, onChange, onWardrobe, onRecords }: Props) {
  const { t, locale, format } = useUi();
  const words = labels[locale];
  const [log] = useState(readProgress);
  const [name, setName] = useState(profile.name);
  const [committed, setCommitted] = useState(profile.name);
  const [selected, setSelected] = useState(profile.characterId);
  const pilot = characterFor(selected);
  const index = characters.indexOf(pilot);
  const previous = characters.at(index - 1)!;
  const next = characters[(index + 1) % characters.length]!;
  const [saved, setSaved] = useState<boolean>();
  const callsign = useId();
  const unlocked = awards.filter((id) => log.unlocked[id] !== undefined).length;
  const score = log.activities?.trampolineScore;
  function commit(id: CharacterId | undefined = selected) {
    const clean = profileName(name);
    setName(clean);
    if (!onChange || (committed === clean && selected === id)) return;
    setSaved(onChange({ ...profile, name: clean, ...(id && { characterId: id }) }));
    setSelected(id);
    setCommitted(clean);
  }

  return (
    <section className="tf-character" aria-label={t('tabs.wardrobe')}>
      <div className="tf-character-layout">
        <div className="tf-portrait">
          {inspect && (
            <GearViewport
              key={pilot.id}
              inspect={inspect}
              kit="character"
              part="portrait"
              label={pilot.name}
              outfit={profile.outfit}
            />
          )}
          {onChange && characters.length > 1 && (
            <fieldset className="tf-crew-switch" aria-label={words.pilot}>
              <Button aria-label={previous.name} onClick={() => commit(previous.id)}>
                <ChevronLeft size={20} aria-hidden="true" />
              </Button>
              <span aria-hidden="true">
                {characters.map(({ id }) => (
                  <i key={id} data-selected={pilot.id === id} />
                ))}
              </span>
              <Button aria-label={next.name} onClick={() => commit(next.id)}>
                <ChevronRight size={20} aria-hidden="true" />
              </Button>
            </fieldset>
          )}
        </div>
        <div className="tf-profile">
          <header>
            <span className="tf-eyebrow">{words.pilot}</span>
            <h1 lang="en" aria-live="polite">
              {pilot.name}
            </h1>
          </header>
          {onChange && (
            <div className="tf-callsign">
              <label htmlFor={callsign}>
                <span>{words.callsign}</span>
                <Input
                  id={callsign}
                  aria-label={words.callsign}
                  placeholder={words.callsignHint}
                  value={name}
                  autoComplete="off"
                  spellCheck={false}
                  onValueChange={(text) => setName(limitName(text))}
                  onBlur={() => commit()}
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing) return;
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      event.currentTarget.blur();
                    } else if (event.key === 'Escape' && name !== committed) {
                      event.preventDefault();
                      event.stopPropagation();
                      setName(committed);
                    }
                  }}
                />
                <Pencil size={15} aria-hidden="true" />
              </label>
              {saved === false && <output className="tf-warning">{t('studio.session')}</output>}
            </div>
          )}
          <dl>
            <div>
              <dt>{t('records.total')}</dt>
              <dd>{format.number(log.jumps)}</dd>
            </div>
            <div>
              <dt>{t('records.trampoline')}</dt>
              <dd>
                {score === undefined ? (
                  <span aria-label={t('records.noRecord')}>—</span>
                ) : (
                  format.number(score)
                )}
              </dd>
            </div>
            <div>
              <dt>{t('records.unlocked')}</dt>
              <dd>
                {format.number(unlocked)}
                <small> / {format.number(awards.length)}</small>
              </dd>
            </div>
          </dl>
          <div className="tf-profile-links">
            {onWardrobe && (
              <Button className="tf-primary" onClick={onWardrobe}>
                <Shirt size={18} aria-hidden="true" />
                {words.wardrobe}
              </Button>
            )}
            <Button className="tf-link" onClick={onRecords}>
              {t('records.title')}
              <ArrowRight size={17} aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
