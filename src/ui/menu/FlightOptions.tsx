import { ControlNote } from '../HintText';
import { useActionHints } from '@/ui/use-input-source';
import { APP_KEYS, keycap } from '@/config/flight-controls';
import { trafficLevels } from '@/config/airspace';
import { useUi } from '@/i18n/LanguageProvider';
import { useFlightContext } from '@engine/core/FlightContext';
import { useViewportControls } from '@engine/core/viewport-controls';
import { Button } from '@ui-sdk/react/button';
import { Radio, RadioGroup } from '@ui-sdk/react/radio';
import { useReducer, useState } from 'react';
import { ExperienceCameras, FlightCameras, flightShots } from './ExperienceCameras';
import { ActionOptions, FeedKeys, FlightShortcuts } from './FlightShortcuts';
import { ActionKey } from '../Keycap';
import { bridgeControls } from '../park/bridge-controls';
import { Check, Keyboard, RotateCcw } from 'lucide-react';
import {
  FLEET,
  motionFor,
  flightSystems,
  vehicleSpec,
  supportsActionCamera,
} from '@/config/fleet.catalog';
import {
  SOLAR_MAX_DEG,
  SOLAR_MIN_DEG,
  TIME_OF_DAY_PRESETS,
  WEATHER_OPTIONS,
} from '@/config/weather.presets';
import { supportsAdvancedHandling } from '@/config/flight-profiles';
import { hasAltitudeSelector } from '@/config/flight-envelope';
import { AltitudeSelector } from './AltitudeSelector';
import { flightInstruments } from '../flight-instruments';
import { weatherArt } from '@/navigation/flight-previews';
import type { FlightSettings, FlightRuntime, FlightTelemetry } from '@/contracts';
import { Options, Range, SectionTitle, Toggle, artwork } from '../Controls';
import { preferences } from '@/platform/storage/preferences';

