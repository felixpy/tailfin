import { useInputHints } from '@/ui/use-input-source';
import { APP_KEYS, keycap } from '@/config/flight-controls';
import { aircraftModel, motionFor } from '@/config/fleet.catalog';
import { flightInstruments } from '../flight-instruments';
import { useUi } from '@/i18n/LanguageProvider';
import { FlybyDialog } from '../atlas/FlybyDialog';
import { describeFrame, type FlightFrame } from '@/navigation/flight-frame';
import { DeviceStorage } from './DeviceStorage';
import { ReleaseMenu } from './ReleaseMenu';
import { LanguagePicker } from '../LanguagePicker';
import { useMenuPad } from '../park/park-navigation';
import { Keycap } from '../Keycap';
import { usePausedDialog } from '../use-paused-dialog';
import { Button } from '@ui-sdk/react/button';
import { Tabs, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs';
import {
  ArrowUpRight,
  ArrowLeft,
  Camera,
  Compass,
  Database,
  Images,
  BookOpen,
  UserRound,
  Plane,
  Play,
  Settings as SettingsIcon,
  Shirt,
  Share2,
} from 'lucide-react';
import { useLayoutEffect, useState, type ReactNode } from 'react';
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
import { Records } from '../records/Records';
import { Character } from '../wardrobe/Character';
import { labels } from '../wardrobe/labels';
import { isSetting, Settings, settingsTitle, type Setting } from './Settings';
import { Wardrobe } from '../wardrobe/Wardrobe';
import { defaultProfile } from '@/gameplay/wardrobe';

const destinations = [
  ['atlas', Compass],
  ['hangar', Plane],
  ['character', UserRound],
  ['wardrobe', Shirt],
  ['album', Images],
  ['records', BookOpen],
  ['settings', SettingsIcon],
] as const;
type Section = (typeof destinations)[number][0];
export type Page = Exclude<Section, 'settings'> | Setting;
interface MenuProps extends OptionProps {
  note: ReactNode;
  page: Page;
  setPage: (page: Page) => void;
  close: () => void;
  back: (() => void) | undefined;
  snap: () => Promise<void>;
  activeId: string | null;
  version: number;
  quality: QualityStatus;
  radio: RadioStatus;
}

export function FlightMenu({
  note,
  page: requestedPage,
  setPage,
  close,
  back,
  handle,
  params,
  telemetry,
  snap,
  activeId,
  version,
  quality,
  radio,
}: MenuProps) {
  const { t, format, locale } = useUi();
  const { modal, wasPaused } = usePausedDialog();
  const dismiss = back ?? close;
  const { cap } = useInputHints();
  const backTitle = t(back ? 'park.pauseBack' : wasPaused ? 'menu.return' : 'menu.resume');
  useMenuPad(modal, dismiss);
  const status = handle.getAircraftAction?.();
  const equipped = !!(handle.getProfile || handle.getOutfit);
  const tabs = destinations.filter(([id]) => id !== 'wardrobe' || equipped);
  const page = requestedPage === 'wardrobe' && !equipped ? 'character' : requestedPage;
  const section = isSetting(page) ? 'settings' : page;
  function visit(id: Section) {
    setPage(id === 'settings' ? 'flight' : id);
  }
  function title(id: Section, compact = false) {
    if (id === 'settings') return settingsTitle[locale];
    if (id === 'records') return t('records.title');
    if (id === 'wardrobe') return labels[locale].wardrobe;
    const key = id === 'character' ? 'wardrobe' : id;
    return t(compact ? `compact.${key}` : `tabs.${key}`);
  }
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
  useLayoutEffect(() => {
    const active = modal.current?.querySelector<HTMLButtonElement>(
      '[data-menu-tab="' + section + '"]',
    );
    active?.focus({ preventScroll: true });
    active?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [section, modal]);
  const options = { handle, params, telemetry };
  const profile = () =>
    handle.getProfile?.() ?? {
      ...defaultProfile,
      outfit: { ...defaultProfile.outfit, ...handle.getOutfit?.() },
    };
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
      case 'character':
        return (
          <Character
            profile={profile()}
            onChange={handle.setProfile}
            inspect={handle.inspectGear}
            onWardrobe={equipped ? () => setPage('wardrobe') : undefined}
            onRecords={() => setPage('records')}
          />
        );
      case 'wardrobe':
        return (
          <Wardrobe
            inspect={handle.inspectGear}
            activity={status?.activeExperience}
            profile={profile()}
            onChange={(next) =>
              handle.setProfile?.(next) ?? handle.setOutfit?.(next.outfit) ?? false
            }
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
      case 'records':
        return <Records key={version} />;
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
          dismiss();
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
        if ((event.code === APP_KEYS.back || event.key === 'Backspace') && !event.shiftKey) {
          if (event.currentTarget.querySelector('[role="dialog"][data-open]')) return;
          event.preventDefault();
          dismiss();
          return;
        }
        if (event.code === APP_KEYS.photograph && !event.shiftKey) {
          event.preventDefault();
          void snap();
        }
        if (event.code === 'BracketRight' || event.code === 'BracketLeft') {
          event.preventDefault();
          const index = tabs.findIndex((tab) => tab[0] === section);
          visit(
            tabs[
              (index + tabs.length + (event.code === 'BracketRight' ? 1 : -1)) % tabs.length
            ]![0],
          );
        }
      }}
    >
      <Tabs
        className="tf-console"
        value={section}
        onValueChange={(next) => {
          const tab = tabs.find(([id]) => id === next);
          if (tab) visit(tab[0]);
        }}
      >
        <header className="tf-menu-top">
          <ReleaseMenu />
          <div className="tf-session">
            <span>{format.place(activeId, telemetry.locationLabel)}</span>
            <small>
              {aircraftModel(params.aircraft, locale)} ·{' '}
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
            aria-keyshortcuts={'Escape ' + keycap(APP_KEYS.back)}
            aria-label={backTitle}
            onClick={dismiss}
          >
            {back ? <ArrowLeft size={16} /> : <Play fill="currentColor" size={13} />}
            <span>{backTitle}</span>
            <Keycap keys="Escape B" pad="flaps">
              {cap('Esc', 'flaps')}
            </Keycap>
          </Button>
        </header>
        <TabsList className="tf-tabs tf-tab-strip" aria-label={t('menu.title')}>
          {tabs.map(([id, Icon]) => (
            <TabsTab
              key={id}
              value={id}
              data-menu-tab={id}
              data-destination-tab={
                id === 'settings' ? (section === 'settings' ? undefined : 'flight') : id
              }
              aria-label={title(id)}
              title={title(id)}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{title(id)}</span>
              <span className="tf-compact-label">{title(id, true)}</span>
            </TabsTab>
          ))}
        </TabsList>
        {tabs.map(([id]) => (
          <TabsPanel key={id} className="tf-main" value={id} tabIndex={-1}>
            {section === id &&
              (isSetting(page) ? (
                <Settings value={page} onChange={setPage}>
                  {pane()}
                </Settings>
              ) : (
                pane()
              ))}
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
