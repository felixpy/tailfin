import * as THREE from 'three/webgpu';
import { cityProjection, cityWindow, type BlockTile } from '../city/city-tiles';
import type { CityLighting } from '../city/city-material';
import type { Stand } from './woodland';
import { foliageReach } from './placement';
import { createTrees, type Trees } from './trees';
import { createMeadow, meadowRange } from './meadow';
import { createWoodlandShadows } from './sunlight';

type Patch = { stems: Float32Array; birth: number; grass?: Uint8Array };
type Surface = {
  sampleElevation: (x: number, z: number) => number;
  excludes: (x: number, z: number) => boolean;
};

export function createApproach(
  lighting: CityLighting,
  clipmap: THREE.BufferGeometry,
  surface: Surface,
) {
  const scene = new THREE.Group();
  scene.name = 'Approach woodlands';
  scene.visible = false;
  const u = lighting.uniforms;
  const patches = new Map<string, Patch>();
  const pending = new Set<string>();
  const retryAt = new Map<string, number>();
  const camera = new THREE.Vector3();
  let trees: Trees | undefined;
  let meadow: ReturnType<typeof createMeadow> | undefined;
  let low = false;
  let shadows: ReturnType<typeof createWoodlandShadows> | undefined;
  let projection: ReturnType<typeof cityProjection> = null;
  let tiles: BlockTile[] = [];
  let worker: Worker | undefined;
  let unavailable = false;
  let dirty = true;
  let review = true;
  let budget = 13,
    range = 0;
  let centerX = Infinity,
    centerZ = Infinity;
  let stopY = 0;
  let next = 0;

  function received({ data }: MessageEvent<Stand | Uint8Array<ArrayBuffer>>) {
    if (data instanceof Uint8Array) {
      if (trees) return;
      trees = createTrees(lighting, data);
      shadows = createWoodlandShadows(lighting, trees, clipmap);
      scene.add(trees.visible, shadows.receiver);
      return;
    }
    const { key, stems, grass } = data;
    if (!pending.delete(key)) return;
    if (stems) {
      patches.set(key, { stems, birth: u.uElapsed.value, ...(grass && { grass }) });
      if (stems.length || (grass && low)) dirty = true;
    } else retryAt.set(key, performance.now() + 20000);
  }

  function request(selected: BlockTile[]) {
    const now = performance.now();
    const wanted = new Set(selected.map((tile) => tile.key));
    for (const key of patches.keys())
      if (!wanted.has(key)) {
        patches.delete(key);
        dirty = true;
      }
    for (const [key, at] of retryAt) if (at <= now || !wanted.has(key)) retryAt.delete(key);
    const work = selected
      .map((tile) => tile.key)
      .filter((key) => !patches.has(key) && !retryAt.has(key));
    if (work.length === pending.size && work.every((key) => pending.has(key))) return;
    pending.clear();
    if (!worker && !unavailable && work.length) {
      try {
        worker = new Worker(new URL('./woodland.worker.ts', import.meta.url), { type: 'module' });
        worker.addEventListener('message', received);
        worker.addEventListener('error', () => {
          unavailable = true;
          worker?.terminate();
          worker = undefined;
          pending.clear();
        });
      } catch {
        unavailable = true;
      }
    }
    if (!worker) return;
    for (const key of work) pending.add(key);
    worker.postMessage(work, []);
  }

  function release() {
    scene.visible = false;
    if (tiles.length) request([]);
    tiles = [];
    if (trees) {
      trees.near.geometry.instanceCount = 0;
      trees.far.geometry.instanceCount = 0;
    }
    if (meadow) meadow.mesh.visible = false;
    centerX = centerZ = Infinity;
    next = 0;
    review = true;
    dirty = true;
  }
  function setOrigin({ lat, lon }: { lat: number; lon: number }, moving = false) {
    projection = cityProjection(lat, lon);
    if (!moving || !projection) release();
    else {
      review = dirty = true;
    }
  }

  function rebuild(capture = false) {
    centerX = camera.x;
    centerZ = camera.z;
    dirty = false;
    const t = u.uElapsed.value;
    for (const tile of tiles) {
      const dx = Math.max(tile.x - camera.x, 0, camera.x - tile.x - tile.meters);
      const dz = Math.max(tile.z - camera.z, 0, camera.z - tile.z - tile.meters);
      if (dx * dx + dz * dz > (range + 68) ** 2) continue;
      const plot = patches.get(tile.key);
      if (!plot) continue;
      const { stems } = plot;
      if (capture || plot.birth > t) plot.birth = t - 1;
      if (plot.grass && low) {
        if (!meadow) {
          meadow = createMeadow(lighting);
          scene.add(meadow.mesh);
        }
        meadow.eye.value.copy(camera);
        meadow.range.value = meadowRange(budget);
        meadow.populate(plot.grass, tile.x, tile.z, tile.meters, plot.birth, surface.excludes);
      }
      if (!trees) continue;
      for (let i = 0; i < stems.length; i += 3) {
        const x = tile.x + stems[i]! * tile.meters;
        const z = tile.z + stems[i + 1]! * tile.meters;
        const d2 = (camera.x - x) ** 2 + (camera.z - z) ** 2;
        const seed = stems[i + 2]!;
        const edge = foliageReach(seed, range) + 68;
        if (d2 > edge * edge || surface.excludes(x, z)) continue;
        const split = budget === 0 ? 0 : 308 + ((Math.abs(seed) * 193.16) % 1) * 255;
        const batch = d2 < split * split ? trees.near : trees.far;
        batch.push(x, z, seed, plot.birth);
      }
    }
    trees?.near.upload();
    trees?.far.upload();
    meadow?.upload();
    shadows?.invalidate();
  }
  function update(x: number, z: number, y: number, locked: boolean) {
    if (!projection || unavailable || u.uLandVisible.value === 0 || y > 6600) {
      if (tiles.length) release();
      return;
    }
    const ready = u.uBaseBounds.value.w > 0;
    const terrain = ready ? surface.sampleElevation(x, z) : 0;
    const altitude = y - Math.max(0, terrain);
    const radiusLimit = budget >= 13 ? 2350 : budget > 0 ? 1550 : 690;
    const nextRange = Math.min(projection.meters * 1.37, radiusLimit);
    if (altitude > nextRange + 570) {
      if (tiles.length) release();
      return;
    }
    camera.set(x, y, z);
    stopY = Math.max(0, terrain);
    const t = u.uElapsed.value;
    if (!locked) {
      const nearGround = budget > 0 && altitude < meadowRange(budget) + 55;
      if (low !== nearGround) {
        low = nearGround;
        dirty = true;
      }
      if (t < next - 2 || Math.hypot(x - centerX, z - centerZ) > 61) review = dirty = true;
      if (review || t >= next) {
        range = nextRange;
        const radius = range + Math.min(projection.meters * 0.43, 440);
        tiles = cityWindow(projection, x, z).filter((tile) => {
          const dx = Math.max(tile.x - x, 0, x - (tile.x + tile.meters));
          const dz = Math.max(tile.z - z, 0, z - (tile.z + tile.meters));
          return dx * dx + dz * dz <= radius * radius;
        });
        request(tiles);
        next = t + 0.8;
        review = false;
      }
      if (dirty) rebuild();
    }
    if (meadow) meadow.eye.value.copy(camera);
    scene.visible = ready && (!!trees?.active || !!meadow?.mesh.visible) && altitude < range + 375;
    if (trees) {
      trees.eye.value.copy(camera);
      trees.range.value = range;
    }
  }
  function dispose() {
    worker?.terminate();
    worker = undefined;
    release();
    meadow?.dispose();
    shadows?.dispose();
    trees?.dispose();
    scene.clear();
  }
  return {
    scene,
    update,
    setOrigin,
    dispose,
    release,
    setBudget(count: number) {
      if (count === budget) return;
      budget = count;
      review = dirty = true;
    },
    prepareCapture() {
      if (tiles.length) {
        stopY = Math.max(0, surface.sampleElevation(camera.x, camera.z));
        low = budget > 0 && camera.y - stopY < meadowRange(budget) + 55;
        rebuild(true);
        if (trees) {
          trees.eye.value.copy(camera);
          trees.range.value = range;
        }
        scene.visible = u.uBaseBounds.value.w > 0 && (!!trees?.active || !!meadow?.mesh.visible);
      }
    },
    render(renderer: THREE.WebGPURenderer) {
      if (!scene.visible) return;
      meadow?.prepare(renderer);
      if (!shadows || !trees) return;
      trees.prepare(renderer);
      if (budget >= 13) shadows.render(renderer, stopY);
      else shadows.receiver.visible = false;
    },
  };
}
