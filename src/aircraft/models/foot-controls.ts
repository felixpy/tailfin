import type { DisposableBag } from '@engine/core/disposable';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as THREE from 'three/webgpu';
import {
  attribute,
  length,
  positionGeometry,
  positionLocal,
  smoothstep,
  uniform,
  vec3,
} from 'three/tsl';
import { deckParts } from './deck-parts';

const wells = {
  cirrus: { seat: 0.258, foot: 0.087, floor: -0.33, z: -0.689 },
  mriya: { seat: 0.654, foot: 0.158, floor: 1.928, z: 7.188 - 42 },
  globemaster: { seat: 0.688, foot: 0.153, floor: 0.104, z: 2.944 - 26.5 },
} as const;
type Type = keyof typeof wells;
const box = (w: number, h: number, d: number, r = 0.002) => new RoundedBoxGeometry(w, h, d, 1, r);
const pin = (r: number, w: number) => new THREE.CylinderGeometry(r, r, w, 12).rotateZ(Math.PI / 2);
const steel = 0x93a0aa,
  rubber = 0x23292f,
  shoe = 0x455360;

export function footControls(bag: DisposableBag, type: Type) {
  const { seat, foot, floor, z } = wells[type];
  const { part, build, finish } = deckParts(bag);
  const light = type === 'cirrus',
    heavy = type === 'globemaster';
  const height = light ? 0.12 : heavy ? 0.224 : 0.139;
  const rake = light ? -Math.PI / 10 : heavy ? -0.27 : -0.49;
  const width = light ? 0.068 : heavy ? 0.141 : 0.138;
  const depth = light ? 0.007 : heavy ? 0.027 : 0.009;
  const centre = light ? 0 : heavy ? 0 : 0.003;
  function face(g: THREE.BufferGeometry, y: number, d: number) {
    return g.translate(0, y, d).rotateX(rake).translate(0, height, centre);
  }
  if (light) {
    part(box(0.062, 0.02, 0.086).translate(0, 0.012, -0.055), shoe);
    part(pin(0.012, 0.049).translate(0, 0.022, -0.07), steel, 0.32, 0.65);
    part(pin(0.007, 0.061).translate(0, 0.022, -0.07), 0xbec8cd, 0.3, 0.76);
    part(face(pin(0.009, 0.076), -0.056, 0), steel, 0.34, 0.54);
    for (const s of [-1, 1]) {
      part(
        new THREE.BoxGeometry(0.009, 0.069, 0.014)
          .rotateX(0.87)
          .translate(s * 0.022, 0.042, -0.009),
        shoe,
      );
    }
  } else {
    if (!heavy) part(face(box(width, 0.186, depth * 2, 0.007), 0, 0), 0x7e9bad, 0.36, 0.51);
    const base = heavy ? 0.123 : 0.058;
    const axis = heavy ? 0.027 : 0.046;
    const stem = heavy ? -0.175 : -0.228;
    part(
      box(0.134, 0.016, axis - stem + 0.004, 0.005).translate(0, 0.008, (stem + axis) / 2),
      shoe,
    );
    part(box(0.122, 0.119, 0.014).translate(0, 0.0595, stem + 0.004), heavy ? shoe : 0x506d7d);
    for (const s of [-1, 1]) {
      const x = s * 0.052;
      const rise = base - 0.012,
        span = axis - (stem + 0.016);
      part(
        box(0.02, 0.024, Math.hypot(rise, span))
          .rotateX(-Math.atan2(rise, span))
          .translate(x, 0.012 + rise / 2, axis - span / 2),
        heavy ? shoe : 0x5b7886,
      );
      part(pin(0.023, 0.025).translate(x, base, axis), shoe);
      part(pin(0.011, 0.012).translate(s * 0.077, base, axis), steel, 0.31, 0.68);
      part(
        new THREE.CylinderGeometry(0.005, 0.005, 0.004, 6).translate(x, 0.018, stem + 0.028),
        steel,
        0.4,
        0.66,
      );
    }
    part(pin(0.016, 0.15).translate(0, base, axis), steel, 0.32, 0.61);
    part(
      face(box(width - 0.01, heavy ? 0.191 : 0.154, 0.006, 0.003), 0.006, depth + 0.002),
      steel,
      0.39,
      0.57,
    );
  }
  const padHeight = light ? 0.103 : heavy ? 0.173 : 0.135;
  const front = depth + (light ? 0.002 : 0.008);
  part(face(box(width - 0.019, padHeight, 0.008, 0.003), 0.008, front), rubber, 0.78, 0);
  const n = light ? 6 : heavy ? 10 : 8;
  for (let i = 0; i < n; i++) {
    const y = 0.008 + ((i + 0.5) / n - 0.5) * padHeight;
    part(
      face(new THREE.BoxGeometry(width - 0.027, 0.006, 0.004), y, front + 0.005),
      light ? 0x596571 : 0x46535e,
      0.68,
      0,
    );
  }
  const heel = light ? 0.161 : heavy ? 0.234 : 0.114;
  const strip = light ? 0.218 : heavy ? 0.329 : 0.189;
  const w = light ? 0.109 : heavy ? 0.13 : 0.153;
  const step = heavy ? 0.092 : 0;
  if (heavy) {
    for (const side of [-1, 1]) {
      part(box(0.016, step, strip - 0.014).translate(side * 0.049, step / 2, heel), shoe);
      part(box(0.03, 0.008, strip - 0.005).translate(side * 0.049, 0.004, heel), 0x303b46);
    }
    for (const end of [-1, 1])
      part(
        box(0.098, 0.027, 0.01).translate(0, step - 0.014, heel + end * (strip / 2 - 0.021)),
        shoe,
      );
  }
  part(box(w, 0.007, strip, 0.003).translate(0, step + 0.0035, heel), 0x69737c, 0.43, 0.58);
  part(box(w - 0.009, 0.004, strip - 0.012).translate(0, step + 0.008, heel), rubber, 0.78, 0);
  for (const s of [-1, 1])
    for (const d of [-1, 1])
      part(
        new THREE.CylinderGeometry(0.004, 0.004, 0.003, 6).translate(
          s * (w / 2 - 0.012),
          step + 0.01,
          heel + d * (strip / 2 - 0.014),
        ),
        steel,
        0.37,
        0.62,
      );
  for (let j = 0; j < 13; j++)
    part(
      new THREE.BoxGeometry(w - 0.04, 0.0016, 0.004).translate(
        0,
        step + 0.0106,
        heel + strip * (j - 6) * 0.062,
      ),
      0x343e47,
      0.71,
      0,
    );
  const pedals = build('Toe brakes and heel plates', 4);
  const buff = length(
    positionGeometry.sub(vec3(0.004, step + 0.012, heel)).div(vec3(0.046, 0.028, 0.089)),
  );
  const wear = smoothstep(0.1, 1.1, buff).oneMinus().mul(finish.y.equal(0).select(1, 0));
  pedals.material.colorNode = vec3(1).add(wear.mul(0.92));
  pedals.material.roughnessNode = finish.x.sub(wear.mul(0.27));
  let i = 0;
  for (const station of [-1, 1]) {
    const flood = bag.track(
      new THREE.PointLight(0xffe8c7, light ? 0.101 : 0.236, light ? 0.384 : 0.672),
    );
    flood.position.set(
      station * seat,
      floor + (light ? 0.229 : heavy ? 0.396 : 0.323),
      z + (light ? 0.126 : 0.191),
    );
    pedals.add(flood);
    for (const side of [-1, 1])
      pedals.setMatrixAt(
        i++,
        new THREE.Matrix4().makeTranslation(station * seat + side * foot, floor, z),
      );
  }
  return pedals;
}

