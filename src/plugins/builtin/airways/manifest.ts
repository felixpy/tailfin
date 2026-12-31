import type { TailfinPlugin } from '@/plugins/sdk';
import { scheduledTraffic } from './routes';

const airways = {
  apiVersion: 1,
  id: 'airways',
  vehicles: {},
  riders: {},
  formations: {
    wedge: {
      slot(i, _count, gap) {
        const rank = Math.ceil(i / 2);
        return [rank * (i % 2 ? -gap : gap), 0, rank * gap];
      },
    },
    trail: { slot: (i, _count, gap) => [0, 0, i * gap] },
    line: { slot: (i, _count, gap) => [Math.ceil(i / 2) * (i % 2 ? -gap : gap), 0, 0] },
    echelon: { slot: (i, _count, gap) => [i * gap, 0, i * gap] },
    diamond: {
      slot(i, _count, gap) {
        const rank = i % 4;
        return [
          (rank === 1 ? -1 : rank === 2 ? 1 : 0) * gap,
          0,
          (Math.floor(i / 4) * 3 + (rank === 0 ? 0 : rank === 3 ? 2 : 1)) * gap,
        ];
      },
    },
  },
  behaviors: {
    'loose-escort': {
      create(seed) {
        const phase = seed % 113;
        return {
          guide({ age, intent }) {
            return { ...intent, altitudeM: intent.altitudeM + 5 * Math.sin(age * 0.18 + phase) };
          },
        };
      },
    },
  },
  worldEvents: {
    crossing: {
      cooldownS: 28,
      encounter({ seed, altitudeM }) {
        if (altitudeM > 13000) return;
        const vehicle = altitudeM < 3900 ? 'sr22t' : seed % 3 ? 'a350-1000' : 'c-17';
        return { kind: 'cross', vehicle, count: vehicle === 'c-17' && seed % 2 ? 3 : 1 };
      },
    },
    'passing-wing': {
      cooldownS: 100,
      encounter({ speedMps, altitudeM, weather }) {
        if (weather === 'imc-storm' || altitudeM > 12600 || speedMps < 85 || speedMps > 250) return;
        const vehicle = speedMps < 119 && altitudeM < 7000 ? 'sr22t' : 'c-17';
        return { kind: 'escort', vehicle, behavior: 'loose-escort', rider: null, durationS: 58 };
      },
    },
  },
  trafficProviders: { airways: scheduledTraffic },
} as const satisfies TailfinPlugin;

export default airways;
