import { Button } from '@ui-sdk/react/button';
import { Field, FieldError, FieldLabel } from '@ui-sdk/react/field';
import { Textarea } from '@ui-sdk/react/textarea';
import { Check, ClipboardPaste, Import, Navigation, Share2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { CAMERA_MODE_BY_SHOT } from '@/config/constants';
import { cameraName } from '../camera-name';
import { aircraftModel } from '@/config/fleet.catalog';
import { useUi } from '@/i18n/LanguageProvider';
import { formatLatLon, isSharedInput } from '@/navigation';
import type { FlightFrame, RevisitControls } from '@/navigation/flight-frame';
import type { Flyby } from '@/navigation/flight-code';
import { parseFlyby, applyFlyby, flybyShare } from '@/navigation/flyby-link';
import { MenuDialog } from '../MenuDialog';
import './flyby.css';

function ViewSummary({ flight }: { flight: Flyby }) {
  const { t, format, locale } = useUi();
  const frame = flight.kind === 'view' ? flight.frame : undefined;
  const at = flight.kind === 'view' ? flight.frame : flight.place;
  const mode = CAMERA_MODE_BY_SHOT[frame?.shotId ?? 7]!;
  const camera = frame ? cameraName(frame.aircraft, mode) : mode;
  const title =
    flight.kind === 'view'
      ? format.location(flight.frame.locationLabel)
      : format.place(flight.place.id, flight.place.name);
  const coordinates = formatLatLon(at.lat, at.lon, 5);
  const named =
    title !== coordinates && !(flight.kind === 'place' && flight.place.source === 'coordinate');
  const alt = flight.kind === 'view' ? flight.frame.altM : flight.place.recommendedAltM;
  return (
    <div className="tf-flight-summary">
      <div className="tf-flight-summary-top">
        <div>
          <div className="tf-eyebrow">
            {frame ? aircraftModel(frame.aircraft, locale) : t('tabs.atlas')} ·{' '}
            {t(`camera.${camera}`)}
          </div>
          <h3 className={named ? undefined : 'tf-fix-title'}>{named ? title : coordinates}</h3>
          {named && <span>{coordinates}</span>}
        </div>
        <div className="tf-flight-summary-bearing" aria-label={t('flight.heading')}>
          <Navigation size={21} style={{ transform: 'rotate(' + (at.headingDeg - 45) + 'deg)' }} />
          <span>{String(Math.round(at.headingDeg) % 360).padStart(3, '0')}°</span>
        </div>
      </div>
      <div className="tf-flight-summary-data">
        <span>{format.number(Math.round(alt))} m</span>
        {frame && (
          <>
            <span>{t(`weather.${frame.weather}`)}</span>
            <span>
              {t('sky.elevation')} {format.number(frame.sunElevation)}°
            </span>
          </>
        )}
      </div>
    </div>
  );
}

function ShareView({
  frame,
  onImport,
  importButton,
}: {
  frame: FlightFrame;
  onImport: () => void;
  importButton: Ref<HTMLButtonElement>;
}) {
  const { t } = useUi();
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const fallback = useRef<HTMLTextAreaElement>(null);
  const flight: Flyby = { kind: 'view', frame };
  const payload = flybyShare(location.href, flight, document.title);
  const caption = payload.url ? payload.url + '\n' + payload.text : payload.text;
  useEffect(() => {
    if (state === 'manual') fallback.current?.select();
    if (state !== 'copied') return;
    const id = window.setTimeout(() => setState('idle'), 2400);
    return () => window.clearTimeout(id);
  }, [state]);

  async function share() {
    setState('idle');
    try {
      if (navigator.share && (navigator.canShare?.(payload) ?? true)) {
        await navigator.share(payload);
        return;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(caption);
      setState('copied');
    } catch {
      setState('manual');
    }
  }
  return (
    <>
      <ViewSummary flight={flight} />
      <p className="tf-note">{t('flyby.privacy')}</p>
      <div className="tf-flyby-actions">
        <Button
          className="tf-primary"
          data-flyby-share
          data-agent-confirm={t('flyby.share')}
          pendingAnnouncement={t('flyby.share')}
          onClick={share}
        >
          {state === 'copied' ? <Check size={17} /> : <Share2 size={17} />}
          <span aria-live="polite">{t(state === 'copied' ? 'flyby.copied' : 'flyby.share')}</span>
        </Button>
        <Button className="tf-secondary" ref={importButton} data-flyby-import onClick={onImport}>
          <Import size={17} />
          {t('flyby.load')}
        </Button>
      </div>
      {state === 'manual' && (
        <Field name="caption" className="tf-copy-manual">
          <FieldLabel className="tf-paste-label">{t('flyby.manual')}</FieldLabel>
          <Textarea
            ref={fallback}
            rows={3}
            value={caption}
            readOnly
            onFocus={(e) => e.currentTarget.select()}
          />
        </Field>
      )}
    </>
  );
}

interface Props {
  frame: FlightFrame;
  initial?: string;
  handle: RevisitControls;
  dismiss: () => void;
  resume: () => void;
}

export function FlybyDialog({ frame, initial = '', handle, dismiss, resume }: Props) {
  const { t } = useUi();
  const [page, setPage] = useState<'share' | 'edit' | 'preview'>(() =>
    !initial ? 'share' : parseFlyby(initial) ? 'preview' : 'edit',
  );
  const [validate, setValidate] = useState(Boolean(initial));
  const [value, setValue] = useState(initial);
  const [problem, setProblem] = useState<'manual' | 'failed'>();
  const [working, setWorking] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const importButton = useRef<HTMLButtonElement>(null);
  const go = useRef<HTMLButtonElement>(null);
  const previous = useRef(page);
  const incoming = parseFlyby(value);
  const invalid = validate && !!value.trim() && !incoming;
  const initialFocus =
    page === 'edit' ? '#flight-code' : page === 'preview' ? '[data-flyby-go]' : 'content';

  useLayoutEffect(() => {
    if (previous.current === page) return;
    previous.current = page;
    if (page === 'edit') {
      input.current?.focus();
      input.current?.select();
    } else {
      (page === 'preview' ? go : importButton).current?.focus();
    }
  }, [page]);

  function update(raw: string, pasted = false) {
    setProblem(undefined);
    setValidate(pasted);
    setValue(raw);
    if (pasted) {
      if (parseFlyby(raw)) setPage('preview');
      else input.current?.focus();
    }
  }
  async function paste() {
    const field = input.current;
    if (!field) return;
    let text: string | undefined;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      text = undefined;
    }
    if (field !== input.current) return;
    if (text) update(text, true);
    else {
      setProblem('manual');
      field.focus();
    }
  }
  async function fly() {
    if (!incoming || working) return;
    setWorking(true);
    try {
      await applyFlyby(handle, incoming);
      resume();
    } catch {
      setProblem('failed');
      setWorking(false);
    }
  }
  return (
    <MenuDialog
      name="tf-flyby"
      initialFocus={initialFocus}
      title={t(page === 'share' ? 'flyby.title' : 'flyby.load')}
      dismiss={dismiss}
      busy={working}
    >
      {page === 'share' ? (
        <ShareView frame={frame} importButton={importButton} onImport={() => setPage('edit')} />
      ) : (
        <>
          {page === 'edit' && (
            <Field name="flight" invalid={invalid}>
              <FieldLabel className="tf-paste-label">{t('flyby.placeholder')}</FieldLabel>
              <div className="tf-paste-row">
                <Textarea
                  ref={input}
                  id="flight-code"
                  rows={2}
                  autoResize
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={working}
                  value={value}
                  onValueChange={(text) => update(text)}
                  onBlur={() => setValidate(true)}
                  onPaste={(event) => {
                    const text = event.clipboardData.getData('text/plain');
                    const field = event.currentTarget;
                    if (
                      text &&
                      (isSharedInput(text) ||
                        (field.selectionStart === 0 && field.selectionEnd === value.length))
                    ) {
                      event.preventDefault();
                      update(text, true);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing && !e.shiftKey) {
                      e.preventDefault();
                      setValidate(true);
                      void fly();
                    }
                  }}
                />
                <Button
                  className="tf-plain"
                  title={t('flyby.paste')}
                  aria-label={t('flyby.paste')}
                  data-agent-confirm={t('flyby.paste')}
                  disabled={working}
                  pendingAnnouncement={t('flyby.paste')}
                  onClick={paste}
                >
                  <ClipboardPaste size={18} />
                </Button>
              </div>
              {invalid && !problem && (
                <FieldError match role="alert">
                  {t('flyby.invalid')}
                </FieldError>
              )}
            </Field>
          )}
          {problem && <output>{t(`flyby.${problem}`)}</output>}
          {incoming && <ViewSummary flight={incoming} />}
          <div key={page} className="tf-flyby-actions">
            <Button
              className="tf-primary"
              ref={go}
              data-flyby-go
              focusableWhenDisabled={working}
              pendingAnnouncement={t('hangar.preparing')}
              disabled={!incoming || working}
              onClick={fly}
            >
              <Navigation size={17} />
              {t(working ? 'hangar.preparing' : 'atlas.fly')}
            </Button>
            <Button
              className="tf-secondary"
              disabled={working}
              onClick={() => {
                setProblem(undefined);
                setPage(page === 'preview' ? 'edit' : 'share');
              }}
            >
              {t('flyby.back')}
            </Button>
          </div>
        </>
      )}
    </MenuDialog>
  );
}
