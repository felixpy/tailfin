import type { DisposableBag } from '@engine/core/disposable';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';
import * as THREE from 'three/webgpu';
import { racingColors } from '../../paint-patterns';
import { lettering, sponsor } from '../../markings';
import { isMesh } from '../../mesh';
import { latchWear } from '../latch-wear';
import { LIVERIES, type AircraftFinish } from '@/config/liveries.catalog';
import type { PaintRig, Surface } from '../../flight-livery';

type Ctx = CanvasRenderingContext2D;
const ICE = '#f5f8f7';
function paintCirrus(c: Ctx, original: CanvasImageSource, finish: AircraftFinish, model: string) {
  c.save();
  const width = 4096,
    height = 4096;
  c.drawImage(original, 0, 0, width, height);
  c.scale(width, height);
  for (const port of [true, false]) {
    const v = port ? 0.985 : 0.65;
    const left = (s: number) => (port ? s : 1 - s);
    const y = (h: number) => 1 - v + 0.31 * (1 - (h + 0.54) / 2.15);
    const handle = (2.86 - 0.02) / 7.72;
    latchWear(c, left(handle - 0.004), y(0.187) + 0.005, port ? 0.016 : -0.013, 0.013);
    racingColors(c, port, v, finish);
    sponsor(
      c,
      'github',
      finish.github,
      left(0.274),
      y(-0.111),
      0.093,
      0.0128,
      'cirrus',
      LIVERIES[finish.livery].trim,
    );
    sponsor(
      c,
      'x',
      finish.x,
      left(0.392),
      y(-0.111),
      0.096,
      0.0128,
      'cirrus',
      LIVERIES[finish.livery].trim,
    );
    lettering(c, model, left(0.088), y(-0.149), 0.094, 0.0086, ICE);
    c.fillStyle = '#283540';
    c.beginPath();
    c.roundRect(left(handle) - 0.0088, y(0.187), 0.0176, 0.0063, 0.0026);
    c.fill();
    c.strokeStyle = '#bdc3c5';
    c.lineWidth = 0.00041;
    c.stroke();
  }
  c.restore();
}

function seatDischargers(mesh: THREE.Mesh, bag: DisposableBag) {
  const shifts = [
    [5.68, -0.0042, 0.026],
    [5.75, -0.0073, -0.158],
    [5.81, -0.0055, -0.38],
  ] as const;
  const shape = bag.track(mesh.geometry.clone());
  const p = shape.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i));
    if (x < 5.66 || p.getZ(i) < 0) continue;
    for (const [span, dy, dz] of shifts) {
      if (Math.abs(x - span) > 0.004) continue;
      p.setY(i, p.getY(i) + dy);
      p.setZ(i, p.getZ(i) + dz);
    }
  }
  shape.computeBoundingBox();
  shape.computeBoundingSphere();
  mesh.geometry = shape;
}

export function prepareCirrusWings(root: THREE.Object3D, bag: DisposableBag) {
  const hull = root.getObjectByName('Fuselage_Body');
  if (!hull) return;
  root.updateMatrixWorld(true);
  const wings: THREE.Mesh[] = [];
  hull.traverse((mesh) => {
    if (!isMesh(mesh) || Array.isArray(mesh.material)) return;
    if (mesh.material.name === 'Mat_FuselagePaint') wings.push(mesh);
    if (mesh.material.name === 'Mat_FuselageCarbon') seatDischargers(mesh, bag);
  });
  for (const mesh of wings) {
    const position = mesh.geometry.getAttribute('position');
    let atlas = mesh.geometry.getAttribute('uv');
    if (!atlas) continue;
    let edited = false;
    const p = new THREE.Vector3();
    for (let i = 0; i < atlas.count; i++) {
      if (
        atlas.getX(i) < 0.359 ||
        atlas.getX(i) > 0.461 ||
        atlas.getY(i) < 0.2 ||
        atlas.getY(i) > 0.29
      )
        continue;
      p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      if (p.y >= -0.7) continue;
      if (!edited) {
        mesh.geometry = bag.track(mesh.geometry.clone());
        atlas = mesh.geometry.getAttribute('uv');
        edited = true;
      }
      atlas.setX(i, 0.163 + (atlas.getX(i) - 0.36) * 0.109);
    }
    if (edited) atlas.needsUpdate = true;
  }
  for (const side of [-1, 1]) {
    const name = side < 0 ? 'GitHub_livery' : 'X_livery';
    const mat = bag.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        name,
        transparent: true,
        opacity: 0.94,
        roughness: 0.32,
        clearcoat: 0.62,
        metalness: 0.13,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        depthWrite: false,
      }),
    );
    for (const mesh of wings) {
      const geometry = new DecalGeometry(
        mesh,
        new THREE.Vector3(side * 3.4, 0.16, -0.237),
        new THREE.Euler(-Math.PI / 2, 0, 0),
        new THREE.Vector3(2.39, 0.303, 0.92),
      );
      const normal = geometry.getAttribute('normal');
      const top: number[] = [];
      for (let i = 0; i < normal.count; i += 3)
        if (normal.getY(i) > 0.64) top.push(i, i + 1, i + 2);
      if (!top.length) {
        geometry.dispose();
        continue;
      }
      geometry.setIndex(top);
      const sticker = new THREE.Mesh(bag.track(geometry), mat);
      sticker.receiveShadow = true;
      sticker.name = name;
      root.add(sticker);
    }
  }
}

export function cirrusRig(original: CanvasImageSource, model: string): PaintRig {
  const wing = (field: 'github' | 'x'): Surface => ({
    width: 1536,
    height: 256,
    flipY: true,
    field,
    draw(c, finish) {
      c.clearRect(0, 0, 1536, 256);
      sponsor(c, field, finish[field], 768, 128, 1460, 225, 'wing', LIVERIES[finish.livery].trim);
    },
  });
  return {
    surfaces: new Map<string, Surface>([
      [
        'Mat_FuselagePaint',
        { width: 4096, height: 4096, draw: (c, f) => paintCirrus(c, original, f, model) },
      ],
      ['GitHub_livery', wing('github')],
      ['X_livery', wing('x')],
    ]),
  };
}
