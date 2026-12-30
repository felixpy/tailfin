import { withBaseUrl } from '@engine/core/asset-url';
import { shipNames } from '@/plugins/sdk/orbital-names';

const parks = ['sky-gate', 'corona', 'nadir'] as const;
export type Park = (typeof parks)[number];
export const parkAltitudeM = {
  'sky-gate': 12_000,
  corona: 10_500,
  nadir: 11_500,
} as const satisfies Record<Park, number>;
export const stations = parks.map((id) => ({
  code: shipNames[id].code,
  id,
  name: shipNames[id].name,
  altitudeM: parkAltitudeM[id],
}));

export function parkStops(durationS: number) {
  return stations.map((stop) => ({
    ...stop,
    durationS,
    image: withBaseUrl('/assets/plugins/skypark/' + stop.id + '/hangar.webp'),
  }));
}

export class ParkChoice {
  index = 0;
  selected = false;
  private held = 0;
  get stop() {
    return stations[this.index]!;
  }
  reset() {
    this.index = this.held = 0;
    this.selected = false;
  }
  choose(id: string) {
    const i = stations.findIndex((s) => s.id === id);
    if (i < 0) return false;
    this.index = i;
    this.selected = true;
    return true;
  }
  select(direction: number) {
    if (direction === 0) return false;
    const first = direction < 0 ? stations.length - 1 : 0;
    const i = this.selected
      ? (stations.length + this.index + Math.sign(direction)) % stations.length
      : first;
    return this.choose(stations[i]!.id);
  }
  steer(value: number, walking: boolean) {
    if (Math.abs(value) < 0.24) this.held = 0;
    if (walking) return Math.sign(value) === this.held ? 0 : value;
    if (Math.abs(value) >= 0.54 && Math.sign(value) !== this.held) {
      this.held = Math.sign(value);
      this.select(this.held);
    }
    return 0;
  }
}
