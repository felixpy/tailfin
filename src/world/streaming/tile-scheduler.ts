import {
  isPolarLatitude,
  isValidTileY,
  tileToWorldBounds,
  worldToTileFrac,
  wrapTileX,
  type GeoTransform,
} from '../geo-math';
import type { RealEarthTileLoader } from './tile-streamer';
import type { TileLayout } from './tile-layout';
import {
  FAR_PRIORITY_RADIUS_M,
  FAR_WINDOW_METERS,
  MID_FORWARD_BIAS_M,
  MID_WINDOW_METERS,
} from '../world-constants';

type TileCache = Pick<
  RealEarthTileLoader,
  'getDemCached' | 'getColorCached' | 'retryAt' | 'isDeepWater'
>;

export interface GlobalTileJob {
  readonly geo: GeoTransform;
  readonly z: number;
  readonly x: number;
  readonly y: number;
  readonly needDem: boolean;
  readonly needColor: boolean;
  readonly retryAt: number;
  readonly distSq: number;
  readonly cascade: 'far' | 'mid' | 'detail';
}

interface FlightCorridor {
  readonly x: number;
  readonly z: number;
  readonly lead: number;
  readonly maxDistanceSq: number;
  readonly crossWeight: number;
  readonly alongWeight: number;
}

function corridorDistSq(
  corridor: FlightCorridor,
  tileX: number,
  tileZ: number,
  halfTile: number,
  fwdX: number,
  fwdZ: number,
): number {
  const dx = tileX - corridor.x;
  const dz = tileZ - corridor.z;
  const edgeX = Math.max(0, Math.abs(dx) - halfTile);
  const edgeZ = Math.max(0, Math.abs(dz) - halfTile);
  const fromAircraft = edgeX * edgeX + edgeZ * edgeZ;
  if (fromAircraft === 0) return 0;
  const along = Math.min(corridor.lead, Math.max(0, dx * fwdX + dz * fwdZ));
  const acrossX = Math.max(0, Math.abs(dx - fwdX * along) - halfTile);
  const acrossZ = Math.max(0, Math.abs(dz - fwdZ * along) - halfTile);
  const cross = acrossX * acrossX + acrossZ * acrossZ;
  const forward = fromAircraft * 0.05;
  if (cross + forward > corridor.maxDistanceSq) return Infinity;
  return cross * corridor.crossWeight + forward * corridor.alongWeight;
}

function viewWeightedDistSq(
  tileX: number,
  tileZ: number,
  centerX: number,
  centerZ: number,
  viewDirX: number,
  viewDirZ: number,
): number {
  const dx = tileX - centerX;
  const dz = tileZ - centerZ;
  const dSq = dx * dx + dz * dz;
  const dist = Math.sqrt(dSq);
  if (dist < 1e-3) return 0;
  const cosAngle = (dx * viewDirX + dz * viewDirZ) / dist;
  const weight = 0.885 - 0.565 * cosAngle;
  return dSq * weight;
}

export function visitTileRect(
  geo: GeoTransform,
  z: number,
  centerX: number,
  centerZ: number,
  halfMeters: number,
  visit: (tx: number, ty: number, wrappedX: number) => void,
): void {
  const tl = worldToTileFrac(geo, centerX - halfMeters, centerZ - halfMeters, z);
  const br = worldToTileFrac(geo, centerX + halfMeters, centerZ + halfMeters, z);
  const minTx = Math.floor(Math.min(tl.tx, br.tx));
  const maxTx = Math.floor(Math.max(tl.tx, br.tx));
  const minTy = Math.floor(Math.min(tl.ty, br.ty));
  const maxTy = Math.floor(Math.max(tl.ty, br.ty));

  for (let ty = minTy; ty <= maxTy; ty++) {
    if (!isValidTileY(ty, z)) continue;
    for (let tx = minTx; tx <= maxTx; tx++) {
      const wrappedX = wrapTileX(tx, z);
      visit(tx, ty, wrappedX);
    }
  }
}

