import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFlightContext } from '@engine/core/FlightContext';
import type { FlightRuntime } from '@/contracts';
import type { PhotoSession } from '@/capture/activity-camera';
import { photoAction } from '@/gameplay/aircraft-action';
import { APP_KEYS } from '@/config/flight-controls';
import { acceptsShortcut } from '@/platform/keyboard';

export function useActivityPhoto(
  handle: FlightRuntime,
  blocked: boolean,
  snap: () => void,
  flash: () => void,
  photographRef?: { current: (() => void) | null },
) {
  const { viewportControls } = useFlightContext();
  const [opened, setSession] = useState<{ source: FlightRuntime; session: PhotoSession }>();
  const session = opened?.session;
  if (opened && (blocked || opened.source !== handle)) setSession(undefined);
  const current = useRef<PhotoSession | undefined>(undefined);
  const dispatch = useCallback(
    (capture: () => void) => {
      if (blocked || current.current || viewportControls.state.paused) return;
      const action = photoAction(handle.getAircraftAction?.());
      if (!action) return;
      if (action === 'capture') {
        capture();
        return;
      }
      const active = handle.startPhotoMode?.();
      if (!active) return;
      current.current = active;
      viewportControls.setPaused(true);
      setSession({ source: handle, session: active });
    },
    [blocked, handle, viewportControls],
  );
  const shutter = useCallback(() => dispatch(snap), [dispatch, snap]);

  const leave = useCallback(() => {
    if (!current.current) return;
    current.current.close();
    current.current = undefined;
    viewportControls.setPaused(false);
  }, [viewportControls]);
  const close = useCallback(() => {
    leave();
    setSession(undefined);
  }, [leave]);
  useLayoutEffect(() => session && leave, [session, leave]);

  useLayoutEffect(() => {
    if (!photographRef || blocked || session) return;
    photographRef.current = shutter;
    return () => {
      photographRef.current = null;
    };
  }, [blocked, photographRef, session, shutter]);

  useEffect(() => {
    if (blocked || session) return;
    function key(event: KeyboardEvent) {
      if (event.repeat || event.code !== APP_KEYS.photograph || !acceptsShortcut(event)) return;
      event.preventDefault();
      dispatch(event.shiftKey ? flash : snap);
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [blocked, dispatch, session, snap, flash]);
  return { session, shutter, close };
}
