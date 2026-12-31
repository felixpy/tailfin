import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshBasicMaterial,
  SRGBColorSpace,
  type Vector3,
} from 'three/webgpu';
import type { ShipContext } from './spec';
import type { Frame } from './nadir-frame';

const w = 256,
  h = 128;
const count = 4;
const layers = 5;
const linings = count * 3;
const atlasWidth = w * 6;
const roomHeight = 213;
const spa = count * w;
const atlasHeight = layers * h + 3 * roomHeight;
export const joineryTiles = {
  margin: [1.52 / atlasWidth, (layers * h + 1.52) / atlasHeight],
  span: [(w - 3.04) / atlasWidth, (roomHeight - 3.04) / atlasHeight],
  stride: [w / atlasWidth, roomHeight / atlasHeight],
} as const;
export const softbox = [(spa + 1.5) / atlasWidth, 1.5 / atlasHeight] as const;

export function verandaUV(x: number, y: number): readonly [number, number] {
  return [(spa + 256 + x * 102.4) / atlasWidth, ((6.2 - y) * 102.4) / atlasHeight];
}

type Color = readonly [number, number, number];
const stone: Color = [0.84, 0.7, 0.52];
const timber: Color = [0.66, 0.325, 0.188];
const mineral: Color = [0.465, 0.675, 0.686];
const lamp: Color = [1, 0.852, 0.539];
const weft: readonly Color[] = [
  [0.492, 0.359, 0.256],
  [0.529, 0.624, 0.611],
  [0.74, 0.604, 0.421],
  [0.257, 0.347, 0.392],
];

function screenTexel(
  data: Uint8ClampedArray,
  offset: number,
  x: number,
  y: number,
  profile: number,
  sample: number,
) {
  const tint = weft[profile]!;
  const u = x / w,
    v = y / h;
  const lean = (1 - v) * (1 - v);
  const phase =
    u * (18 + profile * 3) * Math.PI * 2 +
    1.19 * Math.sin(u * 14.6 + 0.77) * lean +
    1.77 * Math.cos(17 * u + 1.99 * profile + v) +
    0.57 * Math.cos(37.2 * u - v * 0.837);
  const fold = Math.sin(phase);
  const shade =
    0.502 +
    0.28 * fold -
    0.086 * Math.cos(phase * 2) +
    0.049 * Math.sin(phase * 2.1 + v) +
    0.135 * Math.sin(0.293 * phase + profile + v * 0.7);
  const hem = y === 8 || y === 11 || y === 118 ? 0.508 : 1;
  const end = Math.min(x, w - x, y * 2, (h - y) * 2);
  const occlusion = 1 - 0.675 / (1 + end * end * 0.05);
  const edge = x === 3 || x === 251 ? 1.355 : 1;
  const wash = 0.381 + 0.531 * v + 0.225 / (1 + ((y - 101) / 25) ** 2);
  const power = Math.max(0, shade * wash * occlusion * edge * hem * (1 + sample * 0.237));
  for (let j = 0; j < 3; j++) data[offset + j] = 255 * Math.sqrt(power * tint[j]!);
  data[offset + 3] = 255;
}

const fabric = 8,
  rug = 9,
  parquet = 10,
  returnEdge = 11;
const linen: Color = [0.968, 0.884, 0.736];
const bronze: Color = [0.512, 0.261, 0.111];

