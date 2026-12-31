import { VectorTile, type VectorTileFeature } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { CITY_ZOOM } from '../city/city-tiles';
import { EARTH_CIRCUMFERENCE_M } from '../world-constants';
import { noise } from './canopy-atlas';

export interface Stand {
  key: string;
  stems: Float32Array | null;
  grass?: Uint8Array;
}

function site(key: string) {
  const [, tx, ty] = key.split('/').map(Number);
  const n = 2 ** CITY_ZOOM;
  const y = Math.PI * (1 - 2 * ((ty! + 0.5) / n));
  const width = EARTH_CIRCUMFERENCE_M / (n * Math.cosh(y));
  const cells = Math.round(width / 6.1);
  return { width, cells, random: noise(Math.imul(tx!, 0x57e872d1) ^ ty!) };
}

function clearance(layer: string, kind: string) {
  switch (layer) {
    case 'aeroway':
      return kind === 'runway' ? 85 : 29;
    case 'transportation':
      if (kind === 'trunk' || kind === 'motorway') return 20;
      if (kind === 'rail' || kind === 'primary' || kind === 'secondary') return 12;
      return kind === 'path' || kind === 'track' ? 4 : 8;
    case 'waterway':
      return kind === 'river' ? 12 : 4;
    default:
      return 5;
  }
}

function coverType(f: VectorTileFeature) {
  const kind = f.properties['class'];
  const sub = f.properties['subclass'];
  if (kind === 'wood') return 1;
  if (sub === 'scrub' || sub === 'orchard') return 2;
  if (kind === 'grass' && (sub === 'meadow' || sub === 'grassland')) return 3;
  if (kind === 'wetland' && (sub === 'wetland' || sub === 'reedbed')) return 4;
  if (kind === 'grass' && sub === 'grass') return 5;
  return 0;
}

export function plantWoodland(
  bytes: ArrayBuffer,
  key: string,
  onGrass?: (mask: Uint8Array) => void,
) {
  const { layers } = new VectorTile(new PbfReader(new Uint8Array(bytes)));
  const cover = layers['landcover'];
  if (!cover) return new Float32Array();
  const { width, cells, random } = site(key);
  const size = cells * 3;
  const grid = new Uint8Array(size * size);
  const edges: number[][] = Array.from({ length: size }, () => []);
  const columns = (a: number, b: number, z: number, value: number) => {
    grid.fill(
      value,
      z * size + Math.min(size, Math.max(0, Math.ceil(a - 0.5))),
      z * size + Math.min(size, Math.max(0, Math.ceil(b - 0.5))),
    );
  };
  function raster(f: VectorTileFeature, value: number, margin: number) {
    const scale = size / f.extent;
    const radius = (margin * size) / width;
    let min = size,
      max = -1;
    for (const ring of f.loadGeometry()) {
      if (ring.length < 2) continue;
      let a = ring[0]!;
      for (let p = 1; p < ring.length; p++) {
        const b = ring[p]!;
        const ax = a.x * scale,
          az = a.y * scale;
        const bx = b.x * scale,
          bz = b.y * scale;
        a = b;
        const start = Math.max(0, Math.ceil(Math.min(az, bz) - 0.5));
        const end = Math.min(size, Math.ceil(Math.max(az, bz) - 0.5));
        if (f.type === 3) {
          min = Math.min(start, min);
          max = Math.max(end, max);
          for (let z = start; z < end; z++)
            edges[z]!.push(ax + (bx - ax) * ((z + 0.5 - az) / (bz - az)));
        }
        if (!radius) continue;
        const z0 = Math.max(0, Math.floor(Math.min(az, bz) - radius));
        const z1 = Math.min(size, Math.ceil(Math.max(az, bz) + radius));
        for (let z = z0; z < z1; z++) {
          const run = z + 0.5 - az;
          const t0 = bz === az ? 0 : Math.min(1, Math.max(0, (run - radius) / (bz - az)));
          const t1 = bz === az ? 1 : Math.min(1, Math.max(0, (run + radius) / (bz - az)));
          const p0 = ax + (bx - ax) * t0,
            p1 = ax + (bx - ax) * t1;
          columns(Math.min(p0, p1) - radius, Math.max(p0, p1) + radius, z, 0);
        }
      }
    }
    for (let z = min; z < max; z++) {
      const row = edges[z]!;
      row.sort((a, b) => a - b);
      for (let i = 1; i < row.length; i += 2) columns(row[i - 1]!, row[i]!, z, value);
      row.length = 0;
    }
  }

  for (let i = 0; i < cover.length; i++) {
    const f = cover.feature(i);
    if (f.type !== 3) continue;
    const code = coverType(f);
    if (code) raster(f, code, 0);
  }
  if (!grid.some(Boolean)) return new Float32Array();
  for (const layer of [
    'landcover',
    'landuse',
    'aeroway',
    'transportation',
    'building',
    'water',
    'waterway',
  ]) {
    const source = layers[layer];
    if (!source) continue;
    for (let i = 0; i < source.length; i++) {
      const f = source.feature(i);
      const kind = String(f.properties['class']);
      if (f.type < 2 || f.properties['brunnel'] === 'tunnel') continue;
      if (layer === 'landcover' && coverType(f)) continue;
      if (layer === 'aeroway' && kind === 'aerodrome') continue;
      raster(f, 0, clearance(layer, kind));
    }
  }
  const grass = new Uint8Array(cells * cells);
  const stems: number[] = [];
  for (let z = 0; z < cells; z++)
    for (let x = 0; x < cells; x++) {
      const center = (z * 3 + 1) * size + (x * 3 + 1);
      const habitat = grid[center]!;
      if (
        habitat > 2 &&
        grid[center - size - 1] === habitat &&
        grid[center - size + 1] === habitat &&
        grid[center + size - 1] === habitat &&
        grid[center + size + 1] === habitat
      )
        grass[z * cells + x] = habitat;
      const u = (x + 0.08 + random() * 0.84) / cells;
      const v = (z + 0.08 + random() * 0.84) / cells;
      const id = random();
      const col = Math.floor(u * size),
        row = Math.floor(v * size);
      const at = row * size + col;
      if (
        col > 0 &&
        col + 1 < size &&
        grid[at] &&
        grid[at] <= 2 &&
        grid[at - 1] &&
        grid[at + 1] &&
        grid[at - size] &&
        grid[at + size] &&
        id > 0.065
      )
        stems.push(u, v, ((id - 0.065) / 0.935) * (grid[at] === 2 ? -1 : 1));
    }
  if (grass.some(Boolean)) onGrass?.(grass);
  return new Float32Array(stems);
}
