import { Radio, RadioGroup } from '@ui-sdk/react/radio';
import { Check } from 'lucide-react';
import { useUi } from '@/i18n/LanguageProvider';
import { deckCopy } from '@/i18n/deck';
import { useInputHints } from '../use-input-source';
import type { FlightRuntime, FlightSettings } from '@/contracts';
import { supportsCamera } from '@/config/fleet.catalog';
import { CAMERA_SHOTS } from '@/config/constants';
import { cameraName } from '../camera-name';
import { bridgeControls } from '../park/bridge-controls';
import { BridgeView } from '../park/BridgeHud';
import type { AircraftActionStatus } from '@/gameplay/aircraft-action';

export function flightShots(aircraft: FlightSettings['aircraft']) {
  return CAMERA_SHOTS.filter(({ mode }) => supportsCamera(aircraft, mode)).map(
    ({ mode, id }) => ({ id, mode, name: cameraName(aircraft, mode) }) as const,
  );
}

export function FlightCameras({
  shots,
  handle,
  cameraMode,
}: {
  shots: ReturnType<typeof flightShots>;
  handle: FlightRuntime;
  cameraMode: FlightSettings['cameraMode'];
}) {
  const { t } = useUi();
  return (
    <RadioGroup
      className="tf-camera-list"
      aria-label={t('flight.camera')}
      value={cameraMode}
      onValueChange={(next) => {
        const shot = shots.find(({ mode }) => mode === next);
        if (shot) handle.setShot(shot.id);
      }}
    >
      {shots.map(({ mode, id, name }) => (
        <Radio
          key={id}
          value={mode}
          onClick={() => {
            if (mode === cameraMode) handle.setShot(id);
          }}
        >
          <kbd>{id}</kbd>
          {t(`camera.${name}`)}
          {mode === cameraMode && <Check size={15} />}
        </Radio>
      ))}
    </RadioGroup>
  );
}

export function ExperienceCameras({
  handle: h,
  status,
  close,
}: {
  handle: FlightRuntime;
  status: AircraftActionStatus;
  close: () => void;
}) {
  const { t, locale } = useUi();
  const { gamepad } = useInputHints();
  const bridge = bridgeControls(status);
  if (bridge && !bridge.channels)
    return !bridge.monitor && status.perspective ? (
      <BridgeView handle={h} perspective={status.perspective} close={close} />
    ) : null;
  return (
    <RadioGroup
      className="tf-camera-list"
      aria-label={bridge ? deckCopy(locale)('cameras') : t('park.views')}
      value={String(status.activeView)}
      onValueChange={(next) => {
        if (h.selectExperienceView?.(Number(next))) close();
      }}
    >
      {status.views?.map(({ id, label }) => (
        <Radio
          key={id}
          value={String(id)}
          onClick={() => {
            if (id === status.activeView && h.selectExperienceView?.(id)) close();
          }}
        >
          {!(bridge && gamepad) && <kbd>{id}</kbd>}
          {label[locale] ?? label.en}
          {id === status.activeView && <Check size={15} />}
        </Radio>
      ))}
    </RadioGroup>
  );
}
