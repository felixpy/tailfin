import { characterVoice, type Effort, type VoicePack } from '@/config/character-voices';
import type { VehicleAudioBus } from './index';
import { recording } from './sound-takes';

export type { Effort } from '@/config/character-voices';

const banks = new Map<VoicePack['recording'], ReturnType<typeof recording>>();

function connectPack(pack: VoicePack, ctx: AudioContext) {
  let bank = banks.get(pack.recording);
  if (!bank) {
    bank = recording(pack.recording);
    banks.set(pack.recording, bank);
  }
  return { pack, read: bank(ctx) };
}

export function effortVoice(
  {
    ctx,
    reactionVolume,
    reactionVoice = characterVoice,
  }: Pick<VehicleAudioBus, 'ctx' | 'reactionVolume' | 'reactionVoice'>,
  output: AudioNode,
) {
  let track: ReturnType<typeof connectPack> | undefined;
  let playing: { source: AudioBufferSourceNode; gain: GainNode; weight: number } | undefined;
  let level = 0,
    next = 0;

  function stop() {
    if (!playing) return;
    next = ctx.currentTime + 0.042;
    const { source, gain } = playing;
    playing = undefined;
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.008);
    source.stop(next);
  }

  function update(active: boolean, near: number, cue?: Effort) {
    const volume = reactionVolume?.() ?? 0.72;
    if (!active || volume <= 0 || near <= 0) {
      stop();
      return;
    }
    const pack = reactionVoice();
    if (track?.pack !== pack) {
      stop();
      track = connectPack(pack, ctx);
    }
    const clip = track.read();
    const mix = volume * near;
    if (playing && Math.abs(mix - level) > 0.004) {
      level = mix;
      playing.gain.gain.setTargetAtTime(level * playing.weight, ctx.currentTime, 0.036);
    }
    if (!clip || !cue || ctx.currentTime < next || playing) return;
    const [offset, seconds, weight] = pack.cuts[cue];
    if (clip.duration < offset + seconds) return;
    const source = ctx.createBufferSource(),
      gain = ctx.createGain();
    const rate = 0.972 + Math.random() * 0.053;
    source.buffer = clip;
    source.playbackRate.value = rate;
    level = mix;
    gain.gain.value = level * weight;
    source.connect(gain).connect(output);
    source.addEventListener(
      'ended',
      () => {
        if (playing?.source === source) playing = undefined;
        source.disconnect();
        gain.disconnect();
      },
      { once: true },
    );
    next = ctx.currentTime + seconds / rate + 0.22;
    playing = { source, gain, weight };
    source.start(ctx.currentTime, offset, seconds);
  }
  return { update, stop };
}
