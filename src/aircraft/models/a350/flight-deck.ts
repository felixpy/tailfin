import type { DisposableBag } from '@engine/core/disposable';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { deckParts } from '../deck-parts';
import * as THREE from 'three/webgpu';
import {
  abs,
  fract,
  fwidth,
  length,
  max,
  mix,
  mx_noise_float,
  positionGeometry,
  positionLocal,
  smoothstep,
  vec2,
  vec3,
} from 'three/tsl';
import { line } from '../../panel-markings';

export function tableEdges(plate: THREE.CanvasTexture) {
  const c = plate.image.getContext('2d')!;
  c.save();
  c.setTransform(c.canvas.width / 2592, 0, 0, c.canvas.height / 681, 0, 0);
  for (const sign of [-1, 1]) {
    c.save();
    c.translate(1296 + sign * 510, 957 - 447);
    const centre = sign < 0 ? 37 : -24;
    const lip = c.createLinearGradient(0, 6, 0, 12.5);
    lip.addColorStop(0, '#c6c8bc85');
    lip.addColorStop(0.38, '#9da59f6a');
    lip.addColorStop(1, '#cfd3cf00');
    c.fillStyle = lip;
    c.fillRect(-185, 6, 370, 6.5);
    c.translate(centre, 0);
    c.save();
    c.scale(1, 0.24);
    const polish = c.createRadialGradient(0, 84, 2, 0, 84, 91);
    polish.addColorStop(0, '#cab89b40');
    polish.addColorStop(1, '#a6a9a400');
    c.fillStyle = polish;
    c.fillRect(-95, 27, 190, 151);
    c.restore();
    c.lineCap = 'round';
    for (const [x, w, z] of [
      [-61, 22, 7],
      [-34, 49, 6],
      [26, 19, 7],
      [-42, 29, 23],
      [7, 33, 24],
    ] as const) {
      line(c, x, z, x + w, z + 0.1, 1.7, '#f5eddb8c');
      line(c, x + 2, z + 2, x + w * 0.71, z + 2, 0.85, '#f4eadba3');
    }
    for (const x of [-57, -26, -22, 24, 31]) {
      const y = 29 + Math.sin(x) * 4;
      line(c, x, y, x + sign * 6, y + 6, 1.25, '#d8dfdb56');
      line(c, x - 3, y + 1, x + sign * 2, y + 5, 1, '#23232660');
    }
    c.restore();
  }
  c.restore();
}

export const footwell = { x: 0.553, y: 0.0955, z: -31.747, spacing: 0.244 };

export function footwells(m: THREE.MeshPhysicalNodeMaterial) {
  const p = positionLocal;
  const grain = m.roughnessNode as THREE.Node<'float'>;
  const foot = abs(p.x).sub(footwell.x);
  const station = p.z.sub(footwell.z);
  const border = length(max(abs(vec2(foot, station)).sub(vec2(0.201, 0.17)), vec2(0)));
  const floor = smoothstep(0.001, 0.009, abs(p.y.sub(footwell.y))).oneMinus();
  const pad = smoothstep(0.013, 0.016, border).oneMinus().mul(floor);
  const inset = smoothstep(0.002, 0.004, border).oneMinus();
  const profile = smoothstep(0.09, 0.25, abs(fract(station.mul(118)).sub(0.5)));
  const ridges = mix(profile, 0.66, smoothstep(0.0018, 0.005, fwidth(station)));
  const z = station.add(foot.mul(0.24));
  const x = abs(foot)
    .sub(footwell.spacing / 2)
    .add(z.mul(0.16));
  const scuff = mx_noise_float(p.mul(vec3(117, 42, 21)));
  const edge = length(vec2(x.mul(14), z.mul(7.8))).add(scuff.mul(0.35));
  const wear = smoothstep(0.14, 1.18, edge).oneMinus().mul(inset);
  const base = m.colorNode as THREE.Node<'vec3'>;
  const rubber = base.mul(ridges.mul(0.93).add(0.63).mul(inset).add(0.43));
  const buff = vec3(0.063, 0.055, 0.045).mul(wear).mul(scuff.add(1.1));
  m.colorNode = mix(base, rubber.add(buff), pad);
  m.roughnessNode = grain.sub(wear.mul(pad).mul(0.24));
}

