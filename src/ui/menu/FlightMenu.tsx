import { APP_KEYS, keycap } from '@/config/flight-controls';
import { FLEET, motionFor } from '@/config/fleet.catalog';
import { flightInstruments } from '../flight-instruments';
import { useUi } from '@/i18n/LanguageProvider';
import { FlybyDialog } from '../atlas/FlybyDialog';
import { describeFrame, type FlightFrame } from '@/navigation/flight-frame';
import { DeviceStorage } from './DeviceStorage';
import { ReleaseMenu } from './ReleaseMenu';
import { LanguagePicker } from '../LanguagePicker';
import { useFlightContext } from '@engine/core/FlightContext';
import { Button } from '@ui-sdk/react/button';
import { Tabs, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs';
import {
  ArrowUpRight,
  Camera,
  CloudSun,
  Compass,
  Database,
  Headphones,
  Images,
  Monitor,
  Plane,
  Play,
  SlidersHorizontal,
  Share2,
} from 'lucide-react';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { preferences } from '@/platform/storage/preferences';
import { HOME_URL } from '@/platform/paths';
import { overflight } from '@/navigation/overflight';
import type { QualityStatus } from '@engine/core/flight-quality';
import type { RadioStatus } from '@/contracts';
import { Album } from '../album/Album';
import { AudioPanel } from './AudioPanel';
import { Attribution, Signature } from '../Controls';
import { Destinations } from '../atlas/Destinations';
import { FlightOptions, Conditions, Graphics, type OptionProps } from './FlightOptions';
import { Hangar } from '../hangar/Hangar';

const tabs = [
  ['atlas', Compass],
  ['hangar', Plane],
  ['flight', SlidersHorizontal],
  ['conditions', CloudSun],
  ['audio', Headphones],
  ['graphics', Monitor],
  ['album', Images],
] as const;
export type Page = (typeof tabs)[number][0];
interface MenuProps extends OptionProps {
  note: ReactNode;
  page: Page;
  setPage: (page: Page) => void;
  close: () => void;
  snap: () => Promise<void>;
  activeId: string | null;
  version: number;
  quality: QualityStatus;
  radio: RadioStatus;
}

export function FlightMenu({
  note,
  page,
  setPage,
  close,
  handle,
  params,
  telemetry,
  snap,
  activeId,
  version,
  quality,
  radio,
}: MenuProps) {
  const { t, format } = useUi();
  const { viewportControls } = useFlightContext();
  const [sharing, setSharing] = useState<{ frame: FlightFrame; initial?: string }>();
  const currentFrame = () => ({
    ...describeFrame(
      params,
      handle.getTelemetry(),
      handle.getRider(params.aircraft),
      handle.getLivery(params.aircraft),
    ),
    view: handle.getView(),
  });
  const [storage, setStorage] = useState(false);
  const [recent, setRecent] = useState(preferences.recent.read);
  const modal = useRef<HTMLDialogElement>(null);
  const [wasPaused] = useState(() => viewportControls.state.paused);
  useLayoutEffect(() => {
    const el = modal.current!;
    el.showModal();
    viewportControls.setPaused(true);
    return () => {
      el.close();
      viewportControls.setPaused(wasPaused);
    };
  }, [viewportControls, wasPaused]);
  useLayoutEffect(() => {
    const active = modal.current?.querySelector<HTMLButtonElement>(
      '[data-destination-tab="' + page + '"]',
    );
    active?.focus({ preventScroll: true });
    active?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [page]);
  const options = { handle, params, telemetry };
  const pane = () => {
    switch (page) {
      case 'atlas':
        return (
          <Destinations
            recent={recent}
            activeId={activeId}
            onImport={(initial) => setSharing({ frame: currentFrame(), initial })}
            onFly={(place, lens) => {
              handle.teleportToLocation(overflight(place, lens));
              if (lens) handle.setShot(lens);
              close();
            }}
          />
        );
      case 'hangar':
        return <Hangar handle={handle} aircraft={params.aircraft} />;
      case 'flight':
        return <FlightOptions {...options} close={close} />;
      case 'conditions':
        return <Conditions {...options} />;
      case 'graphics':
        return <Graphics handle={handle} quality={quality} />;
      case 'audio':
        return <AudioPanel {...options} radio={radio} />;
      case 'album':
        return (
          <Album
            share={(frame) => setSharing({ frame })}
            version={version}
            handle={handle}
            close={close}
            snap={snap}
          />
        );
    }
  };
  return (
    <dialog
      ref={modal}
      className="tf-ui tf-dialog"
      aria-label={t('menu.title')}
      onCancel={(e) => {
        e.preventDefault();
        if (
          e.target === e.currentTarget &&
          !e.currentTarget.querySelector('[role="dialog"][data-open]')
        )
          close();
      }}
      onKeyDown={(event) => {
        if (
          (event.target instanceof Element &&
            event.target.closest('input,textarea,[contenteditable]')) ||
          event.nativeEvent.isComposing ||
          event.defaultPrevented ||
          event.metaKey ||
          event.ctrlKey ||
          event.altKey ||
          event.repeat
        )
          return;
        if (event.code === APP_KEYS.photograph && !event.shiftKey) {
          event.preventDefault();
          void snap();
        }
        if (event.code === 'BracketRight' || event.code === 'BracketLeft') {
          event.preventDefault();
          const index = tabs.findIndex((tab) => tab[0] === page);
          setPage(
            tabs[
              (index + tabs.length + (event.code === 'BracketRight' ? 1 : -1)) % tabs.length
            ]![0],
          );
        }
      }}
    >
      <Tabs
        className="tf-console"
        value={page}
        onValueChange={(next) => {
          const tab = tabs.find(([id]) => id === next);
          if (tab) setPage(tab[0]);
        }}
      >
        <header className="tf-menu-top">
          <ReleaseMenu />
          <div className="tf-session">
            <span>{format.place(activeId, telemetry.locationLabel)}</span>
            <small>
              {FLEET[params.aircraft].model} ·{' '}
              {flightInstruments(motionFor(params.aircraft), format.number).altitude(
                telemetry.posY,
              )}
            </small>
          </div>
          <Button
            className="tf-storage-trigger"
            aria-haspopup="dialog"
            title={t('space.title')}
            aria-label={t('space.title')}
            onClick={() => setStorage(true)}
          >
            <Database size={17} />
            <span>{t('space.title')}</span>
          </Button>
          <LanguagePicker />
          <Button
            className="tf-resume"
            aria-label={t(wasPaused ? 'menu.return' : 'menu.resume')}
            onClick={close}
          >
            <Play fill="currentColor" size={13} />
            <span>{t(wasPaused ? 'menu.return' : 'menu.resume')}</span>
            <kbd>Esc</kbd>
          </Button>
        </header>
        <TabsList className="tf-tabs tf-tab-strip" aria-label={t('menu.settings')}>
          {tabs.map(([id, Icon]) => (
            <TabsTab key={id} value={id} data-destination-tab={id} aria-label={t(`tabs.${id}`)}>
              <Icon size={17} />
              <span>{t(`tabs.${id}`)}</span>
              <span className="tf-compact-label">{t(`compact.${id}`)}</span>
            </TabsTab>
          ))}
        </TabsList>
        {tabs.map(([id]) => (
          <TabsPanel key={id} className="tf-main" value={id} tabIndex={-1}>
            {page === id && pane()}
          </TabsPanel>
        ))}
        <footer className="tf-footer">
          <a
            href={HOME_URL}
            target="_blank"
            rel="noopener noreferrer"
            title={t('menu.site')}
            aria-label={t('menu.site')}
          >
            <Signature />
            Felix Yang <ArrowUpRight size={13} />
          </a>
          <Attribution />
          <div className="tf-export">
            <Button
              className="tf-share-open"
              aria-label={t('flyby.title')}
              aria-haspopup="dialog"
              onClick={() => {
                setSharing({ frame: currentFrame() });
              }}
            >
              <Share2 size={17} />
              <span>{t('flyby.title')}</span>
            </Button>
            {page !== 'album' && (
              <Button onClick={snap}>
                <Camera size={16} />
                {t('menu.photograph')} <kbd>{keycap(APP_KEYS.photograph)}</kbd>
              </Button>
            )}
          </div>
        </footer>
      </Tabs>
      {sharing && (
        <FlybyDialog
          {...sharing}
          handle={handle}
          dismiss={() => setSharing(undefined)}
          resume={close}
        />
      )}
      {storage && (
        <DeviceStorage
          dismiss={() => setStorage(false)}
          recentCleared={() => setRecent([])}
          manage={() => {
            setStorage(false);
            setPage('album');
          }}
        />
      )}
      {note}
    </dialog>
  );
}
