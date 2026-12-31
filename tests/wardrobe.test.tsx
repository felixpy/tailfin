// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWardrobe } from '@/app/action-view';
import type { FlightRuntime, GearPreview } from '@/contracts';
import type { Outfit, Profile } from '@/gameplay/aircraft-action';
import {
  decodeOutfit,
  decodeProfile,
  defaultOutfit,
  defaultProfile,
  gearKits,
  profileName,
  wardrobe,
} from '@/gameplay/wardrobe';
import { createEquipmentRegistry, type EquipmentDefinition } from '@/plugins/sdk';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { LOCALES, type Locale } from '@/i18n/language';
import { createLanguageSession } from '@/i18n/session';
import { storageCatalog } from '@/platform/storage/catalog';
import { preferences } from '@/platform/storage/preferences';
import { Character } from '@/ui/wardrobe/Character';
import { Wardrobe } from '@/ui/wardrobe/Wardrobe';
import { labels } from '@/ui/wardrobe/labels';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Jump outfit profile', () => {
  it('repairs individual colors, ignores unrelated keys and normalizes hex casing', () => {
    for (const raw of [null, 42, 'red', [], {}]) expect(decodeOutfit(raw)).toEqual(defaultOutfit);
    expect(
      decodeOutfit({
        suit: '#AcB123',
        canopy: 'red',
        helmet: '#1234',
        pack: '#fa123499',
        email: 'private',
      }),
    ).toEqual({ ...defaultOutfit, suit: '#acb123' });
  });

  it('keeps a single local outfit when the device rejects writes and persists the next update', () => {
    const data = new Map<string, string>();
    const [key] = storageCatalog.settings.outfit;
    data.set(key, '{');
    const write = vi.fn<Storage['setItem']>((name, value) => {
      data.set(name, value);
    });
    vi.stubGlobal('localStorage', {
      getItem: (name: string) => data.get(name) ?? null,
      setItem: write,
    });
    const profile = preferences.outfit;
    expect(profile.read()).toEqual(defaultOutfit);
    write.mockImplementationOnce(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    const draft = { ...defaultOutfit, helmet: '#aa11bb' };
    expect(profile.write(draft)).toBe(false);
    draft.helmet = '#ffffff';
    expect(profile.read().helmet).toBe('#aa11bb');
    expect(profile.write({ ...profile.read(), pack: '#f0f0f0' })).toBe(true);
    expect([...data.keys()]).toEqual([key]);
    expect(profile.read()).toEqual({ ...defaultOutfit, helmet: '#aa11bb', pack: '#f0f0f0' });
  });
});

