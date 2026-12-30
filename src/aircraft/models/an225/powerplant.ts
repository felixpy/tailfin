import type { DisposableBag } from '@engine/core/disposable';
import { MeshStandardMaterial, type Object3D } from 'three/webgpu';
import { isMesh } from '../../mesh';

export function d18Surfaces(body: Object3D, bag: DisposableBag) {
  const rotors = body.children.filter((part) => part.name.startsWith('Rotor_'));
  let blade: MeshStandardMaterial | undefined;
  for (const rotor of rotors) {
    for (const mesh of rotor.children) {
      if (
        !isMesh(mesh) ||
        !(mesh.material instanceof MeshStandardMaterial) ||
        mesh.material.name !== 'Titanium'
      )
        continue;
      if (!blade) {
        blade = bag.track(mesh.material.clone());
        blade.name = 'D18Fan';
        blade.color.set(0x9ca5ad);
        blade.roughness = 0.351;
        blade.metalness = 0.58;
      }
      mesh.material = blade;
    }
  }
  const pods = body.getObjectByName('D18T');
  if (!pods || !rotors.length) return;
  for (const mesh of pods.children) {
    if (
      !isMesh(mesh) ||
      !(mesh.material instanceof MeshStandardMaterial) ||
      mesh.material.name !== 'Enamel'
    )
      continue;
    const mount = bag.track(mesh.material.clone());
    mount.name = 'D18Mount';
    mesh.material = mount;
    const geometry = bag.track(mesh.geometry.clone());
    const p = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const hub = rotors.find(({ position }) => Math.abs(position.x - x) < 1)!.position;
      const rise = p.getY(i) - hub.y;
      if (rise < 0) uv.setXY(i, 0, 1);
      else uv.setXY(i, (p.getZ(i) - hub.z + 1.29) / 10, (4 - rise) / 4);
    }
    mesh.geometry = geometry;
  }
}
