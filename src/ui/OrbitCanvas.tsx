import { useEffect, useRef, type RefObject } from 'react';
import { useUi } from '@/i18n/LanguageProvider';

interface Props {
  canvas: RefObject<HTMLCanvasElement | null>;
  label: string;
  gear?: string;
  ready: boolean;
  orbit(dx: number, dy: number): void;
  zoom(factor: number): void;
  reset(): void;
}

export function OrbitCanvas({ canvas, label, ready, gear, orbit, zoom, reset }: Props) {
  const { t } = useUi();
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  useEffect(() => {
    const node = canvas.current!;
    function wheel(e: WheelEvent) {
      if (e.ctrlKey || e.metaKey || !ready) return;
      e.preventDefault();
      zoom(Math.exp(Math.max(-0.28, Math.min(0.28, -e.deltaY * 0.002))));
    }
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  }, [canvas, ready, zoom]);
  return (
    <canvas
      ref={canvas}
      tabIndex={0}
      title={t('studio.orbit')}
      aria-label={label + ' · ' + t('studio.orbit')}
      data-gear={gear}
      data-ready={ready}
      onDoubleClick={reset}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      }}
      onPointerMove={(e) => {
        const start = drag.current;
        if (!start || e.pointerId !== start.id) return;
        orbit(e.clientX - start.x, e.clientY - start.y);
        start.x = e.clientX;
        start.y = e.clientY;
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onKeyDown={(e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        switch (e.key) {
          case 'ArrowLeft':
            orbit(-18, 0);
            break;
          case 'ArrowRight':
            orbit(18, 0);
            break;
          case 'ArrowUp':
            orbit(0, 18);
            break;
          case 'ArrowDown':
            orbit(0, -18);
            break;
          case '+':
          case '=':
            zoom(1.2);
            break;
          case '-':
            zoom(1 / 1.2);
            break;
          case 'Home':
            reset();
            break;
          default:
            return;
        }
        e.preventDefault();
        e.stopPropagation();
      }}
    />
  );
}