describe('Local character', () => {
  it('migrates the original four colors on first edit and preserves water kits through older clients', () => {
    const [key] = storageCatalog.settings.outfit;
    const original: Outfit = {
      suit: '#aa0011',
      helmet: '#badbad',
      pack: '#123456',
      canopy: '#011c55',
    };
    const data = new Map<string, string>([[key, JSON.stringify(original)]]);
    const save = vi.fn<Storage['setItem']>((name, text) => {
      data.set(name, text);
    });
    vi.stubGlobal('localStorage', {
      getItem: (name: string) => data.get(name) ?? null,
      setItem: save,
    });
    const menu = createWardrobe();
    expect(menu.getProfile()).toEqual({ name: '', outfit: { ...defaultOutfit, ...original } });
    expect(save).not.toHaveBeenCalled();
    const next = {
      name: '  莉亚  ',
      outfit: { ...menu.getOutfit(), mask: '#BAA911', goggles: '#ffeedd' },
    };
    expect(menu.setProfile(next)).toBe(true);
    expect(menu.getOutfit().mask).toBe('#baa911');
    expect(menu.setOutfit({ ...original, suit: '#ec8200' })).toBe(true);
    expect(preferences.outfit.write({ ...original, helmet: '#424242' })).toBe(true);
    expect([...data.keys()]).toEqual([key]);
    const restored = createWardrobe().getProfile();
    expect(restored).toEqual({
      name: '莉亚',
      outfit: {
        ...defaultOutfit,
        ...original,
        mask: '#baa911',
        goggles: '#ffeedd',
        helmet: '#424242',
      },
    });
    expect(JSON.parse(data.get(key)!)).toEqual(restored);
  });

  it('preserves the chosen voice across gear, name and storage changes and rejects unknown voices', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
    });
    const menu = createWardrobe();
    expect(menu.getProfile().voiceId).toBeUndefined();
    menu.setProfile({ ...menu.getProfile(), voiceId: 'athlete' });
    menu.setOutfit({ ...menu.getOutfit(), suit: '#123abc' });
    menu.setProfile({ ...menu.getProfile(), name: 'Sola' });
    expect(createWardrobe().getProfile()).toMatchObject({
      name: 'Sola',
      voiceId: 'athlete',
      outfit: { suit: '#123abc' },
    });
    for (const voiceId of ['unknown', 'constructor', '__proto__', '../../unlisted.mp3', 23, null]) {
      const profile = decodeProfile({ ...menu.getProfile(), voiceId });
      expect(profile.voiceId).toBeUndefined();
      expect(profile.outfit.suit).toBe('#123abc');
    }
  });

  it('repairs damaged profile data per slot and limits names without splitting graphemes', () => {
    expect(decodeProfile([])).toEqual(defaultProfile);
    expect(
      decodeProfile({ name: 33, outfit: { mask: 'red', fins: '#00ABca', email: 'hidden' } }),
    ).toEqual({ ...defaultProfile, outfit: { ...defaultOutfit, fins: '#00abca' } });
    const inherited: unknown = Object.create({ helmet: '#000000' });
    expect(decodeProfile({ name: '  Te\u0301\u202e\n ', outfit: inherited })).toEqual({
      ...defaultProfile,
      name: 'Té',
    });
    const family = '👩🏽‍🚀';
    expect(profileName(family.repeat(25))).toBe(family.repeat(24));
  });

  it('shares only the slots that each activity uses', () => {
    expect(wardrobe.slotsFor('wingsuit')).toEqual(['suit', 'canopy', 'helmet', 'pack']);
    expect(wardrobe.slotsFor('skydive')).toBe(wardrobe.slotsFor('wingsuit'));
    expect(wardrobe.slotsFor('bungee')).toEqual(['suit', 'helmet', 'pack']);
    expect(wardrobe.slotsFor('dive')).toEqual(['swimsuit', 'goggles']);
    expect(wardrobe.slotsFor('pool')).toBe(wardrobe.slotsFor('dive'));
    expect(wardrobe.slotsFor('freedive')).toEqual(['wetsuit', 'mask', 'fins']);
    expect(wardrobe.slotsFor('quarters')).toEqual([]);
    expect(gearKits.flatMap(({ slots }) => [...slots]).toSorted()).toEqual(
      Object.keys(defaultOutfit).toSorted(),
    );
  });

  it('registers a sport with a shared helmet, a new slot and an independently reusable kit', () => {
    const ski = createEquipmentRegistry({
      slots: { skis: '#Ac20ff' },
      kits: [{ id: 'alpine', slots: ['helmet', 'skis'] }],
      activities: { slalom: 'alpine', 'ski-jump': ['skis'], parachuting: 'air' },
    });
    expect(ski.slotsFor('slalom')).toEqual(['helmet', 'skis']);
    expect(ski.slotsFor('ski-jump')).toEqual(['skis']);
    expect(ski.slotsFor('parachuting')).toEqual(wardrobe.kit('air'));
    expect(ski.defaultOutfit['skis']).toBe('#ac20ff');
    const profile = ski.decodeProfile({
      name: 'June',
      outfit: { skis: '#FE0012', helmet: '#122456' },
    });
    expect(ski.decodeProfile(JSON.parse(JSON.stringify(profile)))).toEqual({
      name: 'June',
      outfit: { ...defaultOutfit, skis: '#fe0012', helmet: '#122456' },
    });
    expect(wardrobe.slotsFor('slalom')).toEqual([]);
    expect(defaultOutfit).not.toHaveProperty('skis');
  });

  it.each<EquipmentDefinition>([
    { slots: { suit: '#aabbcc' } },
    { slots: { skis: 'red' } },
    { slots: { constructor: '#00beef' } },
    { kits: [{ id: 'air', slots: ['helmet'] }] },
    { kits: [{ id: 'alpine', slots: ['helmet', 'helmet'] }] },
    { activities: { slalom: 'missing' } },
    { activities: { dive: 'air' } },
    { activities: { slalom: [] } },
    { activities: { slalom: ['skis'] } },
  ])('rejects conflicting or invalid equipment registrations %o', (definition) => {
    expect(() => createEquipmentRegistry(definition)).toThrow(/equipment/i);
  });
});

