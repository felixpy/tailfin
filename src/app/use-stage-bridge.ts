import { acceptsShortcut } from '@/platform/keyboard';
import { APP_KEYS } from '@/config/flight-controls';
import type { TelemetryStore, TelemetrySnapshot } from '@engine/core/telemetry';
import type { ViewportControlStore } from '@engine/core/viewport-controls';
import { type Dispatch, type SetStateAction, useCallback, useEffect, useState } from 'react';

declare global {
  interface Window {
    __STAGE__?: {
      sceneId: string;
      getStats: () => TelemetrySnapshot;
      getCanvas: () => HTMLCanvasElement | null;
      getRenderer: () => unknown;
      setHudVisible: (visible: boolean) => void;
      setControlsOpen: (open: boolean) => void;
      setPaused: (paused: boolean) => void;
      setTimeScale: (scale: number) => void;
      setManualLoop: (enabled: boolean) => void;
      stepFrame: (dtSeconds?: number) => Promise<void>;
      reset: () => void;
      call: (action: string, ...args: unknown[]) => unknown;
      actions: () => string[];
    };
  }
}

interface UseStageBridgeOptions {
  telemetry: TelemetryStore;
  viewportControls: ViewportControlStore;
  setHudVisible: Dispatch<SetStateAction<boolean>>;
  setControlsOpen: Dispatch<SetStateAction<boolean>>;
}

export function useStageBridge({
  telemetry,
  viewportControls,
  setHudVisible,
  setControlsOpen,
}: UseStageBridgeOptions) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || !acceptsShortcut(event)) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        setControlsOpen(true);
        return;
      }
      const target = event.target;
      if (
        event.code === APP_KEYS.pause &&
        !(target instanceof Element && target.closest('button, a'))
      ) {
        event.preventDefault();
        viewportControls.togglePaused();
        return;
      }

      const key = event.code;
      if (key === APP_KEYS.hud) {
        setHudVisible((prev) => !prev);
      } else if (key === APP_KEYS.menu) {
        setControlsOpen((prev) => !prev);
      } else if (key === APP_KEYS.reset) {
        viewportControls.triggerSceneReset();
      } else if (key === APP_KEYS.fullscreen) {
        toggleFullscreen();
      }
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [setControlsOpen, setHudVisible, toggleFullscreen, viewportControls]);

  useEffect(() => {
    const stage: NonNullable<Window['__STAGE__']> = {
      sceneId: 'tailfin',
      getStats: telemetry.getSnapshot,
      getCanvas: () => viewportControls.getCanvas(),
      getRenderer: () => viewportControls.getRenderer(),
      setHudVisible: (visible: boolean) => {
        setHudVisible(visible);
      },
      setControlsOpen: (open: boolean) => setControlsOpen(open),
      setPaused: (paused: boolean) => viewportControls.setPaused(paused),
      setTimeScale: (scale: number) => viewportControls.setTimeScale(scale),
      setManualLoop: (enabled: boolean) => viewportControls.setManualLoop(enabled),
      stepFrame: (dtSeconds = 1 / 60) => viewportControls.stepFrame(dtSeconds),
      reset: () => viewportControls.triggerSceneReset(),
      call: (action: string, ...args: unknown[]) => {
        const actions = viewportControls.getDirectorActions();
        if (!Object.hasOwn(actions, action)) return;
        const fn = actions[action] as ((...a: unknown[]) => unknown) | undefined;
        return fn ? fn(...args) : undefined;
      },
      actions: () => Object.keys(viewportControls.getDirectorActions()),
    };
    window.__STAGE__ = stage;
    return () => {
      if (window.__STAGE__ === stage) {
        delete window.__STAGE__;
      }
    };
  }, [telemetry, setControlsOpen, setHudVisible, viewportControls]);

  return { isFullscreen, toggleFullscreen };
}
