import { createGlobalGeoTransform, isPolarLatitude, isValidTileY, wrapTileX } from '../geo-math';
import type { CityMesh } from './city-geometry';

export const CITY_ZOOM = 14;
export interface BlockTile {
  detailed?: boolean;
  key: string;
  meters: number;
  x: number;
  z: number;
}
export type BlockResult = {
  key: string;
  meters: number;
  mesh: CityMesh | null;
  detailed?: boolean;
  infill?: CityMesh;
};

export function cityProjection(lat: number, lon: number) {
  if (isPolarLatitude(lat) || Math.abs(lat) > 74) return null;
  const geo = createGlobalGeoTransform(lat, lon);
  const n = 2 ** CITY_ZOOM;
  const meters = 1 / (geo.normPerMeter * n);
  return { mx: geo.normX0 * n, my: geo.normY0 * n, meters };
}
export function cityWindow(
  projection: NonNullable<ReturnType<typeof cityProjection>>,
  focusX: number,
  focusZ: number,
) {
  const { mx, my, meters } = projection;
  const cx = mx + focusX / meters,
    cy = my + focusZ / meters;
  const tiles: BlockTile[] = [];
  for (let dz = -2; dz <= 2; dz++) {
    const ty = Math.floor(cy) + dz;
    if (!isValidTileY(ty, CITY_ZOOM)) continue;
    for (let dx = -2; dx <= 2; dx++) {
      const tx = Math.floor(cx) + dx;
      if ((tx + 0.5 - cx) ** 2 + (ty + 0.5 - cy) ** 2 > 4.95) continue;
      tiles.push({
        key: [CITY_ZOOM, wrapTileX(tx, CITY_ZOOM), ty].join('/'),
        x: (tx - mx) * meters,
        z: (ty - my) * meters,
        meters,
      });
    }
  }
  const priority = (v: BlockTile) =>
    (v.x + 0.5 * meters - focusX) ** 2 + (v.z + 0.5 * meters - focusZ) ** 2;
  return tiles.toSorted((a, b) => priority(a) - priority(b)).slice(0, 13);
}
