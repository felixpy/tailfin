import { CAMERA_MODE_BY_SHOT } from '@/config/constants';
import type { CameraMode } from '@/contracts';
import type { MotionControls } from './flight-model';

export function readManualFlightAxes(keysDown: ReadonlySet<string>): MotionControls {
  const bankLeft = keysDown.has('KeyA') || keysDown.has('ArrowLeft');
  const bankRight = keysDown.has('KeyD') || keysDown.has('ArrowRight');
  const pitchUp = keysDown.has('KeyS') || keysDown.has('ArrowDown');
  const pitchDown = keysDown.has('KeyW') || keysDown.has('ArrowUp');
  const speedUp = keysDown.has('ShiftLeft') || keysDown.has('ShiftRight');
  const speedDown = keysDown.has('ControlLeft') || keysDown.has('ControlRight');
  return {
    level: keysDown.has('KeyL'),
    rollAxis: (bankRight ? 1 : 0) - (bankLeft ? 1 : 0),
    pitchAxis: (pitchUp ? 1 : 0) - (pitchDown ? 1 : 0),
    throttleAxis: (speedUp ? 1 : 0) - (speedDown ? 1 : 0),
    rudderAxis: (keysDown.has('KeyE') ? 1 : 0) - (keysDown.has('KeyQ') ? 1 : 0),
  };
}

export interface FlightInputBindings {
  sampleKeys(dt: number): ReadonlySet<string>;
  clear(): void;
  dispose(): void;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable ||
    target.closest('dialog[open], [contenteditable=""], [contenteditable="true"]') !== null
  );
}

export function bindFlightInputListeners(params: {
  domElement: HTMLElement;
  isPaused: () => boolean;
  isDisposed: () => boolean;
  isControlled?: () => boolean;
  getCameraMode: () => CameraMode;
  onSelectCameraMode: (mode: CameraMode) => void;
  onToggleAutopilot: () => void;
  onCycleFlaps: () => void;
  onPointerDrag: (dx: number, dy: number) => void;
  onWheelZoom: (deltaY: number) => void;
}): FlightInputBindings {
  const {
    domElement,
    isPaused,
    isDisposed,
    getCameraMode,
    onSelectCameraMode,
    onToggleAutopilot,
    onCycleFlaps,
    onPointerDrag,
    onWheelZoom,
  } = params;

  const acceptsInput = () => {
    if (!isDisposed() && (params.isControlled?.() ?? true)) return true;
    onWindowBlur();
    return false;
  };
  const keysDown = new Set<string>();
  const pending = new Set<string>();

  // A press and release can both arrive between two rendered frames.
  const sampleKeys = (dt: number): ReadonlySet<string> => {
    if (!acceptsInput()) return keysDown;
    if (dt <= 0 && isPaused()) {
      keysDown.clear();
      pending.clear();
    }
    if (!pending.size || dt <= 0) return keysDown;
    const sampled = new Set([...keysDown, ...pending]);
    pending.clear();
    return sampled;
  };
  let activePointerId: number | null = null;
  let lastPointerX = 0;
  let lastPointerY = 0;

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!acceptsInput() || isTypingTarget(event.target)) return;
    const code = event.code;
    const isControlKey = code === 'ControlLeft' || code === 'ControlRight';
    if (
      event.isComposing ||
      event.defaultPrevented ||
      event.metaKey ||
      (event.ctrlKey && !isControlKey) ||
      event.altKey
    )
      return;

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      event.preventDefault();
    }

    if (event.repeat) return;
    if (
      code === 'KeyA' ||
      code === 'KeyD' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'KeyW' ||
      code === 'KeyS' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'KeyQ' ||
      code === 'KeyE' ||
      code === 'KeyL'
    ) {
      if (isPaused()) return;
      pending.add(code);
    }
    keysDown.add(code);

    if (code.startsWith('Digit')) {
      const digit = Number(code.slice(5));
      const mode = CAMERA_MODE_BY_SHOT[digit];
      if (mode) onSelectCameraMode(mode);
      return;
    }

    if (code === 'KeyP') {
      onToggleAutopilot();
      return;
    }

    if (code === 'KeyG') {
      onCycleFlaps();
    }
  };

  const onKeyUp = (event: KeyboardEvent): void => {
    keysDown.delete(event.code);
  };

  const endDrag = (): void => {
    const id = activePointerId;
    if (id === null) return;
    activePointerId = null;
    try {
      domElement.releasePointerCapture(id);
    } catch {
      // Focus loss and synthetic input can end capture ahead of the browser event.
    }
  };

  const onWindowBlur = (): void => {
    keysDown.clear();
    pending.clear();
    endDrag();
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (!acceptsInput() || event.button !== 0 || activePointerId !== null) return;
    activePointerId = event.pointerId;
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    try {
      domElement.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic events without pointer capture
    }
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (!acceptsInput() || activePointerId !== event.pointerId) return;
    const dx = event.clientX - lastPointerX;
    const dy = event.clientY - lastPointerY;
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    onPointerDrag(dx, dy);
  };

  const onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId === activePointerId) endDrag();
  };

  const onWheel = (event: WheelEvent): void => {
    if (!acceptsInput() || getCameraMode() === 'cockpit') return;
    event.preventDefault();
    onWheelZoom(event.deltaY);
  };

  const onFocus = (event: FocusEvent) => {
    if (isTypingTarget(event.target)) onWindowBlur();
  };
  window.addEventListener('focusin', onFocus);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onWindowBlur);
  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('pointercancel', onPointerUp);
  domElement.addEventListener('lostpointercapture', onPointerUp);
  domElement.addEventListener('wheel', onWheel, { passive: false });

  return {
    sampleKeys,
    clear: onWindowBlur,
    dispose: () => {
      onWindowBlur();
      window.removeEventListener('focusin', onFocus);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointermove', onPointerMove);
      domElement.removeEventListener('pointerup', onPointerUp);
      domElement.removeEventListener('pointercancel', onPointerUp);
      domElement.removeEventListener('lostpointercapture', onPointerUp);
      domElement.removeEventListener('wheel', onWheel);
    },
  };
}
