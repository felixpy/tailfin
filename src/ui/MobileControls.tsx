import { CAMERA_SHOTS } from '@/config/constants';
import { useUi } from '@/i18n/LanguageProvider';
import { touchFlightInput } from '@/platform/touch-input';
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import { Button } from '@ui-sdk/react/button';
import { Camera, Crosshair, Gauge, Plane } from 'lucide-react';
import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { FlightRuntime, FlightSettings } from '@/contracts';
import './mobile.css';

function Joystick({ onStart }: { onStart: () => void }) {
  const { t } = useUi();
  const base = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const move = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pointer.current !== event.pointerId || !base.current) return;
    const rect = base.current.getBoundingClientRect();
    const radius = rect.width * 0.32;
    let x = event.clientX - (rect.left + rect.width / 2);
    let y = event.clientY - (rect.top + rect.height / 2);
    const length = Math.hypot(x, y);
    if (length > radius) {
      x = (x / length) * radius;
      y = (y / length) * radius;
    }
    setKnob({ x, y });
    touchFlightInput.set({ roll: x / radius, pitch: -y / radius });
  };
  const end = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    setKnob({ x: 0, y: 0 });
    touchFlightInput.set({ roll: 0, pitch: 0 });
  };
  return (
    <div
      ref={base}
      className="tf-joystick"
      role="application"
      aria-label={t('keys.touchStick')}
      onPointerDown={(event) => {
        event.preventDefault();
        pointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        onStart();
        move(event);
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <span className="tf-joystick-ring" />
      <span
        className="tf-joystick-knob"
        style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
      >
        <Plane size={22} />
      </span>
      <small>{t('keys.pitchRoll')}</small>
    </div>
  );
}

function Throttle({ onStart }: { onStart: () => void }) {
  const { t } = useUi();
  const [value, setValue] = useState(0);
  return (
    <label className="tf-throttle">
      <Gauge size={17} />
      <Slider
        className="tf-throttle-slider"
        orientation="vertical"
        min={-1}
        max={1}
        step={0.05}
        value={value}
        aria-label={t('keys.touchThrottle')}
        onPointerDown={onStart}
        onValueChange={(next) => {
          const throttle = typeof next === 'number' ? next : (next[0] ?? value);
          setValue(throttle);
          touchFlightInput.set({ throttle });
        }}
        onPointerUp={() => touchFlightInput.set({ throttle: 0 })}
        onPointerCancel={() => touchFlightInput.set({ throttle: 0 })}
        onBlur={() => {
          setValue(0);
          touchFlightInput.set({ throttle: 0 });
        }}
      >
        <SliderControl className="tf-throttle-rail">
          <SliderTrack className="tf-throttle-track">
            <SliderIndicator className="tf-throttle-meter" />
            <SliderThumb className="tf-throttle-knob" aria-label={t('keys.touchThrottle')} />
          </SliderTrack>
        </SliderControl>
      </Slider>
      <small>{t('keys.throttle')}</small>
    </label>
  );
}

export function MobileControls({
  handle,
  params,
  snap,
}: {
  handle: FlightRuntime;
  params: FlightSettings;
  snap: () => void;
}) {
  const { t } = useUi();
  const takeManual = () => handle.setAutopilot(false);
  const shot = useRef(1);
  return (
    <div className="tf-mobile-controls" aria-label={t('keys.touchControls')}>
      <Joystick onStart={takeManual} />
      <div className="tf-mobile-actions">
        <Button
          className={params.autopilot ? 'is-active' : ''}
          aria-label={t(params.autopilot ? 'keys.autopilotOn' : 'keys.autopilotOff')}
          aria-pressed={params.autopilot}
          onClick={() => handle.setAutopilot(!params.autopilot)}
        >
          <Crosshair size={20} />
          <small>{t('flight.auto')}</small>
        </Button>
        <Button
          aria-label={t('keys.views')}
          onClick={() => {
            shot.current = (shot.current % CAMERA_SHOTS.length) + 1;
            handle.setShot(shot.current);
          }}
        >
          <Camera size={20} />
          <small>{t('keys.views')}</small>
        </Button>
        <Button aria-label={t('album.take')} onClick={snap}>
          <Camera size={20} />
          <small>{t('album.take')}</small>
        </Button>
      </div>
      <Throttle onStart={takeManual} />
    </div>
  );
}
