import { Float32BufferAttribute, PlaneGeometry, type BufferGeometry } from 'three/webgpu';
import { Joinery, type Stock, type Pt, fine } from './suite-kit';

export const atlasAngle = -0.312;
export const atlasCenter: Pt = [-1.928, 0.565, -2.501];
const halfWidth = 199,
  depth = 136;
const paper = fine([0xead9ba, 0.82, 0]);
const hide: Stock = [0x473231, 0.631, 0, 3];

const stations = [
  0,
  0.9,
  1.8,
  3.3,
  5,
  7,
  10,
  14,
  19,
  25,
  33,
  45,
  61,
  81,
  106,
  132,
  157,
  177,
  190,
  196,
  halfWidth,
];
const steps = stations.length - 1;
const ends = 10;

export function bindBook<T extends BufferGeometry>(g: T) {
  return g
    .scale(0.001, 0.001, 0.001)
    .rotateY(atlasAngle)
    .translate(...atlasCenter);
}

function height(x: number, z: number, h: number) {
  const a = Math.abs(x);
  const binding = Math.exp(-a / 8.8);
  const bottom = 6.04 + 4.45 * binding;
  const thickness = x < 0 ? 11.34 : 16.53;
  const rise = 17.7 * (1 - Math.exp(-a / 14.8)) * Math.exp(-a / 84);
  const curl = (a / halfWidth) ** 5 * ((z / depth) ** 2 * (x < 0 ? 0.68 : 1.52) - 0.42);
  const ripple =
    (0.388 * Math.sin(x * 0.067 + z * 0.027) + 0.338 * Math.sin(x * 0.067)) * (1 - binding);
  const top = 6.04 + thickness + (10.32 - thickness) * binding + rise + curl + ripple;
  return bottom + (top - bottom) * h;
}

function point(x: number, z: number, h: number): Pt {
  const t = Math.abs(x) / halfWidth;
  const shift = (1 - h) * (2.91 + h * 2.17) + 0.32 * Math.sin(h * 14.5);
  const wave = Math.sin(81 * h + x * 0.012) + 0.37 * Math.cos(47 * h - z * 0.024);
  const fan =
    (1 - h ** 6) * (0.202 * wave + 0.164 * Math.sin(h * 137) + 0.091 * Math.sin(483.21 * h));
  return [
    x + Math.sign(x) * t * (shift + fan),
    height(x, z, h),
    z + (z / depth) * Math.min(1, Math.abs(x) / 9) * (fan + (1 - h) * 0.47),
  ];
}

export function spread(backing = false) {
  const page = new PlaneGeometry(1, 1, steps * 2, ends);
  const p = page.getAttribute('position');
  const uv = page.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const j = (i % (2 * steps + 1)) - steps;
    const x = Math.sign(j) * stations[Math.abs(j)]!;
    const v = uv.getY(i);
    p.setXYZ(i, ...point(x, (1 - 2 * v) * depth, backing ? 0.962 : 1));
    uv.setXY(i, v, 0.5 - x / (2 * halfWidth));
  }
  page.computeVertexNormals();
  return bindBook(page);
}

function leaves(k: Joinery, sign: number, end: number) {
  const count = sign < 0 ? 35 : 53;
  const width = end ? steps : ends;
  const edge = new PlaneGeometry(1, 1, width, count);
  const p = edge.getAttribute('position');
  const uv = edge.getAttribute('uv');
  const tint = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const j = i % (width + 1);
    const leaf = Math.floor(i / (width + 1));
    const h = 1 - (leaf + Math.sin(leaf * 49.53) * (leaf === count ? 0 : 0.274)) / count;
    const x = sign * (end ? stations[sign === end ? j : width - j]! : halfWidth);
    const z = depth * (end || sign * (1 - (2 * j) / width));
    const [u, y, v] = point(x, z, h);
    p.setXYZ(i, u, y, v);
    edge.getAttribute('normal').setXYZ(i, end ? 0 : sign, end ? 0 : 0.168, end);
    const variation = 0.073 * Math.sin((x + z) * 0.046 + leaf * 3.83);
    const grain =
      0.869 +
      variation +
      0.127 * Math.sin(leaf * 9.145 + j * 0.013) +
      0.091 * Math.cos(leaf * 7.612);
    const shadow = 0.436 + Math.min(h * 5, 1) * 0.564;
    tint[i] = shadow * grain * (0.744 + 0.256 * Math.min(Math.abs(x) / 25, 1));
    uv.setXY(i, (end ? x : z) / 187, y / 103);
  }
  edge.setAttribute('thread', new Float32BufferAttribute(tint, 1));
  k.add(paper, bindBook(edge));
}

function endband(k: Joinery, side: number) {
  const band = new PlaneGeometry(1, 1, 60, 8);
  const p = band.getAttribute('position'),
    uv = band.getAttribute('uv');
  const braid = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const t = uv.getX(i),
      v = uv.getY(i);
    const x = side * (t - 0.5) * 26;
    const y = height(x, depth, 0);
    const strand = Math.cos(40 * Math.PI * t + 1.86 * v);
    const bend = 1.3 * Math.sin(Math.PI * v);
    p.setXYZ(i, x, y - 1.08 + 2.21 * v, side * (136.18 + bend + 0.117 * strand));
    uv.setXY(i, t * 0.16, v * 0.02);
    braid[i] = (0.843 + 0.16 * strand) * (0.49 + 0.5 * Math.sin(Math.PI * v));
  }
  band.computeVertexNormals();
  band.setAttribute('thread', new Float32BufferAttribute(braid, 1));
  k.add(fine([0xb7884f, 0.76, 0, 2]), bindBook(band));
}

function ribbon(k: Joinery) {
  const silk = new PlaneGeometry(1, 1, 9, 24);
  const p = silk.getAttribute('position');
  const uv = silk.getAttribute('uv');
  const warp = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i);
    const z = 126 - 259 * v - 3.26 * (1 - Math.abs(2 * u - 1)) * (1 - v) ** 18;
    const x = 1.21 + 0.97 * Math.sin(v * 6.25) + 11.5 * (1 - v) + u * 9.8;
    const lift = 0.44 + 0.151 * Math.sin(u * Math.PI) + 0.497 * (1 - v) ** 9;
    p.setXYZ(i, x, height(x, z, 1) + lift, z);
    uv.setXY(i, u * 0.22, v * 3.04);
    warp[i] = u < 0.15 || u > 0.85 ? 1.45 : 1;
  }
  silk.computeVertexNormals();
  silk.setAttribute('thread', new Float32BufferAttribute(warp, 1));
  k.add(fine([0x933420, 0.71, 0.025, 2]), bindBook(silk));
}

export function atlas(k: Joinery) {
  for (const sign of [-1, 1]) {
    const d = 0.106 * sign;
    k.block(
      hide,
      [
        atlasCenter[0] + d * Math.cos(atlasAngle),
        atlasCenter[1] + 0.003,
        atlasCenter[2] - d * Math.sin(atlasAngle),
      ],
      [0.207, 0.006, 0.288],
      0.0019,
      0,
      atlasAngle,
    );
    for (const end of [-1, 0, 1]) leaves(k, sign, end);
    endband(k, sign);
  }
  k.block(
    hide,
    [atlasCenter[0], atlasCenter[1] + 0.00535, atlasCenter[2]],
    [0.011, 0.01, 0.286],
    0.0049,
    0,
    atlasAngle,
  );
  k.add(paper, spread(true));
  ribbon(k);
}
