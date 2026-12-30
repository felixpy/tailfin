import { useEffect, useState } from 'react';

type Edge = 'intro' | 'top' | 'bottom' | 'touch' | 'idle';

export function useEdgeTools(park: boolean, playing: boolean, hidden: boolean) {
  const mode = hidden || !park ? 'off' : playing ? 'playing' : 'overview';
  const initial: Edge = mode === 'overview' ? 'intro' : 'idle';
  const [state, setState] = useState({ mode, edge: initial as Edge });
  if (state.mode !== mode) setState({ mode, edge: initial });
  useEffect(() => {
    if (mode === 'off') return;
    let timer: number | undefined;
    const setEdge = (edge: Edge) =>
      setState((current) =>
        current.mode !== mode || current.edge === edge ? current : { mode, edge },
      );
    const touches = new Map<number, { x: number; y: number }>();
    const dismiss = () => {
      window.clearTimeout(timer);
      setEdge('idle');
    };
    const reveal = (side: Edge) => {
      window.clearTimeout(timer);
      setEdge(side);
      timer = window.setTimeout(dismiss, side === 'touch' ? 4200 : 2600);
    };
    const move = (e: PointerEvent) => {
      const touch = touches.get(e.pointerId);
      if (touch && Math.hypot(e.clientX - touch.x, e.clientY - touch.y) >= 10)
        touches.delete(e.pointerId);
      if (e.pointerType === 'touch' || e.buttons || document.pointerLockElement) return;
      if (e.clientY < 54) reveal('top');
      else if (e.clientY > window.innerHeight - 62) reveal('bottom');
    };
    const down = (e: PointerEvent) => {
      if (!(e.target instanceof HTMLCanvasElement)) return;
      if (e.pointerType === 'touch') touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      else dismiss();
    };
    const up = (e: PointerEvent) => {
      const touch = touches.get(e.pointerId);
      touches.delete(e.pointerId);
      if (e.type === 'pointercancel') return;
      if (touch && Math.hypot(e.clientX - touch.x, e.clientY - touch.y) < 10) reveal('touch');
      else if (
        e.target instanceof Element &&
        e.target.closest('.tf-pool-controls button, .tf-activity-tools button')
      )
        reveal(e.pointerType === 'touch' ? 'touch' : 'bottom');
    };
    if (mode === 'overview') timer = window.setTimeout(dismiss, 2600);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('keydown', dismiss);
    document.addEventListener('pointerlockchange', dismiss);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('keydown', dismiss);
      document.removeEventListener('pointerlockchange', dismiss);
    };
  }, [mode]);
  return park ? state.edge : undefined;
}
