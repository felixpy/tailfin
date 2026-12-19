import { APP_KEYS, FLIGHT_KEYS, STANDARD_PAD, keycap } from '@/config/flight-controls';
import { messages } from '@/i18n/messages/en';
import { useUi } from '@/i18n/LanguageProvider';
import { useFlightContext } from '@engine/core/FlightContext';
import { useViewportControls } from '@engine/core/viewport-controls';
import { Button } from '@ui-sdk/react/button';
import { Radio, RadioGroup } from '@ui-sdk/react/radio';
import { useState } from 'react';
import { FlightShortcuts } from './FlightShortcuts';
import { ArrowUpRight, Check, Keyboard, RotateCcw } from 'lucide-react';
import { cameraLabel } from '@/config/camera-profiles';
import { FLEET, supportsCamera } from '@/config/fleet.catalog';
import { CAMERA_SHOTS } from '@/config/constants';
import {
  SOLAR_MAX_DEG,
  SOLAR_MIN_DEG,
  TIME_OF_DAY_PRESETS,
  WEATHER_OPTIONS,
} from '@/config/weather.presets';
import { formatAltitudeLevelMeters } from '@/navigation';
import { weatherArt } from '@/navigation/flight-previews';
import { FLIGHT_BUDGETS, QUALITY_LEVELS, type QualityStatus } from '@engine/core/flight-quality';
import { ALTITUDE_MAX_M, ALTITUDE_MIN_M, ALTITUDE_STEP_M } from '@/simulation/flight-atmosphere';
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
  const { t, format } = useUi();
  const action = FLEET[p.aircraft].action;
  const actionBusy = action && h.getAircraftAction()?.busy;
  const gear = FLEET[p.aircraft].retractableGear ? h.getGearState() : null;
  const [showKeys, setShowKeys] = useState(false);
  const shots = CAMERA_SHOTS.filter(({ mode }) => supportsCamera(p.aircraft, mode));
  const speeds = [0.25, 0.5, 1, 1.5, 2].map((id) => ({ id, label: format.number(id) + '×' }));
  const responses = (['gentle', 'standard', 'quick'] as const).map((id) => ({
    id,
    label: t(`response.${id}`),
  }));
  const handlings = (['assisted', 'realistic'] as const).map((id) => ({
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
            retractable={gear !== null}
            action={action}
            shots={shots}
            getGamepadConnected={h.getGamepadConnected}
            dismiss={() => setShowKeys(false)}
          />
        )}
        <dl className="tf-instruments">
          <div>
            <dt>{t('flight.speed')}</dt>
            <dd>{format.number(Math.round(f.tasKt))} kt</dd>
          </div>
          <div>
            <dt>{t('flight.altitude')}</dt>
            <dd>{format.number(Math.round(f.posY))} m</dd>
          </div>
          <div>
            <dt>{t('flight.heading')}</dt>
            <dd>{String(Math.round(f.headingDeg) % 360).padStart(3, '0')}°</dd>
          </div>
        </dl>
        <Toggle
          label={t('flight.auto')}
          checked={p.autopilot}
          detail={t('flight.takeOver')}
          onChange={h.setAutopilot}
        />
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
        <div className="tf-field">
          <span>{t('flight.handling')}</span>
          <Options
            label={t('flight.handling')}
            options={handlings}
            value={p.handling}
            onChange={(handling) => {
              preferences.handling.write(handling);
              h.setHandling(handling);
            }}
          />
          {p.handling === 'realistic' && <small>{t('flight.handlingHelp')}</small>}
        </div>
        {p.handling === 'assisted' && (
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
        <Range
          label={t('flight.selected')}
          value={p.targetAltitudeMeters}
          min={ALTITUDE_MIN_M}
          max={ALTITUDE_MAX_M}
          step={ALTITUDE_STEP_M}
          display={
            format.number(p.targetAltitudeMeters) +
            ' m   ·   ' +
            formatAltitudeLevelMeters(p.targetAltitudeMeters, format.number)
          }
          onValue={h.setTargetAltitude}
        />
        {altitude.msaActive && (
          <p className="tf-warning">
            {t('flight.clearance', { height: format.number(altitude.effectiveTargetAltM) + ' m' })}
          </p>
        )}
        <div className="tf-surfaces">
          <div className="tf-field">
            <span>{t('flight.flaps')}</span>
            <Options
              label={t('flight.flaps')}
              options={flaps}
              value={p.flaps}
              onChange={h.setFlaps}
            />
          </div>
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
              disabled={!!actionBusy}
              onClick={() => {
                if (h.triggerAircraftAction()) close();
              }}
            >
              {t(actionBusy ? `action.${action}Busy` : `action.${action}`)}
              {!actionBusy && (
                <kbd>
                  {h.getGamepadConnected()
                    ? STANDARD_PAD.aircraftAction.name
                    : keycap(FLIGHT_KEYS.aircraftAction)}
                </kbd>
              )}
            </Button>
          )}
        </div>
        <div className="tf-field">
          <span>{t('flight.rate')}</span>
          <Options
            label={t('flight.rate')}
            options={speeds}
            value={vp.timeScale}
            onChange={(v) => viewportControls.setTimeScale(v)}
          />
        </div>
      </section>
      <section className="tf-panel">
        <SectionTitle title={t('flight.camera')} />
        <RadioGroup
          className="tf-camera-list"
          aria-label={t('flight.camera')}
          value={p.cameraMode}
          onValueChange={(next) => {
            const shot = shots.find(({ mode }) => mode === next);
            if (shot) h.setShot(shot.id);
          }}
        >
          {shots.map(({ mode, id }) => {
            const title = t(`camera.${cameraLabel(FLEET[p.aircraft].camera, mode)}`);
            return (
              <Radio
                key={id}
                value={mode}
                onClick={() => {
                  if (mode === p.cameraMode) h.setShot(id);
                }}
              >
                <kbd>{id}</kbd>
                {title}
                {mode === p.cameraMode && <Check size={15} />}
              </Radio>
            );
          })}
        </RadioGroup>
        {action && (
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
        <SectionTitle title={t('sky.time')} side={<kbd>{keycap(APP_KEYS.time)}</kbd>} />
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

function isLayer(id: string): id is keyof typeof messages.layers {
  return Object.hasOwn(messages.layers, id);
}

export function Graphics({ handle, quality }: { handle: FlightRuntime; quality: QualityStatus }) {
  const { t, format } = useUi();
  const { viewportControls, chrome } = useFlightContext();
  const vp = useViewportControls(viewportControls);
  const budget = FLIGHT_BUDGETS[quality.level];
  const canvas = viewportControls.getCanvas();
  const width = canvas?.width ?? 0,
    height = canvas?.height ?? 0;
  const cap = Math.min(
    budget.clouds.raw,
    Math.round(Math.max(width, height) * budget.clouds.scale),
  );
  return (
    <div className="tf-split">
      <section className="tf-panel">
        <SectionTitle
          title={t('graphics.title')}
          side={<span className="tf-tag">{handle.getMetrics().isWebGPU ? 'WebGPU' : 'WebGL'}</span>}
        />
        <RadioGroup
          className="tf-quality"
          aria-label={t('graphics.title')}
          value={quality.mode}
          onValueChange={(mode) => {
            if (mode) {
              handle.setQuality(mode);
              preferences.quality.write(mode);
            }
          }}
        >
          {(['auto', ...QUALITY_LEVELS] as const).map((mode) => (
            <Radio value={mode} key={mode}>
              <span>
                {t(`quality.${mode}`)}
                <small>{t(`qualityHint.${mode}`)}</small>
              </span>
              {mode === 'auto' && quality.mode === mode && (
                <span>{t(`quality.${quality.level}`)}</span>
              )}
              {mode === quality.mode && <Check size={17} />}
            </Radio>
          ))}
        </RadioGroup>
      </section>
      <section className="tf-panel">
        <SectionTitle
          title={t('graphics.rendering')}
          side={
            <Button className="tf-link" onClick={chrome?.toggleFullscreen}>
              {t(chrome?.isFullscreen ? 'graphics.exit' : 'keys.fullscreen')}
              <ArrowUpRight size={14} />
            </Button>
          }
        />
        <dl className="tf-instruments">
          <div>
            <dt>{t('graphics.display')}</dt>
            <dd>
              {width} × {height}
            </dd>
          </div>
          <div>
            <dt>{t('graphics.clouds')}</dt>
            <dd>{cap} px</dd>
          </div>
          <div>
            <dt>{t('graphics.frame')}</dt>
            <dd>
              {quality.measuredMs
                ? format.decimal(quality.measuredMs) + ' ms'
                : t('graphics.sampling')}
            </dd>
          </div>
        </dl>
        <div className="tf-separator" />
        <SectionTitle title={t('graphics.layers')} />
        {vp.layerToggles.map((layer) => (
          <Toggle
            key={layer.id}
            label={isLayer(layer.id) ? t(`layers.${layer.id}`) : layer.label}
            checked={layer.visible}
            onChange={(value) => viewportControls.setLayerVisible(layer.id, value)}
          />
        ))}
      </section>
    </div>
  );
}
