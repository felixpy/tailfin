import { createBlockVisibility, nearbyRadius, type Block } from './city-lod';
import { waitForLayer } from '../streaming/capture-coverage';
import { sitesNear, type Site } from '../landmarks/landmark-sites';
import { SITE_BUILDERS } from '../landmarks/landmark-models';
import * as THREE from 'three/webgpu';
import { CITY_STRIDE, type CityMesh } from './city-geometry';
import { createCityReflections } from './city-reflections';
import { createCityShadows } from './city-shadows';
import { type CityLighting, createCityMaterial } from './city-material';
import { cityProjection, cityWindow, type BlockResult, type BlockTile } from './city-tiles';
import type { SurfaceMap } from '../streaming/surface-map';

function geometryFromCity({ vertices, indices }: CityMesh) {
  const interleaved = new THREE.InterleavedBuffer(vertices, CITY_STRIDE);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.InterleavedBufferAttribute(interleaved, 3, 0));
  geometry.setAttribute('normal', new THREE.InterleavedBufferAttribute(interleaved, 3, 3));
  geometry.setAttribute('aSite', new THREE.InterleavedBufferAttribute(interleaved, 4, 6));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  return geometry;
}
export function createCity(params: CityLighting, surface: SurfaceMap) {
  const reflections = createCityReflections();
  const shadows = createCityShadows(params.uniforms, params.samplers);
  const material = createCityMaterial(params, shadows);
  const scene = new THREE.Scene();
  scene.name = 'Building footprints';
  const monuments = new Map<Site, THREE.Mesh>();
  let sites: ReturnType<typeof sitesNear> = [];
  const pending = new Map<string, BlockTile>();
  const blocks = new Map<string, Block | null>();
  const retryAt = new Map<string, number>();
  const visibility = createBlockVisibility(
    scene,
    (data) => new THREE.Mesh(geometryFromCity(data), material),
  );
  let worker: Worker | null = null;
  let projection: ReturnType<typeof cityProjection> = null;
  let x0 = Infinity,
    z0 = Infinity,
    nextReview = 0;
  let failed = false;
  let budget = 13;

  function received({ data: { key, meters, mesh, infill, detailed } }: MessageEvent<BlockResult>) {
    const tile = pending.get(key);
    if (!tile) return;
    pending.delete(key);
    if (!mesh) {
      retryAt.set(key, performance.now() + 20_000);
      return;
    }
    const existing = blocks.get(key);
    if (existing) {
      if (detailed) {
        existing.detailed = true;
        if (infill) existing.infill = infill;
        shadows.invalidate();
      }
      return;
    }
    if (!mesh.indices.length) {
      blocks.set(key, null);
      return;
    }
    const object: Block = new THREE.Mesh(geometryFromCity(mesh), material);
    if (infill) object.infill = infill;
    object.detailed = !!detailed;
    object.name = 'Buildings ' + key;
    const pad = meters * 0.04;
    object.geometry.boundingBox = new THREE.Box3(
      new THREE.Vector3(-pad, -13, -pad),
      new THREE.Vector3(meters + pad, 1010, meters + pad),
    );
    object.position.set(tile.x, 0, tile.z);
    object.scale.set(tile.meters / meters, 1, tile.meters / meters);
    object.frustumCulled = false;
    blocks.set(key, object);
    scene.add(object);
    shadows.invalidate();
  }
  function request(tiles: BlockTile[]) {
    const wanted = new Set(tiles.map((tile) => tile.key));
    const now = performance.now();
    for (const [key, time] of retryAt) if (time <= now || !wanted.has(key)) retryAt.delete(key);
    for (const tile of tiles) blocks.get(tile.key)?.position.set(tile.x, 0, tile.z);
    for (const [key, object] of blocks) {
      if (wanted.has(key)) continue;
      blocks.delete(key);
      if (object) {
        visibility.remove(object);
        scene.remove(object);
        object.geometry.dispose();
        shadows.invalidate();
      }
    }
    const work = tiles.filter((tile) => {
      if (retryAt.has(tile.key)) return false;
      const block = blocks.get(tile.key);
      return block === undefined || (budget >= 13 && block?.detailed === false);
    });
    const unchanged = pending.size === work.length && work.every((tile) => pending.has(tile.key));
    pending.clear();
    for (const tile of work) pending.set(tile.key, tile);
    if (unchanged) return;
    if (!worker && !failed && work.length) {
      try {
        worker = new Worker(new URL('./city.worker.ts', import.meta.url), { type: 'module' });
        worker.addEventListener('message', received);
      } catch {
        failed = true;
      }
    }
    worker?.postMessage(
      budget >= 13
        ? work.map((tile) => ({
            ...tile,
            meters: tile.meters / (blocks.get(tile.key)?.scale.x ?? 1),
            detailed: true,
          }))
        : work,
      [],
    );
  }
  function updateMonuments(x: number, z: number) {
    for (const site of sites) {
      const nearby = scene.visible && Math.hypot(site.x - x, site.z - z) < 20_000;
      const known = monuments.get(site.id);
      if (nearby && !known) {
        const geometry = geometryFromCity(SITE_BUILDERS[site.id]());
        const object = new THREE.Mesh(geometry, material);
        object.name = site.id;
        object.frustumCulled = false;
        object.position.set(site.x, 0, site.z);
        scene.add(object);
        monuments.set(site.id, object);
        shadows.invalidate();
      } else if (!nearby && known) {
        known.geometry.dispose();
        scene.remove(known);
        monuments.delete(site.id);
        shadows.invalidate();
      }
    }
  }
  function clearSites() {
    for (const mesh of monuments.values()) {
      mesh.geometry.dispose();
      scene.remove(mesh);
    }
    monuments.clear();
    shadows.invalidate();
  }
  function setOrigin({ lat, lon }: { lat: number; lon: number }) {
    request([]);
    clearSites();
    rebase(lat, lon);
  }
  function rebase(lat: number, lon: number) {
    reflections.invalidate();
    const old = projection;
    projection = cityProjection(lat, lon);
    if (projection && old) {
      const ratio = projection.meters / old.meters;
      for (const mesh of blocks.values()) {
        if (mesh) mesh.scale.set(mesh.scale.x * ratio, 1, mesh.scale.z * ratio);
      }
    }
    sites = sitesNear(lat, lon, 53_000);
    for (const [id, mesh] of monuments) {
      const next = sites.find((p) => p.id === id);
      if (next) mesh.position.set(next.x, 0, next.z);
      else {
        scene.remove(mesh);
        mesh.geometry.dispose();
        monuments.delete(id);
      }
    }
    shadows.invalidate();
    x0 = z0 = Infinity;
    nextReview = 0;
  }
  function update(x: number, z: number, altitude: number, force = false) {
    shadows.focus.value.set(x, z);
    scene.visible = params.uniforms.uLandVisible.value > 0;
    updateMonuments(x, z);
    if (!projection || failed || !scene.visible || altitude > 9_500 || !budget) {
      if (pending.size || blocks.size || retryAt.size) request([]);
      return;
    }
    const { meters } = projection;
    const t = params.uniforms.uElapsed.value;
    if (!force && t < nextReview && Math.hypot(x - x0, z - z0) < meters * 0.28) {
      if (pending.size || blocks.size || retryAt.size || !surface.developedAt(x, z)) return;
    }
    nextReview = t + 0.8;
    x0 = x;
    z0 = z;
    shadows.radius.value = meters * (budget >= 13 ? 1.91 : budget >= 7 ? 1.35 : 1);
    const tiles = cityWindow(projection, x, z);
    request(
      tiles
        .filter((tile) => surface.developedAt(tile.x + meters * 0.5, tile.z + meters * 0.5))
        .slice(0, budget),
    );
  }
  function dispose() {
    worker?.terminate();
    worker = null;
    request([]);
    clearSites();
    material.dispose();
    shadows.dispose();
    reflections.dispose();
    scene.clear();
  }
  return {
    scene,
    setOrigin,
    rebase,
    update,
    dispose,
    async prepareCapture(altitude: number) {
      const { x, y } = shadows.focus.value;
      const refresh = () => {
        retryAt.clear();
        update(x, y, altitude, true);
        if (failed) throw new Error('Building worker unavailable for capture');
      };
      refresh();
      await waitForLayer('buildings', () => pending.size + retryAt.size, refresh);
      return blocks.size;
    },
    setBudget(count: number) {
      if (count === budget) return;
      shadows.invalidate();
      budget = count;
      nextReview = 0;
    },
    sample: shadows.sample,
    reflect: reflections.sample,
    render(
      renderer: THREE.WebGPURenderer,
      camera: THREE.PerspectiveCamera,
      elevation: (x: number, z: number) => number,
    ) {
      const p = shadows.focus.value;
      const ground = scene.children.length ? Math.max(0, elevation(p.x, p.y)) : 0;
      const range = budget >= 13 ? nearbyRadius(camera.position.y - ground) : 0;
      shadows.closeRadius.value = Math.max(1, range);
      for (const block of blocks.values()) if (block) visibility.prepare(block, p, range);
      shadows.render(renderer, scene, material, ground, camera.position);
      reflections.render(
        renderer,
        scene,
        camera,
        params.uniforms.uElapsed.value,
        budget >= 13 && surface.hasWater(),
      );
      if (blocks.size) visibility.cull(camera, blocks.values());
    },
  };
}
