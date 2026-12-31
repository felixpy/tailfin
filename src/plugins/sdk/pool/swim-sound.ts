import type { StepSampler } from '../footfalls';
import { recording } from '../sound-takes';
import type { Stroke } from '@/gameplay/water-sports';
import type { Catch } from './swim-cycle';

const strokes = [
  [0.09, 0.68],
  [0.86, 0.68],
  [1.63, 0.86],
  [2.58, 0.9],
  [3.57, 1.944],
  [5.604, 1.074],
  [6.768, 0.696],
] as const;
const take = recording('swimming');
export const wetSteps: StepSampler = (ctx) => {
  const read = take(ctx);
  const weight = [0.522, 0.493, 0.571, 0.42, 0.482, 0.589, 0.561, 0.526];
  const last = [0, 0];
  return (surface, side) => {
    if (surface !== 'stone' && surface !== 'glass' && surface !== 'tile') return;
    const clip = read();
    if (!clip || clip.duration < 11.06) return;
    const foot = side > 0 ? 1 : 0;
    const position = (last[foot]! + 1 + Math.floor(Math.random() * 3)) % 4;
    last[foot] = position;
    const i = position * 2 + foot;
    return {
      clip,
      offset: 7.554 + i * 0.45,
      duration: 0.36,
      gain: weight[i]! * (surface === 'glass' ? 0.89 : 1),
    };
  };
};
export function swimSound(
  ctx: AudioContext,
  events: Set<AudioBufferSourceNode>,
  hall: AudioNode,
  submerged: AudioNode,
) {
  const read = take(ctx);
  function play(index: number, route: AudioNode, amount: number, pan: number, rate: number) {
    const clip = read();
    if (!clip) return false;
    const [offset, seconds] = strokes[index]!;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain(),
      stereo = ctx.createStereoPanner();
    source.buffer = clip;
    source.playbackRate.value = rate * (0.944 + 0.116 * Math.random());
    gain.gain.value = amount;
    stereo.pan.value = pan;
    source.connect(stereo).connect(gain).connect(route);
    events.add(source);
    source.addEventListener(
      'ended',
      () => {
        source.disconnect();
        gain.disconnect();
        stereo.disconnect();
        events.delete(source);
      },
      { once: true },
    );
    source.start(ctx.currentTime, offset, seconds);
    return true;
  }
  return {
    splash(power: number) {
      return play(4, submerged, 0.549 + 0.327 * power, 0, 1.1 - 0.2 * power);
    },
    cross(down: boolean) {
      return play(down ? 5 : 6, submerged, down ? 0.243 : 0.348, 0, down ? 0.87 : 1.04);
    },
    stroke(style: Stroke, side: Catch, power: number, under: boolean) {
      const index = style === 'crawl' ? (side > 0 ? 0 : 1) : style === 'breast' ? 2 : 3;
      return play(
        index,
        hall,
        (index === 3 ? 0.674 : 0.358) * power * (under ? 0.31 : 1),
        side * 0.556,
        0.908 + power * 0.17,
      );
    },
  };
}
