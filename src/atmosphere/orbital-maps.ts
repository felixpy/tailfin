import { withBaseUrl } from '@engine/core/asset-url';
import type { DisposableBag } from '@engine/core/disposable';
import * as THREE from 'three/webgpu';
import { ASSET_BASE } from '@/config/constants';
import type { FlightMapCoverage } from '@/contracts';
import { orbitalDetail } from './orbital-detail';

export const ORBIT_MAPS = {
  day: 'orbit/day.webp',
  night: 'orbit/night.webp',
  clouds: 'orbit/clouds.webp',
};

export function loadOrbitalMaps(bag: DisposableBag) {
  const manager = new THREE.LoadingManager();
  const ready = new Promise<boolean>((resolve) => {
    manager.onLoad = () => resolve(true);
    manager.onError = () => resolve(false);
    bag.add(() => resolve(false));
  });
  const loader = new THREE.TextureLoader(manager);
  const load = (name: keyof typeof ORBIT_MAPS) => {
    const path = withBaseUrl(ASSET_BASE + '/' + ORBIT_MAPS[name]);
    const map = bag.track(loader.load(path));
    map.name = ORBIT_MAPS[name];
    map.colorSpace = name === 'clouds' ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    map.flipY = false;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = name === 'clouds' ? THREE.MirroredRepeatWrapping : THREE.ClampToEdgeWrapping;
    map.anisotropy = 4;
    return map;
  };
  const maps = {
    day: load('day'),
    night: load('night'),
    clouds: load('clouds'),
    detail: bag.track(orbitalDetail()),
  };
  return {
    ...maps,
    async prepareCapture(): Promise<FlightMapCoverage> {
      const loaded = await ready;
      if (bag.isDisposed || !loaded) throw new Error('Orbital imagery unavailable');
      return {
        source: 'orbit',
        atlasVersion: 'earth-orbit-v2',
        imagery: Object.keys(ORBIT_MAPS).length,
        dem: 0,
        surface: 0,
        detailZoom: 0,
        detailMeters: 0,
        buildings: 0,
        lights: 0,
      };
    },
  };
}
