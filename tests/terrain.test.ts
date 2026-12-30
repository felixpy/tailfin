import { describe, expect, it } from 'vitest';
import {
  surfaceProjection,
  surfaceJoins,
  surfaceTiles,
  surfaceEndpoint,
  SURFACE_GRID,
} from '@/world/streaming/surface-tiles';
import {
  createDemGridSampler,
  smoothUnderwaterCoastalShelf,
  sweepShelfForward,
  sweepShelfBackward,
  packDemGridToHalfFloat,
  sampleGlobalDemFromCache,
} from '@/world/streaming/dem-stitcher';
import { createClipmapGeometry } from '@/world/terrain/terrain-geometry';
import {
  createGlobalGeoTransform,
  fallbackGeoElevation,
  worldToTileFrac,
  wrapTileX,
} from '@/world/geo-math';
import { captureCoverage, resolveCoverage } from '@/world/streaming/capture-coverage';
import { overviewSpan } from '@/world/streaming/cascade-pump';
import type { ColorTileImage } from '@/world/streaming/tile-streamer';
import { detailProfile, takeProfile, tileLayout } from '@/world/streaming/tile-layout';
import {
  collectDetailTileJobs,
  collectFarTileJobs,
  collectMidTileJobs,
} from '@/world/streaming/tile-scheduler';
import {
  COLOR_CACHE_MAX_ENTRIES,
  DEM_CACHE_MAX_ENTRIES,
  EARTH_CIRCUMFERENCE_M,
  ESRI_IMAGERY_URL,
  FAR_WINDOW_METERS,
  MID_FORWARD_BIAS_M,
  MID_SNAP_METERS,
  MID_WINDOW_METERS,
  TILE_PX,
} from '@/world/world-constants';

describe('Cirrus surface maps', () => {
  it('reuses the overlapping array layers even across the antimeridian', () => {
    const left = surfaceTiles(12, 4095, 2300, 9200);
    const right = surfaceTiles(12, 4096, 2300, 9200);
    for (const tiles of [left, right]) {
      expect(new Set(tiles.map((t) => t.layer)).size).toBe(SURFACE_GRID ** 2);
      expect(tiles.every((t) => t.layer >= 0 && t.layer < SURFACE_GRID ** 2)).toBe(true);
      expect(tiles.every((t) => Number(t.key.split('/')[1]) < 4096)).toBe(true);
    }
    expect(
      right.filter((t) => left.some((prev) => prev.key === t.key && prev.layer === t.layer)),
    ).toHaveLength(6);
    expect(surfaceTiles(12, -1, 0, 9200)).toHaveLength(6);
  });

  it('feathers only missing neighbours of a vector tile across both wrapped array axes', () => {
    const tiles = surfaceTiles(12, 4095, 1800, 6900);
    const loaded = new Map<number, string>();
    const byKey = (x: number, z: number) => tiles.find((tile) => tile.key === `12/${x}/${z}`)!;
    const activate = (x: number, z: number) => {
      const tile = byKey(x, z);
      loaded.set(tile.layer, tile.key);
      return tile.layer;
    };
    const center = activate(4095, 1800);
    expect(surfaceJoins(center, loaded)).toEqual([0, 0, 0, 0]);
    activate(0, 1800);
    activate(4095, 1799);
    expect(surfaceJoins(center, loaded)).toEqual([0, 1, 1, 0]);
    activate(4094, 1800);
    activate(4095, 1801);
    expect(surfaceJoins(center, loaded)).toEqual([1, 1, 1, 1]);
    loaded.delete(byKey(0, 1800).layer);
    expect(surfaceJoins(center, loaded)).toEqual([1, 1, 0, 1]);
  });

  it('aligns surface pixels with the imagery and skips the polar fallback', () => {
    for (const lat of [-79, -30, 0, 46.5, 63, 81]) {
      const p = surfaceProjection(lat, 179.99)!;
      const g = createGlobalGeoTransform(lat, 179.99);
      expect(p.originX).toBeCloseTo(g.normX0 * 2 ** p.zoom);
      expect(p.originY).toBeCloseTo(g.normY0 * 2 ** p.zoom);
      expect(p.tileScale).toBeCloseTo(g.normPerMeter * 2 ** p.zoom);
      expect(1 / p.tileScale).toBeGreaterThanOrEqual(5500);
    }
    expect(surfaceProjection(-89, 0)).toBeNull();
  });

  it('accepts versioned public vector tiles only at the expected origin', () => {
    const root = 'https://tiles.openfreemap.org/planet/20260101_120000_pt/';
    const url = root + '{z}/{x}/{y}.pbf';
    expect(surfaceEndpoint({ tiles: [url] })).toBe(root);
    for (const other of [
      url.replace('https', 'http'),
      url.replace('.org/', '.org.example/'),
      url + '?other=1',
      null,
      3,
    ]) {
      expect(surfaceEndpoint({ tiles: [other] })).toBeNull();
    }
    expect(surfaceEndpoint({})).toBeNull();
  });
});

