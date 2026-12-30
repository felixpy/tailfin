import type { VoiceId } from '@/config/character-voices';

interface Character {
  readonly id: string;
  readonly name: string;
  readonly swimmer: `pool/${string}.glb`;
  readonly goggles: { drop: number; depth: number; length: number; width: number };
  readonly voiceId: VoiceId;
}

export const characters = [
  {
    id: 'ronan',
    name: 'Ronan Vale',
    swimmer: 'pool/ronan.glb',
    voiceId: 'athlete',
    goggles: { drop: 0.014, depth: 0.009, length: 1.088, width: 0.99 },
  },
] as const satisfies readonly Character[];

export type CharacterId = (typeof characters)[number]['id'];
export const platformGoggles = 'pool/goggles.glb';

export function characterFor(id?: unknown) {
  return characters.find((pilot) => pilot.id === id) ?? characters[0];
}