export function columnMounts(
  bag: DisposableBag,
  type: 'globemaster' | 'mriya',
  deck: THREE.Object3D,
) {
  const { seat, floor } = wells[type];
  const { part, build } = deckParts(bag);
  const stick = type === 'globemaster';
  const z = stick ? 3.179 - 26.5 : 7.565 - 42;
  const forward = stick ? 2.769 - 26.5 : 6.958 - 42;
  part(
    new THREE.BoxGeometry(2 * seat, 0.432, 0.034).translate(0, 0.216, forward - z - 0.017),
    0x252d37,
    0.76,
    0,
  );
  for (const s of [-1, 1])
    part(
      new THREE.BoxGeometry(0.028, 0.42, 0.427).translate(
        s * (stick ? 0.494 : 0.432),
        0.21,
        forward - z + 0.211,
      ),
      0x2c3442,
      0.79,
      0,
    );
  if (stick) {
    part(box(0.169, 0.032, 0.193, 0.009).translate(0, 0.016, 0), shoe);
    part(new THREE.CylinderGeometry(0.067, 0.082, 0.185, 16).translate(0, 0.12, 0), 0x344451);
    for (let j = 0; j < 5; j++) {
      const r = 0.067 - j * 0.003;
      part(
        new THREE.CylinderGeometry(r - 0.008, r, 0.013, 16).translate(0, 0.213 + j * 0.011, 0),
        rubber,
        0.74,
        0,
      );
    }
    part(pin(0.043, 0.116).translate(0, 0.259, 0), rubber, 0.65, 0);
    part(pin(0.017, 0.124).translate(0, 0.259, 0), steel, 0.38, 0.69);
  } else {
    part(box(0.398, 0.014, 0.369, 0.006).translate(0, 0.007, 0.026), 0x536775);
    part(box(0.366, 0.008, 0.342, 0.003).translate(0, 0.017, 0.026), 0x1c222a, 0.72, 0);
    const profile = [
      [0.161, 0.018],
      [0.155, 0.026],
      [0.147, 0.024],
      [0.138, 0.039],
      [0.129, 0.041],
      [0.122, 0.036],
      [0.109, 0.055],
      [0.101, 0.058],
      [0.094, 0.053],
      [0.084, 0.073],
      [0.076, 0.075],
      [0.068, 0.071],
      [0.062, 0.089],
      [0.058, 0.093],
      [0.044, 0.093],
    ] as const;
    const bellows = new THREE.LatheGeometry(
      profile.map(([r, h]) => new THREE.Vector2(r, h)),
      48,
    );
    const vertices = bellows.getAttribute('position');
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i),
        depth = vertices.getZ(i);
      const r = Math.hypot(x, depth);
      const flange = THREE.MathUtils.clamp((r - 0.059) / 0.102, 0, 1);
      const k = Math.pow((x / r) ** 6 + (depth / r) ** 6, -1 / 6) - 1;
      vertices.setX(i, x * (1 + (k + 0.08) * flange));
      vertices.setZ(i, depth * (1 + k * flange) + 0.026 * flange);
    }
    const boot = mergeVertices(bellows.deleteAttribute('normal').deleteAttribute('uv'));
    boot.computeVertexNormals();
    part(boot, 0x343e47, 0.68, 0);
    part(
      new THREE.CylinderGeometry(0.059, 0.061, 0.012, 32, 1, true).translate(0, 0.092, 0),
      steel,
      0.34,
      0.65,
    );
    part(
      new THREE.RingGeometry(0.043, 0.059, 32).rotateX(-Math.PI / 2).translate(0, 0.098, 0),
      0x222934,
    );
  }
  for (const x of [-1, 1])
    for (const d of [-1, 1]) {
      part(
        new THREE.CylinderGeometry(0.005, 0.005, 0.003, 6).translate(
          x * (stick ? 0.074 : 0.188),
          stick ? 0.033 : 0.015,
          stick ? d * 0.08 : 0.026 + d * 0.154,
        ),
        steel,
        0.37,
        0.62,
      );
    }
  const mounts = build('Column sockets', 2);
  mounts.material.emissiveNode = attribute('color', 'vec3').mul(0.105);
  const column = deck.getObjectByName('ColumnL');
  if (!stick && column) {
    const slide = uniform(new THREE.Vector3());
    const flex = smoothstep(0.021, 0.086, positionGeometry.y).mul(
      positionGeometry.z.greaterThan(-0.175).select(1, 0),
    );
    mounts.material.positionNode = positionLocal.add(slide.mul(flex));
    mounts.onBeforeRender = () => {
      const v = slide.value.set(0, -0.613, 0.052).applyQuaternion(column.quaternion);
      v.multiplyScalar((floor + 0.092 - column.position.y) / v.y);
      v.set(v.x, 0, v.z + column.position.z - z);
    };
  }
  for (const s of [-1, 1])
    mounts.setMatrixAt(s < 0 ? 0 : 1, new THREE.Matrix4().makeTranslation(s * seat, floor, z));
  return mounts;
}
