import { basename } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { english, packs, type LanguagePack } from '@/i18n/catalog';
import { createFormatters } from '@/i18n/format';
import { isLocale, LOCALES } from '@/i18n/language';
import { GLOBAL_LANDMARKS, parseCoordinates, searchGlobalPlaces } from '@/navigation';
import { CONTINENTS, OCEANS } from '@/navigation/world-tours.catalog';
import { WEATHER_OPTIONS, TIME_OF_DAY_PRESETS } from '@/config/weather.presets';
import { RADIO_STATIONS } from '@/config/radio.catalog';

afterEach(() => {
  vi.unstubAllGlobals();
});

function tokens(value: string) {
  return value.match(/{{\w+}}/g)?.toSorted() ?? [];
}

const fields = (messages: typeof english.messages) =>
  Object.fromEntries(
    Object.entries(messages).flatMap(([section, values]) =>
      Object.entries(values).map(([key, value]) => [section + '.' + key, value] as const),
    ),
  );
const reference = fields(english.messages);
const ids = GLOBAL_LANDMARKS.map((place) => place.id).toSorted();
const translations = import.meta.glob<Partial<LanguagePack>>('../src/i18n/{messages,places}/*.ts');

describe('Translation contracts', () => {
  it.each(Object.entries(translations))(
    'makes %s available in its own language',
    async (file, read) => {
      const locale = new Intl.Locale(basename(file, '.ts')).baseName;
      if (!isLocale(locale)) throw new Error('Unregistered translation: ' + file);
      const section = file.includes('/messages/') ? 'messages' : 'places';
      expect((await packs[locale]())[section]).toEqual((await read())[section]);
    },
  );

  it('covers all selectable weather, time, radio and atlas filters', () => {
    const { weather, time, genre, filters } = english.messages;
    expect(Object.keys(weather).toSorted()).toEqual(WEATHER_OPTIONS.map((p) => p.id).toSorted());
    expect(Object.keys(time).toSorted()).toEqual(TIME_OF_DAY_PRESETS.map((p) => p.id).toSorted());
    expect(Object.keys(genre).toSorted()).toEqual(
      RADIO_STATIONS.map((p) => p.id)
        .filter((id) => id !== 'off')
        .toSorted(),
    );
    const all = new Set([
      ...Object.keys(CONTINENTS),
      ...OCEANS,
      ...GLOBAL_LANDMARKS.map((p) => p.category),
    ]);
    expect(Object.keys(filters).toSorted()).toEqual([...all].toSorted());
  });

  it.each(LOCALES)(
    '%s has complete messages, unchanged interpolation slots and plain text only',
    async (locale) => {
      const pack = await packs[locale]();
      const entries = fields(pack.messages);
      expect(Object.keys(entries).toSorted()).toEqual(Object.keys(reference).toSorted());
      for (const [key, text] of Object.entries(entries)) {
        expect(text.trim(), key).not.toBe('');
        expect(tokens(text), key).toEqual(tokens(reference[key]!));
        expect(text.replaceAll(/{{\w+}}/g, ''), key).not.toMatch(/[{}<>]|\$\(|\uFFFD/);
      }
      expect(Object.keys(pack.places).toSorted()).toEqual(locale === 'en' ? [] : ids);
    },
  );

  it.each(LOCALES)(
    '%s resolves every displayed name back to its canonical landmark',
    async (locale) => {
      const format = createFormatters(locale, await packs[locale]());
      const failures: string[] = [];
      for (const site of GLOBAL_LANDMARKS) {
        const name = format.place(site.id, site.name);
        if (
          !name.trim() ||
          /[<>{}]|^[a-z]{2,3}(?:-[a-z]{2,4})?:/i.test(name) ||
          format.location(site.name) !== name ||
          format.search(name, 1)[0]?.id !== site.id
        )
          failures.push(site.id + ' · ' + name);
      }
      expect(failures).toEqual([]);
    },
  );

  it('preserves canonical identifiers, codes, names and unknown user-provided labels', async () => {
    const format = createFormatters('ko', await packs.ko());
    for (const query of ['후지산', 'Mount Fuji', 'mount-fuji', '富士山', 'Ｍｏｕｎｔ Ｆｕｊｉ'])
      expect(format.search(query)[0]?.id, query).toBe('mount-fuji');
    expect(format.search('LSZS')[0]?.id).toBe('jungfrau-swiss-alps');
    expect(format.search('프랑스').map((site) => site.region)).toContain('FR');
    expect(format.region('POLAR')).toBe('POLAR');
    expect(format.place(null, 'Mount Fuji')).toBe('후지산');
    expect(format.place('remote-id', 'Mount Fuji')).toBe('Mount Fuji');
    expect(format.place('unlisted', 'User point')).toBe('User point');
    expect(format.place('__proto__', 'User point')).toBe('User point');
    expect(format.location('Unknown name')).toBe('Unknown name');
  });
  it('finds Latin spellings with or without accents and preserves kana voicing', async () => {
    const es = createFormatters('es', await packs.es());
    expect(es.search('Gran Canon')[0]?.id).toBe('grand-canyon');
    const ja = createFormatters('ja', await packs.ja());
    expect(ja.search('グランドキャニオン')[0]?.id).toBe('grand-canyon');
    expect(ja.search('クランドキャニオン').map((p) => p.id)).not.toContain('grand-canyon');
    expect(ja.search('東京湾')[0]?.id).toBe('tokyo-bay');
  });
  it.each([
    ['en', 'Hamnoy', 'lofoten-islands'],
    ['de', 'GROSS-SIMBABWE', 'great-zimbabwe'],
    ['fr', 'Oeil du Sahara', 'eye-of-the-sahara'],
    ['it', 'Stretto delle Faer Oer', 'faroe-sound'],
    ['pl', 'Trzy Przelomy', 'three-gorges'],
  ] as const)('finds %s atlas entries using the plain spelling %s', async (locale, query, id) => {
    const format = createFormatters(locale, await packs[locale]());
    expect(format.search(query)[0]?.id).toBe(id);
  });
  it('keeps searches local until submission and never sends parsed coordinates to a service', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ features: [] })));
    vi.stubGlobal('fetch', fetcher);
    const format = createFormatters('zh-TW', await packs['zh-TW']());
    expect(format.search('黃石')[0]?.name).toContain('Yellowstone');
    const coords = '３５．３６，１３８．７２';
    expect(parseCoordinates(coords)).toMatchObject({ lat: 35.36, lon: 138.72 });
    expect((await searchGlobalPlaces(coords, undefined, format.search))[0]?.source).toBe(
      'coordinate',
    );
    expect(fetcher).not.toHaveBeenCalled();
    const results = await searchGlobalPlaces('紐約曼哈頓', undefined, format.search);
    expect(results[0]?.id).toBe('new-york-manhattan');
    expect(fetcher).toHaveBeenCalledOnce();
  });
});
