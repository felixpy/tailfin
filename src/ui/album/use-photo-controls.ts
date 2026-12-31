import { useEffectEvent, useLayoutEffect } from 'react';
import { APP_KEYS as keys, STANDARD_PAD } from '@/config/flight-controls';
import type { PhotoSession } from '@/capture/activity-camera';
import {
  dpadDirection,
  pollGamepadState,
  readGamepadState,
  sameGamepad,
} from '@/simulation/gamepad-input';
import { noteShortcutPress } from '../input-feedback';

export function usePhotoControls(
  session: PhotoSession,
  take: () => void,
  close: () => void,
  toggle: () => void,
  showField: () => void,
) {
  const shoot = useEffectEvent(take);
  const exit = useEffectEvent(close);
  const hide = useEffectEvent(toggle);
  const update = useEffectEvent(showField);

  useLayoutEffect(() => {
    const held = new Set<string>();
    function release() {
      held.clear();
      before = null;
      neutral = false;
    }
    const up = (e: KeyboardEvent) => held.delete(e.code);
    function down(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.code === 'Tab') return;
      if (
        (e.code === 'Enter' || e.code === 'Space') &&
        e.target instanceof Element &&
        e.target.closest('button')
      )
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      noteShortcutPress(e.code);
      if (e.code === 'Escape' || e.code === keys.back) exit();
      else if (e.code === keys.photograph) shoot();
      else if (e.code === keys.interface) hide();
      else if (e.code === keys.reset) {
        session.reset();
        update();
      } else held.add(e.code);
    }
    let before = readGamepadState();
    let neutral =
      !before ||
      !(before.lookX || before.lookY || before.pitchAxis || before.rollAxis || before.throttleAxis);
    let last = performance.now(),
      frame = 0;
    const axis = (a: string, b: string) => Number(held.has(a)) - Number(held.has(b));
    function tick(now: number) {
      frame = window.requestAnimationFrame(tick);
      const dt = Math.max(0, Math.min(0.065, (now - last) / 1000));
      last = now;
      if (document.hidden || !document.hasFocus()) return release();
      const pad = pollGamepadState();
      if (pad && sameGamepad(pad, before)) {
        if (pad.flaps && !before.flaps) {
          exit();
          return;
        }
        if (dpadDirection(pad, before) === 'up') shoot();
        if (pad.views && !before.views) {
          session.reset();
          update();
        }
        const button = STANDARD_PAD.perspective.button;
        if (pad.buttons?.includes(button) && !before.buttons?.includes(button)) hide();
      }
      before = pad;
      if (!pad || !(pad.lookX || pad.lookY || pad.pitchAxis || pad.rollAxis || pad.throttleAxis))
        neutral = true;
      const stick = neutral && pad;
      const x = axis('ArrowRight', 'ArrowLeft') + ((stick && stick.lookX) || 0);
      const y = axis('ArrowDown', 'ArrowUp') + ((stick && stick.lookY) || 0);
      const z =
        axis('Equal', 'Minus') +
        axis('NumpadAdd', 'NumpadSubtract') +
        ((stick && stick.throttleAxis) || 0);
      const px = axis('KeyD', 'KeyA') + ((stick && stick.rollAxis) || 0);
      const py = axis('KeyS', 'KeyW') + ((stick && stick.pitchAxis) || 0);
      if (x || y || z || px || py) {
        const speed = dt * Math.min(1.65, session.fov * 0.032);
        session.move(x * speed, y * speed, z * dt * 1.18, px * speed * 0.39, py * speed * 0.39);
        if (z) update();
      }
    }
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('blur', release);
    frame = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('blur', release);
    };
  }, [session]);
}
