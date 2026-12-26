import { describe, expect, it } from 'vitest';
import {
  allowsMark,
  cleanMark,
  factoryFinish,
  MARKS,
  markLength,
  paintFinish,
  readFinish,
  sameFinish,
  tailLetters,
  validMark,
} from '@/aircraft/finish';
import { fitLettering } from '@/aircraft/lettering';
import { FLEET, supportsMarkings } from '@/config/fleet.catalog';
import { CREATOR, LIVERIES, TAILFIN_MARKS } from '@/config/liveries.catalog';
import type { AircraftId } from '@/contracts';

describe('Aircraft finishes', () => {
  it('defaults to all markings and honours only the fields excluded by a scheme', () => {
    const scheme = LIVERIES.glacier;
    for (const field of MARKS) {
      expect(allowsMark(scheme, field)).toBe(true);
      const limited = { ...scheme, markings: { [field]: false as const } };
      for (const key of MARKS) expect(allowsMark(limited, key)).toBe(key !== field);
    }
    const finish = { ...CREATOR, livery: 'airbus' } as const;
    expect(paintFinish(finish)).toEqual({ ...finish, airline: { text: '', visible: false } });
    expect(finish.airline).toEqual(CREATOR.airline);
    const custom = { ...finish, livery: 'glacier' } as const;
    expect(paintFinish(custom)).toBe(custom);
  });

  it('validates unmarked palettes inside their own vehicle, without inheriting personal markings', () => {
    expect(factoryFinish('vesper')).toEqual({ livery: 'cinder' });
    for (const livery of FLEET.vesper.liveries) {
      expect(readFinish('vesper', { ...CREATOR, livery })).toEqual({ livery });
      expect(readFinish('sr22t', { livery })).toEqual(factoryFinish('sr22t'));
    }
    for (const livery of ['__proto__', null, 'glacier', {}, 1]) {
      expect(readFinish('vesper', { livery })).toEqual(factoryFinish('vesper'));
    }
    expect(sameFinish({ livery: 'cinder' }, factoryFinish('vesper'))).toBe(true);
    expect(sameFinish({ livery: 'glacier' }, { ...CREATOR, livery: 'glacier' })).toBe(false);
  });
  it('gives every aircraft its first livery with the creator’s signature and public handles', () => {
    for (const id of (Object.keys(FLEET) as AircraftId[]).filter(supportsMarkings)) {
      const finish = factoryFinish(id);
      expect(finish.livery).toBe(FLEET[id].liveries[0]);
      expect(finish.airline).toEqual({ text: 'FELIX YANG', visible: true });
      expect(finish.github).toEqual({ text: 'felixpy', visible: true });
      expect(finish.x).toEqual({ text: 'gofelixpy', visible: true });
      expect(readFinish(id, [])).toEqual(finish);
      expect(readFinish(id, { livery: '__proto__', airline: { text: 12, visible: true } })).toEqual(
        finish,
      );
      expect(new Set(FLEET[id].liveries).size).toBe(FLEET[id].liveries.length);
      for (const key of FLEET[id].liveries) {
        expect(LIVERIES[key].name).toBeTruthy();
        expect(readFinish(id, { ...finish, livery: key }).livery).toBe(key);
      }
    }
  });
  it('preserves saved Tailfin branding and hidden social handles on every paint', () => {
    for (const id of (Object.keys(FLEET) as AircraftId[]).filter(supportsMarkings)) {
      for (const livery of FLEET[id].liveries) {
        const saved = { ...TAILFIN_MARKS, livery };
        const restored = readFinish(id, saved);
        expect(restored).toEqual(saved);
        expect(restored.airline).toEqual({ text: 'TAILFIN', visible: true });
        expect(restored.github.visible).toBe(false);
        expect(restored.x.visible).toBe(false);
      }
    }
  });
  it('keeps visibility independent from paint and rejects a cross-aircraft palette', () => {
    const base = factoryFinish('sr22t');
    const restored = readFinish('sr22t', {
      ...CREATOR,
      livery: 'midnight',
      x: { text: '@sky_lens', visible: false },
    });
    expect(restored).toEqual({
      ...CREATOR,
      livery: 'cobalt',
      x: { text: 'sky_lens', visible: false },
    });
    expect(sameFinish(base, restored)).toBe(false);
    expect(sameFinish(base, { ...base, livery: 'glacier' })).toBe(false);
    for (const key of MARKS) {
      expect(sameFinish(base, { ...base, [key]: { ...base[key], text: 'new' } })).toBe(false);
      expect(
        sameFinish(base, { ...base, [key]: { ...base[key], visible: !base[key].visible } }),
      ).toBe(false);
    }
    expect(sameFinish(base, readFinish('sr22t', base))).toBe(true);
  });
  it('counts normalized characters and strips only the account prefix', () => {
    expect(cleanMark('airline', '  Cafe\u0301   du  ciel  ')).toEqual('Café du ciel');
    expect(markLength('airline', '  Cafe\u0301   du  ciel  ')).toBe(12);
    expect(markLength('airline', '𠮷野')).toBe(2);
    expect(markLength('x', '@my_x')).toBe(4);
    expect(cleanMark('github', '  @my-handle ')).toBe('my-handle');
    expect(cleanMark('airline', '@HOME')).toBe('@HOME');
  });
  it.each([
    ['airline', '航'.repeat(24)],
    ['airline', 'W'.repeat(24)],
    ['airline', '𠮷'.repeat(24)],
    ['github', '@' + 'w'.repeat(39)],
    ['x', '@' + '_'.repeat(15)],
  ] as const)('accepts the largest %s, and never truncates an extra character', (key, name) => {
    expect(validMark(key, name)).toBe(true);
    expect(validMark(key, name + 'a')).toBe(false);
    expect(readFinish('sr22t', { [key]: { text: name + 'a', visible: true } })[key]).toEqual({
      text: '',
      visible: false,
    });
  });
  it.each([
    ['github', '-not-me'],
    ['github', 'a--b'],
    ['github', 'wrong_name'],
    ['x', '@@second'],
    ['x', 'a-b'],
    ['airline', '   '],
    ['airline', '***'],
    ['airline', 'A\u202E321'],
    ['airline', 'a\ud800'],
  ] as const)('hides an invalid %s (%s)', (field, text) =>
    expect(validMark(field, text)).toBe(false),
  );
  it('limits monograms to at most two initials', () => {
    expect(tailLetters('Western Pacific Airlines')).toBe('WA');
    expect(tailLetters('航海世界')).toBe('航海');
    expect(tailLetters('𠮷野航空')).toBe('𠮷野');
    expect(tailLetters('A')).toBe('A');
    expect(tailLetters('  ')).toBe('');
  });
});
describe('Physical lettering bounds', () => {
  it.each([false, true])(
    'fits both edges, bearings and accents at every size (slanted %s)',
    (italic) => {
      let last = Infinity;
      for (const width of [49, 560, 1480, 2400, 3700]) {
        const left = width * 0.45 + 4,
          right = width * 0.55,
          above = 53,
          below = 35;
        const fitted = fitLettering(
          {
            actualBoundingBoxLeft: left,
            actualBoundingBoxRight: right,
            actualBoundingBoxAscent: above,
            actualBoundingBoxDescent: below,
            width,
          },
          18,
          1.2,
          italic,
        );
        expect(fitted.sy).toBeLessThanOrEqual(last);
        last = fitted.sy;
        for (const y of [-above + fitted.dy, below + fitted.dy]) {
          expect(Math.abs(y * fitted.sy)).toBeLessThanOrEqual(0.600001);
          for (const x of [-left + fitted.dx, right + fitted.dx])
            expect(Math.abs((x + fitted.slant * y) * fitted.sx)).toBeLessThanOrEqual(9.000001);
        }
      }
      expect(last).toBeLessThan(0.01);
    },
  );
});
