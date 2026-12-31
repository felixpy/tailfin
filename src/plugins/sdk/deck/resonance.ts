import type { VehicleSound } from '../index';
type Cue = 'switch' | 'latch' | 'wake';
export type Sound = (cue: Cue) => void;

type Note = readonly [from: number, to: number, hiss: number, duration: number, gain: number];
const timbres: Record<Cue, Note> = {
  switch: [788, 317, 0.76, 0.11, 0.084],
  latch: [823, 54, 0.82, 0.22, 0.11],
  wake: [82, 147, 0.29, 1.29, 0.16],
};
function synth(ctx: AudioContext, key: Cue) {
  const [f, end, hiss, len, vol] = timbres[key];
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.ceil((len + 0.19) * rate), rate);
  const a = buffer.getChannelData(0);
  const wake = key === 'wake';
  let phase = 0,
    noise = 0,
    tail = 0;
  const echo = Math.round(rate * 0.071);
  for (let i = 0; i < a.length; i++) {
    const t = i / rate;
    const r = Math.min(1, t / len);
    const rateFactor = wake ? r : 1 - Math.exp(-r * 12);
    phase += ((f + (end - f) * rateFactor) * Math.PI * 2) / rate;
    const wave = Math.sin(phase) + 0.31 * Math.sin(phase * 1.83);
    const white = Math.random() * 2 - 1;
    noise += (white - noise) * (0.54 - 0.41 * r);
    const h = wake ? 1.25 * r : Math.exp(-r * 5.35);
    const decay = Math.min(1, t * 320) * Math.min(1, 15 * (1 - r)) * h;
    const amp =
      vol * decay * ((1 - hiss) * wave + hiss * (noise * 1.85 + white * Math.exp(-58 * r)));
    tail += ((a[i - echo] ?? 0) - tail) * 0.33;
    a[i] = amp + tail * 0.19;
  }
  return buffer;
}
export function resonance(base?: VehicleSound) {
  let play: Sound | undefined;
  const cue: Sound = (key) => play?.(key);
  const sound: VehicleSound = {
    kind: 'plugin',
    get sheltered() {
      return base?.sheltered ?? true;
    },
    get distanceM() {
      return base?.distanceM ?? 0;
    },
    connect(bus) {
      const original = base?.connect(bus);
      const { ctx, output } = bus;
      const voices = new Set<AudioBufferSourceNode>();
      const clips = new Map<Cue, AudioBuffer>();
      let muted = false;
      const end = () => {
        for (const v of voices) v.stop();
        voices.clear();
      };
      const note: Sound = (id) => {
        if (muted || voices.size >= 8) return;
        const voice = ctx.createBufferSource();
        const clip = clips.get(id) ?? synth(ctx, id);
        clips.set(id, clip);
        voice.buffer = clip;
        voice.playbackRate.value = 0.973 + 0.054 * Math.random();
        voice.connect(output);
        voices.add(voice);
        voice.addEventListener(
          'ended',
          () => {
            voice.disconnect();
            voices.delete(voice);
          },
          { once: true },
        );
        voice.start();
      };
      play = note;
      return {
        update(paused) {
          original?.update(paused);
          if (!muted && paused) end();
          muted = paused;
        },
        dispose() {
          if (play === note) play = undefined;
          end();
          original?.dispose();
        },
      };
    },
  };
  return { cue, sound };
}