function upholstery(
  data: Uint8ClampedArray,
  index: number,
  x: number,
  y: number,
  k: number,
  noise: number,
) {
  const u = (x - 2) / (w - 4),
    v = (y - 2) / (h - 4);
  const edge = Math.min(u, 1 - u);
  let dye: Color = timber;
  let shade: number;
  if (k === fabric) {
    const scarf = v < 0.258;
    const side = edge < 0.059;
    const fold =
      0.081 * Math.sin(u * 45 + v * 3) + 0.052 * Math.sin(u * 156 - v * 2) + noise * 0.13;
    const stitch = Math.abs(v - 0.215) < 0.006 && scarf;
    dye = side ? timber : stitch ? bronze : scarf ? mineral : linen;
    const corner = Math.min(1, Math.max(0, (edge - 0.061) * 14));
    const heel = 1 - 0.51 / (1 + ((v - 0.265) / 0.046) ** 2);
    const head = 1 - 0.694 / (1 + ((v - 0.686) / 0.168) ** 2);
    shade = (0.406 + fold) * (0.313 + 0.687 * corner) * heel * head;
  } else if (k === returnEdge) {
    const foot = edge < 0.204;
    dye = foot ? timber : stone;
    shade =
      (foot ? 0.167 + 0.041 * Math.sin(x * 1.98) : 0.412) *
      (1.032 + noise * 0.12) *
      (1 - 0.734 * v);
  } else {
    const bed = k === rug;
    const span = Math.abs(u - 0.5) * 4.763;
    const width = Math.max(0, bed ? Math.abs(span - 1.754) - 0.359 : span - 2.077);
    const cabinet = (width / 0.13) ** 2 + (Math.max(0, 0.684 - v) / 0.053) ** 2;
    const body = (Math.max(0, span - 1.303) / 0.161) ** 2 + (Math.max(0, 0.23 - v) / 0.095) ** 2;
    const depth = bed ? Math.min(cabinet, body) : cabinet;
    const contact = 1 - 0.767 / (1 + depth * 3.06) - 0.211 / (1 + depth * 0.399);
    const inlay = Math.min(2.064 - span, (0.931 - v) * 2.71, (v - 0.083) * 2.71);
    const binding = Math.abs(inlay - 0.041) < 0.011 || Math.abs(inlay - 0.078) < 0.009;
    dye = binding ? bronze : inlay > 0 ? mineral : timber;
    const reading = 0.413 / (1 + ((span - 1.74) / 0.47) ** 2 + ((v - 0.707) / 0.249) ** 2);
    const lap = 0.132 + 0.103 * (1 - v) + reading;
    shade = contact * (1 - 0.59 * v * v) * (1 + noise * 0.166) * lap;
  }
  for (let j = 0; j < 3; j++) data[index + j] = 255 * Math.sqrt(Math.max(0, dye[j]! * shade));
  data[index + 3] = 255;
}