export interface OptionProps {
  handle: FlightRuntime;
  params: FlightSettings;
  telemetry: FlightTelemetry;
}
export function FlightOptions({
  params: p,
  telemetry: f,
  handle: h,
  close,
}: OptionProps & { close: () => void }) {
  const { t, format, locale } = useUi();
  const profile = motionFor(p.aircraft);
  const systems = flightSystems(p.aircraft);
  const canChooseHandling = supportsAdvancedHandling(profile);
  const advanced = canChooseHandling && p.handling === 'advanced';
  const manualAdvanced = advanced && !p.autopilot;
  const display = flightInstruments(profile, format.number);
  const primary = vehicleSpec(p.aircraft)?.primary;
  const status = FLEET[p.aircraft].action ? h.getAircraftAction?.() : null;
  const bridge = bridgeControls(status);
  const { label, choices = [] } = status?.prompt ?? {};
  const [, refreshAction] = useReducer((revision: number) => revision + 1, 0);
  const prompt = label?.[locale] ?? label?.en;
  const verb = prompt ?? primary?.label[locale] ?? primary?.label.en ?? '';
  const action =
    status?.habitat || status?.destinations || (bridge && !bridge.action)
      ? null
      : (status?.command ?? FLEET[p.aircraft].action);
  const { hint, gamepad } = useActionHints(status?.prompt);
  const actionBusy = !!status?.busy;
  const primaryCaption =
    actionBusy && !prompt ? (primary?.active[locale] ?? primary?.active.en) : verb;
  const gear = systems.retractableGear ? h.getGearState() : null;
  const [showKeys, setShowKeys] = useState(false);
  const [traffic, setTraffic] = useState(() => h.getTraffic());
  const shots = flightShots(p.aircraft);
  const monitorFeed =
    !status?.following &&
    shots.some(({ mode, name }) => mode === p.cameraMode && name === 'controlRoom');
  const speeds = [0.25, 0.5, 1, 1.5, 2].map((id) => ({ id, label: format.number(id) + '×' }));
  const responses = (['gentle', 'standard', 'quick'] as const).map((id) => ({
    id,
    label: t(`response.${id}`),
  }));
  const handlingModes = (['assisted', 'advanced'] as const).map((id) => ({
    id,
    label: t(`handling.${id}`),
  }));
  const flaps = [
    { id: 0, label: t('flaps.up') },
    { id: 0.5, label: t('flaps.half') },
    { id: 1, label: t('flaps.full') },
  ];
  const { chrome, viewportControls } = useFlightContext();
  const vp = useViewportControls(viewportControls);
  const altitude = h.getAltitudeState();
  const surfaces = (
    <div className="tf-surfaces">
      {systems.flaps && (
        <div className="tf-field">
          <span>{t('flight.flaps')}</span>
          <Options
            label={t('flight.flaps')}
            options={flaps}
            value={p.flaps}
            onChange={h.setFlaps}
          />
        </div>
      )}
      {gear && (
        <Toggle
          label={t('keys.gear')}
          checked={gear.down}
          detail={
            <span aria-live="polite">
              {gear.down
                ? t(gear.position === 1 ? 'flight.gearDown' : 'flight.gearLowering')
                : t(gear.position === 0 ? 'flight.gearUp' : 'flight.gearRaising')}
            </span>
          }
          onChange={h.toggleGear}
        />
      )}
      {action && (
        <Button
          className="tf-action tf-secondary"
          aria-label={prompt}
          disabled={actionBusy}
          onClick={() => {
            if (h.triggerAircraftAction() && (!status?.experiences?.length || status.following))
              close();
          }}
        >
          {action === 'primary' || prompt
            ? primaryCaption
            : t(actionBusy ? `action.${action}Busy` : `action.${action}`)}
          {!actionBusy && <ActionKey sport={!!bridge} />}
        </Button>
      )}
    </div>
  );
  return (
    <div className="tf-split">
      <section className="tf-panel tf-flight-controls">
        <SectionTitle
          title={t('flight.controls')}
          side={
            <>
              <Button className="tf-link" aria-haspopup="dialog" onClick={() => setShowKeys(true)}>
                <Keyboard size={17} />
                {t('keys.title')}
              </Button>
              <Button
                className="tf-link"
                onClick={() => {
                  h.reset();
                  viewportControls.setTimeScale(1);
                }}
              >
                <RotateCcw size={15} />
                {t('flight.reset')}
              </Button>
            </>
          }
        />
        {showKeys && (
          <FlightShortcuts
            systems={systems}
            monitorFeed={monitorFeed}
            inspectExterior={!!FLEET[p.aircraft].camera.inspectExterior}
            canWave={h.canWave()}
            primary={verb}
            action={action}
            status={status}
            shots={shots}
            getGamepadConnected={h.getGamepadConnected}
            dismiss={() => setShowKeys(false)}
          />
        )}
        {choices.length > 0 && (
          <>
            <ActionOptions
              choices={choices}
              disabled={actionBusy}
              onSelect={(axis, index) => {
                if (h.selectActionOption(axis, index)) refreshAction();
              }}
            />
            <p className="tf-note">{t('records.threshold')}</p>
            {surfaces}
          </>
        )}
        <dl className="tf-instruments">
          <div>
            <dt>{t(display.speedTitle)}</dt>
            <dd>{display.speed(f.tasKt)}</dd>
          </div>
          <div>
            <dt>{t('flight.altitude')}</dt>
            <dd>{display.altitude(f.posY)}</dd>
          </div>
          <div>
            <dt>{t('flight.heading')}</dt>
            <dd>{String(Math.round(f.headingDeg) % 360).padStart(3, '0')}°</dd>
          </div>
        </dl>
        {systems.autopilot && (
          <Toggle
            label={t('flight.auto')}
            checked={p.autopilot}
            detail={t('flight.takeOver')}
            onChange={h.setAutopilot}
          />
        )}
        <div className="tf-field">
          <span>{t('flight.response')}</span>
          <Options
            label={t('flight.response')}
            options={responses}
            value={p.turnResponse}
            onChange={(response) => {
              preferences.turnResponse.write(response);
              h.setTurnResponse(response);
            }}
          />
        </div>
        {canChooseHandling && (
          <div className="tf-field">
            <span>{t('flight.handling')}</span>
            <Options
              label={t('flight.handling')}
              options={handlingModes}
              value={p.handling}
              onChange={(handling) => {
                preferences.handling.write(handling);
                h.setHandling(handling);
              }}
            />
            {advanced && <small>{t('flight.handlingHelp')}</small>}
          </div>
        )}
        {!advanced && (
          <Toggle
            label={t('flight.level')}
            checked={p.autoLevel}
            detail={t(p.autoLevel ? 'flight.release' : 'flight.hold')}
            onChange={(enabled) => {
              preferences.autoLevel.write(enabled);
              h.setAutoLevel(enabled);
            }}
          />
        )}
        {hasAltitudeSelector(profile) && (
          <AltitudeSelector
            label={t(manualAdvanced ? 'flight.autopilotPreset' : 'flight.selected')}
            profile={profile}
            targetM={p.targetAltitudeMeters}
            onSelect={h.setTargetAltitude}
          />
        )}
        {!manualAdvanced && altitude.msaActive && (
          <p className="tf-warning">
            {t('flight.clearance', { height: display.altitude(altitude.effectiveTargetAltM) })}
          </p>
        )}
        {action && hint && <ControlNote text={hint} />}
        {!choices.length && surfaces}
        <div className="tf-field">
          <span>{t('flight.rate')}</span>
          <Options
            label={t('flight.rate')}
            options={speeds}
            value={vp.timeScale}
            onChange={(v) => viewportControls.setTimeScale(v)}
          />
        </div>
        <div className="tf-field">
          <span>{t('traffic.title')}</span>
          <Options
            label={t('traffic.title')}
            options={trafficLevels.map((id) => ({ id, label: t(`traffic.${id}`) }))}
            value={traffic}
            onChange={(level) => {
              h.setTraffic(level);
              setTraffic(level);
              preferences.traffic.write(level);
            }}
          />
        </div>
      </section>
      <section className="tf-panel">
        <SectionTitle title={t('flight.camera')} />
        {status && (bridge || status.views?.length) ? (
          <ExperienceCameras handle={h} status={status} close={close} />
        ) : (
          <FlightCameras shots={shots} handle={h} cameraMode={p.cameraMode} />
        )}
        {monitorFeed && !showKeys && (
          <p className="tf-note tf-instructions">
            <span>
              <span className="tf-pair">
                <FeedKeys gamepad={gamepad} />
              </span>
              {t('keys.monitorFeed')}
            </span>
          </p>
        )}
        {systems.autopilot && supportsActionCamera(p.aircraft) && (
          <Toggle
            label={t('action.camera')}
            checked={p.actionCamera}
            detail={t('action.autopilot')}
            onChange={(enabled) => {
              preferences.actionCamera.write(enabled);
              h.setActionCamera(enabled);
            }}
          />
        )}
        {chrome && (
          <Toggle
            checked={chrome.hudVisible}
            label={t('flight.hud')}
            detail={t('flight.hudHelp')}
            onChange={chrome.setHudVisible}
          />
        )}
      </section>
    </div>
  );
}

