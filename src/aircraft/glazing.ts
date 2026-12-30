import type { DisposableBag } from '@engine/core/disposable';
import * as THREE from 'three/webgpu';
import {
  abs,
  cameraPosition,
  dot,
  normalWorld,
  normalize,
  positionWorld,
  pow,
  reflect,
  uniform,
  vec3,
} from 'three/tsl';
import type { AircraftEnvironment } from './runtime';

export function bindTransportExterior(
  body: THREE.Object3D,
  glass: THREE.Material,
  reflection: number,
  finishes: Map<string, THREE.MeshStandardMaterial>,
) {
  body.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh) || !(mesh.material instanceof THREE.MeshStandardMaterial))
      return;
    const material = mesh.material;
    if (material.name === 'Glass' || material.name === 'Quartz') {
      mesh.material = glass;
      return;
    }
    material.envMapIntensity = reflection;
    finishes.set(material.name, material);
  });
}

export function glazing(
  bag: DisposableBag,
  reflectSky: AircraftEnvironment['reflectSky'],
  reflectance = 0.091,
) {
  const glass = bag.track(
    new THREE.MeshPhysicalNodeMaterial({
      name: 'Glass',
      color: 0x21383f,
      metalness: 0,
      roughness: 0.136,
      envMapIntensity: 0.39,
      clearcoat: 0.22,
      clearcoatRoughness: 0.11,
    }),
  );
  const cabin = uniform(0);
  const normal = normalize(normalWorld);
  const sight = normalize(cameraPosition.sub(positionWorld));
  const reflection = reflect(sight.negate(), normal);
  const incidence = abs(dot(sight, normal)).clamp();
  const fresnel = pow(incidence.oneMinus(), 5)
    .mul(1 - reflectance)
    .add(reflectance);
  const sky = reflectSky?.(positionWorld, reflection) ?? vec3(0.17, 0.24, 0.31);
  glass.emissiveNode = sky
    .clamp(0, 8)
    .mul(fresnel)
    .mul(vec3(0.9, 1, 0.99))
    .add(vec3(0.97, 0.6, 0.34).mul(cabin).mul(incidence));
  return { glass, cabin };
}