function panels() {
  const width = atlasWidth;
  const a = new Uint8ClampedArray(width * atlasHeight * 4);
  let seed = 46101;
  const noise = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 0x100000000 - 0.5;
  };
  for (let k = 0; k < count * layers; k++) {
    const profile = k % count;
    const base = (k % count) * w + Math.floor(k / count) * h * width;
    const step = profile === 2 ? 18 : 34;
    const split = 42 + ((17 * k) % 56);
    const wash = k % 3 === 1 ? mineral : stone;
    for (let x = 0; x < w; x++) {
      const u = k % 2 ? x : w - 1 - x;
      const stripe = 0.98 + noise() * 0.29;
      const left = Math.abs(u - split);
      const pier = u < split;
      const louvre = (pier && profile !== 2) || (profile === 3 && u > 187);
      const penumbra = 1 - 0.703 / (1 + left * left * 0.03);
      const foot = 1 - 0.862 / (1 + 0.02 * (u - 3) ** 2) - 0.862 / (1 + 0.02 * (u - w + 3) ** 2);
      const column = 0.47 + 0.436 / (1 + ((u - split - 45) / 42) ** 2);
      const leftLamp = u > split && left < 3;
      const grain = noise() * 0.057;
      const join = (u + 23 * k) % step;
      for (let y = 0; y < h; y++) {
        const i = (base + x + width * y) * 4;
        if (k >= linings + count) {
          floorTexel(a, i, x, y, profile, noise());
          continue;
        }
        if (k >= linings) {
          screenTexel(a, i, u, y, profile, noise());
          continue;
        }
        if (k >= fabric) {
          upholstery(a, i, x, y, k, noise());
          continue;
        }
        const v = y / h;
        const tray = profile === 2 && y > 26 && y < 101 && u > split + 11 && u < w - 11;
        const board = tray ? timber : louvre ? timber : wash;
        const seam = join === 0 ? 0.35 : join === 1 ? 1.071 : 1;
        const gap = 1 - 0.49 / (1 + 0.681 * (y - 24) ** 2);
        const cove = 0.186 + 0.45 * v + 0.341 / (1 + ((h - 5 - y) * 0.058) ** 2);
        const reed = louvre ? (u % 5 < 2 ? 0.39 : stripe) : seam;
        const detail = tray && y % 24 < 3 ? 0.238 : 1;
        const shade =
          cove * column * penumbra * foot * gap * reed * detail * (1 + grain + noise() * 0.085);
        const light =
          (leftLamp && y > 18 && y < 121 ? 0.91 : 0) + (tray && y % 24 === 20 ? 0.424 : 0);
        const d = Math.hypot(u - 183, y - 68);
        const reading =
          profile === 0 && !pier ? 1.414 / (1 + (d / 6.1) ** 3) + 0.481 / (1 + (d / 17.8) ** 2) : 0;
        const ledge = profile === 0 && u > 158 && u < 210 && y > 40 && y < 44 ? 0.49 : 0;
        for (let j = 0; j < 3; j++)
          a[i + j] =
            255 * Math.sqrt(Math.max(0, shade * board[j]! + (light + reading + ledge) * lamp[j]!));
        a[i + 3] = 255;
      }
    }
  }
  for (let y = 0; y < layers * h; y++) {
    const row = y * width * 4;
    a.copyWithin(row + spa * 4, row, row + (width - spa) * 4);
  }
  const image = new Uint8Array(a.buffer);
  frost(image);
  return image;
}

let bitmap: Uint8Array | undefined;
function frost(pixels: Uint8Array) {
  for (let i = 0; i < 3; i++) {
    const cell = (i * atlasWidth + spa) * 4;
    pixels.fill(255, cell, cell + 12);
  }
}

const loaded = { suites: false, lounge: false };

async function fillJoinery(map: DataTexture, bag: ShipContext['bag'], key: keyof typeof loaded) {
  const lounge = key === 'lounge';
  const url = lounge
    ? new URL('./nadir-veranda.webp', import.meta.url)
    : new URL('./corona-rooms.webp', import.meta.url);
  const stop = new AbortController();
  bag.add(() => stop.abort());
  const response = await fetch(url, {
    signal: stop.signal,
  });
  if (!response.ok || bag.isDisposed) return;
  const source = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' });
  try {
    if (bag.isDisposed || !bitmap) return;
    const canvas = document.createElement('canvas');
    canvas.width = lounge ? atlasWidth - spa : atlasWidth;
    canvas.height = lounge ? layers * h : roomHeight * 3;
    const paint = canvas.getContext('2d');
    if (!paint) return;
    paint.drawImage(source, 0, 0, canvas.width, canvas.height);
    const { data } = paint.getImageData(0, 0, canvas.width, canvas.height);
    if (lounge) {
      const stride = canvas.width * 4;
      for (let y = 0; y < canvas.height; y++)
        bitmap.set(data.subarray(y * stride, (y + 1) * stride), (y * atlasWidth + spa) * 4);
      frost(bitmap);
    } else bitmap.set(data, layers * h * atlasWidth * 4);
    loaded[key] = true;
    map.needsUpdate = true;
  } finally {
    source.close();
  }
}

export function lining({ bag }: ShipContext) {
  bitmap ??= panels();
  const map = bag.track(new DataTexture(bitmap, atlasWidth, atlasHeight));
  if (!import.meta.env.SSR) {
    for (const key of ['suites', 'lounge'] as const) {
      if (!loaded[key]) void fillJoinery(map, bag, key).catch(() => undefined);
    }
  }
  map.name = 'Observation deck · timber and acoustic lining';
  map.colorSpace = SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return bag.track(
    new MeshBasicMaterial({
      alphaTest: 0.35,
      name: 'Observation deck · indirect light',
      vertexColors: true,
      map,
    }),
  );
}

