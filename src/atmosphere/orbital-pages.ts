import { Vector4 } from 'three/webgpu';
export type OrbitalTile = { z: number; x: number; y: number; night?: boolean };

export const MAX_FOOTPRINT = 3.1;
export const MIN_ZOOM = 6;
export const MAX_ZOOM = 11;
export const NIGHT_ZOOM = 8;
export const DAY_LEVELS = MAX_ZOOM - MIN_ZOOM + 1;
export const LEVELS = DAY_LEVELS + NIGHT_ZOOM - MIN_ZOOM + 1;
export const SLOT_SIDE = 8;
export const PAGE_COUNT = 96;
export const LAYER_STRIDE = 128;
const FADE_MS = 410;
const entries = SLOT_SIDE * SLOT_SIDE * LEVELS;
const level = ({ z, night }: OrbitalTile) => z - MIN_ZOOM + (night ? DAY_LEVELS : 0);

export function pageIndex(tile: OrbitalTile) {
  const { x, y } = tile;
  return (
    level(tile) * SLOT_SIDE * SLOT_SIDE + (y & (SLOT_SIDE - 1)) * SLOT_SIDE + (x & (SLOT_SIDE - 1))
  );
}

export const pageTag = (x: number, y: number) => 1 + x + y * 2 ** MAX_ZOOM;
export const pageKey = (t: OrbitalTile) => pageTag(t.x, t.y) * LEVELS + level(t);

interface Page extends OrbitalTile {
  index: number;
  key: number;
  fade: number;
  touched: number;
}

export function createOrbitPages() {
  const table = Array.from({ length: entries }, () => new Vector4(0, 0, 0, 0));
  const resident = new Map<number, Page>();
  const layers = new Map<number, Page>();
  const target = new Set<number>();
  let last = -1;
  let revision = 0;
  let changing = false;
  let pending: OrbitalTile[] = [];

  function select(tiles: readonly OrbitalTile[]) {
    revision++;
    changing ||= target.size !== tiles.length || tiles.some((tile) => !target.has(pageKey(tile)));
    target.clear();
    pending = [];
    for (const tile of tiles) {
      const key = pageKey(tile);
      target.add(key);
      const page = resident.get(key);
      if (page) page.touched = revision;
      else pending.push(tile);
    }
  }

  function reserve(tile: OrbitalTile) {
    const key = pageKey(tile);
    if (!target.has(key) || resident.has(key)) return -1;
    let layer = layers.size;
    if (layer === PAGE_COUNT) {
      let oldest = Infinity;
      for (const [id, page] of layers) {
        if (page.touched < revision && page.touched < oldest) {
          oldest = page.touched;
          layer = id;
        }
      }
      if (layer === PAGE_COUNT) return -1;
      resident.delete(layers.get(layer)!.key);
    }
    const page = { ...tile, index: pageIndex(tile), key, fade: 0, touched: revision };
    layers.set(layer, page);
    resident.set(key, page);
    changing = true;
    return layer;
  }

  function update(now: number, settle = false) {
    const delta = settle ? 1 : last < 0 ? 0 : Math.min(1, Math.max(0, (now - last) / FADE_MS));
    last = now;
    if (!changing) return;
    changing = false;
    for (const entry of table) entry.set(0, 0, 0, 0);
    for (const [id, page] of layers) {
      const active = target.has(page.key);
      page.fade = Math.min(1, Math.max(0, page.fade + (active ? delta : -delta)));
      if (page.fade !== (active ? 1 : 0)) changing = true;
      if (!page.fade) continue;
      const entry = table[page.index]!;
      if (active || entry.x === 0) entry.set(pageTag(page.x, page.y), id, page.fade, 0);
    }
    for (const [id, page] of layers) {
      const entry = table[page.index]!;
      if (!entry.x || entry.y !== id) continue;
      const scale = 2 ** page.z;
      function neighbour(x: number, y: number, steps = 31) {
        const wx = (x + scale) % scale;
        const other = table[pageIndex({ z: page.z, x: wx, y, night: page.night === true })]!;
        return other.x === pageTag(wx, y) ? Math.round(other.z * steps) : 0;
      }
      const { x, y } = page;
      const corners =
        neighbour(x - 1, y - 1, 15) +
        16 * neighbour(x + 1, y - 1, 15) +
        256 * neighbour(x - 1, y + 1, 15) +
        4096 * neighbour(x + 1, y + 1, 15);
      entry.y = id + LAYER_STRIDE * corners;
      entry.w =
        neighbour(x - 1, y) +
        32 * neighbour(x, y - 1) +
        1024 * neighbour(x + 1, y) +
        32768 * neighbour(x, y + 1);
    }
  }

  return {
    table,
    select,
    reserve,
    update,
    get pending() {
      return pending;
    },
    get ready() {
      return Array.from(target).filter((key) => resident.has(key)).length;
    },
    get lights() {
      let n = 0;
      for (const page of resident.values()) if (page.night && target.has(page.key)) n++;
      return n;
    },
    get zoom() {
      let z = 0;
      for (const page of resident.values()) if (target.has(page.key)) z = Math.max(z, page.z);
      return z;
    },
    has: (key: number) => resident.has(key),
    wanted: (key: number) => target.has(key),
    reset() {
      last = -1;
      changing = false;
      target.clear();
      resident.clear();
      layers.clear();
      pending = [];
      for (const entry of table) entry.set(0, 0, 0, 0);
    },
  };
}