function pushRectZoomJobs(params: {
  geo: GeoTransform;
  z: number;
  centerX: number;
  centerZ: number;
  halfMeters: number;
  fwdX: number;
  fwdZ: number;
  wantDem: boolean;
  wantColor: boolean;
  sortBias: number;
  square?: boolean;
  corridor?: FlightCorridor | undefined;
  cascade: GlobalTileJob['cascade'];
  loader: TileCache;
  seen: Set<string>;
  out: GlobalTileJob[];
}): void {
  const {
    geo,
    z,
    centerX,
    centerZ,
    halfMeters,
    fwdX,
    fwdZ,
    wantDem,
    wantColor,
    sortBias,
    corridor,
    cascade,
    loader,
    seen,
    out,
  } = params;

  const now = performance.now();
  visitTileRect(geo, z, centerX, centerZ, halfMeters, (tx, ty, wrappedX) => {
    const key = `${z}/${wrappedX}/${ty}`;
    if (seen.has(key)) return;

    const tb = tileToWorldBounds(geo, z, tx, ty);
    const midX = (tb.minX + tb.maxX) * 0.5;
    const midZ = (tb.minZ + tb.maxZ) * 0.5;
    const distance = corridor
      ? corridorDistSq(corridor, midX, midZ, (tb.maxX - tb.minX) * 0.5, fwdX, fwdZ)
      : params.square
        ? Math.max(Math.abs(midX - centerX), Math.abs(midZ - centerZ)) ** 2
        : viewWeightedDistSq(midX, midZ, centerX, centerZ, fwdX, fwdZ);
    if (!Number.isFinite(distance)) return;
    seen.add(key);

    const demAt =
      wantDem && !loader.getDemCached(z, wrappedX, ty) ? loader.retryAt('dem', key) : Infinity;
    const colorAt =
      wantColor && !loader.getColorCached(z, wrappedX, ty) && !loader.isDeepWater(z, wrappedX, ty)
        ? loader.retryAt('color', key)
        : Infinity;
    const needDem = demAt <= now;
    const needColor = colorAt <= now;
    if (!needDem && !needColor) return;

    out.push({
      geo,
      z,
      x: wrappedX,
      y: ty,
      needDem,
      needColor,
      retryAt: Math.min(demAt, colorAt),
      distSq: distance + sortBias,
      cascade,
    });
  });
}

export const FAR_JOB_LIMIT = 32;
export const MID_JOB_LIMIT = 40;

export function collectFarTileJobs(
  geo: GeoTransform,
  centerX: number,
  centerZ: number,
  viewDirX: number,
  viewDirZ: number,
  loader: TileCache,
  layout: TileLayout,
  innerPriorityOnly: boolean,
): GlobalTileJob[] {
  if (isPolarLatitude(geo.latDeg)) return [];
  const out: GlobalTileJob[] = [];
  const seen = new Set<string>();
  const fullHalfM = FAR_WINDOW_METERS * 0.5;

  pushRectZoomJobs({
    geo,
    z: layout.far - 1,
    square: layout.cruise && innerPriorityOnly,
    centerX,
    centerZ,
    halfMeters: fullHalfM,
    fwdX: viewDirX,
    fwdZ: viewDirZ,
    wantDem: true,
    wantColor: true,
    sortBias: 0,
    cascade: 'far',
    loader,
    seen,
    out,
  });

  if (innerPriorityOnly) {
    out.sort((a, b) => a.distSq - b.distSq);
    return out;
  }

  pushRectZoomJobs({
    geo,
    z: layout.far,
    centerX,
    centerZ,
    halfMeters: FAR_PRIORITY_RADIUS_M,
    fwdX: viewDirX,
    fwdZ: viewDirZ,
    wantDem: true,
    wantColor: true,
    sortBias: 1.5e9,
    cascade: 'far',
    loader,
    seen,
    out,
  });
  pushRectZoomJobs({
    geo,
    z: layout.far,
    centerX,
    centerZ,
    halfMeters: fullHalfM,
    fwdX: viewDirX,
    fwdZ: viewDirZ,
    wantDem: true,
    wantColor: true,
    sortBias: 4.5e9,
    cascade: 'far',
    loader,
    seen,
    out,
  });

  out.sort((a, b) => a.distSq - b.distSq);
  return out.slice(0, FAR_JOB_LIMIT);
}

function nextBatch(jobs: GlobalTileJob[], limit: number): GlobalTileJob[] {
  jobs.sort((a, b) => a.distSq - b.distSq);
  if (jobs.length <= limit || !jobs.some((job) => job.retryAt > 0)) return jobs.slice(0, limit);

  const retries = jobs.filter((job) => job.retryAt > 0).toSorted((a, b) => a.retryAt - b.retryAt);
  const reserved = Math.min(retries.length, Math.ceil(limit / 4));
  const fresh = jobs.filter((job) => job.retryAt === 0).slice(0, limit - reserved);
  return fresh.concat(retries.slice(0, limit - fresh.length));
}

