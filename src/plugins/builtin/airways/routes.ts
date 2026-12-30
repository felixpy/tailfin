import { KT_TO_MPS, type TrafficProvider, type TrafficTrack } from '@/plugins/sdk';

const metersPerDegree = 111_195;
const wrap = (n: number, span: number) => ((n % span) + span) % span;

export const scheduledTraffic: TrafficProvider = {
  sample({ lat, lon, elapsed, level }) {
    const tracks: TrafficTrack[] = [];
    const center = Math.round(lat * 5);
    for (let lane = center - 2; lane <= center + 2; lane++) {
      if (level === 'low' && lane % 2) continue;
      const latitude = lane / 5;
      if (Math.abs(latitude) >= 86) continue;
      const circumference = 360 * metersPerDegree * Math.cos((latitude * Math.PI) / 180);
      const count = Math.round(circumference / 86000);
      const direction = lane % 2 ? 1 : -1;
      const phase = wrap(lane * 0.618033989, 1);
      const transport = Math.abs(lane % 3) === 1;
      const speedMps = (transport ? 450 : 488) * KT_TO_MPS;
      const spacing = circumference / count;
      const streams = level === 'high' ? 2 : 1;
      for (let stream = 0; stream < streams; stream++) {
        const progress = phase + stream / 2 + (direction * speedMps * elapsed) / spacing;
        const nearest = Math.round((lon / 360) * count - progress);
        const slot = wrap(nearest, count);
        tracks.push({
          id: [lane, stream, slot].join('-'),
          vehicle: transport ? 'c-17' : 'a350-1000',
          lat: latitude,
          lon: wrap(((slot + progress) * 360) / count + 180, 360) - 180,
          altitudeM: (transport ? 8534 : 10668) + (direction === 1 ? 305 : 0),
          headingDeg: direction === 1 ? 90 : 270,
          speedMps,
        });
      }
    }
    return tracks;
  },
};
