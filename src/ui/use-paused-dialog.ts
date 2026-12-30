import {
  createContext,
  createElement,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useFlightContext } from '@engine/core/FlightContext';

const PriorPause = createContext(false);

export function PausedSession({ children }: { children: ReactNode }) {
  const { viewportControls } = useFlightContext();
  const [wasPaused] = useState(() => viewportControls.state.paused);
  useLayoutEffect(() => {
    viewportControls.setPaused(true);
    return () => viewportControls.setPaused(wasPaused);
  }, [viewportControls, wasPaused]);
  return createElement(PriorPause.Provider, { value: wasPaused }, children);
}

export function usePausedDialog() {
  const modal = useRef<HTMLDialogElement>(null);
  const wasPaused = useContext(PriorPause);
  useLayoutEffect(() => {
    const el = modal.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return { modal, wasPaused };
}
