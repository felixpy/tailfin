import {
  BufferAttribute,
  MeshStandardMaterial,
  type BufferGeometry,
  type Object3D,
} from 'three/webgpu';
import type { DisposableBag } from '@engine/core/disposable';
import { isMesh } from '../../mesh';
import { hatch, joint, line } from '../../panel-markings';

type Ctx = CanvasRenderingContext2D;

function mountUV(geometry: BufferGeometry) {
  const p = geometry.getAttribute('position');
  const uv = new BufferAttribute(new Float32Array(p.count * 2), 2);
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(p.getX(i)) > 0.5) uv.setXY(i, 0, 0);
    else uv.setXY(i, p.getZ(i) / 12, (3.6 - p.getY(i)) / 6);
  }
  return uv;
}

export function trentSurfaces(body: Object3D, bag: DisposableBag) {
  let fairing: MeshStandardMaterial | undefined;
  for (const side of ['L', 'R']) {
    const pod = body.getObjectByName('Trent_' + side);
    pod?.traverse((mesh) => {
      if (!isMesh(mesh) || !(mesh.material instanceof MeshStandardMaterial)) return;
      if (mesh.material.name !== 'Porcelain') return;
      fairing ??= bag.track(mesh.material.clone());
      fairing.name = 'TrentMount';
      mesh.material = fairing;
      const geometry = bag.track(mesh.geometry.clone());
      geometry.setAttribute('uv', mountUV(geometry));
      mesh.geometry = geometry;
    });
  }
}

export function mount(c: Ctx) {
  c.fillStyle = '#ebeff3';
  c.fillRect(0, 0, 768, 384);
  c.save();
  c.scale(64, 64);
  for (const x of [2.24, 3.54, 4.68, 5.94, 7, 7.84]) joint(c, x, 0, x, 3, 0.018);
  joint(c, 2.23, 1.35, 6.95, 0.857, 0.022);
  joint(c, 3.53, 1.631, 6.95, 1.71, 0.02);
  hatch(c, 4.034, 1.509, 0.43, 0.274, 0.056);
  for (let i = 0; i < 7; i++)
    line(c, 5.12 + i * 0.082, 1.254, 5.05 + i * 0.082, 1.52, 0.039, '#3d4a54');
  c.restore();
}
