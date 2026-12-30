import type { TailfinPlugin } from '@/plugins/sdk';

export default {
  apiVersion: 1,
  id: 'northern-pass',
  vehicles: {},
  riders: {},
  formations: {
    staircase: {
      slot: (i, _count, spacing) => [i * spacing, -i * spacing * 0.4, i * spacing * 0.75],
    },
  },
  behaviors: {
    'gentle-bank': {
      create(seed) {
        const phase = ((seed % 100) * Math.PI) / 50;
        return {
          guide({ age, intent }) {
            return { ...intent, headingDeg: intent.headingDeg + Math.sin(age * 0.19 + phase) * 2 };
          },
        };
      },
    },
  },
  worldEvents: {
    'north-patrol': {
      cooldownS: 90,
      encounter({ lat, altitudeM }) {
        if (lat < 60 || altitudeM > 11000) return;
        return {
          kind: 'cross',
          vehicle: 'c-17',
          count: 2,
          pattern: 'staircase',
          behavior: 'gentle-bank',
        };
      },
    },
  },
  trafficProviders: {
    'south-coast': {
      sample({ lat, lon, elapsed }) {
        const longitude = -19.2 + (elapsed * 225) / 49625;
        if (Math.abs(lat - 63.5) > 0.5 || Math.abs(lon - longitude) > 1 || longitude > 180)
          return [];
        return [
          {
            id: 'coastal-1',
            vehicle: 'c-17',
            lat: 63.5,
            lon: longitude,
            altitudeM: 8534,
            headingDeg: 90,
            speedMps: 225,
          },
        ];
      },
    },
  },
} as const satisfies TailfinPlugin;