describe('Cirrus terrain cascades', () => {
  it('interpolates the four adjacent DEM tile centers at a shared corner', () => {
    const geo = createGlobalGeoTransform(0, 0);
    const tiles = [100, 200, 300, 400].map((height) => new Float32Array(TILE_PX ** 2).fill(height));
    const cache = {
      peekDemCached: (_z: number, x: number, y: number) => tiles[y * 2 + x],
    };
    const step = EARTH_CIRCUMFERENCE_M / (2 * TILE_PX);
    const sample = (x: number, y: number) =>
      sampleGlobalDemFromCache(cache, geo, x * step, y * step, [1]);
    expect(sample(-0.5, -0.5)).toBeCloseTo(100);
    expect(sample(0, 0)).toBeCloseTo(250);
    expect(sample(0.25, 0)).toBeCloseTo(275);
    expect(sample(0.5, 0.5)).toBeCloseTo(400);
  });

  it('keeps a consistent tile snapshot while finer data loads between frame slices', () => {
    const geo = createGlobalGeoTransform(0, 0);
    const fine = new Float32Array(TILE_PX ** 2).fill(60);
    const coarse = new Float32Array(TILE_PX ** 2).fill(120);
    let available = false;
    const cache = {
      peekDemCached: (zoom: number, x: number) =>
        zoom === 9 ? coarse : available || x >= 512 ? fine : undefined,
    };
    const margin = (EARTH_CIRCUMFERENCE_M / (2 ** 10 * TILE_PX)) * 16;
    const rect = { minX: -margin, maxX: margin, minZ: -margin, maxZ: margin };
    const sample = createDemGridSampler(cache, geo, rect, 5, [10, 9]);
    const grid = new Float32Array(25);
    sample(grid, 0, 2);
    available = true;
    sample(grid, 2, 5);
    for (let row = 0; row < 5; row++) {
      expect(grid.slice(row * 5, row * 5 + 5)).toEqual(new Float32Array([120, 120, 120, 90, 60]));
    }
    createDemGridSampler(cache, geo, rect, 5, [10, 9])(grid, 0, 5);
    expect(grid.every((value) => value === 60)).toBe(true);
  });

  it('blends missing diagonal DEM corners into the parent and restores them without filtering complete ridges', () => {
    const geo = createGlobalGeoTransform(0, 0);
    const fine = new Float32Array(TILE_PX ** 2).fill(1400);
    const coarse = new Float32Array(TILE_PX ** 2).fill(800);
    const margin = (EARTH_CIRCUMFERENCE_M / (2 ** 10 * TILE_PX)) * 16;
    const rect = { minX: -margin, maxX: margin, minZ: -margin, maxZ: margin };
    const cells = new Float32Array(25);
    let loaded = false;
    const cache = {
      peekDemCached: (z: number, x: number, y: number) =>
        z === 9 ? coarse : x >= 512 || y >= 512 || loaded ? fine : undefined,
    };
    createDemGridSampler(cache, geo, rect, 5, [10, 9])(cells, 0, 5);
    expect(cells[12]).toBe(800);
    expect(cells[13]).toBe(1100);
    expect(cells[17]).toBe(1100);
    expect(cells[18]).toBe(1400);
    loaded = true;
    createDemGridSampler(cache, geo, rect, 5, [10, 9])(cells, 0, 5);
    expect(cells.every((h) => h === 1400)).toBe(true);
  });

  it('prefers a surveyed ridge over a failed higher-resolution tile for both ground queries and geometry', () => {
    const origin = createGlobalGeoTransform(0, 0);
    const ridge = new Float32Array(TILE_PX ** 2).fill(3200);
    const substitute = new Float32Array(TILE_PX ** 2).fill(250);
    const cache = {
      peekDemCached: (zoom: number) => (zoom === 10 ? substitute : ridge),
      isFallbackDem: (tile: Float32Array) => tile === substitute,
    };
    const cells = new Float32Array(25);
    const rect = { minX: -4800, maxX: 4800, minZ: -4800, maxZ: 4800 };
    expect(sampleGlobalDemFromCache(cache, origin, 0, 0, [10, 9])).toBe(3200);
    createDemGridSampler(cache, origin, rect, 5, [10, 9])(cells, 0, 5);
    expect(cells.every((h) => h === 3200)).toBe(true);
  });

  it('meets a missing overview without a vertical wall and restores the full ridge after arrival', () => {
    const origin = createGlobalGeoTransform(0, 0);
    const ridge = new Float32Array(TILE_PX ** 2).fill(3200);
    const margin = (EARTH_CIRCUMFERENCE_M / (2 ** 9 * TILE_PX)) * 32;
    const rect = { minX: -margin, maxX: margin, minZ: -margin, maxZ: margin };
    const cells = new Float32Array(25);
    let complete = false;
    const cache = {
      peekDemCached: (_z: number, x: number) => (x >= 256 || complete ? ridge : undefined),
    };
    createDemGridSampler(cache, origin, rect, 5, [9])(cells, 0, 5);
    expect(cells[12]).toBeCloseTo(fallbackGeoElevation(origin, 0, 0), 3);
    expect(cells[13]).toBeCloseTo((3200 + fallbackGeoElevation(origin, margin * 0.5, 0)) * 0.5, 3);
    expect(cells[14]).toBe(3200);
    complete = true;
    createDemGridSampler(cache, origin, rect, 5, [9])(cells, 0, 5);
    expect(cells.every((h) => h === 3200)).toBe(true);
  });

  it('preserves shelf depths and seam normals across uneven staging slices', () => {
    const size = 17;
    const span = 320;
    const heights = Float32Array.from({ length: size * size }, (_, i) =>
      i % size === Math.floor(i / size) ? 12 : 0,
    );
    const scratch = new Float32Array(heights.length);
    const whole = heights.slice();
    const packed = new Uint16Array(heights.length * 4);
    const sliced = packed.slice();
    smoothUnderwaterCoastalShelf(whole, scratch, size, span);
    packDemGridToHalfFloat(whole, packed, size, span);
    scratch.fill(NaN);
    for (let row = 0; row < size; row += 5) {
      sweepShelfForward(heights, scratch, size, span, row, Math.min(row + 5, size));
    }
    for (let end = size; end > 0; end -= 5) {
      sweepShelfBackward(heights, scratch, size, span, Math.max(0, end - 5), end);
    }
    for (let row = 0; row < size; row += 5) {
      packDemGridToHalfFloat(heights, sliced, size, span, row, Math.min(row + 5, size));
    }
    expect(heights).toEqual(whole);
    expect(sliced).toEqual(packed);
    expect(heights[0]).toBe(12);
    expect(heights[1]).toBeLessThan(0);
    expect(heights[8]).toBeLessThan(heights[1]!);
  });

  it('indexes every clipmap vertex and leaves no unwritten trim triangles', () => {
    const geometry = createClipmapGeometry();
    const count = geometry.getAttribute('position').count;
    const index = geometry.index!.array;
    let largest = 0;
    let repeated = 0;
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i]!;
      const b = index[i + 1]!;
      const c = index[i + 2]!;
      largest = Math.max(largest, a, b, c);
      if (a === b || b === c || a === c) repeated++;
    }
    expect(largest).toBe(count - 1);
    expect(repeated).toBe(0);
    expect(geometry.getAttribute('aGridPos').count).toBe(count);
    expect(geometry.getAttribute('aRingMeta').count).toBe(count);
    geometry.dispose();
  });

  it('fits every Mercator latitude into the decoded tile caches at all flight levels', () => {
    for (const altitude of [500, 4_000, 6_000, 12_000]) {
      const profile = detailProfile(altitude);
      for (let lat = 0; lat <= 85; lat += 0.5) {
        const geo = createGlobalGeoTransform(lat, 179.999);
        const layout = tileLayout(geo, profile);
        const count = (width: number, zoom: number) =>
          (Math.ceil(width * geo.normPerMeter * 2 ** zoom) + 1) ** 2;
        const ground =
          count(FAR_WINDOW_METERS, layout.far - 1) +
          count(FAR_WINDOW_METERS, layout.far) +
          count(MID_WINDOW_METERS, layout.mid) +
          count(profile.window, layout.detail);
        let color = ground + count(MID_WINDOW_METERS, layout.midColor);
        for (let z = layout.detail + 1; z <= layout.detailColor; z++)
          color += count(profile.window, z);
        expect(ground).toBeLessThan(DEM_CACHE_MAX_ENTRIES);
        expect(color).toBeLessThan(COLOR_CACHE_MAX_ENTRIES);
        expect(layout.detailColors.at(-1)).toBe(layout.detailColor);
      }
    }
  });

  it('follows local terrain without switching back and forth over a ridge or altering surveys', () => {
    const near = detailProfile(500);
    expect(near.zoom).toBe(17);
    expect(detailProfile(5_600, Infinity, 4_750)).toBe(near);
    expect(detailProfile(5_600, Infinity, 4_500, near)).toBe(near);
    expect(detailProfile(5_600, Infinity, 4_300, near)).toBe(detailProfile(5_600));
    expect(detailProfile(500, 320)).toBe(detailProfile(6_000, 320));
    expect(detailProfile(500, 5_000)).toBe(detailProfile(4_000, 5_000));
    expect(
      tileLayout(createGlobalGeoTransform(35, 145), detailProfile(500, 5_000)).flightLead,
    ).toBe(0);
    for (const profile of [near, detailProfile(4_000)]) {
      expect(profile.bias + profile.recenter).toBeLessThan(profile.window * 0.5 * 0.72);
    }
  });

  it.each([
    [48.86, 2.34, 267],
    [47.49025, 8.52492, 137],
    [47.29264, 8.50122, 22],
    [0, 179.999, 90],
  ])(
    'loads the ground and upcoming flight path first at %f, %f heading %i',
    (lat, lon, heading) => {
      const geo = createGlobalGeoTransform(lat, lon);
      const profile = detailProfile(525);
      const layout = tileLayout(geo, profile);
      const x = Math.sin((heading * Math.PI) / 180);
      const z = -Math.cos((heading * Math.PI) / 180);
      const cache = {
        getDemCached: () => undefined,
        getColorCached: () => undefined,
        retryAt: () => 0,
        isDeepWater: () => false,
      };
      const jobs = collectDetailTileJobs(
        geo,
        Math.round((x * profile.bias) / 500) * 500,
        Math.round((z * profile.bias) / 500) * 500,
        x,
        z,
        profile.window,
        cache,
        layout,
        0,
        0,
      );
      expect(layout.detailColor).toBe(17);
      expect(jobs).toHaveLength(44);
      const index = (distance: number, zoom: number, lateral = 0) => {
        const { tx, ty } = worldToTileFrac(
          geo,
          x * distance - z * lateral,
          z * distance + x * lateral,
          zoom,
        );
        return jobs.findIndex(
          (job) =>
            job.z === zoom && job.x === wrapTileX(Math.floor(tx), zoom) && job.y === Math.floor(ty),
        );
      };
      for (let zoom = layout.detail; zoom <= layout.detailColor; zoom++) {
        expect(index(0, zoom)).toBeGreaterThanOrEqual(0);
        expect(index(0, zoom)).toBeLessThan(12);
      }
      for (const lateral of [-960, 0, 960]) {
        const parent = index(1200, layout.detail, lateral);
        expect(parent).toBeGreaterThanOrEqual(0);
        expect(parent).toBeLessThan(20);
        expect(index(1200, layout.detail + 1, lateral)).toBeGreaterThanOrEqual(0);
      }
      for (const distance of [200, 400, 600, 800]) {
        expect(index(distance, layout.detailColor)).toBeGreaterThanOrEqual(0);
      }
    },
  );

  it.each([0, 160, 270, 341])(
    'covers the aircraft, a downward jump and the cruise sightline at heading %d',
    (heading) => {
      const geo = createGlobalGeoTransform(46.585, 7.98);
      const profile = detailProfile(12000);
      const layout = tileLayout(geo, profile);
      const x = Math.sin((heading * Math.PI) / 180),
        z = -Math.cos((heading * Math.PI) / 180);
      const cache = {
        getDemCached: () => undefined,
        getColorCached: () => undefined,
        retryAt: () => 0,
        isDeepWater: () => false,
      };
      const mid = collectMidTileJobs(geo, x * 9000, z * 9000, x, z, cache, layout);
      const near = collectDetailTileJobs(
        geo,
        x * profile.bias,
        z * profile.bias,
        x,
        z,
        profile.window,
        cache,
        layout,
      );
      const covered = (jobs: typeof near, zoom: number, d: number, across = 0) => {
        const { tx, ty } = worldToTileFrac(geo, d * x - across * z, d * z + across * x, zoom);
        return jobs.some((j) => j.z === zoom && j.x === Math.floor(tx) && j.y === Math.floor(ty));
      };
      for (const distance of [0, 2500, 5000, 10000, 15000]) {
        expect(covered(mid.slice(0, 16), layout.mid, distance)).toBe(true);
        expect(covered(near, layout.detailColor, distance)).toBe(true);
      }
      for (const flank of [-10_000, 10_000]) {
        expect(covered(mid.slice(0, 16), layout.mid, 0, flank)).toBe(true);
      }
      expect(covered(near.slice(0, 2), layout.detail, 0)).toBe(true);
      expect(covered(near.slice(0, 2), layout.detailColor, 0)).toBe(true);
    },
  );

  it.each([
    [48.92373, 6.71058, 340],
    [46.58, 7.98, 270],
    [35.5, 179.999, 90],
    [35.5, -179.999, 270],
  ])('covers both cruise flanks on a cold arrival at %f %f heading %d', (lat, lon, heading) => {
    const geo = createGlobalGeoTransform(lat, lon);
    const x = Math.sin((heading * Math.PI) / 180);
    const z = -Math.cos((heading * Math.PI) / 180);
    const center = (dir: number) =>
      Math.round((dir * MID_FORWARD_BIAS_M) / MID_SNAP_METERS) * MID_SNAP_METERS;
    const cache = {
      getDemCached: () => undefined,
      getColorCached: () => undefined,
      retryAt: () => 0,
      isDeepWater: () => false,
    };
    const jobs = (altitude: number, pairs = 0) =>
      collectMidTileJobs(
        geo,
        center(x),
        center(z),
        x,
        z,
        cache,
        tileLayout(geo, detailProfile(altitude)),
        0,
        0,
        pairs,
      );
    const core = jobs(10_500);
    const cold = jobs(10_500, 20);
    expect(cold.slice(0, core.length)).toEqual(core);
    expect(jobs(10_500, 2)).toEqual(cold.slice(0, core.length + 2));
    expect(jobs(10_500, 8)).toEqual(cold.slice(0, core.length + 8));
    expect(jobs(10_500, 9)).toEqual(cold.slice(0, core.length + 10));
    for (const altitude of [500, 3_000, 5_000]) expect(jobs(altitude, 20)).toEqual(jobs(altitude));

    const { mid, midColors, detailColors } = tileLayout(geo, detailProfile(10_500));
    const fringe = cold.slice(core.length + 8);
    expect(midColors).toContain(mid - 1);
    expect(detailColors).toContain(mid - 1);
    expect(fringe).toHaveLength(12);
    expect(fringe.every((j) => j.z === mid - 1 && j.needColor && !j.needDem)).toBe(true);
    const edge = new Set(fringe.map((j) => [j.x, j.y].join('/')));
    expect(edge.size).toBe(fringe.length);
    const parents = new Set(
      cold.filter((j) => j.z === mid && j.needColor).map((j) => [j.x, j.y].join('/')),
    );
    for (const d of [10_000, 15_000, 20_000, 25_000]) {
      for (let side = -20_000; side <= 20_000; side += 2_000) {
        const { tx, ty } = worldToTileFrac(geo, x * d - z * side, z * d + x * side, mid);
        const column = wrapTileX(Math.floor(tx), mid);
        const row = Math.floor(ty);
        const covered = parents.has([column, row].join('/'));
        const outer = d > 20_000 || Math.abs(side) > 14_000;
        expect(covered || (outer && edge.has([column >> 1, row >> 1].join('/')))).toBe(true);
      }
    }
  });

  it.each([
    [46.585, 7.98],
    [48.1, 179.999],
  ])('opens a contiguous overview before the outer horizon at %f %f', (lat, lon) => {
    const geo = createGlobalGeoTransform(lat, lon),
      layout = tileLayout(geo, detailProfile(12000));
    const cache = {
      getDemCached: () => undefined,
      getColorCached: () => undefined,
      retryAt: () => 0,
      isDeepWater: () => false,
    };
    const first = collectFarTileJobs(geo, 0, 0, 1, 0, cache, layout, true);
    const keys = new Set(first.slice(0, 9).map((j) => [j.x, j.y].join('/')));
    const dem = new Float32Array(1),
      photo = {} as HTMLCanvasElement;
    const loaded = (_: number, x: number, y: number) => keys.has([x, y].join('/'));
    const slot = { targetCenterX: 0, targetCenterZ: 0, windowMeters: FAR_WINDOW_METERS };
    const zoom = layout.far - 1;
    const source = {
      peekDemCached: (z: number, x: number, y: number) => (loaded(z, x, y) ? dem : undefined),
      peekColorCached: (z: number, x: number, y: number) => (loaded(z, x, y) ? photo : undefined),
    };
    const span = overviewSpan(slot, geo, source, zoom);
    expect(span).toBeGreaterThan(MID_WINDOW_METERS);
    expect(span).toBeLessThan(FAR_WINDOW_METERS);
    for (const dx of [-0.5, 0, 0.5])
      for (const dz of [-0.5, 0, 0.5]) {
        const { tx, ty } = worldToTileFrac(geo, span * dx, span * dz, zoom);
        expect(loaded(zoom, wrapTileX(Math.floor(tx), zoom), Math.floor(ty))).toBe(true);
      }
    for (const j of first) keys.add([j.x, j.y].join('/'));
    expect(overviewSpan(slot, geo, source, zoom)).toBe(FAR_WINDOW_METERS);
  });

  it('bounds approach requests and retains the full parent mosaic for turns', () => {
    const geo = createGlobalGeoTransform(47.49025, 8.52492);
    const profile = detailProfile(525);
    const layout = tileLayout(geo, profile);
    const requested = new Set<string>();
    const refreshed = new Set<string>();
    const seen = (z: number, x: number, y: number) => requested.has(`${z}/${x}/${y}`);
    const tile = { width: TILE_PX, height: TILE_PX } as HTMLCanvasElement;
    const cache = {
      getDemCached: () => undefined,
      getColorCached(z: number, x: number, y: number) {
        if (!seen(z, x, y)) return;
        refreshed.add(`${z}/${x}/${y}`);
        return tile;
      },
      retryAt: (kind: 'dem' | 'color', key: string) =>
        kind === 'dem' && requested.has(key) ? Infinity : 0,
      isDeepWater: () => false,
    };
    for (let batch = 0; batch < 10; batch++) {
      const jobs = collectDetailTileJobs(
        geo,
        0,
        -profile.bias,
        0,
        -1,
        profile.window,
        cache,
        layout,
      );
      if (!jobs.length) break;
      for (const job of jobs) requested.add(`${job.z}/${job.x}/${job.y}`);
    }
    expect(requested.size).toBeLessThan(350);
    expect(refreshed).toEqual(requested);
    const covered = (meters: number, zoom: number) => {
      const { tx, ty } = worldToTileFrac(geo, meters, -profile.bias, zoom);
      return seen(zoom, Math.floor(tx), Math.floor(ty));
    };
    expect(covered(600, 17)).toBe(true);
    expect(covered(1_800, 17)).toBe(false);
    expect(covered(1_800, 16)).toBe(true);
  });

  it('retains covered parent tiles when high-resolution imagery is absent', () => {
    const antarctic = tileLayout(
      createGlobalGeoTransform(-65.083, -63.963),
      detailProfile(5000, 680),
    );
    expect(antarctic.detailColor).toBe(13);
    expect(antarctic.detailColors.at(-1)).toBe(antarctic.detailColor);
    expect(antarctic.detailDem).toContain(13);
    expect(new URL(ESRI_IMAGERY_URL(15, 334, 129)).searchParams.get('blankTile')).toBe('false');
  });

  it('prioritizes the horizon, de-duplicates overlapping jobs and respects negative cache entries', () => {
    const geo = createGlobalGeoTransform(46.58, 7.98);
    const layout = tileLayout(geo, detailProfile(7000));
    const cache = {
      getDemCached: () => undefined,
      getColorCached: () => undefined,
      retryAt: () => 0,
      isDeepWater: () => false,
    };
    const first = collectFarTileJobs(geo, 0, 0, 1, 0, cache, layout, true);
    expect(first.length).toBeGreaterThan(0);
    expect(first.every((job) => job.z === layout.far - 1 && job.needDem && job.needColor)).toBe(
      true,
    );
    const far = collectFarTileJobs(geo, 0, 0, 1, 0, cache, layout, false);
    const mid = collectMidTileJobs(geo, 0, 0, 1, 0, cache, layout);
    expect(far).toHaveLength(32);
    expect(mid).toHaveLength(40);
    for (const jobs of [far, mid]) {
      const keys = jobs.map((job) => [job.z, job.x, job.y].join('/'));
      expect(new Set(keys).size).toBe(jobs.length);
      const priorities = jobs.map((job) => job.distSq);
      expect(priorities).toEqual(priorities.toSorted((a, b) => a - b));
    }
    const misses = {
      ...cache,
      retryAt: (kind: 'dem' | 'color') => (kind === 'color' ? Infinity : 0),
    };
    const heights = collectMidTileJobs(geo, 0, 0, 1, 0, misses, layout);
    expect(heights.length).toBeGreaterThan(0);
    expect(heights.every((job) => job.needDem && !job.needColor && job.z === layout.mid)).toBe(
      true,
    );
    expect(
      collectMidTileJobs(geo, 0, 0, 1, 0, { ...misses, retryAt: () => Infinity }, layout),
    ).toEqual([]);
    const polar = createGlobalGeoTransform(89, 0);
    expect(collectMidTileJobs(polar, 0, 0, 1, 0, cache, layout)).toEqual([]);
    expect(collectFarTileJobs(polar, 0, 0, 1, 0, cache, layout, false)).toEqual([]);
    expect(collectDetailTileJobs(polar, 0, 0, 1, 0, 3600, cache, layout)).toEqual([]);
  });
  it('requests native-resolution imagery in the first batch and wraps at the dateline', () => {
    const cache = {
      getDemCached: () => undefined,
      getColorCached: () => undefined,
      retryAt: () => 0,
      isDeepWater: () => false,
    };
    const geo = createGlobalGeoTransform(0, 179.999);
    const profile = detailProfile(4_000);
    const layout = tileLayout(geo, profile);
    const jobs = collectDetailTileJobs(geo, 0, 0, 0, -1, profile.window, cache, layout);
    expect(jobs.some((job) => job.z === 16 && job.needColor)).toBe(true);
    expect(jobs.some((job) => job.x === 0)).toBe(true);
    expect(jobs.some((job) => job.x === 2 ** job.z - 1)).toBe(true);
    expect(jobs.every((job) => job.x >= 0 && job.x < 2 ** job.z)).toBe(true);
  });
});