export function Conditions({ handle: h, params: p }: OptionProps) {
  const { t, format } = useUi();
  const smoke = h.getAircraftAction?.()?.smoke !== undefined;
  const hour = TIME_OF_DAY_PRESETS.find(
    (item) => p.sunElevation === item.sunElevation && p.sunAzimuth === item.sunAzimuth,
  )?.id;
  return (
    <div className="tf-split">
      <section className="tf-panel">
        <SectionTitle title={t('sky.weather')} side={<kbd>{keycap(APP_KEYS.weather)}</kbd>} />
        <RadioGroup
          className="tf-weathers"
          aria-label={t('sky.weather')}
          value={p.weather}
          onValueChange={(next) => {
            if (next) h.setWeather(next);
          }}
        >
          {WEATHER_OPTIONS.map(({ id }) => (
            <Radio key={id} className="tf-tile" value={id}>
              <img src={artwork(weatherArt(id))} className="tf-cover" alt="" />
              <span className="tf-fade" />
              {id === p.weather && (
                <span className="tf-tick">
                  <Check size={13} strokeWidth={3} />
                </span>
              )}
              <span className="tf-tile-label">
                <strong>{t(`weather.${id}`)}</strong>
              </span>
            </Radio>
          ))}
        </RadioGroup>
        <Toggle
          label={t('sky.lighting')}
          detail={t('sky.onArrival')}
          checked={p.atlasWeather}
          onChange={h.setAtlasWeather}
        />
      </section>
      <section className="tf-panel">
        <SectionTitle title={t('sky.time')} side={!smoke && <kbd>{keycap(APP_KEYS.time)}</kbd>} />
        <div className="tf-times">
          <Options
            label={t('sky.time')}
            value={hour}
            options={TIME_OF_DAY_PRESETS.map(({ id }) => ({ id, label: t(`time.${id}`) }))}
            onChange={(choice) => {
              const item = TIME_OF_DAY_PRESETS.find(({ id }) => id === choice);
              if (item) h.setTimeOfDay(item.sunElevation, item.sunAzimuth);
            }}
          />
        </div>
        <Range
          label={t('sky.elevation')}
          min={SOLAR_MIN_DEG}
          max={SOLAR_MAX_DEG}
          step={0.5}
          value={p.sunElevation}
          display={format.number(p.sunElevation) + '°'}
          onValue={(e) => h.setTimeOfDay(e)}
        />
        <Range
          label={t('sky.direction')}
          min={0}
          max={359}
          step={1}
          value={p.sunAzimuth}
          display={format.number(Math.round(p.sunAzimuth)) + '°'}
          onValue={(a) => h.setTimeOfDay(p.sunElevation, a)}
        />
        <Range
          label={t('sky.cover')}
          min={0.05}
          max={0.95}
          step={0.01}
          value={p.cloudCoverage}
          display={p.weather === 'sky-clear' ? t('sky.clear') : format.percent(p.cloudCoverage)}
          disabled={p.weather === 'sky-clear'}
          onValue={h.setCloudCoverage}
        />
        <div className="tf-separator" />
        <Toggle
          label={t('sky.reduce')}
          detail={t('sky.soften')}
          checked={p.reduceFlashes}
          onChange={(checked) => {
            preferences.reduceFlashes.write(checked);
            h.setReducedFlashes(checked);
          }}
        />
      </section>
    </div>
  );
}

export { Graphics } from './Graphics';
