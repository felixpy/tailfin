import { APP_KEYS, keycap } from '@/config/flight-controls';
import { useUi } from '@/i18n/LanguageProvider';
import { withBaseUrl } from '@engine/core/asset-url';
import { AUDIO_CREDITS } from '@/config/audio-profiles';
import { ASSET_BASE } from '@/config/constants';
import { useFlightContext } from '@engine/core/FlightContext';
import { useViewportControls } from '@engine/core/viewport-controls';
import { Button } from '@ui-sdk/react/button';
import { AudioLines, SkipForward, Square, Volume2, VolumeX } from 'lucide-react';
import { getRadioStation, RADIO_STATIONS } from '@/config/radio.catalog';
import type { RadioStatus } from '@/contracts';
import { destinationArt, weatherArt } from '@/navigation/flight-previews';
import { Range, SectionTitle, artwork } from '../Controls';
import type { OptionProps } from './FlightOptions';

export function AudioPanel({ params, handle, radio }: OptionProps & { radio: RadioStatus }) {
  const { t, format } = useUi();
  const { viewportControls } = useFlightContext();
  const { soundMuted } = useViewportControls(viewportControls);
  const station = getRadioStation(params.radioStation);
  const off = station.id === 'off';
  const art =
    station.program === 'driftwood'
      ? destinationArt('santorini')
      : station.program === 'salt-air'
        ? destinationArt('bora-bora')
        : station.program === 'nocturne'
          ? destinationArt('lofoten-islands')
          : weatherArt('golden-cumulus');
  const stopped = off || soundMuted || radio.state === 'error';
  const status = off
    ? t('radio.standby')
    : soundMuted
      ? t('radio.muted')
      : t(`radio.${radio.state === 'off' ? 'ready' : radio.state}`);
  return (
    <div className="tf-split">
      <section className="tf-panel">
        <div className="tf-now">
          <img className="tf-cover" key={art} src={artwork(art)} alt="" />
          <div className="tf-fade" />
          <div className="tf-onair">
            <AudioLines size={19} />
            {status}
          </div>
          <div className="tf-now-info">
            {station.id !== 'off' && <small>{t(`genre.${station.id}`)}</small>}
            <h2>{off ? t('radio.title') : station.label}</h2>
          </div>
          <div className="tf-radio-actions">
            {!off && (
              <Button
                className="tf-circle"
                aria-label={t('radio.stop')}
                onClick={() => handle.setRadio('off')}
              >
                <Square size={14} fill="currentColor" />
              </Button>
            )}
            <Button className="tf-circle" aria-label={t('radio.next')} onClick={handle.cycleRadio}>
              <SkipForward size={16} />
            </Button>
          </div>
        </div>
        <SectionTitle
          title={t('radio.mix')}
          side={
            <Button className="tf-link" onClick={handle.toggleAudioMute}>
              {soundMuted ? (
                <>
                  <VolumeX size={18} />
                  {t('radio.unmute')}
                </>
              ) : (
                <>
                  <Volume2 size={18} />
                  {t('radio.mute')}
                </>
              )}
            </Button>
          }
        />
        <Range
          label={t('radio.effects')}
          value={params.effectsVolume}
          display={format.percent(params.effectsVolume)}
          onValue={handle.setEffectsVolume}
        />
        <Range
          label={t('radio.reactions')}
          value={params.reactionVolume}
          display={format.percent(params.reactionVolume)}
          onValue={handle.setReactionVolume}
        />
        <Range
          label={t('radio.music')}
          value={params.radioVolume}
          display={format.percent(params.radioVolume)}
          onValue={handle.setRadioVolume}
        />
        {radio.state === 'error' ? (
          <Button
            className="tf-link"
            onClick={() => handle.setRadio(station.streamUrl ? 'first-light' : station.id)}
          >
            {t(station.streamUrl ? 'radio.localFallback' : 'radio.retry')}
          </Button>
        ) : (
          <p className="tf-note">{t('radio.help')}</p>
        )}
        <a
          href={withBaseUrl(ASSET_BASE + '/' + AUDIO_CREDITS)}
          className="tf-credit"
          target="_blank"
          rel="noreferrer"
        >
          {t('radio.credits')}
        </a>
      </section>
      <section className="tf-panel">
        <SectionTitle title={t('radio.stations')} side={<kbd>{keycap(APP_KEYS.radio)}</kbd>} />
        <div className="tf-stations">
          {(['local', 'live'] as const).map((source) => (
            <section key={source}>
              <h3>{t(`radio.${source}`)}</h3>
              {RADIO_STATIONS.filter(
                (s) => s.id !== 'off' && Boolean(s.streamUrl) === (source === 'live'),
              ).map((s) => (
                <Button
                  key={s.id}
                  aria-pressed={s.id === params.radioStation}
                  onClick={() => {
                    if (soundMuted) handle.toggleAudioMute();
                    handle.setRadio(s.id);
                  }}
                >
                  <span>
                    {s.label}
                    <small>{s.id === 'off' ? t('radio.standby') : t(`genre.${s.id}`)}</small>
                  </span>
                  {s.id === params.radioStation && !stopped && <AudioLines size={19} />}
                </Button>
              ))}
            </section>
          ))}
        </div>
      </section>
    </div>
  );
}
