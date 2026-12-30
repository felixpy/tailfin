import type { AtlasBackingBuffers } from './atlas-buffers';
import { rebuildCascadeSynchronously, type CascadeSlot } from './cascade-state';
import type { TileLayout } from './tile-layout';
import {
  isPolarLatitude,
  tileToWorldBounds,
  worldToTileFrac,
  type GeoTransform,
} from '../geo-math';
import {
  collectDetailTileJobs,
  collectFarTileJobs,
  collectMidTileJobs,
  FAR_JOB_LIMIT,
  MID_JOB_LIMIT,
  visitTileRect,
  type GlobalTileJob,
} from './tile-scheduler';
import type { RealEarthTileLoader } from './tile-streamer';
import {
  BASE_FETCH_TIMEOUT_MS,
  DETAIL_FETCH_TIMEOUT_MS,
  READY_RACE_TIMEOUT_MS,
} from '../world-constants';

export interface CascadePumperDeps {
  readonly tileLoader: RealEarthTileLoader;
  readonly buffers: AtlasBackingBuffers;
  readonly farSlot: CascadeSlot;
  readonly midSlot: CascadeSlot;
  readonly detailSlot: CascadeSlot;
  readonly getGeo: () => GeoTransform;
  readonly getActiveEpoch: () => number;
  readonly isDisposed: () => boolean;
  readonly getLayout: () => TileLayout;
  readonly cancelStagingForSlot: (slot: CascadeSlot) => void;
}

export interface CascadePumper {
  readonly stats: {
    baseTilesTotal: number;
    baseTilesLoaded: number;
    farTilesPending: number;
    detailTilesLoaded: number;
    detailTilesPending: number;
  };
  resetForOrigin(): void;
  pumpCascade(
    slot: CascadeSlot,
    focusX: number,
    focusZ: number,
    fwdX: number,
    fwdZ: number,
    snapStep: number,
    forceRecenter: boolean,
  ): void;
  preloadOriginAsync(
    epoch: number,
    fwdX: number,
    fwdZ: number,
    aircraftX?: number,
    aircraftZ?: number,
  ): Promise<void>;
  dispose(): void;
}

export function snapCoord(v: number, step: number): number {
  return Math.round(v / step) * step;
}

function overlapsTile(slot: CascadeSlot, geo: GeoTransform, job: GlobalTileJob): boolean {
  const { tx, ty } = worldToTileFrac(geo, slot.targetCenterX, slot.targetCenterZ, job.z);
  const n = 2 ** job.z;
  const half = 0.5 * (1 + slot.windowMeters * geo.normPerMeter * n);
  const dx = Math.abs(tx - job.x - 0.5);
  return Math.min(dx, n - dx) <= half && Math.abs(ty - job.y - 0.5) <= half;
}

export function overviewSpan(
  slot: Pick<CascadeSlot, 'targetCenterX' | 'targetCenterZ' | 'windowMeters'>,
  geo: GeoTransform,
  loader: Pick<RealEarthTileLoader, 'peekDemCached' | 'peekColorCached'>,
  zoom: number,
) {
  const { targetCenterX: x, targetCenterZ: z, windowMeters } = slot;
  let half = windowMeters * 0.5;
  visitTileRect(geo, zoom, x, z, half, (tx, ty, key) => {
    if (loader.peekDemCached(zoom, key, ty) && loader.peekColorCached(zoom, key, ty)) return;
    const b = tileToWorldBounds(geo, zoom, tx, ty);
    half = Math.min(half, Math.max(b.minX - x, x - b.maxX, b.minZ - z, z - b.maxZ));
  });
  return half * 2 < windowMeters && half >= windowMeters * 0.16
    ? Math.floor(half * 2) - 2
    : windowMeters;
}

