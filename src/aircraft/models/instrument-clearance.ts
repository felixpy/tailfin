import type { DisposableBag } from '@engine/core/disposable';
import type { BufferGeometry, Object3D } from 'three/webgpu';
import { isMesh } from '../mesh';

type Shift = readonly [height: number, station: number, outboard?: number];
type Fit = (material: string, x: number, height: number, station: number) => Shift | undefined;

function fit(panel: Object3D | undefined, bag: DisposableBag, nose: number, select: Fit) {
  for (const mesh of panel?.children ?? []) {
    if (!isMesh(mesh) || Array.isArray(mesh.material)) continue;
    const p = mesh.geometry.getAttribute('position');
    if (!p) continue;
    let shape: BufferGeometry | undefined;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const z = p.getZ(i);
      const move = select(mesh.material.name, Math.abs(p.getX(i)), y, z + nose);
      if (!move) continue;
      shape ??= bag.track(mesh.geometry.clone());
      const q = shape.getAttribute('position');
      if (move[2]) q.setX(i, p.getX(i) + Math.sign(p.getX(i)) * move[2]);
      q.setY(i, y + move[0]);
      q.setZ(i, z + move[1]);
    }
    if (!shape) continue;
    shape.computeBoundingBox();
    shape.computeBoundingSphere();
    mesh.geometry = shape;
  }
}

const toeBrake: Shift = [0, 0.221];
const innerBrake: Shift = [0, 0.221, 0.036];

export function fitCirrusPedals(deck: Object3D, bag: DisposableBag) {
  fit(deck, bag, 0, (m, x, y, z) => {
    if (m !== 'Mat_CockpitMetal' && m !== 'Mat_ChromeMetal') return;
    if (y < -0.323 || y > -0.12 || z < -0.999 || z > -0.87) return;
    if (Math.abs(x - 0.135) < 0.04) return innerBrake;
    if (Math.abs(x - 0.345) < 0.04) return toeBrake;
    return undefined;
  });
}

const brow: Shift = [0.032, -0.067];

export function fitAirbusGlareshield(deck: Object3D, bag: DisposableBag) {
  fit(deck.getObjectByName('Cockpit'), bag, 36.895, (m, x, y, s) => {
    if (s < 4.37 || s > 5.071 || x > 1.345 || y > 1.154 || y < 0.88) return;
    if (m === 'Glare') return x > 1.303 && s > 4.48 && s < 4.62 ? undefined : brow;
    if (y < 0.915 || y > 1.135 || (m === 'Grip' && s < 4.597)) return;
    if ((m === 'Seal' || m === 'Rubber') && y > 1.028) return;
    if (m === 'Panel' && (x > 1.155 || s < 4.955)) return;
    if (m === 'Plate' || m === 'Alloy' || m === 'Leather') return;
    return brow;
  });
}

const coaming: Shift = [0.026, -0.046];
const consoleTop: Shift = [-0.14, 0];
const plinth: Shift = [-0.259, 0];

export function fitMriyaControls(deck: Object3D, bag: DisposableBag) {
  for (const name of ['ColumnL', 'ColumnR']) {
    const column = deck.getObjectByName(name);
    if (column) column.position.y -= 0.18;
  }
  fit(deck.getObjectByName('PilotStation'), bag, 42, (m, x, y, s) => {
    if (x < 1.347 && y > 2.9 && y < 3.035) {
      if (m === 'Vinyl' && x < 0.01 && y > 2.98) return;
      if ((s > 6.8 && s < 6.86) || (s > 7.19 && s < 7.274) || (x < 0.31 && s > 6.93 && s < 6.99))
        return coaming;
    }
    if (x < 1.072 || x > 1.505 || y > 2.733 || y < 2.17 || s > 8.66) return;
    if (m === 'Panel') {
      if (s < 7.135 || y > 2.663) return;
      return y < 2.25 ? plinth : consoleTop;
    }
    if (s >= 7.191 && x <= 1.456 && y >= 2.56) return consoleTop;
    return undefined;
  });
}
