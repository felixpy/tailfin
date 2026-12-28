// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { createLanguageSession } from '@/i18n/session';
import { coordinatePlace } from '@/navigation/global-geocoder';
import { DestinationImage } from '@/ui/atlas/DestinationImage';
import { DETAIL_FETCH_TIMEOUT_MS } from '@/world/world-constants';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function show(hero = true) {
  const session = await createLanguageSession({ saved: 'en', languages: ['en'], save: () => true });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const preview = (lon: number) => (
    <LanguageProvider session={session}>
      <DestinationImage
        place={coordinatePlace({ lat: 0, lon, polarClamped: false, formatted: `0, ${lon}` })}
        hero={hero}
      />
    </LanguageProvider>
  );
  const view = render(preview(10));
  return {
    tiles: () => Array.from(view.container.querySelectorAll('img')),
    move: () => view.rerender(preview(20)),
    unmount: view.unmount,
  };
}

async function advance(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

describe('satellite previews', () => {
  it('keeps the original deadline when three tiles load and the fourth stalls', async () => {
    const { tiles } = await show();
    const images = tiles();
    expect(images).toHaveLength(4);
    fireEvent.load(images[0]!);
    await advance(DETAIL_FETCH_TIMEOUT_MS - 1);
    fireEvent.load(images[1]!);
    fireEvent.load(images[2]!);
    expect(tiles()).toHaveLength(4);
    expect(screen.queryByText('Satellite imagery unavailable')).toBeNull();
    await advance(1);
    expect(screen.getByText('Satellite imagery unavailable')).toBeTruthy();
    expect(tiles()).toHaveLength(0);
  });

  it('keeps all four loaded tiles visible past the deadline', async () => {
    const { tiles } = await show();
    for (const tile of tiles()) fireEvent.load(tile);
    await advance(DETAIL_FETCH_TIMEOUT_MS);
    expect(tiles().map((tile) => tile.style.opacity)).toEqual(['1', '1', '1', '1']);
  });

  it('retires the pending deadline on a change of place and on unmount', async () => {
    const { tiles, move, unmount } = await show();
    await advance(DETAIL_FETCH_TIMEOUT_MS - 1);
    move();
    expect(vi.getTimerCount()).toBe(1);
    await advance(1);
    expect(tiles()).toHaveLength(4);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('starts the timeout only when a thumbnail enters view', async () => {
    let enter: () => void;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(onChange: (entries: { isIntersecting: boolean }[]) => void) {
          enter = () => onChange([{ isIntersecting: true }]);
        }
        observe() {}
        disconnect() {}
      },
    );
    const { tiles } = await show(false);
    await advance(DETAIL_FETCH_TIMEOUT_MS);
    expect(tiles()).toHaveLength(0);
    await act(async () => enter());
    await advance(DETAIL_FETCH_TIMEOUT_MS - 1);
    expect(tiles()).toHaveLength(4);
    await advance(1);
    expect(tiles()).toHaveLength(0);
  });
});
