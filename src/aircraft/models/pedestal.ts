import type { DisposableBag } from '@engine/core/disposable';
import { createPaint } from '@engine/three/canvas-texture';
import * as THREE from 'three/webgpu';
import { deckParts } from './deck-parts';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export function pedestal(bag: DisposableBag, nose: number, top: number) {
  const { part, build } = deckParts(bag);
  const { ctx: c, texture } = createPaint(1024, 1024, bag);
  const xyz: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  let cell = 0;
  const ink = '#ecede2',
    dark = '#192434';
  function label(text: string, x: number, y: number, h: number, width: number, color = ink) {
    c.font = 'bold ' + h + 'px Arial, sans-serif';
    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, x, y, width);
  }
  function face(
    x: number,
    z: number,
    height: number,
    w: number,
    d: number,
    u: number,
    v: number,
    pw: number,
    pd: number,
    slope = 0,
  ) {
    const base = xyz.length / 3;
    for (const [i, j] of [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
    ] as const) {
      const dz = d * (j - 0.5);
      xyz.push((x + w * (i - 0.5)) * 0.001, (height + slope * dz + 0.45) * 0.001, (z + dz) * 0.001);
      uv.push((u + pw * i) / 1024, (v + pd * j) / 1024);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  function key(
    text: string,
    x: number,
    z: number,
    height: number,
    w: number,
    d: number,
    pale = false,
  ) {
    const u = (cell % 16) * 64,
      v = Math.floor(cell / 16) * 64;
    cell++;
    label(
      text,
      u + 32,
      v + 34,
      text.length === 1 ? 41 : text.length === 2 ? 30 : 25,
      54,
      pale ? dark : ink,
    );
    face(x, z, height, w, d, u, v, 64, 64);
  }
  function tray(x: number, z: number, w: number, d: number, tint: number) {
    part(new RoundedBoxGeometry(w, 4, d, 1, 1.8).translate(x, 1.95, z), tint, 0.61, 0.17);
  }
  function install(parent: THREE.Object3D, mode: 'instanced' | 'rigid' = 'instanced') {
    const name = 'Pedestal fittings';
    const controls = mode === 'rigid' ? build(name) : build(name, 1);
    controls.scale.setScalar(0.001);
    controls.position.set(0, top, -nose);
    const geo = bag.track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const legends = new THREE.Mesh(
      geo,
      bag.track(
        new THREE.MeshStandardMaterial({
          map: texture,
          emissiveMap: texture,
          emissive: 0xfff1cf,
          emissiveIntensity: 0.37,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -2,
          roughness: 0.77,
          envMapIntensity: 0.15,
        }),
      ),
    );
    legends.name = 'Pedestal markings';
    legends.position.copy(controls.position);
    parent.add(controls, legends);
  }
  return { c, part, face, label, key, tray, install, ink };
}
