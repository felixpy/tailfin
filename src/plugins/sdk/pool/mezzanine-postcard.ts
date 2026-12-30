import * as T from 'three/webgpu';
import { patch, type Parts } from './furniture-parts';
import { uncappedPen } from './mezzanine-pen';

const card = 0xffedc8;
const paper = 0.00065;

function print(k: Parts, stock: T.BufferGeometry, tint: number, x = 492, y = 480, w = 0, h = 0) {
  const uv = stock.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (x + w * uv.getX(i)) / 512, 1 - (y + h * (1 - uv.getY(i))) / 512);
  }
  stock.setAttribute(
    'shelfLight',
    new T.Float32BufferAttribute(new Float32Array(uv.count).fill(-1), 1),
  );
  k.add('binding', tint, stock, [0, 0, 0]);
}

function rectangle(x: number, z: number, w: number, h: number, rise = paper + 0.00005) {
  return patch(1, 1, (u, v) => [x + (v - 0.5) * h, rise, z + (u - 0.5) * w]);
}

function stamp(k: Parts) {
  const edge = new T.Shape();
  edge.moveTo(-16, -12);
  for (const [x, y, dx, dy] of [
    [-16, -12, 2, 0],
    [16, -12, 0, 2],
    [16, 12, -2, 0],
    [-16, 12, 0, -2],
  ] as const) {
    for (let i = 0; i < (dx ? 16 : 12); i++) {
      edge.lineTo(x + dx * (i + 0.25), y + dy * (i + 0.25));
      edge.lineTo(x + dx * (i + 0.5) - dy * 0.33, y + dy * (i + 0.5) + dx * 0.33);
      edge.lineTo(x + dx * (i + 0.75), y + dy * (i + 0.75));
    }
    edge.lineTo(x + dx * (dx ? 16 : 12), y + dy * (dx ? 16 : 12));
  }
  const stock = new T.ShapeGeometry(edge)
    .scale(0.001, 0.001, 0.001)
    .rotateX(-Math.PI / 2)
    .rotateY(-Math.PI / 2);
  print(k, stock.translate(0, paper + 0.00018, 0), 0xfff9ec);
  print(k, rectangle(0, 0, 0.0288, 0.0209, paper + 0.00026), 0xe69861, 378, 455, 80, 54);
}

function correspondence(k: Parts) {
  const shadow = patch(3, 3, (u, v) => {
    const dist = (t: number) => (t - 0.5) * (t === 0 || t === 1 ? 1 : 0.9 * 3);
    return [dist(v) * 0.108, 0.00018, dist(u) * 0.156];
  });
  const uv = shadow.getAttribute('uv');
  const shade: number[] = [];
  for (let i = 0; i < uv.count; i++) {
    const s = [uv.getX(i), uv.getY(i)].some((t) => t === 0 || t === 1) ? 0 : 0.67;
    uv.setXY(i, 0.5, 0.5);
    shade.push(s, s, s);
  }
  shadow.setAttribute('color', new T.Float32BufferAttribute(shade, 3));
  k.add('shade', 0xffffff, shadow, [0, 0, 0]);
  const edge = patch(4, 1, (u, v) => {
    const [x, z] = [
      [1, 1],
      [1, -1],
      [-1, -1],
      [-1, 1],
      [1, 1],
    ][Math.round(u * 4)]! as [number, number];
    return [x * 0.05, paper * v, z * 0.074];
  });
  print(k, edge, 0xc7ac79);
  function panel(z: number, w: number, x: number, h: number, at: [number, number, number, number]) {
    for (const [low, high] of [
      [-0.05, x - h * 0.5],
      [x + h * 0.5, 0.05],
    ] as const)
      print(k, rectangle((low + high) * 0.5, z, w, high - low, paper), card);
    print(k, rectangle(x, z, w, h, paper), card, ...at);
  }
  panel(-0.0355, 0.066, 0.009, 0.016, [4, 453, 233, 57]);
  for (const z of [-0.07125, 0.00025]) print(k, rectangle(0, z, 0.0055, 0.1, paper), card);
  panel(0.015, 0.024, 0.033, 0.006, [246, 470, 88, 23]);
  print(k, rectangle(0, 0.0505, 0.047, 0.1, paper), card);
  print(k, rectangle(0, 0.003, 0.00043, 0.076), 0xb6a281);
  for (let i = 0; i < 4; i++) {
    print(k, rectangle(0.004 - i * 0.0095, 0.039, 0.05, 0.00041), 0xaba087);
  }
  for (const side of [-1, 1]) {
    for (let i = -8; i <= 8; i++) {
      const ink = i % 2 === 0 ? 0xba4936 : 0x377884;
      const stripe = patch(1, 1, (u, v) => [
        side * 0.0466 + (v - 0.5) * 0.0031,
        paper + 0.00005,
        i * 0.008 + (u - 0.5) * 0.0057 + (v - 0.5) * 0.0024,
      ]);
      print(k, stripe, ink);
    }
  }
  k.place(0.0271, 0.049, -0.056, stamp);
}

export function writingSet(k: Parts) {
  k.place(0.019, -0.006, -0.08, correspondence);
  uncappedPen(k);
}
