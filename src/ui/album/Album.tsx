import { APP_KEYS, keycap } from '@/config/flight-controls';
import { aircraftName } from '@/config/fleet.catalog';
import { Button } from '@ui-sdk/react/button';
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  LayoutGrid,
  Navigation,
  Trash2,
  Share2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useUi } from '@/i18n/LanguageProvider';
import { PhotoImage } from './PhotoImage';
import { PhotoCollage } from './PhotoCollage';
import { formatLatLon } from '@/navigation';
import type { FlightRuntime } from '@/contracts';
import {
  downloadPhoto,
  listPhotos,
  readOriginal,
  removePhoto,
  revisitPhoto,
  type Photo,
} from '@/capture/flight-album';

export function Album({
  handle,
  share,
  version,
  snap,
  close,
}: {
  handle: FlightRuntime;
  share: (photo: Photo) => void;
  version: number;
  snap: () => Promise<void>;
  close: () => void;
}) {
  const { t, format, locale } = useUi();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [composing, setComposing] = useState(false);
  const [currentId, setId] = useState<string>();
  const [confirm, ask] = useState(false);
  const [error, setError] = useState<'' | 'storage' | 'error'>('');
  const [loadedVersion, setLoadedVersion] = useState(-1);
  const [working, setWorking] = useState(false);
  useEffect(() => {
    let active = true;
    void listPhotos()
      .then((items) => {
        if (active) {
          setPhotos(items);
          setError('');
        }
      })
      .catch(() => {
        if (active) setError('storage');
      })
      .finally(() => {
        if (active) setLoadedVersion(version);
      });
    return () => {
      active = false;
    };
  }, [version]);
  const index = photos.findIndex((p) => p.id === currentId);
  const current = photos[index];
  function open(id?: string) {
    ask(false);
    setError('');
    setId(id);
  }
  function step(n: number) {
    open(photos[(index + n + photos.length) % photos.length]?.id);
  }
  const execute = async (action: () => Promise<void>) => {
    setWorking(true);
    setError('');
    try {
      await action();
    } catch {
      setError('error');
    } finally {
      setWorking(false);
    }
  };
  if (composing && photos.length >= 4) {
    return <PhotoCollage photos={photos} back={() => setComposing(false)} />;
  }
  if (current) {
    return (
      <div className="tf-album-detail">
        <div className="tf-viewer">
          <PhotoImage key={current.id} photo={current} full />
          <Button aria-label={t('album.back')} className="tf-circle tf-back" onClick={() => open()}>
            <ArrowLeft size={19} />
          </Button>
          {photos.length > 1 && (
            <>
              <Button
                aria-label={t('album.previous')}
                className="tf-circle tf-prev"
                onClick={() => step(-1)}
              >
                <ChevronLeft size={21} />
              </Button>
              <Button
                aria-label={t('album.next')}
                className="tf-circle tf-next"
                onClick={() => step(1)}
              >
                <ChevronRight size={21} />
              </Button>
            </>
          )}
        </div>
        <aside className="tf-photo-data">
          <span className="tf-eyebrow">{format.stamp(current.captured)}</span>
          <h2>{format.location(current.locationLabel)}</h2>
          <p>
            {formatLatLon(current.lat, current.lon)} · {format.number(Math.round(current.altM))} m
          </p>
          <p>
            {aircraftName(current.aircraft, locale)} · {t(`weather.${current.weather}`)}
          </p>
          <p>
            {current.width} × {current.height} PNG
          </p>
          <div className="tf-photo-actions">
            <Button
              className="tf-primary"
              disabled={working}
              onClick={() =>
                execute(async () => {
                  downloadPhoto(await readOriginal(current.id), current.captured);
                })
              }
            >
              <Download size={17} />
              {t('album.download')}
            </Button>
            <Button
              className="tf-secondary"
              disabled={working}
              onClick={() =>
                execute(async () => {
                  await revisitPhoto(handle, current);
                  close();
                })
              }
            >
              <Navigation size={17} />
              {t('album.revisit')}
            </Button>
            <Button
              className="tf-secondary"
              disabled={working}
              aria-haspopup="dialog"
              onClick={() => share(current)}
            >
              <Share2 size={17} />
              {t('flyby.view')}
            </Button>
            {confirm ? (
              <div className="tf-delete-pair">
                <Button
                  className="tf-danger"
                  data-agent-confirm={t('album.permanent')}
                  disabled={working}
                  onClick={() =>
                    execute(async () => {
                      await removePhoto(current.id);
                      setPhotos((items) => items.filter((p) => p.id !== current.id));
                      open();
                    })
                  }
                >
                  <Check size={14} />
                  {t('album.permanent')}
                </Button>
                <Button className="tf-plain" onClick={() => ask(false)}>
                  {t('album.cancel')}
                </Button>
              </div>
            ) : (
              <Button className="tf-link" disabled={working} onClick={() => ask(true)}>
                <Trash2 size={15} /> {t('album.delete')}
              </Button>
            )}
          </div>
          {error && <p role="alert">{t(`album.${error}`)}</p>}
        </aside>
      </div>
    );
  }
  return (
    <div className="tf-album">
      {photos.length > 0 && (
        <div className="tf-album-header">
          <h2>{t('album.title')}</h2>
          <span className="sr-only">{t('album.local')}</span>
          {photos.length >= 4 && (
            <Button onClick={() => setComposing(true)} className="tf-secondary">
              <LayoutGrid size={16} />
              {t('collage.make')}
            </Button>
          )}
          <Button onClick={snap} className="tf-secondary">
            <Camera size={17} />
            {t('album.take')} <kbd>{keycap(APP_KEYS.photograph)}</kbd>
          </Button>
        </div>
      )}
      {error && <p role="alert">{t(`album.${error}`)}</p>}
      {loadedVersion < 0 ? (
        <p>{t('album.opening')}</p>
      ) : !photos.length ? (
        <div className="tf-empty">
          <h2>{t('album.empty')}</h2>
          <p>{t('album.help')}</p>
          <Button className="tf-primary" onClick={snap}>
            <Camera size={18} /> {t('album.take')} <kbd>{keycap(APP_KEYS.photograph)}</kbd>
          </Button>
        </div>
      ) : (
        <div className="tf-photos">
          {photos.map((photo) => (
            <Button key={photo.id} onClick={() => open(photo.id)} className="tf-tile">
              <PhotoImage photo={photo} />
              <div className="tf-fade" />
              <span className="tf-tile-label">
                <small>{format.stamp(photo.captured)}</small>
                <strong>{format.location(photo.locationLabel)}</strong>
              </span>
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
