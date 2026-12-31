import { bindCameraPointer, type PointerControls } from './camera-pointer';
import type { CharacterButton, CharacterCommand } from '@/gameplay/expedition';
import type { HoldMovement } from '@/gameplay/aircraft-action';
import { acceptsShortcut, isEditingOrInDialog } from '@/platform/keyboard';
import { CAMERA_MODE_BY_SHOT } from '@/config/constants';
import {
  type Direction,
  FLIGHT_KEYS as keys,
  STANDARD_PAD as pad,
  SPORT_PAD,
} from '@/config/flight-controls';
import type { CameraMode, TouchFlightAxes } from '@/contracts';
import { activityInput, sendActivityInput } from '@/platform/activity-input';
import { held } from './flight-axes';
import { actions, diveKey, riseKey, movementContacts, type CharacterMode } from './character-input';
import {
  type GamepadState,
  NO_GAMEPAD_STATE,
  pollGamepadState,
  dpadDirection,
  sameGamepad,
  gamepadHeld,
} from './gamepad-input';
import { buttonContacts, isTrickContact, trickCommand } from './character-button-adapter';
import { watchInputSource } from './input-source';
export { readManualFlightAxes } from './flight-axes';

const extra: Readonly<Record<string, CharacterCommand>> = actions;
const modifiers = new Set<string>(keys.shift);
const directional = new Set<string>([...keys.left, ...keys.right, ...keys.up, ...keys.down]);
const flightAxes = [keys.yawLeft, keys.yawRight, keys.increase, keys.decrease, keys.level];
const continuous = new Set<string>([...directional, ...flightAxes]);

export type ChannelSelector = () => ((direction: 'left' | 'right') => void) | undefined;

export interface FlightInputBindings {
  holdMovement: HoldMovement;
  readonly touchAxes: TouchFlightAxes | undefined;
  setTouchAxes(axes: TouchFlightAxes): void;
  sampleKeys(dt: number): ReadonlySet<string>;
  sampleGamepad(): GamepadState;
  clear(): void;
  dispose(): void;
}

