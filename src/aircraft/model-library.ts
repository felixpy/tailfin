import * as THREE from 'three/webgpu';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { DisposableBag } from '@engine/core/disposable';
import { loadCompressedGLB, type LoadedGLB } from '@engine/three/asset-loader';
import { createAirframeCache } from './airframe-cache';
import { loadWebPTexture } from './texture-loader';

function hasMaterial(node: THREE.Object3D): node is THREE.Mesh | THREE.Line | THREE.Points {
  return node instanceof THREE.Mesh || node instanceof THREE.Line || node instanceof THREE.Points;
}

export function instantiateModel(template: LoadedGLB, lifetime: DisposableBag): LoadedGLB {
  const scene = clone(template.scene) as THREE.Group;
  const byName = new Map<string, THREE.Object3D>();
  const materials = new Map<THREE.Material, THREE.Material>();
  const skeletons = new Set<THREE.Skeleton>();
  function instance(source: THREE.Material) {
    let material = materials.get(source);
    if (!material) {
      material = lifetime.track(source.clone());
      materials.set(source, material);
    }
    return material;
  }
  scene.traverse((node) => {
    if (node.name) byName.set(node.name, node);
    if (node instanceof THREE.SkinnedMesh) skeletons.add(node.skeleton);
    if (hasMaterial(node)) {
      const m = node.material;
      node.material = Array.isArray(m) ? m.map(instance) : instance(m);
    }
  });
  for (const skeleton of skeletons) lifetime.track(skeleton);
  return {
    scene,
    byName,
    animations: template.animations,
    getNode: (name) => byName.get(name),
    gltf: { ...template.gltf, scene, scenes: [scene] },
  };
}

export function createModelLibrary(
  scope: DisposableBag,
  load = loadCompressedGLB,
): typeof loadCompressedGLB {
  const cache = createAirframeCache(scope, load, 2);
  return async (url, lifetime, progress) => {
    const lease = cache.acquire(url, progress);
    lifetime.add(lease.release);
    const template = await lease.ready;
    if (scope.isDisposed || lifetime.isDisposed) throw new Error('Model released while loading');
    return instantiateModel(template, lifetime);
  };
}

export type FlightTextureLoader = (
  url: string,
  colorSpace: THREE.ColorSpace,
  lifetime: DisposableBag,
) => Promise<THREE.Texture>;

export function createTextureLibrary(
  scope: DisposableBag,
  load = loadWebPTexture,
): FlightTextureLoader {
  function forSpace(colorSpace: THREE.ColorSpace) {
    return createAirframeCache(scope, (url: string, bag) => load(url, colorSpace, bag), 0);
  }
  const maps = new Map<THREE.ColorSpace, ReturnType<typeof forSpace>>();
  return async (url, colorSpace, lifetime) => {
    let cache = maps.get(colorSpace);
    if (!cache) {
      cache = forSpace(colorSpace);
      maps.set(colorSpace, cache);
    }
    const lease = cache.acquire(url);
    lifetime.add(lease.release);
    const texture = await lease.ready;
    if (scope.isDisposed || lifetime.isDisposed) throw new Error('Texture released while loading');
    return texture;
  };
}