export function salonWall(
  frame: Frame,
  lower: Vector3[],
  upper: Vector3[],
  variant: number,
  intensity: number,
) {
  panel(frame, lower, upper, variant % fabric, intensity);
}

export function privacyScreen(
  frame: Frame,
  lower: Vector3[],
  upper: Vector3[],
  variant: number,
  intensity: number,
) {
  panel(frame, lower, upper, linings + (variant % count), intensity);
}

function floorTexel(
  data: Uint8ClampedArray,
  index: number,
  x: number,
  y: number,
  profile: number,
  noise: number,
) {
  const u = (x - 2) / (w - 4),
    v = (y - 2) / (h - 4);
  const light = Math.max(0, 1 - v);
  const lane = Math.max(0, Math.min(u, 1 - u, 0.904 - v));
  const cove = 0.14 + 0.86 * (1 - 1 / (1 + (lane / 0.023) ** 2));
  const aisle = Math.abs(u - 0.3);
  const half = [0.17, 0.132, 0.087, 0][profile]!;
  const dx = Math.max(0, aisle - half);
  const dy = Math.max(0, Math.abs(v - 0.37) - 0.05);
  const contact =
    profile === 3
      ? 0
      : 0.79 / (1 + (dx / 0.018) ** 2 + (dy / 0.022) ** 2) +
        0.19 / (1 + (dx / 0.053) ** 2 + (dy / 0.081) ** 2);
  const door =
    profile === 3 ? 0 : 0.113 / (1 + ((u - 0.7) / 0.077) ** 2 + ((v - 0.724) / 0.094) ** 2);
  const threshold =
    profile === 3 ? 0 : 0.106 / (1 + ((v - 0.294) / 0.029) ** 2 + (dx / 0.027) ** 2);
  const joint = (x + 3) % 26 === 0 || (y + 3) % 17 === 0 ? 0.721 : 1;
  const daylight = 0.094 * light ** 2;
  const general = 0.083 + 0.055 * v + door + threshold;
  const shade = cove * (1 - contact) * joint * (1 + noise * 0.143);
  for (let j = 0; j < 3; j++) {
    const tint = general * timber[j]! + daylight * mineral[j]!;
    data[index + j] = 255 * Math.sqrt(Math.max(0, shade * tint));
  }
  data[index + 3] = 255;
}

export function interiorDeck(
  frame: Frame,
  front: Vector3[],
  rear: Vector3[],
  width: number,
  desk: number,
  power: number,
) {
  const band = desk === 0 ? 3 : width < 11 ? 0 : width < 15 ? 1 : 2;
  panel(frame, front, rear, linings + count + band, power, desk > 0.5);
}

function panel(
  frame: Frame,
  lower: Vector3[],
  upper: Vector3[],
  k: number,
  intensity: number,
  reverse = false,
) {
  const u = (k % count) * w;
  const v = Math.floor(k / count) * h;
  frame.ribbon(frame.paint.salon, [lower, upper], [intensity, intensity], (_at, _n, i, row) => [
    (u + 2 + (reverse ? 1 - i : i) * (w - 4)) / atlasWidth,
    (v + 2 + row * (h - 4)) / atlasHeight,
  ]);
}

