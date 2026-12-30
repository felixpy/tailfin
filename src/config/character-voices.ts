import type { RECORDINGS } from './audio-profiles';

type VoiceCut = readonly [offsetSeconds: number, durationSeconds: number, gain: number];

const athleteCuts = {
  brace: [0.15, 0.396, 0.64],
  push: [0.696, 0.516, 0.54],
  recover: [1.362, 0.616, 0.29],
  rise: [2.128, 1.956, 0.58],
  yip: [4.234, 1.576, 0.57],
  cheer: [5.96, 1.716, 0.59],
  holler: [7.826, 1.896, 0.56],
  chuckle: [9.872, 1.756, 0.49],
  soar: [11.778, 3.091, 0.415],
  thrill: [15.02, 2.556, 0.47],
  laugh: [17.726, 0.891, 0.51],
  victory: [18.767, 1.436, 0.58],
  whoop: [20.353, 1.576, 0.49],
  shortLaugh: [22.079, 0.796, 0.49],
  doubleWhoop: [23.025, 1.156, 0.55],
  shout: [24.331, 0.436, 0.48],
  doubleBreath: [24.917, 0.676, 0.31],
  chuff: [25.743, 0.516, 0.47],
  punch: [26.409, 0.596, 0.62],
} as const satisfies Record<string, VoiceCut>;
export type Effort = keyof typeof athleteCuts;

export interface VoicePack {
  readonly recording: keyof typeof RECORDINGS;
  readonly cuts: Readonly<Record<Effort, VoiceCut>>;
}

export const characterVoices = {
  athlete: { recording: 'reactions', cuts: athleteCuts },
} as const satisfies Record<string, VoicePack>;

export type VoiceId = keyof typeof characterVoices;

export function isVoiceId(value: unknown): value is VoiceId {
  return typeof value === 'string' && Object.hasOwn(characterVoices, value);
}

export function characterVoice(id?: VoiceId): VoicePack {
  return characterVoices[id ?? 'athlete'];
}
