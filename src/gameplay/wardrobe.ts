import { isVoiceId } from '@/config/character-voices';
import { characters } from './characters';
import type { Outfit, Profile } from './aircraft-action';

export type { Outfit, Profile } from './aircraft-action';

const colors = {
  suit: '#ff710d',
  canopy: '#ff881d',
  helmet: '#f0f2ef',
  pack: '#383b44',
  swimsuit: '#2a606f',
  goggles: '#6dd3d5',
  wetsuit: '#19525f',
  mask: '#7ac7cd',
  fins: '#36acaa',
} satisfies Required<Outfit>;

export const gearKits = [
  { id: 'air', slots: ['suit', 'canopy', 'helmet', 'pack'] },
  { id: 'swim', slots: ['swimsuit', 'goggles'] },
  { id: 'freedive', slots: ['wetsuit', 'mask', 'fins'] },
] as const satisfies readonly { id: string; slots: readonly (keyof Outfit)[] }[];

export type KitId = (typeof gearKits)[number]['id'];
export type GearSubject = KitId | 'character' | 'platform';
export type GearPart = keyof Outfit | 'portrait';

export interface EquipmentDefinition {
  readonly slots?: Readonly<Record<string, string>>;
  readonly kits?: readonly { readonly id: string; readonly slots: readonly string[] }[];
  readonly activities?: Readonly<Record<string, string | readonly string[]>>;
}

const standard: EquipmentDefinition = {
  kits: gearKits,
  activities: {
    wingsuit: 'air',
    skydive: 'air',
    bungee: ['suit', 'helmet', 'pack'],
    pool: 'swim',
    dive: 'swim',
    freedive: 'freedive',
  },
};

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
export function limitName(text: string) {
  let length = 0;
  let count = 0;
  for (const { segment } of graphemes.segment(text)) {
    if (++count > 24 || length + segment.length > 256) break;
    length += segment.length;
  }
  return text.slice(0, length);
}

export function profileName(value: unknown) {
  if (typeof value !== 'string') return '';
  const cleaned = value
    .normalize('NFC')
    .replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, '')
    .trim();
  return limitName(cleaned).trimEnd();
}

function field(raw: unknown, id: string): unknown {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw) && Object.hasOwn(raw, id)
    ? Reflect.get(raw, id)
    : undefined;
}

function validColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
}

function checkId(id: string, duplicate: boolean) {
  if (!/^[a-z][a-z0-9-]*$/.test(id) || Object.hasOwn(Object.prototype, id) || id === 'prototype')
    throw new Error('Invalid equipment id ' + id);
  if (duplicate) throw new Error('Duplicate equipment id ' + id);
}

export function createEquipmentRegistry(...extensions: readonly EquipmentDefinition[]) {
  const definitions = [standard, ...extensions];
  const defaults: Required<Outfit> & Record<string, string> = { ...colors };
  const kits = new Map<string, readonly string[]>();
  const activities = new Map<string, readonly string[]>();
  function parts(ids: readonly string[]) {
    if (!ids.length || new Set(ids).size !== ids.length)
      throw new Error('Equipment needs a nonempty list of distinct slots');
    for (const id of ids)
      if (!Object.hasOwn(defaults, id)) throw new Error('Unknown equipment slot ' + id);
    return Object.freeze([...ids]);
  }
  for (const { slots } of definitions) {
    for (const [id, color] of Object.entries(slots ?? {})) {
      checkId(id, Object.hasOwn(defaults, id));
      if (!validColor(color)) throw new Error('Invalid equipment color for ' + id);
      defaults[id] = color.toLowerCase();
    }
  }
  for (const definition of definitions) {
    for (const { id, slots } of definition.kits ?? []) {
      checkId(id, kits.has(id));
      kits.set(id, parts(slots));
    }
  }
  for (const definition of definitions) {
    for (const [id, binding] of Object.entries(definition.activities ?? {})) {
      checkId(id, activities.has(id));
      const slots = typeof binding === 'string' ? kits.get(binding) : parts(binding);
      if (!slots) throw new Error('Unknown equipment kit for ' + id);
      activities.set(id, slots);
    }
  }
  const defaultOutfit = Object.freeze(defaults);
  const defaultProfile = Object.freeze({ name: '', outfit: defaultOutfit });
  function decodeOutfit(raw: unknown): Profile['outfit'] {
    const outfit = { ...defaultOutfit };
    for (const slot of Object.keys(defaultOutfit)) {
      const value = field(raw, slot);
      if (validColor(value)) outfit[slot] = value.toLowerCase();
    }
    return outfit;
  }
  function decodeProfile(raw: unknown): Profile {
    const voiceId = field(raw, 'voiceId');
    const characterId = characters.find((p) => p.id === field(raw, 'characterId'))?.id;
    return {
      name: profileName(field(raw, 'name')),
      ...(characterId && { characterId }),
      ...(isVoiceId(voiceId) && { voiceId }),
      outfit: decodeOutfit(field(raw, 'outfit') ?? raw),
    };
  }
  return {
    defaultOutfit,
    defaultProfile,
    decodeOutfit,
    decodeProfile,
    slotsFor: (activity: string) => activities.get(activity) ?? [],
    kit: (id: string) => kits.get(id),
  };
}

export const wardrobe = createEquipmentRegistry();
export const { defaultOutfit, defaultProfile, decodeOutfit, decodeProfile } = wardrobe;
