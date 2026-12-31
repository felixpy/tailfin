import { Slider, SliderControl, SliderThumb, SliderTrack } from '@ui-sdk/react/slider';
import { Minus, Plane, Plus } from 'lucide-react';
import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import type { FlightRuntime } from '@/contracts';
import { useUi } from '@/i18n/LanguageProvider';
import { activityInput } from '@/platform/activity-input';
import './mobile.css';

interface Props {
  setAxes: FlightRuntime['setTouchAxes'];
}

function useFlightPointer(update: (x: number, y: number) => void) {
  const pointer = useRef<number | null>(null);
  const reset = useCallback(() => {
    pointer.current = null;
    update(0, 0);
  }, [update]);
  useLayoutEffect(() => {
    window.addEventListener('blur', reset);
    window.addEventListener('pagehide', reset);
    window.addEventListener(activityInput.release, reset);
    document.addEventListener('visibilitychange', reset);
    return () => {
      window.removeEventListener('blur', reset);
      window.removeEventListener('pagehide', reset);
      window.removeEventListener(activityInput.release, reset);
      document.removeEventListener('visibilitychange', reset);
      reset();
    };
  }, [reset]);

  const move = (event: PointerEvent<HTMLElement>) => {
    if (pointer.current !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    update(
      ((event.clientX - rect.left) / rect.width - 0.5) / 0.32,
      ((event.clientY - rect.top) / rect.height - 0.5) / 0.32,
    );
  };
  const end = (event: PointerEvent<HTMLElement>) => {
    if (pointer.current === event.pointerId) reset();
  };
  return {
    onPointerDownCapture(event: PointerEvent<HTMLElement>) {
      event.preventDefault();
      if (event.button !== 0 || pointer.current !== null) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      pointer.current = event.pointerId;
      move(event);
    },
    onPointerMove: move,
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
  };
}

function Joystick({ setAxes }: Props) {
  const { t } = useUi();
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const move = useCallback(
    (x: number, y: number) => {
      const length = Math.hypot(x, y);
      const scale = 1 / Math.max(1, length);
      const rollAxis = length < 0.1 ? 0 : x * scale;
      const pitchAxis = length < 0.1 ? 0 : y * scale;
      setKnob({ x: rollAxis, y: pitchAxis });
      setAxes({ rollAxis, pitchAxis });
    },
    [setAxes],
  );
  const pointer = useFlightPointer(move);
  return (
    <fieldset
      className="tf-joystick"
      aria-label={t('keys.bank') + ' · ' + t('keys.pitch')}
      {...pointer}
    >
      <span className="tf-joystick-ring" />
      <span
        className="tf-joystick-knob"
        style={{ left: 50 + knob.x * 32 + '%', top: 50 + knob.y * 32 + '%' }}
      >
        <Plane size={21} aria-hidden="true" />
      </span>
    </fieldset>
  );
}

function Throttle({ setAxes }: Props) {
  const { t } = useUi();
  const [value, setValue] = useState(0);
  const change = useCallback(
    (throttleAxis: number) => {
      setValue(throttleAxis);
      setAxes({ throttleAxis });
    },
    [setAxes],
  );
  const move = useCallback(
    (_: number, y: number) => {
      change(Math.abs(y) < 0.05 ? 0 : Math.max(-1, Math.min(1, Math.round(-y * 20) / 20)));
    },
    [change],
  );
  const pointer = useFlightPointer(move);
  return (
    <div className="tf-throttle" {...pointer}>
      <Plus size={15} aria-hidden="true" />
      <Slider
        className="tf-throttle-slider"
        orientation="vertical"
        min={-1}
        max={1}
        step={0.05}
        value={value}
        aria-label={t('keys.throttle')}
        onValueChange={(next) => change(typeof next === 'number' ? next : (next[0] ?? 0))}
        onValueCommit={() => change(0)}
        onBlur={() => change(0)}
      >
        <SliderControl className="tf-throttle-rail">
          <SliderTrack className="tf-throttle-track">
            <SliderThumb className="tf-throttle-knob" aria-label={t('flight.throttle')} />
          </SliderTrack>
        </SliderControl>
      </Slider>
      <Minus size={15} aria-hidden="true" />
    </div>
  );
}

export function MobileControls(props: Props) {
  return (
    <div className="tf-mobile-controls">
      <Joystick {...props} />
      <Throttle {...props} />
    </div>
  );
}
