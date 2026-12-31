import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@ui-sdk/react/button';

export function HoldKey({
  label,
  shortcut,
  children,
  hold,
  down = false,
  secondary = false,
  duration = 420,
}: {
  label: string;
  shortcut: string;
  children: ReactNode;
  hold: () => (() => void) | undefined;
  down?: boolean;
  secondary?: boolean;
  duration?: number;
}) {
  const [pressed, setPressed] = useState(false);
  const contacts = useRef(new Map<number | string, () => void>());
  const activation = useRef<number | undefined>(undefined);
  function begin(id: number | string) {
    if (contacts.current.has(id)) return;
    const release = hold();
    if (!release) return;
    contacts.current.set(id, release);
    setPressed(true);
  }
  const end = useCallback((id: number | string) => {
    const release = contacts.current.get(id);
    if (!release) return;
    contacts.current.delete(id);
    release();
    if (!contacts.current.size) setPressed(false);
  }, []);
  useEffect(() => {
    const reset = () => {
      window.clearTimeout(activation.current);
      for (const id of contacts.current.keys()) end(id);
    };
    const up = (event: PointerEvent) => end(event.pointerId);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('blur', reset);
    window.addEventListener('pagehide', reset);
    document.addEventListener('visibilitychange', reset);
    return () => {
      reset();
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('blur', reset);
      window.removeEventListener('pagehide', reset);
      document.removeEventListener('visibilitychange', reset);
    };
  }, [end]);
  return (
    <Button
      type="button"
      aria-label={label}
      aria-keyshortcuts={shortcut}
      aria-pressed={pressed || down}
      data-contact={pressed || undefined}
      onPointerDown={(event) => {
        if (event.button !== 0 && (!secondary || event.button !== 2)) return;
        event.preventDefault();
        begin(event.pointerId);
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {}
      }}
      onLostPointerCapture={(event) => end(event.pointerId)}
      onClick={(event) => {
        if (
          event.detail ||
          contacts.current.size ||
          ('pointerType' in event.nativeEvent && event.nativeEvent.pointerType)
        )
          return;
        begin('activate');
        activation.current = window.setTimeout(() => end('activate'), duration);
      }}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (!['Enter', 'Space'].includes(event.code)) return;
        event.preventDefault();
        if (!event.repeat) begin(event.code);
      }}
      onKeyUp={(event) => end(event.code)}
      onBlur={() => {
        end('Enter');
        end('Space');
      }}
    >
      {children}
    </Button>
  );
}