export function collectMidTileJobs(
  geo: GeoTransform,
  centerX: number,
  centerZ: number,
  viewDirX: number,
  viewDirZ: number,
  loader: TileCache,
  layout: TileLayout,
  aircraftX = centerX - viewDirX * MID_FORWARD_BIAS_M,
  aircraftZ = centerZ - viewDirZ * MID_FORWARD_BIAS_M,
  overviewPairs = 0,
): GlobalTileJob[] {
  if (isPolarLatitude(geo.latDeg)) return [];
  const out: GlobalTileJob[] = [];
  const seen = new Set<string>();
  const halfM = MID_WINDOW_METERS * 0.5;
  const corridor = layout.cruise
    ? {
        x: aircraftX,
        z: aircraftZ,
        lead: MID_FORWARD_BIAS_M,
        maxDistanceSq: Infinity,
        crossWeight: 1,
        alongWeight: 1,
      }
    : undefined;

  pushRectZoomJobs({
    geo,
    z: layout.mid,
    centerX,
    centerZ,
    halfMeters: halfM,
    fwdX: viewDirX,
    fwdZ: viewDirZ,
    wantDem: true,
    wantColor: true,
    sortBias: 0,
    corridor,
    cascade: 'mid',
    loader,
    seen,
    out,
  });

  pushRectZoomJobs({
    geo,
    z: layout.midColor,
    centerX,
    centerZ,
    halfMeters: halfM,
    fwdX: viewDirX,
    fwdZ: viewDirZ,
    wantDem: false,
    wantColor: true,
    sortBias: 1.1e8,
    corridor,
    cascade: 'mid',
    loader,
    seen,
    out,
  });

  const jobs = nextBatch(out, MID_JOB_LIMIT);
  if (!overviewPairs || layout.flightLead <= MID_FORWARD_BIAS_M) return jobs;

  const flanks = Math.min(8, overviewPairs);
  const limit = MID_JOB_LIMIT + flanks;
  const z = layout.mid - 1;
  const fringe = z > layout.far ? Math.min(12, 2 * (overviewPairs - flanks)) : 0;
  const parents: GlobalTileJob[] = [];
  const { tx, ty } = worldToTileFrac(geo, aircraftX, aircraftZ, layout.mid);
  const half = 2 ** (layout.mid - 1);
  const selected = new Set(jobs);
  const now = performance.now();
  for (const job of out) {
    if (jobs.length >= limit && parents.length >= fringe) break;
    if (selected.has(job) || job.z !== layout.mid || !job.needColor) continue;
    const dx = wrapTileX(job.x + 0.5 - tx + half, layout.mid) - half;
    if (dx * viewDirX + (job.y + 0.5 - ty) * viewDirZ <= 0) continue;
    if (jobs.length < limit) jobs.push(job);
    if (parents.length >= fringe) continue;
    const x = job.x >> 1;
    const y = job.y >> 1;
    const key = `${z}/${x}/${y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (loader.getColorCached(z, x, y) || loader.isDeepWater(z, x, y)) continue;
    const retryAt = loader.retryAt('color', key);
    if (retryAt > now) continue;
    parents.push({ ...job, z, x, y, needDem: false, retryAt });
  }
  return jobs.concat(parents);
}

export function collectDetailTileJobs(
  geo: GeoTransform,
  centerX: number,
  centerZ: number,
  viewDirX: number,
  viewDirZ: number,
  windowMeters: number,
  loader: TileCache,
  layout: TileLayout,
  aircraftX = centerX - viewDirX * layout.flightLead,
  aircraftZ = centerZ - viewDirZ * layout.flightLead,
): GlobalTileJob[] {
  if (isPolarLatitude(geo.latDeg)) return [];
  const out: GlobalTileJob[] = [];
  const seen = new Set<string>();
  const halfM = windowMeters * 0.5;

  for (let z = layout.detail; z <= layout.detailColor; z++) {
    const nearOnly = layout.approach && z === layout.detailColor && z > layout.detail + 1;
    const levels = layout.approach || layout.cruise ? z - layout.detail : 0;
    const corridor = layout.flightLead
      ? {
          x: aircraftX,
          z: aircraftZ,
          lead: layout.flightLead * (layout.cruise ? 1.65 : 1),
          maxDistanceSq: nearOnly ? halfM * halfM * 0.25 : Infinity,
          crossWeight: 4 ** levels,
          alongWeight: (layout.cruise ? 0.1 : 1) * 3 ** levels,
        }
      : undefined;
    pushRectZoomJobs({
      geo,
      z,
      centerX,
      centerZ,
      halfMeters: halfM,
      fwdX: viewDirX,
      fwdZ: viewDirZ,
      wantDem: z === layout.detail,
      wantColor: true,
      sortBias: (z - layout.detail) * (corridor ? 1 : halfM * halfM * 0.06),
      corridor,
      cascade: 'detail',
      loader,
      seen,
      out,
    });
  }

  return nextBatch(out, 44);
}
