import { acceptsShortcut } from '@/platform/keyboard';
import { activityInput, sendActivityInput } from '@/platform/activity-input';
import type { AircraftActionControls } from '@/gameplay/aircraft-action';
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
    const dialogOpen = () => !!document.querySelector('dialog[open], [role="dialog"][data-open]');
    const controls = () => viewportControls.getDirectorActions() as Partial<AircraftActionControls>;
    const playing = () => {
      const state = controls().getAircraftAction?.();
      return (
        state?.following &&
        !!(state.activeExperience || state.habitat || state.destinations?.length)
      );
    };
    const interrupt = (back: boolean) => {
      if (dialogOpen()) return;
      const actions = controls();
      const status = actions.getAircraftAction?.();
      if (status?.result) return;
      sendActivityInput('release');
      if (back && status?.following && !viewportControls.state.paused) {
        const { habitat } = status;
        const nested =
          status.phase === 'monitor' || habitat?.scope || (habitat?.floor && !habitat.closing);
        if (nested && actions.characterButton?.('back', true)) {
          actions.characterButton('back', false);
          return;
        }
        if (status.destinations?.length && actions.endExperience) {
          actions.endExperience();
          return;
        }
      }
      setControlsOpen(true);
    };
    const unlock = () => interrupt(true);
    const pause = () => interrupt(false);
    const blur = () => {
      if (!viewportControls.state.paused && playing()) pause();
    };
    const visibility = () => {
      if (document.hidden) blur();
    };
    let paused = viewportControls.state.paused;
    const unsubscribe = viewportControls.subscribe(() => {
      if (viewportControls.state.paused === paused) return;
      paused = viewportControls.state.paused;
      sendActivityInput('release');
    });
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || !acceptsShortcut(event) || dialogOpen()) return;
      if (event.key === 'Escape' || event.code === 'Escape') {
        event.preventDefault();
        interrupt(true);
        return;
      }
      const target = event.target;
      if (
        event.code === APP_KEYS.pause &&
        !(target instanceof Element && target.closest('button, a, [role="button"]'))
      ) {
        event.preventDefault();
        if (playing()) pause();
        else viewportControls.togglePaused();
        return;
      }

      const key = event.code;
      if (key === APP_KEYS.hud) {
        setHudVisible((prev) => !prev);
      } else if (key === APP_KEYS.menu) {
        setControlsOpen((prev) => !prev);
      } else if (key === APP_KEYS.reset) {
        if (playing()) event.preventDefault();
        else viewportControls.triggerSceneReset();
      } else if (key === APP_KEYS.fullscreen) {
        toggleFullscreen();
      }
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('blur', blur);
    window.addEventListener(activityInput.unlock, unlock);
    window.addEventListener(activityInput.pause, pause);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('blur', blur);
      window.removeEventListener(activityInput.unlock, unlock);
      window.removeEventListener(activityInput.pause, pause);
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
