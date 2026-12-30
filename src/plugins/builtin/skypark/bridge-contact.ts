import * as T from 'three/webgpu';
import type { ShipContext } from './spec';

const cell = 192;
const extent = cell * 2;

const plates = {
  sidestick: [311, 528, 0, 0],
  thrust: [311, 528, 1, 0],
  director: [692, 672, 0, 1],
  inspection: [1020, 702, 1, 1],
} as const;
type Plate = keyof typeof plates;

function gap(x: number, y: number, w: number, h: number, radius: number) {
  const dx = Math.max(0, Math.abs(x) - w * 0.5 + radius);
  const dy = Math.max(0, Math.abs(y) - h * 0.5 + radius);
  return Math.max(0, Math.sqrt(dx * dx + dy * dy) - radius);
}

function shade(key: Plate, u: number, y: number) {
  const x = Math.abs(u);
  const falloff = T.MathUtils.smoothstep;
  if (key === 'director') {
    const display = gap(x, y, 673, 477, 5);
    const center = y < 0 ? 161 : 103;
    const button = gap(
      (x % center) - center / 2,
      Math.abs(y) - (y < 0 ? 283 : 288),
      y < 0 ? 115 : 93,
      y < 0 ? 62 : 51,
      6,
    );
    return 0.48 + 0.52 * falloff(Math.min(display, x < 316 ? button : Infinity), 0, 19);
  }
  if (key === 'inspection') {
    const latch = gap(x, y - 202, 260, 90, 22);
    const fastener = gap(x - 451, Math.abs(y) - 297, 43, 28, 12);
    const ledge = falloff(351 - y, 0, 215);
    const edge = falloff(Math.min(510 - x, y + 351), 0, 97);
    return (
      (0.64 + 0.36 * ledge) *
      (0.77 + 0.23 * edge) *
      (0.59 + 0.41 * falloff(Math.min(latch, fastener), 0, 31))
    );
  }
  const quadrant = gap(x, y + 18, 218, 235, 10);
  const boot = key === 'sidestick' ? gap(x, y + 18, 220, 220, 110) : Infinity;
  const dial = gap(x - 81, y - 180, 54, 54, 27);
  const switches = gap(x, y + 180, 235, 72, 5);
  const hardware = Math.min(quadrant, boot, dial, switches);
  return (0.52 + 0.48 * falloff(hardware, 0, 20)) * (0.86 + 0.14 * falloff(hardware, 0, 54));
}

function handprint(key: Plate, x: number, y: number, lean: number) {
  const fade = T.MathUtils.smoothstep;
  if (key === 'inspection') {
    return 0.46 * (1 - fade(Math.hypot((x - 42) / 107, (y - 157) / 43), 0.08, 1));
  }
  if (key === 'director') {
    return 0.66 * (1 - fade(Math.hypot((x + 81) / 123, (y + 318) / 31), 0.08, 1));
  }
  const side = key === 'sidestick' ? -1 : 1;
  const dial = Math.hypot(Math.abs(x) - 81, y - 180);
  const turn = (1 - fade(Math.abs(dial - 36), 1, 13)) * (1 - fade(y, 154, 201));
  const cuff = Math.hypot((x + side * lean) / 93, (y + 247 - x * side * 0.095) / 29);
  return Math.max(turn * (x * side < 0 ? 0.86 : 0.47), (1 - fade(cuff, 0.12, 1)) * 0.83);
}

export function faceStock({
  bag,
  id = 'sky-gate',
}: Pick<ShipContext, 'bag'> & Partial<Pick<ShipContext, 'id'>>) {
  const data = new Uint8Array(extent * extent * 4);
  const lean = { 'sky-gate': 10, corona: 45, nadir: -23 }[id];
  for (const key of Object.keys(plates) as Plate[]) {
    const [w, h, col, row] = plates[key];
    for (let j = 0; j < cell; j++) {
      const y = ((j - 2) / (cell - 5) - 0.5) * h;
      for (let i = 0; i < cell; i++) {
        const x = ((i - 2) / (cell - 5) - 0.5) * w;
        const k = 4 * (col * cell + i + (row * cell + j) * extent);
        data[k] = data[k + 1] = data[k + 2] = Math.round(255 * shade(key, x, y));
        data[k + 3] = Math.round(255 * handprint(key, x, y, lean));
      }
    }
  }
  const map = bag.track(new T.DataTexture(data, extent, extent));
  map.name = 'Bridge · instrument contact';
  map.userData['bridgePress'] = 'plate';
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return bag.track(
    new T.MeshStandardMaterial({
      name: 'Bridge · powder-coated faceplates',
      vertexColors: true,
      roughness: 0.64,
      metalness: 0.065,
      envMapIntensity: 0.23,
      map,
      aoMap: map,
      aoMapIntensity: 0.36,
    }),
  );
}

export function facePlate(g: T.BufferGeometry, key: Plate, tint: T.Color) {
  const [w, h, col, row] = plates[key];
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  const pigment = new T.BufferAttribute(new Uint8Array(p.count * 3), 3, true);
  for (let i = 0; i < p.count; i++) {
    uv.setXY(
      i,
      ((col + 0.5) * cell + (p.getX(i) * (cell - 5)) / w) / extent,
      ((row + 0.5) * cell + (p.getY(i) * (cell - 5)) / h) / extent,
    );
    pigment.setXYZ(i, tint.r, tint.g, tint.b);
  }
  g.setAttribute('color', pigment);
}