describe('Locked flight recording', () => {
  const geo = createGlobalGeoTransform(48.85, 2.29);
  const profile = takeProfile(6790);
  const layout = tileLayout(geo, profile);
  const slot = (windowMeters: number) => ({ targetCenterX: 0, targetCenterZ: 0, windowMeters });
  const args = [
    geo,
    layout,
    slot(FAR_WINDOW_METERS),
    slot(MID_WINDOW_METERS),
    slot(profile.window),
  ] as const;

  it('retains the selected map scale across the live zoom threshold and bounds its memory', () => {
    expect(detailProfile(7000, 3970)).not.toEqual(detailProfile(7000, 3971));
    expect(layout.detailColor).toBe(16);
    for (const span of [919, 28001, Infinity, NaN])
      expect(() => takeProfile(span)).toThrow(RangeError);
    for (const span of [920, 5700, 6790, 9800, 22200, 28000]) {
      for (const latitude of [0, 29, 48, 67.94, 84.99, -71]) {
        const origin = createGlobalGeoTransform(latitude, 179.999);
        const config = tileLayout(origin, takeProfile(span));
        const seen = captureCoverage(origin, config, args[2], args[3], slot(span), {
          getDemCached: () => undefined,
          getColorCached: () => undefined,
          isFallbackDem: () => false,
          isFallbackColor: () => false,
        });
        expect(seen.dem).toBeLessThan(DEM_CACHE_MAX_ENTRIES);
        expect(seen.imagery).toBeLessThan(COLOR_CACHE_MAX_ENTRIES);
        expect(seen.missingDem.length).toBe(seen.dem);
        expect(seen.missingColor.length).toBe(seen.imagery);
      }
    }
  });

  it('retries only missing or synthetic tiles, bypassing the live negative cache', async () => {
    const synthetic = new Float32Array(1);
    const real = new Float32Array([20]);
    const image = {} as ColorTileImage;
    const fallback = {} as ColorTileImage;
    let colorReady = false,
      demReady = false;
    const requests: string[] = [];
    const source = {
      drain: async () => {},
      getDemCached: (z: number) => (!demReady && z === layout.detail ? synthetic : real),
      getColorCached: (z: number, x: number) =>
        !colorReady && z === layout.detailColor ? (x % 2 ? fallback : undefined) : image,
      isFallbackDem: (v: Float32Array) => v === synthetic,
      isFallbackColor: (v: ColorTileImage) => v === fallback,
      async loadDemTile(
        _g: typeof geo,
        z: number,
        x: number,
        y: number,
        _timeout: number,
        fake?: boolean,
        force?: boolean,
      ) {
        if (force && !fake) demReady = true;
        requests.push('d' + [z, x, y].join('/'));
        return real;
      },
      async loadColorTile(
        _g: typeof geo,
        z: number,
        x: number,
        y: number,
        _timeout: number,
        fake?: boolean,
        force?: boolean,
      ) {
        if (force && !fake) colorReady = true;
        requests.push('c' + [z, x, y].join('/'));
        return image;
      },
    };
    const before = captureCoverage(...args, source);
    expect(before.missingDem.length).toBeGreaterThan(0);
    expect(before.missingColor.length).toBeGreaterThan(0);
    await expect(resolveCoverage(...args, source, () => false)).rejects.toThrow('moved');
    expect(requests).toHaveLength(0);
    const result = await resolveCoverage(...args, source, () => true);
    expect(result).toEqual({ dem: before.dem, imagery: before.imagery, repaired: true });
    expect(requests.length).toBe(before.missingDem.length + before.missingColor.length);
    expect(new Set(requests).size).toBe(requests.length);
    expect((await resolveCoverage(...args, source, () => true)).repaired).toBe(false);
    expect(() =>
      captureCoverage(createGlobalGeoTransform(89, 1), layout, args[2], args[3], args[4], source),
    ).toThrow('Mercator');
  });
});