type Section = (reach: number, rise: number, halfWidth: number) => Vector3[];
function returnSurfaces(
  frame: Frame,
  line: Section,
  bed: boolean,
  light: number,
  height: number,
  reach: number,
) {
  const scale = height / 3.8;
  const ground = (depth: number) => line(depth, 0.012, 2.381 * scale);
  panel(frame, ground(reach + 0.621), ground(-0.052), bed ? rug : parquet, light * 0.882);
  const rails = (depth: number, x: number, y: number) => line(depth, y * scale, x * scale);
  if (bed) {
    const duvet = (depth: number) => {
      const points = [
        rails(depth, 1.256, 0.107),
        rails(depth, 1.286, 0.625),
        rails(depth, 1.203, 0.723),
      ];
      return [...points.map((pair) => pair[0]!), ...points.toReversed().map((pair) => pair[1]!)];
    };
    frame.ribbon(
      frame.paint.salon,
      [duvet(reach - 0.016), duvet(reach * 0.062)],
      [light, light],
      (_p, _n, column, row) => [
        (2 + [0, 0.103, 0.131, 0.869, 0.897, 1][column]! * (w - 4)) / atlasWidth,
        (h * 2 + 2 + row * (h - 4)) / atlasHeight,
      ],
    );
  }
  for (const side of bed ? [0, 1] : [0]) {
    const desk = (depth: number) => {
      const a = bed ? (side === 0 ? -2.115 : 1.386) : -2.071;
      const b = bed ? a + 0.73 : 2.071;
      return [
        rails(depth, a, 0.02)[1]!,
        rails(depth, a, 0.827)[1]!,
        rails(depth, b, 0.827)[1]!,
        rails(depth, b, 0.02)[1]!,
      ];
    };
    frame.ribbon(
      frame.paint.salon,
      [desk(reach * 0.37 - 0.013), desk(0.057)],
      [light, light],
      (_p, _n, column, row) => [
        (w * 3 + 2 + [0, 0.221, 0.779, 1][column]! * (w - 4)) / atlasWidth,
        (h * 2 + 2 + row * (h - 4)) / atlasHeight,
      ],
    );
  }
}

export function joinery(
  frame: Frame,
  line: Section,
  id: number,
  height: number,
  light: number,
  reach: number,
  layersToShow = 3,
) {
  const slot = id % 6;
  if (layersToShow === 3)
    returnSurfaces(frame, line, slot === 2 || slot === 4, light, height, reach);
  const mirror = id % 7 < 3;
  const halfWidth = height * 0.6;
  for (let k = 0; k < layersToShow; k++) {
    const depth = reach * [0, 0.37, 1][k]!;
    const rows = [line(depth, 0, halfWidth), line(depth, height, halfWidth)];
    const level = light * (k === 0 ? 0.835 : 1.079);
    frame.ribbon(frame.paint.salon, rows, [level, level], (_p, _n, column, row) => [
      (w * slot + 1.52 + (mirror ? 1 - column : column) * (w - 3.04)) / atlasWidth,
      (layers * h + roomHeight * k + 1.52 + (1 - row) * (roomHeight - 3.04)) / atlasHeight,
    ]);
  }
}

export function alcove(
  frame: Frame,
  line: Section,
  id: number,
  ceiling: number,
  light: number,
  residence: boolean,
) {
  const height = Math.min(3.28, ceiling - 0.082);
  const half = height * 0.597;
  const depth = residence ? 2.214 : 2.467;
  const bed = id % 6 === 2 || id % 6 === 4;
  const returns = bed ? depth + 0.584 : 1.123;
  const face = (r: number, rise: number) => line(r, rise, half);
  const cornice = height - 0.039;
  const trim = Math.min(ceiling, height + 0.13);
  for (const s of [0, 1]) {
    const edge = (y: number) => {
      const pair = [face(0.016, y)[s]!, face(returns, y)[s]!];
      return s ? pair : pair.toReversed();
    };
    salonWall(frame, edge(0), edge(cornice), id + 1 + s, light * 0.681);
  }
  const shade = bed ? 0.746 : 0.585;
  salonWall(frame, face(0, cornice), face(returns, cornice), id + 3, light * shade);
  frame.ribbon(
    frame.paint.slate,
    [face(returns, cornice), face(returns, trim), face(-0.14, trim)],
    [0.783, 0.937, 0.424],
  );
  joinery(frame, line, id, height, light, depth);
}
