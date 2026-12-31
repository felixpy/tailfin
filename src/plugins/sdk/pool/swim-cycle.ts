import { MathUtils } from 'three/webgpu';
import { strokes, type Stroke } from '@/gameplay/water-sports';

export type Catch = -1 | 0 | 1;
const { damp, lerp, clamp } = MathUtils;
const tau = 2 * Math.PI;
export const crawlCruise = 1.53,
  crawlSprint = 2.36;

export class SwimCycle {
  style: Stroke = 'crawl';
  phase = 0;
  effort = 0;
  catch?: Catch;
  private power = 1;
  private speed = crawlCruise;

  reset() {
    this.phase = this.effort = 0;
    this.power = 1;
    this.speed = crawlCruise;
    delete this.catch;
  }
  change() {
    this.style = strokes[(strokes.indexOf(this.style) + 1) % strokes.length]!;
  }
  advance(h: number, drive: number, sprint: boolean) {
    this.effort = damp(this.effort, clamp(drive, 0, 1), 9.5, h);
    const crawl = this.style === 'crawl',
      fly = this.style === 'butterfly';
    const cruise = crawl ? crawlCruise : fly ? 1.43 : 1.21;
    const peak = crawl ? crawlSprint : fly ? 2.22 : 1.88;
    const pace = sprint ? peak : cruise;
    this.speed = damp(this.speed, pace, 8, h);
    const last = this.phase;
    const frequency = crawl
      ? lerp(0.7, 0.95, MathUtils.inverseLerp(cruise, peak, clamp(this.speed, cruise, peak)))
      : this.speed / (fly ? 2.02 : 2.26);
    const t = last + h * this.effort * frequency;
    this.phase = t % 1;
    if (this.effort > 0.26) {
      if (t >= 1) this.catch = crawl ? 1 : 0;
      else if (crawl && t >= 0.5 && last < 0.5) this.catch = -1;
    }
    const power = crawl
      ? 1 + 0.123 * Math.cos(2 * tau * (t - 0.274))
      : fly
        ? 1 + 0.235 * Math.cos(tau * (t - 0.48)) + 0.17 * Math.cos(2 * tau * (t - 0.05))
        : 1 + 0.242 * Math.cos(tau * (t - 0.535)) + 0.275 * Math.cos(2 * tau * (t - 0.18));
    this.power = damp(this.power, power, 17, h);
    return this.speed * lerp(1, this.power, this.effort);
  }
}