export function rudderPedals(bag: DisposableBag) {
  const { part, build, finish } = deckParts(bag);
  const pin = (radius: number, width: number, x = 0) =>
    new THREE.CylinderGeometry(radius, radius, width, 12)
      .rotateZ(Math.PI / 2)
      .translate(x, 0.044, -0.153);
  part(new RoundedBoxGeometry(0.121, 0.148, 0.016, 1, 0.005).translate(0, 0.074, -0.307), 0x303b49);
  part(new THREE.BoxGeometry(0.11, 0.016, 0.142).translate(0, 0.008, -0.239), 0x313a46);
  for (const side of [-1, 1]) {
    part(
      new THREE.BoxGeometry(0.015, 0.022, 0.151)
        .rotateX(0.244)
        .translate(side * 0.043, 0.062, -0.225),
      0x526271,
    );
    part(pin(0.017, 0.02, side * 0.052), 0x465364, 0.36, 0.46);
    part(pin(0.009, 0.005, side * 0.066), 0xb6c0ca, 0.29, 0.72);
    part(
      new THREE.CylinderGeometry(0.0045, 0.0045, 0.003, 6)
        .rotateX(Math.PI / 2)
        .translate(side * 0.046, 0.13, -0.298),
      0x77818b,
      0.43,
      0.56,
    );
  }
  part(pin(0.012, 0.13), 0x9caab4, 0.34, 0.56);
  part(
    new THREE.CylinderGeometry(0.0175, 0.0175, 0.01, 12)
      .rotateX(Math.PI / 2)
      .translate(0, 0.112, -0.294),
    0x606f7e,
    0.38,
    0.45,
  );
  part(
    new THREE.CylinderGeometry(0.01, 0.013, 0.11, 10)
      .rotateX(Math.PI / 2)
      .translate(0, 0.112, -0.25),
    0x8898a5,
    0.31,
    0.62,
  );
  const tread = (shape: THREE.BufferGeometry, x: number, y: number, z: number) =>
    shape.translate(x, y, z).rotateX(-0.61).translate(0, 0.044, -0.153);
  part(
    tread(new RoundedBoxGeometry(0.122, 0.15, 0.017, 1, 0.008), 0, 0.076, 0),
    0x96a4ac,
    0.38,
    0.58,
  );
  part(
    tread(new RoundedBoxGeometry(0.111, 0.119, 0.009, 1, 0.004), 0, 0.082, 0.012),
    0x1e252e,
    0.79,
    0,
  );
  for (let j = 0; j < 8; j++) {
    const y = 0.033 + j * 0.014;
    part(tread(new THREE.BoxGeometry(0.099, 0.006, 0.004), 0, y, 0.018), 0x39434d, 0.68, 0);
  }
  const pedals = build('Rudder pedals', 4);
  const material = pedals.material;
  const sole = positionGeometry.sub(vec3(0.003, 0.126, -0.184)).div(vec3(0.048, 0.062, 0.05));
  const polished = smoothstep(0.12, 1.12, length(sole))
    .oneMinus()
    .mul(finish.y.equal(0).select(1, 0));
  material.colorNode = vec3(1).add(polished.mul(0.7));
  material.roughnessNode = finish.x.sub(polished.mul(0.21));
  let index = 0;
  for (const seat of [-1, 1])
    for (const foot of [-1, 1]) {
      const x = seat * footwell.x + (foot * footwell.spacing) / 2;
      pedals.setMatrixAt(index++, new THREE.Matrix4().makeTranslation(x, footwell.y, footwell.z));
    }
  return pedals;
}
