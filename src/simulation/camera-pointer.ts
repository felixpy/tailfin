import type { CameraMode } from '@/contracts';

export interface PointerControls {
  domElement: HTMLElement;
  getCameraMode: () => CameraMode | 'action';
  tricksEnabled?: () => boolean;
  onPointerDrag: (dx: number, dy: number) => void;
  onPointerPan?: (dx: number, dy: number) => void;
  onInspect?: (x: number, y: number) => void;
}

export function bindCameraPointer(
  params: PointerControls,
  acceptsInput: () => boolean,
  active: () => boolean,
  blocked: () => boolean,
  locked: () => boolean,
) {
  const { domElement, getCameraMode, onPointerDrag } = params;
  let pointerTravel = 0;
  let activePointerId: number | null = null;
  let panning = false;
  const canPan = () => !!params.onPointerPan && getCameraMode() === 'chase';
  let lastPointerX = 0;
  let lastPointerY = 0;

  const endDrag = (): void => {
    const id = activePointerId;
    if (id === null) return;
    activePointerId = null;
    try {
      domElement.releasePointerCapture(id);
    } catch {}
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (!acceptsInput() || (active() && blocked())) return;
    if (activePointerId !== null || locked()) return;
    panning = event.button === 2 && !params.tricksEnabled?.() && canPan();
    if (event.button !== 0 && !panning) return;
    activePointerId = event.pointerId;
    pointerTravel = event.pointerType && event.pointerType !== 'mouse' ? Infinity : 0;
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    try {
      domElement.setPointerCapture(event.pointerId);
    } catch {}
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (!acceptsInput() || activePointerId !== event.pointerId || (active() && blocked())) return;
    const dx = event.clientX - lastPointerX;
    const dy = event.clientY - lastPointerY;
    pointerTravel += Math.abs(dx) + Math.abs(dy);
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    if (panning) {
      if (!canPan()) return endDrag();
      const height = Math.max(1, domElement.clientHeight);
      params.onPointerPan?.(dx / height, dy / height);
    } else onPointerDrag(dx, dy);
  };

  const onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId === activePointerId) endDrag();
  };

  const onInspect = (event: MouseEvent) => {
    if (
      !params.onInspect ||
      !acceptsInput() ||
      active() ||
      locked() ||
      blocked() ||
      getCameraMode() !== 'chase' ||
      event.defaultPrevented ||
      event.button !== 0 ||
      pointerTravel > 3 ||
      activePointerId !== null
    )
      return;
    const { left, top, width, height } = domElement.getBoundingClientRect();
    if (width > 0 && height > 0)
      params.onInspect(
        (2 * (event.clientX - left)) / width - 1,
        1 - (2 * (event.clientY - top)) / height,
      );
  };

  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('pointercancel', onPointerUp);
  domElement.addEventListener('lostpointercapture', onPointerUp);

  domElement.addEventListener('dblclick', onInspect);
  return {
    endDrag,
    canPan,
    get dragged() {
      return pointerTravel > 3;
    },
    dispose() {
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointermove', onPointerMove);
      domElement.removeEventListener('pointerup', onPointerUp);
      domElement.removeEventListener('pointercancel', onPointerUp);
      domElement.removeEventListener('lostpointercapture', onPointerUp);

      domElement.removeEventListener('dblclick', onInspect);
    },
  };
}
