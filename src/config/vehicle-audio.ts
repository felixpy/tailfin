import type { VoicePack } from './character-voices';

export interface VehicleAudioBus {
  readonly ctx: AudioContext;
  readonly output: AudioNode;
  readonly pinkBuffer: AudioBuffer;
  readonly brownBuffer: AudioBuffer;
  readonly whiteBuffer: AudioBuffer;
  readonly reactionVolume?: () => number;
  readonly reactionVoice?: () => VoicePack;
}

export interface VehicleSound {
  readonly kind: 'plugin';
  readonly distanceM: number;
  readonly sheltered?: boolean;
  connect(bus: VehicleAudioBus): {
    update(paused: boolean): void;
    dispose(): void;
  };
}
