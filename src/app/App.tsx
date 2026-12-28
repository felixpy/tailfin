import { Component, useMemo, useState, type ReactNode } from 'react';
import { FlightContext } from '@engine/core/FlightContext';
import { ViewportControlStore } from '@engine/core/viewport-controls';
import { TelemetryStore } from '@engine/core/telemetry';
import { WebGPUInitializationError } from '@engine/three/webgpu-error';
import { Button } from '@ui-sdk/react/button';
import { Input } from '@ui-sdk/react/input';
import { useUi } from '@/i18n/LanguageProvider';
import { isTouchDevice } from '@/platform/touch-input';
import { preferences } from '@/platform/storage/preferences';
import { useStageBridge } from './use-stage-bridge';

type Failure = 'unsupported' | 'gpuFailed' | 'interrupted';

function Recovery({ reason }: { reason: Failure }) {
  const { t } = useUi();
  const [copy, setCopy] = useState<'idle' | 'copied' | 'manual'>('idle');
  const canSwitch = reason !== 'interrupted' && Boolean(window.__TAILFIN_DESKTOP__);
  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopy('copied');
    } catch {
      setCopy('manual');
    }
  };
  return (
    <main className="recovery">
      <img src={import.meta.env.BASE_URL + 'tailfin.svg'} width={64} height={64} alt="Tailfin" />
      <h1>{t(`app.${reason}`)}</h1>
      <p>
        {canSwitch
          ? t('app.switchBrowser')
          : reason === 'interrupted'
            ? t('app.recover')
            : t('app.requirements')}
      </p>
      <div className="recovery-actions">
        <a href={location.href}>{t('app.reload')}</a>
        {canSwitch && (
          <Button
            onClick={copyAddress}
            aria-live="polite"
            data-agent-confirm={t('app.copyAddress')}
          >
            {copy === 'copied' ? t('flyby.copied') : t('app.copyAddress')}
          </Button>
        )}
      </div>
      {copy === 'manual' && (
        <Input
          aria-label={t('app.copyAddress')}
          readOnly
          value={location.href}
          ref={(input) => input?.focus()}
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
    </main>
  );
}

class FlightBoundary extends Component<{ children: ReactNode }, { reason: Failure | null }> {
  override state: { reason: Failure | null } = { reason: null };
  static getDerivedStateFromError(error: unknown) {
    return { reason: error instanceof WebGPUInitializationError ? 'gpuFailed' : 'interrupted' };
  }
  override render() {
    return this.state.reason ? <Recovery reason={this.state.reason} /> : this.props.children;
  }
}

const query = new URLSearchParams(location.search);
const cleanCaptureMode = query.get('clean') === '1' || query.get('hud') === '0';

export function App({ children }: { children: ReactNode }) {
  const [viewportControls] = useState(() => {
    const store = new ViewportControlStore();
    store.setDprMode(isTouchDevice() ? preferences.renderScale.read() : 'auto');
    return store;
  });
  const [telemetry] = useState(() => new TelemetryStore());
  const [hudVisible, setHudVisible] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const { isFullscreen, toggleFullscreen } = useStageBridge({
    viewportControls,
    telemetry,
    setControlsOpen,
    setHudVisible,
  });
  const runtime = useMemo(
    () => ({
      viewportControls,
      telemetry,
      chrome: {
        controlsOpen,
        hudVisible,
        cleanCaptureMode,
        isFullscreen,
        setControlsOpen,
        setHudVisible,
        toggleFullscreen,
      },
    }),
    [viewportControls, telemetry, controlsOpen, hudVisible, isFullscreen, toggleFullscreen],
  );

  if (!('gpu' in navigator) || !navigator.gpu) return <Recovery reason="unsupported" />;
  return (
    <FlightContext.Provider value={runtime}>
      <FlightBoundary>{children}</FlightBoundary>
    </FlightContext.Provider>
  );
}
