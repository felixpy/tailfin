import { METERS_TO_FEET } from '@/config/constants';
import { REGION_SPAWNS } from '@/config/regions.catalog';
import type { RegionPreset, TeleportLocationInput } from '@/contracts';
import { formatLatLon } from './global-geocoder';
import { findLandmarkById, type LandmarkCategory } from './global-landmarks.catalog';

export const REGION_TO_LANDMARK_ID: Record<RegionPreset, string> = {
  'swiss-alps': 'jungfrau-swiss-alps',
  'norwegian-fjords': 'geirangerfjord',
  'sf-bay': 'golden-gate-sf-bay',
  'open-ocean': 'bora-bora',
};

export const LANDMARK_ID_TO_REGION: Record<string, RegionPreset> = {
  'jungfrau-swiss-alps': 'swiss-alps',
  geirangerfjord: 'norwegian-fjords',
  'golden-gate-sf-bay': 'sf-bay',
  'bora-bora': 'open-ocean',
};

export interface QuickJumpPreset {
  readonly id: string;
  readonly label: string;
  readonly icao?: string;
  readonly region?: string;
  readonly lat: number;
  readonly lon: number;
  readonly headingDeg?: number;
  readonly recommendedAltM?: number;
  readonly category?: LandmarkCategory;
}

const QUICK_JUMP_SPECS: readonly { readonly id: string; readonly label: string }[] = [
  { id: 'jungfrau-swiss-alps', label: 'Alps' },
  { id: 'geirangerfjord', label: 'Fjords' },
  { id: 'golden-gate-sf-bay', label: 'SF Bay' },
  { id: 'guilin-yangshuo', label: 'Guilin' },
  { id: 'mount-everest', label: 'Everest' },
  { id: 'mount-fuji', label: 'Fuji' },
];

export const GLOBAL_QUICK_JUMPS: readonly QuickJumpPreset[] = QUICK_JUMP_SPECS.flatMap((spec) => {
  const lm = findLandmarkById(spec.id);
  if (!lm) return [];
  return [
    {
      id: lm.id,
      label: spec.label,
      ...(lm.icao && { icao: lm.icao }),
      region: lm.region,
      lat: lm.lat,
      lon: lm.lon,
      headingDeg: lm.headingDeg,
      recommendedAltM: lm.recommendedAltM,
      category: lm.category,
    },
  ];
});

export function formatAltitudeLevelMeters(
  meters: number,
  format: (n: number) => string = (n) => n.toLocaleString('en-US'),
): string {
  const exactFt = meters * METERS_TO_FEET;
  if (Math.abs(exactFt - Math.round(exactFt)) < 1e-6 && Math.round(exactFt) % 100 !== 0)
    return format(Math.round(exactFt)) + ' FT';
  const ft = Math.round(exactFt / 100) * 100;
  return ft >= 18000 ? `FL${Math.round(ft / 100)}` : `${format(ft)} FT`;
}

export function buildCompactLocationTag(
  loc: TeleportLocationInput,
  lat: number,
  lon: number,
): string {
  if (loc.regionTag && loc.regionTag.trim().length > 0) return loc.regionTag.trim().toUpperCase();
  const clean = loc.label.trim();
  if (clean.length > 0) return clean.slice(0, 14).toUpperCase();
  return formatLatLon(lat, lon, 1);
}

export function resolveInitialLocationMeta(region: RegionPreset): {
  activeLocationId: string;
  locationLabel: string;
  locationTag: string;
} {
  const lm = findLandmarkById(REGION_TO_LANDMARK_ID[region]);
  const spawn = REGION_SPAWNS[region] ?? REGION_SPAWNS['swiss-alps'];
  if (lm) {
    return {
      activeLocationId: lm.id,
      locationLabel: lm.name,
      locationTag: `${lm.icao} · ${spawn.shortLabel.toUpperCase()}`,
    };
  }
  return {
    activeLocationId: REGION_TO_LANDMARK_ID[region],
    locationLabel: spawn.label,
    locationTag: `${spawn.icao} · ${spawn.shortLabel.toUpperCase()}`,
  };
}

export function buildRegionTeleportInput(region: RegionPreset): TeleportLocationInput {
  const lm = findLandmarkById(REGION_TO_LANDMARK_ID[region]);
  const spawn = REGION_SPAWNS[region] ?? REGION_SPAWNS['swiss-alps'];
  if (lm) {
    return {
      id: lm.id,
      lat: lm.lat,
      lon: lm.lon,
      label: lm.name,
      regionTag: `${lm.icao} · ${spawn.shortLabel.toUpperCase()}`,
      headingDeg: lm.headingDeg,
      recommendedAltM: lm.recommendedAltM,
    };
  }
  return {
    id: REGION_TO_LANDMARK_ID[region],
    lat: 46.58,
    lon: 7.98,
    label: spawn.label,
    regionTag: `${spawn.icao} · ${spawn.shortLabel.toUpperCase()}`,
    headingDeg: 340,
  };
}