export function bindFlightInputListeners(
  params: PointerControls & {
    isPaused: () => boolean;
    isDisposed: () => boolean;
    isControlled?: () => boolean;
    characterButton?: CharacterButton;
    getLocomotion?: () => CharacterMode | undefined;
    getMotionTarget?: () => object | undefined;
    holdingTechnique?: () => boolean;
    onSelectCameraMode: (mode: CameraMode) => void;
    onExperienceView?: (id: number) => boolean;
    getChannelSelector?: ChannelSelector;
    onMenuDirection?: (direction: Direction) => boolean;
    onToggleAutopilot: () => void;
    onCycleFlaps: () => void;
    onToggleGear?: () => void;
    onActivityBack?: () => void;
    onAircraftAction?: () => void;
    onPhotograph?: () => void;
    onWave?: () => void;
    hasRetractableGear?: () => boolean;
    onCycleCameraMode?: () => void;
    onWheelZoom: (deltaY: number) => void;
  },
): FlightInputBindings {
  const { domElement, isPaused, isDisposed, getCameraMode, onPointerDrag } = params;

  const stopWatching = watchInputSource();
  const keysDown = new Set<string>();
  let touch: TouchFlightAxes | undefined;
  const contacts = movementContacts(params.getMotionTarget);
  const pending = new Set<string>();
  const { consumed, extraDown, extraUp } = buttonContacts(
    params.characterButton,
    () => isPaused() && !!params.holdingTechnique?.(),
  );
  let previous: GamepadState | null = null;
  let dpadNavigating = false;
  let actionDown = false;
  let resumePad = false;
  let blurred = false;
  let mode: CharacterMode | undefined;
  const owner = domElement.ownerDocument ?? globalThis.document;
  let requestedLock = false;
  const locked = () => requestedLock && owner?.pointerLockElement === domElement;
  const blocked = () =>
    blurred ||
    isPaused() ||
    isEditingOrInDialog((owner ?? globalThis.document)?.activeElement ?? null);
  const canMove = () => mode && !blocked();
  const active = () => !!mode || !!params.getMotionTarget?.();

  function releaseLook() {
    const release = locked();
    requestedLock = false;
    if (release) owner.exitPointerLock?.();
  }
  function releaseMovement() {
    for (const [token, command] of consumed)
      if (!isTrickContact(command) || !params.holdingTechnique?.()) extraUp(token);
    touch = undefined;
    contacts.clear();
    keysDown.clear();
    pending.clear();
    releaseLook();
  }
  function syncLocomotion() {
    const current = params.getLocomotion?.();
    if (mode !== current) {
      const crossing = mode && current;
      mode = current;
      if (crossing) {
        for (const token of consumed.keys()) extraUp(token);
        const walk: readonly string[] = [keys.left[0], keys.right[0], keys.up[0], keys.down[0]];
        for (const set of [keysDown, pending])
          for (const key of set) if (!walk.includes(key)) set.delete(key);
      } else {
        releaseMovement();
        pointer.endDrag();
      }
    } else if (mode && !canMove()) releaseMovement();
  }
  const acceptsInput = () => {
    if (isDisposed() || !(params.isControlled?.() ?? true)) {
      clear();
      return false;
    }
    syncLocomotion();
    return true;
  };
  const aircraftAction = () => {
    params.onAircraftAction?.();
    syncLocomotion();
  };

  const sampleKeys = (dt: number): ReadonlySet<string> => {
    if (!acceptsInput()) return keysDown;
    if (isPaused()) releaseMovement();
    if (touch && active()) touch = undefined;
    const down = contacts.merge(keysDown, mode);
    if (!pending.size || dt <= 0) return down;
    const sampled = new Set([...down, ...pending]);
    pending.clear();
    return sampled;
  };

  const gearOrFlaps = () => {
    if (params.onToggleGear && params.hasRetractableGear?.()) params.onToggleGear();
    else params.onCycleFlaps();
  };

  const tuner = () => (getCameraMode() === 'cockpit' ? params.getChannelSelector?.() : undefined);

  const sampleGamepad = (): GamepadState => {
    if (!acceptsInput()) return NO_GAMEPAD_STATE;
    const cycle = tuner();
    const state = pollGamepadState(!cycle);
    const last = state && sameGamepad(state, previous) ? previous : null;
    previous = state;
    if (!last || !state?.dpadYaw) dpadNavigating = false;
    if (!last || isPaused()) {
      for (const token of consumed.keys())
        if (token.startsWith('pad') && !state?.buttons?.includes(Number(token.slice(3))))
          extraUp(token);
    }
    if (!state) return NO_GAMEPAD_STATE;
    if (blocked()) {
      if (active()) resumePad = true;
      return NO_GAMEPAD_STATE;
    }
    if (
      last &&
      state.buttons?.includes(pad.menu.button) &&
      !last.buttons?.includes(pad.menu.button)
    ) {
      suspend();
      sendActivityInput('pause');
      return NO_GAMEPAD_STATE;
    }
    if (resumePad) {
      resumePad = active() && gamepadHeld(state);
      if (resumePad) return NO_GAMEPAD_STATE;
    }
    if (!last) return state;
    const activityPad = ({ button: id }: { button: number }, command: CharacterCommand) => {
      const name = 'pad' + id;
      if (!state.buttons?.includes(id)) {
        extraUp(name);
        return false;
      }
      return last.buttons?.includes(id) ? consumed.has(name) : extraDown(name, command);
    };
    if (state.flaps && !last.flaps && getCameraMode() === 'action') {
      const back = activityPad(pad.flaps, 'back');
      suspend();
      if (!back) params.onActivityBack?.();
      return NO_GAMEPAD_STATE;
    }
    const direction = dpadDirection(state, last);
    const menu = direction && params.onMenuDirection?.(direction);
    if (direction === 'left' || direction === 'right') {
      dpadNavigating = !!(menu || cycle);
      if (!menu) cycle?.(direction);
    }
    if (menu) return NO_GAMEPAD_STATE;
    if (direction === 'up') {
      params.onPhotograph?.();
      if (isPaused()) return NO_GAMEPAD_STATE;
    }
    const playing = active();
    const tricks = params.tricksEnabled?.();
    const left =
      (tricks || mode !== 'swim' || consumed.has('pad' + pad.yawLeft.button)) &&
      activityPad(pad[SPORT_PAD.left], tricks ? 'trickLeft' : 'absorb');
    if (!playing && state.gear) {
      if (!last.gear) gearOrFlaps();
    } else if (mode !== 'swim' || !state.gear) activityPad(pad[SPORT_PAD.light], 'light');
    activityPad(pad.perspective, 'perspective');
    const takeAction = state[SPORT_PAD.use] && !last[SPORT_PAD.use];
    if (!playing && takeAction) params.onToggleAutopilot();
    if (!activityPad(pad.flaps, 'back') && state.flaps && !last.flaps) params.onCycleFlaps();
    if ((playing && takeAction) || direction === 'down') aircraftAction();
    const shoulder = pad[SPORT_PAD.trick];
    const trick =
      (tricks || consumed.has('pad' + shoulder.button)) && activityPad(shoulder, 'technique');
    const settled = activityPad(pad[SPORT_PAD.settle], tricks ? 'absorb' : 'technique');
    if (!playing && !settled && state.views && !last.views) params.onCycleCameraMode?.();
    if (left || trick) return { ...state, rudderAxis: 0 };
    if (dpadNavigating && !cycle && state.buttons) {
      const yawRight = state.buttons.includes(pad.yawRight.button);
      const yawLeft = state.buttons.includes(pad.yawLeft.button);
      return { ...state, rudderAxis: Number(yawRight) - Number(yawLeft) };
    }
    return state;
  };
  function usesShift(code: string) {
    return (
      code === keys.up[0] ||
      code === keys.down[0] ||
      (!!mode &&
        (code === keys.left[0] || code === keys.right[0] || code === diveKey || code === riseKey))
    );
  }
  function press(event: KeyboardEvent) {
    const code = event.code;
    pending.add(code);
    keysDown.add(code);
    if (!usesShift(code)) return;
    if (event.shiftKey && !held(keysDown, keys.shift)) keysDown.add(keys.shift[0]);
    for (const shift of keys.shift) if (keysDown.has(shift)) pending.add(shift);
  }

  const onCharacterKey = (event: KeyboardEvent) => {
    const escape = event.code === 'Escape' || event.key === 'Escape';
    const command =
      (params.tricksEnabled?.() ? trickCommand(event.code) : undefined) ?? extra[event.code];
    if (
      command &&
      params.characterButton &&
      acceptsInput() &&
      !(mode === 'swim' && (command === 'absorb' || command === 'light')) &&
      acceptsShortcut(event) &&
      !blocked() &&
      (event.repeat ? consumed.has(event.code) : extraDown(event.code, command))
    ) {
      event.preventDefault();
      return;
    }
    if (!escape && event.code !== diveKey && event.code !== riseKey) return;
    if (!acceptsInput() || !canMove() || !acceptsShortcut(event)) return;
    if (escape) {
      if (requestedLock) releaseMovement();
      return;
    }
    if (
      mode !== 'swim' ||
      (event.target instanceof HTMLElement && event.target.closest('button, a, [role="button"]'))
    )
      return;
    event.preventDefault();
    if (!event.repeat) press(event);
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!acceptsInput() || !acceptsShortcut(event) || blurred || (active() && blocked())) return;
    const code = event.code;

    if (continuous.has(code) && code.startsWith('Arrow')) event.preventDefault();
    if (event.repeat) return;
    if (code.startsWith('Digit')) {
      const id = Number(code.slice(5));
      if (id > 0 && id <= 9 && params.onExperienceView?.(id)) return;
      if (mode) return;
      const shot = CAMERA_MODE_BY_SHOT[id];
      if (shot) params.onSelectCameraMode(shot);
      return;
    }
    if (isPaused() || (mode && !canMove())) return;
    if (modifiers.has(code)) {
      keysDown.add(code);
      for (const key of keysDown) if (usesShift(key)) pending.add(code);
    } else if (continuous.has(code)) {
      press(event);
    } else if (code === keys.aircraftAction) {
      if (actionDown) return;
      actionDown = true;
      aircraftAction();
    } else if (active()) return;
    else if (code === keys.previousFeed || code === keys.nextFeed) {
      if (!blocked()) tuner()?.(code === keys.previousFeed ? 'left' : 'right');
    } else if (code === keys.autopilot) params.onToggleAutopilot();
    else if (code === keys.wave) params.onWave?.();
    else if (code === keys.gear) gearOrFlaps();
    else if (code === keys.flaps) params.onCycleFlaps();
  };

  const onKeyUp = (event: KeyboardEvent): void => {
    if (event.code === keys.aircraftAction) actionDown = false;
    extraUp(event.code);
    keysDown.delete(event.code);
    if (event.shiftKey === false) for (const shift of keys.shift) keysDown.delete(shift);
  };

  const pointer = bindCameraPointer(params, acceptsInput, active, blocked, locked);

  const clear = (): void => {
    releaseMovement();
    previous = null;
    pointer.endDrag();
  };
  function suspend() {
    resumePad = active();
    clear();
  }

  const onClick = (event: MouseEvent) => {
    if (
      !acceptsInput() ||
      !canMove() ||
      !owner ||
      requestedLock ||
      owner.pointerLockElement ||
      pointer.dragged ||
      event.button !== 0 ||
      event.defaultPrevented ||
      !domElement.requestPointerLock ||
      ('pointerType' in event && event.pointerType && event.pointerType !== 'mouse')
    )
      return;
    requestedLock = true;
    try {
      const request = domElement.requestPointerLock();
      void request?.then(
        () => {
          if (!requestedLock && owner.pointerLockElement === domElement) owner.exitPointerLock?.();
        },
        () => {
          requestedLock = false;
        },
      );
    } catch {
      requestedLock = false;
    }
  };
  const onLockChange = (event: Event) => {
    if (!requestedLock) return;
    if (event.type === 'pointerlockerror') requestedLock = false;
    else if (!locked()) {
      const escape = acceptsInput() && canMove() && !owner?.hidden;
      suspend();
      if (escape) sendActivityInput('unlock');
    } else if (!acceptsInput() || !canMove()) releaseLook();
  };
  const onMouseMove = (event: MouseEvent) => {
    if (requestedLock && acceptsInput() && locked() && (event.movementX || event.movementY))
      onPointerDrag(event.movementX, event.movementY);
  };

  const mouseDown = (event: MouseEvent) => {
    if (
      event.button === 2 &&
      acceptsInput() &&
      !blocked() &&
      params.tricksEnabled?.() &&
      extraDown('RMB', 'technique')
    )
      event.preventDefault();
  };
  const mouseUp = (event: MouseEvent) => {
    if (event.button === 2) extraUp('RMB');
  };
  const onMenu = (event: MouseEvent) => {
    if (
      acceptsInput() &&
      (pointer.canPan() || locked() || params.tricksEnabled?.() || consumed.has('RMB')) &&
      event.button === 2
    )
      event.preventDefault();
  };

  const onWheel = (event: WheelEvent): void => {
    if (!acceptsInput() || (active() && blocked()) || getCameraMode() === 'cockpit') return;
    event.preventDefault();
    params.onWheelZoom(event.deltaY);
  };

  const onWindowBlur = () => {
    blurred = true;
    actionDown = false;
    suspend();
  };
  const onWindowFocus = () => {
    blurred = false;
  };
  const onFocus = (event: FocusEvent) => {
    if (isEditingOrInDialog(event.target)) clear();
  };
  window.addEventListener('focus', onWindowFocus);
  window.addEventListener(activityInput.release, suspend);
  window.addEventListener('focusin', onFocus);
  window.addEventListener('keydown', onCharacterKey, { capture: true });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onWindowBlur);
  owner?.addEventListener?.('pointerlockchange', onLockChange);
  owner?.addEventListener?.('pointerlockerror', onLockChange);
  owner?.addEventListener?.('mousemove', onMouseMove);
  domElement.addEventListener('click', onClick);
  domElement.addEventListener('mousedown', mouseDown);
  window.addEventListener('mouseup', mouseUp);
  domElement.addEventListener('contextmenu', onMenu);
  domElement.addEventListener('wheel', onWheel, { passive: false });

  return {
    get touchAxes() {
      return touch;
    },
    setTouchAxes(axes) {
      touch = acceptsInput() && !blocked() && !active() ? { ...touch, ...axes } : undefined;
    },
    holdMovement: (key) =>
      acceptsInput() &&
      !blocked() &&
      (key.length === 1 ? active() : !!mode && (key === 'forward' || mode === 'swim'))
        ? contacts.hold(key)
        : undefined,
    sampleKeys,
    sampleGamepad,
    clear,
    dispose: () => {
      stopWatching();
      clear();
      window.removeEventListener('focus', onWindowFocus);
      window.removeEventListener(activityInput.release, suspend);
      window.removeEventListener('focusin', onFocus);
      window.removeEventListener('keydown', onCharacterKey, { capture: true });
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      owner?.removeEventListener?.('pointerlockchange', onLockChange);
      owner?.removeEventListener?.('pointerlockerror', onLockChange);
      owner?.removeEventListener?.('mousemove', onMouseMove);
      domElement.removeEventListener('click', onClick);
      domElement.removeEventListener('mousedown', mouseDown);
      window.removeEventListener('mouseup', mouseUp);
      domElement.removeEventListener('contextmenu', onMenu);
      pointer.dispose();
      domElement.removeEventListener('wheel', onWheel);
    },
  };
}
