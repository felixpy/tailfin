// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import type { FlightRuntime } from '@/contracts';
import type { AircraftActionStatus, ExperienceSpec } from '@/gameplay/aircraft-action';
import type { HabitatStatus } from '@/gameplay/expedition';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { createLanguageSession } from '@/i18n/session';
import { DeckHud } from '@/ui/deck/DeckHud';

function stop(id: string, art = id): ExperienceSpec {
  const text = { en: id };
  return { id, title: text, description: text, category: text, image: '/ship/' + art + '.webp' };
}

const hints = () =>
  Array.from(document.head.querySelectorAll('link[rel="preload"][as="image"][href^="/ship/"]'));

afterEach(() => {
  cleanup();
  for (const hint of hints()) hint.remove();
});

it('only warms the current lift destinations when the rider can select a floor', async () => {
  const session = await createLanguageSession({ saved: 'en', languages: ['en'], save: () => true });
  const experiences = [
    stop('quarters'),
    stop('pool'),
    stop('jump'),
    stop('skydive', 'jump'),
    stop('bridge', 'bridge-corona'),
  ];
  const node = (location: Omit<HabitatStatus, 'x' | 'z' | 'heading'>, busy = false) => {
    const status: AircraftActionStatus = {
      activeExperience: 'quarters',
      experiences,
      busy,
      following: true,
      elapsedSeconds: 0,
      habitat: { x: 0, z: 0, heading: 0, ...location },
    };
    return (
      <LanguageProvider session={session}>
        <DeckHud status={status} handle={{} as FlightRuntime} />
      </LanguageProvider>
    );
  };
  const lift = { place: 'lift', interaction: 'lift' } as const;
  const { rerender, container } = render(node({ place: 'room', interaction: 'scope' }));
  rerender(node({ place: 'gallery' }));
  rerender(node(lift, true));
  expect(hints()).toHaveLength(0);

  rerender(node(lift));
  expect(container.querySelector('img')).toBeNull();
  const posters = ['/ship/pool.webp', '/ship/jump.webp', '/ship/bridge-corona.webp'];
  expect(hints().map((hint) => hint.getAttribute('href'))).toEqual(posters);
  expect(hints().every((hint) => hint.getAttribute('fetchpriority') === 'low')).toBe(true);

  rerender(node({ place: 'lift', floor: 'bridge', floors: ['pool', 'jump', 'skydive', 'bridge'] }));
  expect(Array.from(container.querySelectorAll('img'), (img) => img.getAttribute('src'))).toEqual([
    '/ship/pool.webp',
    '/ship/jump.webp',
    '/ship/jump.webp',
    '/ship/bridge-corona.webp',
  ]);
  rerender(node(lift));
  rerender(node({ place: 'gallery' }));
  rerender(node(lift));
  expect(hints()).toHaveLength(3);
});