function inspection() {
  const model = {
    focus: vi.fn<GearPreview['focus']>(),
    paint: vi.fn<GearPreview['paint']>(),
    zoom: vi.fn<GearPreview['zoom']>(),
    orbit: vi.fn<GearPreview['orbit']>(),
  } satisfies GearPreview;
  const inspect = vi.fn<NonNullable<FlightRuntime['inspectGear']>>(() => Promise.resolve(model));
  return { model, inspect };
}

async function show(locale: Locale = 'en', outfit: Outfit = defaultOutfit) {
  const session = await createLanguageSession({
    saved: locale,
    languages: [locale],
    save: () => true,
  });
  const onChange = vi.fn<(next: Outfit) => boolean>(() => true);
  const { model, inspect } = inspection();
  const view = render(
    <LanguageProvider session={session}>
      <Wardrobe inspect={inspect} outfit={outfit} onChange={onChange} />
    </LanguageProvider>,
  );
  await waitFor(() => expect(model.focus).toHaveBeenCalledWith('suit'));
  return { ...view, user: userEvent.setup(), onChange, model, inspect };
}

describe('Character menu', () => {
  it('shows the trampoline best, handles IME input and reports local-only call signs', async () => {
    const [key] = storageCatalog.settings.achievements;
    vi.stubGlobal('localStorage', {
      getItem: (id: string) =>
        id === key ? JSON.stringify({ activities: { trampolineScore: 735, maxDepthM: 30 } }) : null,
    });
    const session = await createLanguageSession({
      saved: 'zh-CN',
      languages: ['zh-CN'],
      save: () => true,
    });
    const ui = session.snapshot().translator;
    const user = userEvent.setup();
    const save = vi.fn<(next: Profile) => boolean>(() => false);
    const records = vi.fn<() => void>();
    render(
      <LanguageProvider session={session}>
        <Character profile={defaultProfile} onChange={save} onRecords={records} />
      </LanguageProvider>,
    );
    expect(screen.getByText(ui.t('records.trampoline')).nextElementSibling?.textContent).toBe(
      '735',
    );
    const input = screen.getByRole('textbox', { name: labels['zh-CN'].callsign });
    await user.click(input);
    fireEvent.input(input, { target: { value: '云雀' } });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(save).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(save).toHaveBeenCalledExactlyOnceWith({ ...defaultProfile, name: '云雀' });
    expect(screen.getByRole('status').textContent).toBe(ui.t('studio.session'));
    expect(screen.getByRole('heading', { name: 'Ronan Vale' })).toBeDefined();
    await user.click(screen.getByRole('button', { name: ui.t('records.title') }));
    expect(records).toHaveBeenCalledOnce();
  });

  it('retires unavailable pilots without losing the call sign or kit', async () => {
    const session = await createLanguageSession({
      saved: 'en',
      languages: ['en'],
      save: () => true,
    });
    const save = vi.fn<(next: Profile) => boolean>(() => true);
    const { inspect } = inspection();
    const saved = { name: 'Sol', outfit: { ...defaultOutfit, swimsuit: '#127778' } };
    const profile = decodeProfile({ ...saved, characterId: 'kai' });
    expect(profile).toEqual(saved);
    const { container } = render(
      <LanguageProvider session={session}>
        <Character
          profile={profile}
          inspect={inspect}
          onChange={save}
          onRecords={vi.fn<() => void>()}
        />
      </LanguageProvider>,
    );
    await waitFor(() => expect(inspect).toHaveBeenCalledOnce());
    expect(screen.getByRole('heading', { name: 'Ronan Vale' })).toBeDefined();
    expect(container.querySelector('.tf-crew-switch')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it('orbits, zooms and resets the current kit, retiring the old canvas on sport changes and exit', async () => {
    const { container, user, inspect, model, unmount } = await show();
    const canvas = container.querySelector('figure canvas')!;
    const [kit, node, first] = inspect.mock.calls[0]!;
    expect(kit).toBe('air');
    expect(node).toBe(canvas);
    expect(first.aborted).toBe(false);
    expect(canvas.getAttribute('data-ready')).toBe('true');
    fireEvent.keyDown(canvas, { key: 'ArrowRight' });
    expect(model.orbit).toHaveBeenCalledWith(18, 0);
    fireEvent.wheel(canvas, { deltaY: -40 });
    expect(model.zoom).toHaveBeenCalledWith(Math.exp(0.08));
    await user.click(screen.getByRole('radio', { name: 'Helmet' }));
    expect(model.focus).toHaveBeenLastCalledWith('helmet');
    await user.click(screen.getByRole('option', { name: '#a585eb' }));
    expect(model.focus).toHaveBeenCalledTimes(2);
    expect(inspect).toHaveBeenCalledTimes(1);
    fireEvent.doubleClick(canvas);
    expect(model.focus).toHaveBeenCalledTimes(3);
    expect(model.focus).toHaveBeenLastCalledWith('helmet');
    await user.click(screen.getByRole('radio', { name: 'Swimming' }));
    expect(first.aborted).toBe(true);
    expect(inspect.mock.calls[1]![0]).toBe('swim');
    expect(inspect.mock.calls[1]![1]).not.toBe(canvas);
    expect(model.focus).toHaveBeenLastCalledWith('swimsuit');
    unmount();
    expect(inspect.mock.calls[1]![2].aborted).toBe(true);
  });
  it('edits a call sign separately and preserves legacy kit colors across sport resets', async () => {
    const session = await createLanguageSession({
      saved: 'en',
      languages: ['en'],
      save: () => true,
    });
    const user = userEvent.setup();
    const save = vi.fn<(next: Profile) => boolean>(() => true);
    const legacy = { wetsuit: '#112233', mask: '#889944', fins: '#010203' };
    const profile = { ...defaultProfile, outfit: { ...defaultProfile.outfit, ...legacy } };
    const { model, inspect } = inspection();
    const open = vi.fn<() => void>();
    const { container, rerender } = render(
      <LanguageProvider session={session}>
        <Character
          profile={profile}
          onChange={save}
          onWardrobe={open}
          onRecords={vi.fn<() => void>()}
        />
      </LanguageProvider>,
    );
    expect(screen.getByRole('heading', { name: 'Ronan Vale' })).toBeDefined();
    expect(container.querySelector('canvas')).toBeNull();
    const name = screen.getByRole('textbox', { name: 'Call sign' });
    await user.type(name, '  Robin  {Enter}');
    expect(save).toHaveBeenCalledExactlyOnceWith({ ...profile, name: 'Robin' });
    await user.type(name, 'son{Escape}');
    expect(name.getAttribute('value')).toBe('Robin');
    await user.click(screen.getByRole('button', { name: 'Wardrobe' }));
    expect(open).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledOnce();
    const current = () => save.mock.calls.at(-1)![0];
    rerender(
      <LanguageProvider session={session}>
        <Wardrobe inspect={inspect} profile={current()} activity="dive" onChange={save} />
      </LanguageProvider>,
    );
    expect(screen.queryByRole('textbox', { name: 'Call sign' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Freediving' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Swimming', checked: true })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Deep sea', pressed: true })).toBeDefined();
    expect(container.querySelector('figure canvas')?.getAttribute('data-gear')).toBe('swimsuit');
    for (const kit of gearKits.filter((entry) => entry.id !== 'freedive')) {
      await user.click(screen.getByRole('radio', { name: labels.en[kit.id] }));
      for (const slot of kit.slots) {
        await user.click(screen.getByRole('radio', { name: labels.en[slot] }));
        expect(container.querySelector('figure canvas')?.getAttribute('data-gear')).toBe(slot);
        const previous = current();
        await user.click(screen.getByRole('option', { name: '#a585eb' }));
        expect(current()).toEqual({
          ...previous,
          outfit: { ...previous.outfit, [slot]: '#a585eb' },
        });
        expect(model.focus).toHaveBeenLastCalledWith(slot);
        expect(model.paint).toHaveBeenLastCalledWith(current().outfit);
      }
    }
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(current().name).toBe('Robin');
    expect(current().outfit).toMatchObject(legacy);
    expect(current().outfit.goggles).toBe(defaultOutfit.goggles);
    expect(current().outfit.swimsuit).toBe(defaultOutfit.swimsuit);
    for (const slot of ['suit', 'canopy', 'helmet', 'pack'])
      expect(current().outfit[slot]).toBe('#a585eb');
    await user.click(screen.getByRole('radio', { name: 'Swimming' }));
    await user.click(screen.getByRole('button', { name: 'Ember' }));
    expect(current().outfit.swimsuit).toBe('#df3243');
    expect(current().outfit.goggles).toBe('#ffaf3e');
    expect(current().outfit).toMatchObject(legacy);
    expect(current().outfit.helmet).toBe('#a585eb');
  });
  it('changes the whole outfit, edits just the selected item and resets all four', async () => {
    const { user, onChange, container, model } = await show();
    await user.click(screen.getByRole('button', { name: 'Sunrise' }));
    expect(onChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Lagoon' }));
    const lagoon = onChange.mock.calls[0]![0];
    expect(screen.getByRole('button', { name: 'Lagoon' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(screen.getByRole('textbox').getAttribute('value')).toBe(lagoon.suit);
    await user.click(screen.getByRole('radio', { name: 'Canopy' }));
    expect(container.querySelector('figure canvas')?.getAttribute('data-gear')).toBe('canopy');
    await user.click(screen.getByRole('option', { name: '#a585eb' }));
    expect(onChange).toHaveBeenLastCalledWith({ ...lagoon, canopy: '#a585eb' });
    expect(model.paint).toHaveBeenLastCalledWith({ ...lagoon, canopy: '#a585eb' });
    expect(screen.getByText('Custom')).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(onChange).toHaveBeenLastCalledWith(defaultOutfit);
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it('commits a typed color once, rejects malformed input and reports session-only saves', async () => {
    const { user, onChange } = await show('zh-CN');
    onChange.mockReturnValueOnce(false);
    await user.click(screen.getByRole('radio', { name: '头盔' }));
    const input = screen.getByRole('textbox', { name: '头盔 HEX' });
    fireEvent.input(input, { target: { value: '#e3BeAF' } });
    await user.click(input);
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ ...defaultOutfit, helmet: '#e3beaf' });
    expect(document.querySelector('.tf-warning')).not.toBeNull();
    fireEvent.input(input, { target: { value: 'invalid' } });
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('radio', { name: '伞包' }));
    await user.click(screen.getByRole('option', { name: '#383b44' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('option', { name: '#eb354b' }));
    expect(onChange).toHaveBeenLastCalledWith({
      ...defaultOutfit,
      helmet: '#e3beaf',
      pack: '#eb354b',
    });
    expect(document.querySelector('.tf-warning')).toBeNull();
  });

  it('previews every drag and persists only on release', async () => {
    const { model, onChange } = await show();
    const area = screen.getByRole('slider', { name: 'Saturation and brightness' }).parentElement!;
    vi.spyOn(area, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100));
    const mouse = {
      button: 0,
      buttons: 1,
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      clientX: 0,
    };
    fireEvent.pointerDown(area, { ...mouse, clientY: 0 });
    expect(model.paint).toHaveBeenLastCalledWith({ ...defaultOutfit, suit: '#ffffff' });
    fireEvent.pointerMove(document, { ...mouse, clientY: 40 });
    await waitFor(() =>
      expect(model.paint).toHaveBeenLastCalledWith({ ...defaultOutfit, suit: '#999999' }),
    );
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerUp(document, { ...mouse, clientY: 40, buttons: 0 });
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ ...defaultOutfit, suit: '#999999' });
  });

  it('restores the active color set and supports keyboard changes', async () => {
    const { user, onChange } = await show();
    const suit = screen.getByRole('radio', { name: 'Wingsuit' });
    suit.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Canopy' }).getAttribute('aria-checked')).toBe('true');
    const slider = screen.getByRole('slider', { name: 'Hue' });
    slider.focus();
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]![0].canopy).not.toBe(defaultOutfit.canopy);
    expect(onChange.mock.calls[0]![0].suit).toBe(defaultOutfit.suit);
    cleanup();
    await show('en', onChange.mock.calls[0]![0]);
    expect(screen.getByText('Custom')).toBeDefined();
  });

  it('localizes each palette, pilot label and current or archived gear slot', () => {
    for (const locale of LOCALES) {
      const { sets, pilot, wardrobe: clothes, callsign } = labels[locale];
      expect([pilot, clothes, callsign].every((text) => text.trim())).toBe(true);
      expect(new Set(sets).size).toBe(6);
      expect(new Set([labels[locale].ocean, ...sets.slice(1)]).size).toBe(6);
      expect(new Set(gearKits.map(({ id }) => labels[locale][id])).size).toBe(3);
      expect(
        new Set(gearKits.flatMap(({ slots }) => slots.map((id) => labels[locale][id]))).size,
      ).toBe(9);
    }
  });
});
