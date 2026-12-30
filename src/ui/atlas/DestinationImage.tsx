import { useUi } from '@/i18n/LanguageProvider';
import { LocateFixed } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { destinationArt } from '@/navigation/flight-previews';
import type { GlobalLocationResult } from '@/navigation';
import { DETAIL_FETCH_TIMEOUT_MS, ESRI_IMAGERY_URL, imageryZoom } from '@/world/world-constants';
import { artwork } from '../Controls';

function tiles(place: GlobalLocationResult) {
  const rad = (place.lat * Math.PI) / 180;
  const zoom = imageryZoom(
    place.lat,
    Math.min(
      16,
      Math.max(
        8,
        Math.round(
          Math.log2(
            (40075016.7 * Math.cos(rad)) /
              (place.recommendedAltM * (place.category === 'heritage' ? 0.92 : 2.2)),
          ),
        ),
      ),
    ),
  );
  const n = 2 ** zoom,
    x = (place.lon / 360 + 0.5) * n,
    y = ((1 - Math.asinh(Math.tan(rad)) / Math.PI) * n) / 2;
  return [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ].map(([i, j]) => {
    const col = Math.round(x) - 1 + i!,
      row = Math.round(y) - 1 + j!;
    return {
      src: ESRI_IMAGERY_URL(zoom, (col + n) % n, Math.max(0, Math.min(n - 1, row))),
      left: 'calc(50% + ' + (col - x) + ' * var(--tf-tile))',
      top: 'calc(50% + ' + (row - y) + ' * var(--tf-tile))',
    };
  });
}

function SatellitePreview({ place, hero }: { place: GlobalLocationResult; hero: boolean }) {
  const { t } = useUi();
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(hero);
  const [ready, setReady] = useState(0);
  const [failed, setFailed] = useState(false);
  const complete = ready === 4;
  useEffect(() => {
    const el = ref.current;
    if (!el || visible) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);
  useEffect(() => {
    if (!visible || failed || complete) return;
    const timer = window.setTimeout(() => setFailed(true), DETAIL_FETCH_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [visible, failed, complete]);
  return (
    <div className="tf-satellite" ref={ref} aria-hidden="true">
      <div className="tf-fix">
        <LocateFixed size={hero ? 39 : 19} />
        {hero && failed && <span>{t('atlas.unavailable')}</span>}
      </div>
      {visible &&
        !failed &&
        tiles(place).map(({ src, left, top }, index) => (
          <img
            key={index}
            alt=""
            referrerPolicy="no-referrer"
            decoding="async"
            src={src}
            onLoad={() => setReady((last) => last + 1)}
            onError={() => setFailed(true)}
            style={{ left, top, opacity: complete ? 1 : 0 }}
          />
        ))}
    </div>
  );
}

export function DestinationImage({
  place,
  hero = false,
}: {
  place: GlobalLocationResult;
  hero?: boolean;
}) {
  const art = destinationArt(place.id);
  if (!art) return <SatellitePreview key={place.id} place={place} hero={hero} />;
  return (
    <img
      className="tf-cover"
      data-landmark={place.id}
      key={place.id}
      alt=""
      fetchPriority={hero ? 'high' : 'auto'}
      loading={hero ? 'eager' : 'lazy'}
      src={artwork(art)}
    />
  );
}
