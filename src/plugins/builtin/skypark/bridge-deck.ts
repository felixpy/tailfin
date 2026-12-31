import * as THREE from 'three/webgpu';
import { floorUV, stationFloor, pedestalUV, pedestalShadow } from './bridge-footings';
import { box, disc, type Finishes } from './cockpit-hardware';
import { aftBulkhead } from './bridge-deck-aft';
import type { ShipContext } from './spec';

const floorY = -1650;
const stations = [-5540, -4700, -3690, -2680, -1670, -660, 350, 1360, 2310];

function tread(ctx: ShipContext) {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  let seed = 931;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const a = (i % 16) - 7.5;
      const b = ((j % 16) - 7.5) * ((i ^ j) & 16 ? 1 : -1);
      const length = Math.max(0, Math.abs(a - b) * 0.707 - 4.6);
      const edge = Math.hypot(length, (a + b) * 0.707);
      const lift = THREE.MathUtils.smoothstep(2.96 - edge, 0, 1.85);
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const grain = seed / 4294967296;
      const tint = 157 + 63 * lift + 31 * grain;
      const k = 4 * (i + j * size);
      pixels[k] = pixels[k + 1] = pixels[k + 2] = tint;
      pixels[k + 3] = 255;
    }
  }
  const map = ctx.bag.track(new THREE.DataTexture(pixels, size, size));
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return ctx.bag.track(
    new THREE.MeshStandardMaterial({
      name: 'Rolled bridge tread',
      color: 0x687783,
      map,
      bumpMap: map,
      bumpScale: 0.0038,
      aoMap: pedestalShadow(ctx),
      roughness: 0.58,
      metalness: 0.42,
      envMapIntensity: 0.41,
    }),
  );
}

function panel(
  body: THREE.Group,
  mat: THREE.MeshStandardMaterial,
  x: number,
  z: number,
  width: number,
  length: number,
) {
  const plate = box(body, mat, [x, floorY - 9, z], [width, 18, length], 4);
  const position = plate.geometry.getAttribute('position');
  const normal = plate.geometry.getAttribute('normal');
  const uv = plate.geometry.getAttribute('uv');
  const detail = new THREE.BufferAttribute(new Float32Array(position.count * 2), 2);
  plate.geometry.setAttribute('uv1', detail);
  for (let i = 0; i < position.count; i++) {
    const px = position.getX(i) + x,
      pz = position.getZ(i) + z;
    if (mat.aoMap?.channel === 1) {
      detail.setXY(i, ...pedestalUV(px, pz));
      if (normal.getY(i) > 0.4) uv.setXY(i, px / 600, -pz / 600);
    } else {
      uv.setXY(i, ...floorUV(px, pz));
      detail.setXY(i, px / 237, -pz / 237);
    }
  }
}

function lightTrack(
  body: THREE.Group,
  m: Finishes,
  x: number,
  z: number,
  length: number,
  inner: boolean,
  warning: boolean,
) {
  const s = Math.sign(x);
  const direction = inner ? s : -s;
  const width = inner ? 177 : 142;
  box(body, m.carbon, [x, floorY - 12, z], [width, 12, length - 8]);
  box(body, m.satin, [x - direction * (width / 2 - 8), floorY - 5, z], [10, 10, length - 14]);
  box(body, m.accent, [x + direction * (width / 2 - 13), floorY - 5, z], [18, 10, length - 14]);
  const lampLength = length * (inner ? 0.53 : 0.32);
  box(body, m.rubber, [x, floorY - 6, z], [65, 9, lampLength + 68]);
  box(body, m.satin, [x, floorY - 4, z], [45, 6, lampLength + 27]);
  box(body, inner ? m.lamp : m.amber, [x, floorY - 3, z], [25, 6, lampLength]);
  for (const end of [-1, 1]) {
    const pz = z + end * (length / 2 - 53);
    disc(body, m.satin, [x, floorY - 4, pz], 15, 8, 8).rotation.x = -Math.PI / 2;
    if (!warning) continue;
    for (const dx of [-1, 1]) {
      box(body, m.edge, [x + dx * 23, floorY - 4, pz - end * 71], [16, 8, 69]).rotation.y =
        direction * 0.55;
    }
  }
}

function serviceGrate(body: THREE.Group, m: Finishes, x: number, z: number, length: number) {
  box(body, m.liner, [x, floorY - 13, z], [187, 10, length - 10]);
  for (const side of [-1, 1]) {
    box(body, m.satin, [x + side * 84, floorY - 7, z], [9, 14, length - 18]);
  }
  for (let i = 0; i < 10; i++) {
    const slot = z + ((i - 4.5) * (length - 88)) / 10;
    box(body, m.fascia, [x, floorY - 5, slot], [149, 10, (length - 88) / 15]);
  }
}

export function deck(ctx: ShipContext, body: THREE.Group, m: Finishes): void {
  const treadPlate = tread(ctx);
  const footwell = stationFloor(ctx, m);
  box(body, m.rubber, [0, floorY - 49, -1615], [11900, 62, 7850]);
  for (let i = 1; i < stations.length; i++) {
    const front = stations[i - 1]!,
      aft = stations[i]!;
    const z = (front + aft) / 2;
    const length = aft - front;
    for (const s of [-1, 1]) {
      panel(body, treadPlate, s * 525, z, 1036, length - 9);
      lightTrack(body, m, s * 1138, z, length, true, i === 1 || i === 4 || i === 8);
      panel(body, footwell, s * 1985, z, 1492, length - 9);
      panel(body, footwell, s * 3516, z, 1550, length - 9);
      serviceGrate(body, m, s * 4391, z, length);
      lightTrack(body, m, s * 4562, z, length, false, false);
      panel(body, treadPlate, s * 5292, z, 1300, length - 9);
    }
  }
  aftBulkhead(ctx, body, m);
}
