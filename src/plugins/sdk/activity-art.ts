export const activityArtIds = [
  'wingsuit',
  'skydive',
  'swing',
  'bungee',
  'pool',
  'promenade',
  'bridge-sky-gate',
  'bridge-corona',
  'bridge-nadir',
  'dive',
  'quarters',
  'quarters-sky-gate',
  'quarters-corona',
  'quarters-nadir',
  'elevator',
] as const;

export function activityArt(id: string) {
  return 'activities/' + id + '.webp';
}
