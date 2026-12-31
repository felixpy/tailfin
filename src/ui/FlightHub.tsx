import { photoAction } from '@/gameplay/aircraft-action';
import { challengeCopy } from '@/i18n/challenges';
import { Keycap } from './Keycap';
import { useCoarsePointer, useInputHints } from '@/ui/use-input-source';
import { APP_KEYS, FLIGHT_KEYS, keycap } from '@/config/flight-controls';
import { Instruments } from './Instruments';
import { MobileControls } from './MobileControls';
import { aircraftDefinition, aircraftModel } from '@/config/fleet.catalog';
import { useUi } from '@/i18n/LanguageProvider';
import { FlightToast, type FlightNotice } from './FlightToast';
import { useFlightContext } from '@engine/core/FlightContext';
import { useViewportControls } from '@engine/core/viewport-controls';
import { Button } from '@ui-sdk/react/button';
import {
  Gauge,
  Gamepad2,
  Eye,
  EyeOff,
  Images,
  Maximize,
  Minimize,
  Pause,
  Play,
  Settings2,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { ActivityHud, QuickAction } from './ActivityHud';
import { useEdgeTools } from './use-edge-tools';
import { useFlightLog, type RunSummary } from './records/use-flight-log';
import { RunNotice, RunReport } from './records/RunReport';
import { JumpReport } from './records/JumpReport';

import type { QualityStatus } from '@engine/core/flight-quality';
import type { NavigationStatusEvent, RadioStatus } from '@/contracts';
import { artwork, Brand } from './Controls';
import { photograph } from '@/capture/flight-album';
import { useActivityPhoto } from './album/use-activity-photo';
import { PhotoMode, PhotoButton } from './album/PhotoMode';
import { acceptsShortcut } from '@/platform/keyboard';
import { PausedSession } from './use-paused-dialog';
import { ActivityPause } from './park/ActivityPause';
import { ActivityPicker } from './park/ActivityPicker';
import { bridgeControls } from './park/bridge-controls';
import { useActivityBack } from './park/use-activity-back';
import { FlightMenu, type Page } from './menu/FlightMenu';
import type { OptionProps } from './menu/FlightOptions';
import './hub.css';
import './menu/menu.css';
import './atlas/atlas.css';
import './menu/panels.css';
import './hangar/hangar.css';

export function LoadingFlight() {
  const { t, format } = useUi();
  const { viewportControls, chrome } = useFlightContext();
  const progress = useViewportControls(viewportControls).loadingProgress ?? 0;
  if (chrome?.cleanCaptureMode) return null;
  return (
    <div className="tf-ui tf-loading">
      <Brand />
      <progress aria-label={t('app.prepare')} value={progress} max={1} />
      <span className="tf-loading-status">
        {t('app.prepare')}　{format.percent(progress)}
      </span>
    </div>
  );
}

interface HubProps extends OptionProps {
  nav: NavigationStatusEvent;
  quality: QualityStatus;
  radio: RadioStatus;
  toast: FlightNotice | null;
  notify: (toast: FlightNotice) => void;
  photographRef?: { current: (() => void) | null };
}
export function FlightHub(props: HubProps) {
  const { t, format, locale } = useUi();
  const { handle, params, quality, radio, nav, toast, notify } = props;
  const { chrome, viewportControls } = useFlightContext();
  const vp = useViewportControls(viewportControls);
  const status = nav.isNavigating ? null : handle.getAircraftAction?.();
  const { report, finish, photo, bank, notice } = useFlightLog(
    params,
    status,
    handle,
    chrome.cleanCaptureMode,
  );
  const [receipt, setReceipt] = useState<RunSummary | null>(null);
  const [page, setPage] = useState<Page>('atlas');
  const [version, setVersion] = useState(0);
  const [, refreshAction] = useReducer((revision: number) => revision + 1, 0);
  const photographing = useRef(false);
  const [armed, setArmed] = useState(false);
  const storm = params.weather === 'imc-storm' || params.weather === 'thunderstorm';
  const flashEnabled =
    storm &&
    !params.reduceFlashes &&
    vp.layerToggles.every(
      (layer) =>
        layer.visible ||
        (layer.id !== 'weatherFx' && (layer.id !== 'clouds' || params.weather !== 'imc-storm')),
    );
  const snap = useCallback(async () => {
    if (photographing.current) return;
    photographing.current = true;
    const cabin = handle.getAircraftAction?.()?.phase === 'quarters';
    try {
      const shot = await photograph(handle, params);
      if (shot) setVersion((v) => v + 1);
      notify({
        type: 'photo',
        size: shot ? shot.width + ' × ' + shot.height : null,
      });
      if (shot && cabin) photo();
    } catch {
      notify({
        type: 'camera',
        action: 'photoError',
      });
    } finally {
      photographing.current = false;
    }
  }, [handle, notify, params, photo]);
  const open = chrome?.controlsOpen ?? false;
  const toggleFlash = useCallback(() => {
    if (!flashEnabled) {
      notify({
        type: 'camera',
        action: storm ? 'flashSettings' : 'flashWeather',
      });
      return;
    }
    setArmed(!armed);
    notify({
      type: 'camera',
      action: armed ? 'flashOff' : 'waiting',
    });
  }, [armed, flashEnabled, notify, storm]);
  if (armed && (!flashEnabled || chrome?.cleanCaptureMode)) setArmed(false);
  useEffect(() => {
    if (!armed || open || vp.paused) return;
    return handle.onLightningFrame(() => {
      setArmed(false);
      void snap();
    });
  }, [armed, snap, handle, open, vp.paused]);
  const takePhoto = useCallback(() => {
    void snap();
  }, [snap]);
  const framing = useActivityPhoto(
    handle,
    !!(open || chrome?.cleanCaptureMode || report || nav.isNavigating || status?.transitioning),
    takePhoto,
    toggleFlash,
    props.photographRef,
  );
  const [returnTo, setReturnTo] = useState<'resume' | 'activities' | 'settings'>('resume');
  const [overlay, setOverlay] = useState<'root' | 'picker' | 'activities' | 'settings' | 'direct'>(
    'root',
  );
  const [hidden, setHidden] = useState(false);
  const toggleInterface = useCallback(() => setHidden((v) => !v), []);
  useEffect(() => {
    if (open || report || chrome.cleanCaptureMode) return;
    function key(e: KeyboardEvent) {
      if (e.code !== APP_KEYS.interface || e.repeat || e.shiftKey || !acceptsShortcut(e)) return;
      e.preventDefault();
      toggleInterface();
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, report, chrome.cleanCaptureMode, toggleInterface]);
  if (!open && returnTo !== 'resume') setReturnTo('resume');
  if (!open && overlay !== 'root') setOverlay('root');
  if (!open && receipt) setReceipt(null);
  const { setControlsOpen } = chrome;
  const showPark = useCallback(() => {
    setOverlay('picker');
    setControlsOpen(true);
  }, [setControlsOpen]);
  const available = !!status?.experiences?.length;
  const canChoose = available && status.following;
  const bridge = bridgeControls(status);
  const monitor = !!bridge?.monitor;
  const destination = status?.returnExperience;
  const backToActivity = useCallback(() => {
    if (destination && handle.startExperience?.(destination)) return;
    showPark();
  }, [destination, handle, showPark]);
  const returnLabel = destination && challengeCopy(locale).label('backToSwing');
  const edge = useEdgeTools(
    available,
    canChoose,
    open || hidden || !!report || chrome.cleanCaptureMode,
  );
  const { cap } = useInputHints();
  const touch = useCoarsePointer();
  const entryKey = keycap(canChoose ? APP_KEYS.back : FLIGHT_KEYS.aircraftAction);
  const entryHint = cap(entryKey, canChoose ? 'flaps' : 'aircraftAction');
  const pauseHint = cap(monitor ? APP_KEYS.pause : 'Esc', 'menu');
  useEffect(() => {
    if (!chrome || chrome.cleanCaptureMode || report) return;
    return handle.onExperienceMenu?.(showPark);
  }, [chrome, handle, report, showPark]);
  useActivityBack(
    canChoose && !open && !chrome?.cleanCaptureMode && !report && !framing.session,
    monitor,
    handle,
    backToActivity,
  );
  if (!chrome || chrome.cleanCaptureMode) return null;
  if (framing.session)
    return (
      <PhotoMode session={framing.session} take={takePhoto} close={framing.close} notice={toast} />
    );
  if (report) return <JumpReport report={report} close={finish} />;
  const close = () => chrome.setControlsOpen(false);
  if (!open && status?.transitioning) return null;
  const active =
    canChoose && status.experiences?.find((item) => item.id === status.activeExperience);
  const photography = photoAction(status);
  const pinCamera = photography === 'frame' && !status?.habitat?.scope;
  const camera = photography && (
    <PhotoButton active={photography === 'frame'} take={framing.shutter} />
  );
  const jumpSetup =
    active &&
    (active.id === 'wingsuit' || active.id === 'skydive') &&
    status.phase === 'deck' &&
    !status.busy
      ? status.prompt?.choices
      : undefined;
  const root = () => {
    if (overlay === 'activities' || overlay === 'settings') setReturnTo(overlay);
    setOverlay('root');
  };
  const aircraft = aircraftModel(params.aircraft, locale);
  const shortcut = status?.prompt &&
    !status.habitat &&
    !bridge &&
    (!available || status.following) && (
      <QuickAction handle={handle} status={status} paused={vp.paused} />
    );
  const directAction = !available && aircraftDefinition(params.aircraft).action === 'primary';
  function menu(next?: Page) {
    if (next) {
      setPage(next);
      setOverlay('direct');
    }
    chrome?.setControlsOpen(true);
  }
  const note = toast &&
    (open || toast.type !== 'navigation' || (!nav.isNavigating && !status?.activeExperience)) && (
      <FlightToast event={toast} aircraft={params.aircraft} />
    );
  return (
    <div className="tf-ui" data-edge={edge}>
      {!open && hidden && (
        <Button
          className="tf-restore"
          aria-label={t('hud.interface')}
          aria-keyshortcuts={keycap(APP_KEYS.interface)}
          onClick={toggleInterface}
        >
          <Eye size={18} />
          <Keycap keys="U">{keycap(APP_KEYS.interface)}</Keycap>
        </Button>
      )}
      {!open && !hidden && (
        <>
          {available && !monitor && (
            <Button
              className="tf-play-activities"
              data-playing={canChoose || undefined}
              title={(returnLabel ?? t('park.title')) + ' (' + entryHint + ')'}
              aria-label={returnLabel ?? t(canChoose ? 'park.back' : 'tabs.park')}
              aria-haspopup={destination ? undefined : 'dialog'}
              aria-keyshortcuts={entryKey}
              onClick={backToActivity}
            >
              <Gamepad2 size={20} aria-hidden="true" />
              <span>{returnLabel ?? t('tabs.park')}</span>
              <Keycap keys={entryKey} pad={canChoose ? 'flaps' : 'aircraftAction'} hidden>
                {entryHint}
              </Keycap>
            </Button>
          )}
          <nav className="tf-hotspot" aria-label={t('hud.shortcuts')}>
            <div className="tf-quick">
              <div className="tf-extra-tools">
                {!directAction && shortcut}
                {flashEnabled && photography === 'capture' && (
                  <Button
                    title={
                      t(armed ? 'hud.cancelFlash' : 'hud.nextFlash') +
                      ' (⇧ ' +
                      keycap(APP_KEYS.photograph) +
                      ')'
                    }
                    aria-label={t('hud.shutter')}
                    aria-pressed={armed}
                    onClick={toggleFlash}
                  >
                    <Zap size={17} />
                  </Button>
                )}
                <Button
                  title={t('hud.album')}
                  aria-label={t('hud.album')}
                  onClick={() => menu('album')}
                >
                  <Images size={18} />
                </Button>
                <Button
                  title={t('flight.hud') + ' (' + keycap(APP_KEYS.hud) + ')'}
                  aria-label={t('hud.toggle')}
                  aria-pressed={chrome.hudVisible}
                  onClick={() => chrome.setHudVisible((v) => !v)}
                >
                  <Gauge size={18} />
                </Button>
                <Button
                  title={t('keys.fullscreen') + ' (' + keycap(APP_KEYS.fullscreen) + ')'}
                  aria-label={t('hud.fullscreen')}
                  onClick={chrome.toggleFullscreen}
                >
                  {chrome.isFullscreen ? <Minimize size={17} /> : <Maximize size={17} />}
                </Button>
              </div>
              {directAction && shortcut}
              {!pinCamera && camera}
              <Button
                title={t('hud.interface') + ' (' + keycap(APP_KEYS.interface) + ')'}
                aria-label={t('hud.interface')}
                aria-keyshortcuts={keycap(APP_KEYS.interface)}
                onClick={toggleInterface}
              >
                <EyeOff size={17} />
              </Button>
              <Button
                className="tf-menu-button"
                title={t(active ? 'park.paused' : 'menu.title') + ' (' + pauseHint + ')'}
                aria-label={t(active ? 'park.paused' : 'hud.open')}
                onClick={() => menu()}
              >
                {active ? <Pause size={18} fill="currentColor" /> : <Settings2 size={19} />}
                <Keycap
                  keys={monitor ? APP_KEYS.pause : active ? 'Escape Space' : 'Escape U'}
                  pad="menu"
                >
                  {pauseHint}
                </Keycap>
              </Button>
            </div>
            {pinCamera && camera}
          </nav>
          {status?.prompt && (status.following || status.prompt.altitudeM !== undefined) && (
            <ActivityHud
              handle={handle}
              status={status}
              prompt={status.prompt}
              visible={chrome.hudVisible}
              openSetup={jumpSetup?.length ? () => menu() : undefined}
              muted={vp.paused || (!!note && !status.following && !status.habitat)}
            />
          )}
          {chrome.hudVisible &&
            !status?.following &&
            !(
              status?.prompt &&
              (params.cameraMode === 'cockpit' || status.prompt.altitudeM !== undefined)
            ) && <Instruments {...props} />}
          {touch && !vp.paused && !nav.isNavigating && !status?.following && (
            <MobileControls key={params.aircraft} setAxes={handle.setTouchAxes} />
          )}
          {note}
          {notice && !note && <RunNotice summary={notice} />}
          {vp.paused && (
            <Button className="tf-paused" onClick={() => viewportControls.setPaused(false)}>
              <Pause size={13} />
              {t('hud.paused')} <Play size={13} />
            </Button>
          )}
          {nav.isNavigating && (
            <output className="tf-navigating">
              <span />
              {t('hud.loading', { place: format.place(nav.activeLocationId, nav.locationLabel) })}
            </output>
          )}
        </>
      )}
      {open && (
        <PausedSession>
          {receipt ? (
            <RunReport
              summary={receipt}
              close={() => {
                if (receipt.returnExperience) handle.startExperience?.(receipt.returnExperience);
                close();
              }}
              replay={
                handle.startExperience && !receipt.returnExperience
                  ? () => {
                      if (handle.startExperience?.(receipt.run.activity)) close();
                    }
                  : undefined
              }
            />
          ) : (overlay === 'picker' || overlay === 'activities') && available ? (
            <ActivityPicker
              key={params.aircraft}
              handle={handle}
              aircraft={aircraft}
              status={status}
              close={close}
              back={overlay === 'activities' && active ? root : undefined}
            />
          ) : active && overlay === 'root' ? (
            <ActivityPause
              activity={active}
              returnExperience={destination}
              cover={artwork(aircraftDefinition(params.aircraft).art + '/hangar')}
              returnTo={returnTo}
              aircraft={aircraft}
              handle={handle}
              phase={status.phase}
              bridge={bridge}
              scope={!!status.habitat?.scope}
              run={status.challenge}
              rhythm={status.rhythm}
              finish={() => {
                const summary = bank();
                if (summary) setReceipt(summary);
                else close();
              }}
              jumpSetup={jumpSetup}
              onSelect={(axis, index) => {
                if (handle.selectActionOption(axis, index)) refreshAction();
              }}
              close={close}
              choose={() => setOverlay('activities')}
              settings={() => {
                setPage('flight');
                setOverlay('settings');
              }}
            />
          ) : (
            <FlightMenu
              back={overlay === 'settings' && active ? root : undefined}
              note={note}
              {...props}
              page={page}
              setPage={setPage}
              close={close}
              snap={snap}
              activeId={nav.activeLocationId}
              version={version}
              quality={quality}
              radio={radio}
            />
          )}
        </PausedSession>
      )}
    </div>
  );
}
