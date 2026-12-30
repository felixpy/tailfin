import { useEffect, useEffectEvent, useRef, type RefObject } from 'react';
import { APP_KEYS, type Direction, FLIGHT_KEYS, STANDARD_PAD } from '@/config/flight-controls';
import {
  dpadDirection,
  pollGamepadState,
  sameGamepad,
  type GamepadState,
} from '@/simulation/gamepad-input';
import { keyboardInput } from '@/simulation/input-source';
import { useInputSource } from '../use-input-source';

export const directions: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
};

export function reveal(item: HTMLElement | null) {
  item?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

function focus(item: HTMLButtonElement | null) {
  item?.focus({ preventScroll: true });
  reveal(item);
}

export function focusSelection(form: HTMLFormElement | null) {
  focus(form?.querySelector<HTMLButtonElement>('.tf-park-item[aria-checked="true"]') ?? null);
}

function move(form: HTMLFormElement, direction: Direction) {
  const items = Array.from(form.querySelectorAll<HTMLButtonElement>('.tf-park-item'));
  const index = items.findIndex((item) => item.ariaChecked === 'true');
  const next = adjacent(items, index, direction);
  if (!next) return false;
  next.click();
  focus(next);
  return true;
}

export function adjacent(items: HTMLButtonElement[], index: number, direction: Direction) {
  const current = items[index];
  if (!current || items.length < 2) return;
  const rect = current.getBoundingClientRect();
  const horizontal = direction === 'left' || direction === 'right';
  const forward = direction === 'right' || direction === 'down';
  const start = horizontal ? 'left' : 'top';
  const end = horizontal ? 'right' : 'bottom';
  const cross = horizontal ? 'top' : 'left';
  const far = horizontal ? 'bottom' : 'right';
  let next: HTMLButtonElement | undefined;
  let best = Infinity;
  let singleLine = true;
  for (const item of items) {
    if (item === current) continue;
    const target = item.getBoundingClientRect();
    const gap = forward ? target[start] - rect[end] : rect[start] - target[end];
    if (target[start] !== rect[start]) singleLine = false;
    if (gap < 0 || target[cross] >= rect[far] || target[far] <= rect[cross]) continue;
    const offset = Math.abs(target[cross] + target[far] - rect[cross] - rect[far]) / 2;
    const score = gap + offset;
    if (score < best) {
      best = score;
      next = item;
    }
  }
  if (singleLine) next = items[(index + (forward ? 1 : -1) + items.length) % items.length];
  return next;
}

function changeFilter(form: HTMLFormElement, step: number) {
  const filters = Array.from(form.querySelectorAll<HTMLButtonElement>('.tf-park-filters button'));
  const index = filters.findIndex((button) => button.ariaPressed === 'true');
  if (index < 0) return;
  filters[(index + step + filters.length) % filters.length]?.click();
}

function directionOf(pad: GamepadState): Direction | undefined {
  const direction = dpadDirection(pad);
  if (direction) return direction;
  const { rollAxis: x, pitchAxis: y } = pad;
  if (Math.max(Math.abs(x), Math.abs(y)) < 0.5) return undefined;
  return Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down';
}

function handleKey(form: HTMLFormElement, event: KeyboardEvent, close: () => void) {
  const { target } = event;
  if (!(target instanceof HTMLElement)) return;
  const direction = directions[event.code] ?? directions[event.key];
  if (!event.shiftKey && event.code === FLIGHT_KEYS.aircraftAction) {
    if (!event.repeat) form.requestSubmit();
  } else if (!event.shiftKey && (event.code === APP_KEYS.back || event.key === 'Backspace')) {
    if (!event.repeat) close();
  } else if (event.key === 'PageUp' || event.key === 'PageDown') {
    changeFilter(form, event.key === 'PageUp' ? -1 : 1);
  } else if (direction && target.closest('.tf-park-item')) {
    if (!move(form, direction)) {
      if (direction === 'up') focus(form.querySelector('.tf-park-filters [aria-pressed="true"]'));
      if (direction === 'down') focus(form.querySelector('.tf-park-actions [type="submit"]'));
    }
  } else if (direction && target.closest('.tf-park-filters, .tf-park-actions, .tf-picker-top')) {
    if (direction === 'up' || direction === 'down') focusSelection(form);
    else {
      const sibling =
        direction === 'left' ? target.previousElementSibling : target.nextElementSibling;
      if (sibling instanceof HTMLButtonElement) focus(sibling);
    }
  } else return;
  event.preventDefault();
  event.stopPropagation();
}

export function moveFocus(dialog: HTMLDialogElement, direction: Direction) {
  const items = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
  const next = adjacent(
    items,
    items.findIndex((el) => el === document.activeElement),
    direction,
  );
  if (next) focus(next);
  else if (direction === 'up' && document.activeElement?.closest('.tf-break-grid'))
    focus(dialog.querySelector('.tf-jump-setup button'));
}

export function useMenuPad(
  modal: RefObject<HTMLDialogElement | null>,
  dismiss: () => void,
  tiles = false,
) {
  const close = useEffectEvent(dismiss);
  useEffect(() => {
    if (!navigator.getGamepads) return;
    let previous = pollGamepadState();
    let frame = 0;
    function poll() {
      frame = requestAnimationFrame(poll);
      const target = modal.current;
      const last = previous;
      const pad = pollGamepadState();
      previous = pad;
      const active = document.activeElement;
      if (
        !pad ||
        !target?.open ||
        !sameGamepad(pad, last) ||
        !document.hasFocus() ||
        !target.contains(active) ||
        target.querySelector('[role="dialog"][data-open]')
      )
        return;
      if (
        (pad.flaps && !last.flaps) ||
        (pad.buttons?.includes(STANDARD_PAD.menu.button) &&
          !last.buttons?.includes(STANDARD_PAD.menu.button))
      ) {
        close();
        return;
      }
      if (!tiles) return;
      const direction = directionOf(pad);
      if (direction && direction !== directionOf(last)) moveFocus(target, direction);
      else if (pad.autopilot && !last.autopilot && active instanceof HTMLButtonElement)
        active.click();
    }
    frame = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(frame);
  }, [modal, tiles]);
}

export function useParkControls(cancel: () => void, available: boolean) {
  const ref = useRef<HTMLFormElement>(null);
  const controller = useInputSource() === 'gamepad';
  const close = useEffectEvent(cancel);

  useEffect(() => {
    const form = ref.current;
    if (!available || !form) return;
    const scope: HTMLElement = form.closest('dialog') ?? form;
    const onResize = () => reveal(form.querySelector('.tf-park-item[aria-checked="true"]'));
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.isComposing
      )
        return;
      handleKey(form, event, close);
    };
    scope.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onResize);
    return () => {
      scope.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onResize);
    };
  }, [available]);

  useEffect(() => {
    if (!available || !navigator.getGamepads) return;
    let previous = pollGamepadState();
    let repeatAt = Infinity;
    let frame = 0;
    function poll(now: number) {
      frame = requestAnimationFrame(poll);
      const form = ref.current;
      const pad = pollGamepadState();
      const last = previous;
      previous = pad;
      if (!form || !pad || !sameGamepad(pad, last) || !document.hasFocus()) {
        repeatAt = Infinity;
        return;
      }
      const pressed = (index: number) =>
        pad.buttons?.includes(index) && !last.buttons?.includes(index);
      const direction = directionOf(pad);
      const changed = direction !== directionOf(last);
      if ((pad.flaps && !last.flaps) || pressed(STANDARD_PAD.menu.button)) close();
      else if (pad.autopilot && !last.autopilot) form.requestSubmit();
      else if (pad.gear && !last.gear)
        form.querySelector<HTMLButtonElement>('.tf-park-actions .tf-secondary')?.click();
      else if (pressed(STANDARD_PAD.yawLeft.button)) changeFilter(form, -1);
      else if (pressed(STANDARD_PAD.yawRight.button)) changeFilter(form, 1);
      else if (direction && (changed || now >= repeatAt)) {
        move(form, direction);
        repeatAt = now + (changed ? 360 : 155);
      }
    }
    frame = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(frame);
  }, [available]);

  return { ref, controller, pointer: keyboardInput };
}
