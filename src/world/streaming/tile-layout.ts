import type { RealEarthTileLoader } from './tile-streamer';
import type { GeoTransform } from '../geo-math';
import {
  DETAIL_ALTITUDE_SWITCH_M,
  DETAIL_CLOSE_ALTITUDE_M,
  DETAIL_COLOR_ZOOM_CLOSE,
  DETAIL_COLOR_ZOOM_HIGH,
  DETAIL_COLOR_ZOOM_LOW,
  DETAIL_DEM_ZOOM,
  DETAIL_FORWARD_BIAS_CLOSE_M,
  DETAIL_FORWARD_BIAS_HIGH_M,
  DETAIL_FORWARD_BIAS_LOW_M,
  DETAIL_RECENTER_CLOSE_M,
  DETAIL_RECENTER_HIGH_M,
  DETAIL_RECENTER_LOW_M,
  DETAIL_WINDOW_CLOSE_M,
  DETAIL_WINDOW_HIGH_M,
  DETAIL_WINDOW_LOW_M,
  FAR_WINDOW_METERS,
  FAR_ZOOM,
  imageryZoom,
  MID_COLOR_ZOOM,
  MID_WINDOW_METERS,
  MID_ZOOM,
  TILE_PX,
} from '../world-constants';

export function pendingDepth(
  loading: ReadonlyMap<string, Promise<Float32Array | null>>,
  z: number,
  x: number,
  y: number,
) {
  if (z <= DETAIL_DEM_ZOOM) return;
  for (let parent = FAR_ZOOM - 1; parent <= DETAIL_DEM_ZOOM; parent++) {
    const scale = 2 ** (z - parent);
    const task = loading.get(`${parent}/${Math.floor(x / scale)}/${Math.floor(y / scale)}`);
    if (task) return task;
  }
  return undefined;
}

const deepWater = new WeakMap<Float32Array, boolean>();
export function isDeepWater(
  loader: Pick<RealEarthTileLoader, 'peekDemCached' | 'isFallbackDem'>,
  z: number,
  x: number,
  y: number,
): boolean {
  if (z <= DETAIL_DEM_ZOOM) return false;
  for (let parent = DETAIL_DEM_ZOOM; parent >= FAR_ZOOM - 1; parent--) {
    const scale = 2 ** (z - parent);
    const heights = loader.peekDemCached(parent, Math.floor(x / scale), Math.floor(y / scale));
    if (!heights || loader.isFallbackDem(heights)) continue;
    let ocean = deepWater.get(heights);
    if (ocean === undefined) {
      ocean = heights.length === TILE_PX * TILE_PX && heights.every((h) => h < -900);
      deepWater.set(heights, ocean);
    }
    return ocean;
  }
  return false;
}

const APPROACH = { window: 4_000, bias: 800, recenter: 500, zoom: 17 } as const;
const CLOSE = {
  window: DETAIL_WINDOW_CLOSE_M,
  bias: DETAIL_FORWARD_BIAS_CLOSE_M,
  recenter: DETAIL_RECENTER_CLOSE_M,
  zoom: DETAIL_COLOR_ZOOM_CLOSE,
} as const;
const LOW = {
  window: DETAIL_WINDOW_LOW_M,
  bias: DETAIL_FORWARD_BIAS_LOW_M,
  recenter: DETAIL_RECENTER_LOW_M,
  zoom: DETAIL_COLOR_ZOOM_LOW,
} as const;
const HIGH = {
  window: DETAIL_WINDOW_HIGH_M,
  bias: DETAIL_FORWARD_BIAS_HIGH_M,
  recenter: DETAIL_RECENTER_HIGH_M,
  zoom: DETAIL_COLOR_ZOOM_HIGH,
} as const;

const MACRO = { window: 920, bias: 0, recenter: 128, zoom: 19 } as const;
const TELEPHOTO = { window: 1_860, bias: 0, recenter: 260, zoom: 18 } as const;
const PORTRAIT = { window: 3_850, bias: 0, recenter: 510, zoom: 17 } as const;
const ESTABLISHING = { window: 6_650, bias: 0, recenter: 835, zoom: 17 } as const;
const WIDE_SURVEY = { ...CLOSE, bias: 0 } as const;

export interface SurveyFootprint {
  x: number;
  z: number;
  width: number;
}
export interface DetailProfile {
  readonly window: number;
  readonly bias: number;
  readonly recenter: number;
  readonly zoom: number;
}

export function takeProfile(spanMeters: number): DetailProfile {
  if (!Number.isFinite(spanMeters) || spanMeters < MACRO.window || spanMeters > HIGH.window)
    throw new RangeError('Capture span must be between 920 and 28000 metres');
  return { window: spanMeters, bias: 0, recenter: spanMeters / 4, zoom: MACRO.zoom };
}

export function detailProfile(
  altitude: number,
  frameWidth = Infinity,
  ground = 0,
  previous?: DetailProfile,
): DetailProfile {
  if (frameWidth <= 520) return MACRO;
  if (frameWidth <= 1_070) return TELEPHOTO;
  if (frameWidth <= 2_120) return PORTRAIT;
  if (frameWidth <= 3_970) return ESTABLISHING;
  if (frameWidth === Infinity) {
    if (altitude - Math.max(0, ground) <= (previous === APPROACH ? 1_250 : 1_000)) return APPROACH;
  } else if (altitude <= DETAIL_CLOSE_ALTITUDE_M) return WIDE_SURVEY;
  return altitude <= DETAIL_CLOSE_ALTITUDE_M
    ? CLOSE
    : altitude <= DETAIL_ALTITUDE_SWITCH_M
      ? LOW
      : HIGH;
}

export function tileLayout(geo: GeoTransform, profile: DetailProfile) {
  const fit = (span: number, tileCount: number, ceiling: number) =>
    Math.min(ceiling, Math.floor(Math.log2(tileCount / (span * geo.normPerMeter))));
  const far = fit(FAR_WINDOW_METERS, 12, FAR_ZOOM);
  const mid = fit(MID_WINDOW_METERS, 10.5, MID_ZOOM);
  const midColor = Math.min(mid + 1, MID_COLOR_ZOOM);
  const detail = fit(profile.window, 11, DETAIL_DEM_ZOOM);
  const detailColor = imageryZoom(geo.latDeg, fit(profile.window, 22, profile.zoom));
  const farDem = [far, far - 1];
  const farColors = [far - 1, far];
  const midColors = farColors.slice();
  if (profile === HIGH && mid > far + 1) midColors.push(mid - 1);
  midColors.push(mid, midColor);
  const detailColors = midColors.slice();
  for (let z = midColor + 1; z <= detailColor; z++) detailColors.push(z);
  return {
    approach: profile === APPROACH,
    cruise: profile === HIGH || profile === LOW,
    flightLead: profile.bias,
    far,
    mid,
    midColor,
    detail,
    detailColor,
    farDem,
    farColors,
    midDem: [mid, ...farDem],
    midColors,
    detailDem: [detail, mid, ...farDem],
    detailColors,
  };
}

export type TileLayout = ReturnType<typeof tileLayout>;
