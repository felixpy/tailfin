import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createLanguageSession } from '@/i18n/session';
import { LanguageProvider, useUi } from '@/i18n/LanguageProvider';
import { FlightToast, type FlightNotice } from '@/ui/FlightToast';
import { LanguagePicker } from '@/ui/LanguagePicker';
import { LOCALES, LANGUAGE_NAMES } from '@/i18n/language';

function SearchHint({ term }: { term: string }) {
  const { t } = useUi();
  return <p>{t('atlas.searchFor', { term })}</p>;
}

describe('Localized flight interface', () => {
  it('renders names in their own language with a single active selection', async () => {
    const session = await createLanguageSession({
      saved: 'ko',
      languages: ['pl-PL'],
      save: () => true,
    });
    const html = renderToStaticMarkup(
      <LanguageProvider session={session}>
        <LanguagePicker />
      </LanguageProvider>,
    );
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toContain('lang="ko"');
    expect(html).toContain('lang="pl"');
    for (const locale of LOCALES) {
      expect(html).toContain('data-language="' + locale + '"');
      expect(html).toContain(LANGUAGE_NAMES[locale]);
    }
  });
  it('can render the same flight notice in different languages without rewriting the event', async () => {
    const session = await createLanguageSession({
      saved: 'en',
      languages: ['de-DE'],
      save: () => true,
    });
    const event: FlightNotice = {
      type: 'navigation',
      id: 'mount-fuji',
      name: 'Mount Fuji',
      lat: 35.36,
      lon: 138.72,
      altitude: 7000,
    };
    const frame = () =>
      renderToStaticMarkup(
        <LanguageProvider session={session}>
          <FlightToast event={event} />
        </LanguageProvider>,
      );
    expect(frame()).toContain('Mount Fuji');
    await session.select('ja');
    expect(frame()).toContain('富士山');
    await session.select('auto');
    expect(frame()).toContain('7.000 m');
    expect(frame()).toContain('35.36°N 138.72°E');
    expect(event.name).toBe('Mount Fuji');
    const coordinate = renderToStaticMarkup(
      <LanguageProvider session={session}>
        <FlightToast event={{ ...event, id: null, name: '35.36000°N 138.72000°E' }} />
      </LanguageProvider>,
    );
    expect(coordinate.match(/°N/g)).toHaveLength(1);
    expect(coordinate).toContain('7.000 m');
  });
  it('leaves escaping of user input to React, including interpolated search terms', async () => {
    const session = await createLanguageSession({
      saved: 'zh-CN',
      languages: [],
      save: () => true,
    });
    const html = renderToStaticMarkup(
      <LanguageProvider session={session}>
        <SearchHint term={'<place> & coast'} />
      </LanguageProvider>,
    );
    expect(html).toContain('&lt;place&gt; &amp; coast');
    expect(html).not.toContain('<place>');
    expect(html).not.toContain('&amp;lt;');
  });
});