export function createCascadePumper(deps: CascadePumperDeps): CascadePumper {
  const { tileLoader, buffers, farSlot, midSlot, detailSlot } = deps;
  const queuedKeys = new Set<string>();
  const stats = {
    baseTilesTotal: 0,
    baseTilesLoaded: 0,
    farTilesPending: 0,
    detailTilesLoaded: 0,
    detailTilesPending: 0,
  };

  const enqueueJobs = (
    jobs: readonly GlobalTileJob[],
    epoch: number,
    timeoutMs: number,
    allowFallback: boolean,
  ): Promise<unknown>[] => {
    const promises: Promise<unknown>[] = [];
    for (const job of jobs) {
      const baseKey = `${job.z}/${job.x}/${job.y}`;

      const launch = (kind: 'dem' | 'col') => {
        const key = `${kind}:${baseKey}`;
        if (queuedKeys.has(key)) return;
        queuedKeys.add(key);
        if (job.cascade === 'far') {
          stats.farTilesPending += 1;
          stats.baseTilesTotal += 1;
        } else stats.detailTilesPending += 1;

        const req =
          kind === 'dem'
            ? tileLoader.loadDemTile(job.geo, job.z, job.x, job.y, timeoutMs, allowFallback)
            : tileLoader.loadColorTile(job.geo, job.z, job.x, job.y, timeoutMs, allowFallback);

        promises.push(
          req
            .then((res) => {
              if (deps.isDisposed() || epoch !== deps.getActiveEpoch() || res === null) return;
              if (job.cascade === 'far') stats.baseTilesLoaded += 1;
              else stats.detailTilesLoaded += 1;
              const layout = deps.getLayout();
              const geo = deps.getGeo();
              const invalidate = (slot: CascadeSlot, zooms: readonly number[]) => {
                if (!zooms.includes(job.z) || !overlapsTile(slot, geo, job)) return;
                if (kind === 'dem') slot.dirty = true;
                else slot.colorDirty = true;
              };
              invalidate(detailSlot, kind === 'dem' ? layout.detailDem : layout.detailColors);
              invalidate(midSlot, kind === 'dem' ? layout.midDem : layout.midColors);
              invalidate(farSlot, kind === 'dem' ? layout.farDem : layout.farColors);
            })
            .finally(() => {
              if (epoch !== deps.getActiveEpoch()) return;
              if (job.cascade === 'far') {
                stats.farTilesPending = Math.max(0, stats.farTilesPending - 1);
              } else {
                stats.detailTilesPending = Math.max(0, stats.detailTilesPending - 1);
              }
              queuedKeys.delete(key);
            }),
        );
      };

      if (job.needDem) launch('dem');
      if (job.needColor) launch('col');
    }
    return promises;
  };

  const stream = (
    jobs: readonly GlobalTileJob[],
    epoch: number,
    timeout: number,
    fallback: boolean,
  ) => {
    if (!jobs.length) return;
    void Promise.all(enqueueJobs(jobs, epoch, timeout, fallback)).catch((error: unknown) => {
      if (!deps.isDisposed() && epoch === deps.getActiveEpoch()) {
        console.error('Terrain tile batch failed', error);
      }
    });
  };

  const pumpCascade = (
    slot: CascadeSlot,
    focusX: number,
    focusZ: number,
    fwdX: number,
    fwdZ: number,
    snapStep: number,
    forceRecenter: boolean,
  ): void => {
    if (deps.isDisposed()) return;
    const snappedX = snapCoord(focusX, snapStep);
    const snappedZ = snapCoord(focusZ, snapStep);

    if (forceRecenter) {
      const activeSpan = slot.activeRect.maxX - slot.activeRect.minX;
      if (
        Math.hypot(snappedX - slot.activeCenterX, snappedZ - slot.activeCenterZ) >
        ((slot.windowMeters + activeSpan) / 2) * 0.85
      ) {
        slot.ready = false;
        slot.uBounds.value.w = 0.0;
      }
      slot.targetCenterX = snappedX;
      slot.targetCenterZ = snappedZ;
      slot.generation += 1;
      slot.stagingRequested = true;
      deps.cancelStagingForSlot(slot);
    }

    const geo = deps.getGeo();
    const layout = deps.getLayout();
    const cache = forceRecenter && slot.id !== 'far' ? tileLoader.recenterCache() : tileLoader;
    const jobs =
      slot.id === 'far'
        ? collectFarTileJobs(
            geo,
            slot.targetCenterX,
            slot.targetCenterZ,
            fwdX,
            fwdZ,
            cache,
            layout,
            false,
          )
        : slot.id === 'mid'
          ? collectMidTileJobs(
              geo,
              slot.targetCenterX,
              slot.targetCenterZ,
              fwdX,
              fwdZ,
              cache,
              layout,
            )
          : collectDetailTileJobs(
              geo,
              slot.targetCenterX,
              slot.targetCenterZ,
              fwdX,
              fwdZ,
              slot.windowMeters,
              cache,
              layout,
              focusX - fwdX * layout.flightLead,
              focusZ - fwdZ * layout.flightLead,
            );

    stream(
      jobs,
      deps.getActiveEpoch(),
      slot.id === 'far' ? BASE_FETCH_TIMEOUT_MS : DETAIL_FETCH_TIMEOUT_MS,
      slot.id === 'far',
    );
    if (forceRecenter && slot.id !== 'far') tileLoader.prioritize(jobs);
  };

  const preloadOriginAsync = async (
    epoch: number,
    fwdX: number,
    fwdZ: number,
    aircraftX = 0,
    aircraftZ = 0,
  ): Promise<void> => {
    if (deps.isDisposed() || epoch !== deps.getActiveEpoch()) return;
    let geo = deps.getGeo();
    let layout = deps.getLayout();
    if (isPolarLatitude(geo.latDeg)) {
      rebuildCascadeSynchronously(
        farSlot,
        buffers,
        geo,
        tileLoader,
        layout.farDem,
        layout.farColors,
      );
      rebuildCascadeSynchronously(
        midSlot,
        buffers,
        geo,
        tileLoader,
        layout.midDem,
        layout.midColors,
      );
      rebuildCascadeSynchronously(
        detailSlot,
        buffers,
        geo,
        tileLoader,
        layout.detailDem,
        layout.detailColors,
      );
      return;
    }

    const priorityFarJobs = collectFarTileJobs(
      geo,
      farSlot.targetCenterX,
      farSlot.targetCenterZ,
      fwdX,
      fwdZ,
      tileLoader,
      layout,
      true,
    );

    const near = collectDetailTileJobs(
      geo,
      detailSlot.targetCenterX,
      detailSlot.targetCenterZ,
      fwdX,
      fwdZ,
      detailSlot.windowMeters,
      tileLoader,
      layout,
      aircraftX,
      aircraftZ,
    );
    const firstFar = layout.cruise ? 9 : 8;
    const farRemainder = priorityFarJobs.slice(firstFar);
    const middle = collectMidTileJobs(
      geo,
      midSlot.targetCenterX,
      midSlot.targetCenterZ,
      fwdX,
      fwdZ,
      tileLoader,
      layout,
      aircraftX,
      aircraftZ,
      farRemainder.every((job) => job.needDem && job.needColor) ? farRemainder.length : 0,
    );
    const flanks = middle.splice(MID_JOB_LIMIT);
    const requests = flanks.reduce((n, job) => n + 1 + Number(job.needDem), 0);
    const deferredFar = farRemainder.splice(farRemainder.length - Math.ceil(requests / 2));
    const midCount = layout.detailColor <= 14 ? 16 : 8;
    const nearCount = layout.detailColor <= 14 ? 12 : 20;
    const nearFirst = layout.approach ? 12 : 0;
    const priorityPromises = enqueueJobs(
      near.slice(0, nearFirst),
      epoch,
      DETAIL_FETCH_TIMEOUT_MS,
      false,
    );
    const horizon = () =>
      collectFarTileJobs(
        geo,
        farSlot.targetCenterX,
        farSlot.targetCenterZ,
        fwdX,
        fwdZ,
        tileLoader,
        layout,
        false,
      );
    const preview =
      layout.cruise && priorityFarJobs.length
        ? horizon()
            .filter((job) => job.z === layout.far)
            .slice(0, 3)
        : [];
    const firstMid = layout.cruise ? 3 - preview.length : midCount;
    priorityPromises.push(
      ...enqueueJobs(priorityFarJobs.slice(0, firstFar), epoch, BASE_FETCH_TIMEOUT_MS, true),
      ...enqueueJobs(preview, epoch, BASE_FETCH_TIMEOUT_MS, true),
    );
    priorityPromises.push(
      ...enqueueJobs(middle.slice(0, firstMid), epoch, DETAIL_FETCH_TIMEOUT_MS, false),
    );
    let edge = flanks.findIndex((job) => job.z < layout.mid);
    const early = middle.slice(firstMid, midCount).flatMap((job, index) => {
      const parent = flanks[edge];
      if (!parent || index < 4 || !job.needDem || !job.needColor) return [job];
      flanks[edge++] = { ...job, needColor: false };
      return [{ ...job, needDem: false }, parent];
    });
    const remaining = [...early, ...near.slice(nearFirst, nearCount), ...flanks];
    if (layout.cruise) {
      stream(remaining, epoch, DETAIL_FETCH_TIMEOUT_MS, false);
      stream(farRemainder, epoch, BASE_FETCH_TIMEOUT_MS, true);
    } else {
      priorityPromises.push(...enqueueJobs(remaining, epoch, DETAIL_FETCH_TIMEOUT_MS, false));
      priorityPromises.push(...enqueueJobs(farRemainder, epoch, BASE_FETCH_TIMEOUT_MS, true));
    }
    stream(
      [...near.slice(nearCount), ...middle.slice(midCount)],
      epoch,
      DETAIL_FETCH_TIMEOUT_MS,
      false,
    );
    if (priorityPromises.length > 0) {
      const raceTimeout = new Promise<void>((resolve) => {
        window.setTimeout(resolve, READY_RACE_TIMEOUT_MS);
      });
      await Promise.race([Promise.allSettled(priorityPromises), raceTimeout]);
    }
    if (deps.isDisposed() || epoch !== deps.getActiveEpoch()) return;

    stream(deferredFar, epoch, BASE_FETCH_TIMEOUT_MS, true);
    geo = deps.getGeo();
    layout = deps.getLayout();
    const warm = priorityFarJobs.length === 0 || stats.farTilesPending === 0;
    const span =
      layout.cruise && !warm
        ? overviewSpan(farSlot, geo, tileLoader, layout.far - 1)
        : farSlot.windowMeters;
    rebuildCascadeSynchronously(
      farSlot,
      buffers,
      geo,
      tileLoader,
      layout.farDem,
      layout.farColors,
      span,
    );

    if ((warm || layout.cruise) && (midSlot.colorDirty || middle.length === 0)) {
      rebuildCascadeSynchronously(
        midSlot,
        buffers,
        geo,
        tileLoader,
        layout.midDem,
        layout.midColors,
      );
    } else {
      midSlot.stagingRequested = true;
    }
    if (layout.approach && (detailSlot.colorDirty || near.length === 0)) {
      rebuildCascadeSynchronously(
        detailSlot,
        buffers,
        geo,
        tileLoader,
        layout.detailDem,
        layout.detailColors,
      );
    } else {
      detailSlot.stagingRequested = true;
    }

    stream(horizon().slice(0, FAR_JOB_LIMIT - preview.length), epoch, BASE_FETCH_TIMEOUT_MS, true);
  };

  return {
    stats,
    resetForOrigin: () => {
      queuedKeys.clear();
      stats.baseTilesTotal = 0;
      stats.baseTilesLoaded = 0;
      stats.farTilesPending = 0;
      stats.detailTilesPending = 0;
      stats.detailTilesLoaded = 0;
    },
    pumpCascade,
    preloadOriginAsync,
    dispose: () => {
      queuedKeys.clear();
    },
  };
}
