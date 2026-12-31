import * as T from 'three/webgpu';
import type { VehicleContext } from '../index';
import { Parts, type Stock } from './shaft-parts';
import { waterLevel } from './surface';
import { x } from './lane-axis';

const steel: Stock = ['alloy', 0xc4c9c7, 0.213, 0.82];
const dull: Stock = ['alloy', 0x747979, 0.36, 0.7];
const bronze: Stock = ['alloy', 0xb39265, 0.25, 0.72];
const gasket: Stock = ['alloy', 0x20292c, 0.48, 0.05];
const nylon: Stock = ['alloy', 0x29364e, 0.335, 0.04];

type Point = [number, number, number];
type At = (u: number, h: number, d: number) => Point;

function socket(b: Parts, p: At) {
  b.pin(dull, p(0, 0, -0.058), p(0, 0, 0.004), 0.031, 16);
  b.pin(gasket, p(0, 0, 0.002), p(0, 0, 0.008), 0.045, 24);
  b.pin(steel, p(0, 0, 0.007), p(0, 0, 0.011), 0.042, 24, 0.039);
  b.pin(dull, p(0, 0, 0.0105), p(0, 0, 0.012), 0.018, 12);
  for (const side of [-1, 1]) {
    b.block(steel, p(side * 0.0105, 0, 0.029), [0.005, 0.022, 0.037], 0.002);
    b.pin(steel, p(side * 0.0145, 0, 0.038), p(side * 0.016, 0, 0.038), 0.006, 8);
    b.pin(bronze, p(side * 0.026, 0, 0.01), p(side * 0.026, 0, 0.012), 0.0042, 10);
    b.pin(gasket, p(side * 0.026, 0, 0.0119), p(side * 0.026, 0, 0.0124), 0.0018, 6);
  }
  b.pin(dull, p(-0.0145, 0, 0.038), p(0.0145, 0, 0.038), 0.0049, 10);
}

function wire(b: Parts, points: Point[], radius: number) {
  const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  b.add(steel, new T.TubeGeometry(path, points.length - 1, radius, 6, false));
}

function spring(b: Parts, p: At) {
  b.pin(steel, p(-0.007, 0, 0.038), p(0.007, 0, 0.038), 0.009, 12);
  b.pin(steel, p(0, 0, 0.043), p(0, 0, 0.098), 0.005, 10);
  b.pin(dull, p(0, 0, 0.084), p(0, 0, 0.207), 0.008, 12);
  for (const d of [0.081, 0.207]) {
    b.pin(steel, p(0, 0, d - 0.004), p(0, 0, d + 0.004), 0.018, 14);
    b.pin(bronze, p(0, 0, d - 0.002), p(0, 0, d + 0.002), 0.0184, 14);
  }
  const helix = Array.from({ length: 109 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    return p(0.0135 * Math.sin(a), 0.0135 * Math.cos(a), 0.084 + (i * 0.12) / 108);
  });
  wire(b, helix, 0.0029);
  b.pin(steel, p(0, 0, 0.21), p(0, 0, 0.232), 0.012, 12, 0.0047);
  b.pin(steel, p(0, 0, 0.231), p(0, 0, 0.303), 0.002, 8);
  b.pin(dull, p(0, 0, 0.275), p(0, 0, 0.299), 0.0055, 10);
  b.pin(steel, p(0, 0, 0.296), p(0, 0, 0.3), 0.0129, 12);
}

function reel(b: Parts, p: At) {
  const h = -0.019,
    d = 0.151;
  b.pin(dull, p(-0.007, 0, 0.038), p(0.007, 0, 0.038), 0.009, 12);
  b.pin(steel, p(0, 0, 0.043), p(0, 0, 0.1), 0.005, 10);
  b.block(dull, p(0, 0, 0.093), [0.074, 0.031, 0.013], 0.003);
  for (const side of [-1, 1]) {
    b.block(steel, p(0.034 * side, -0.008, d), [0.006, 0.043, 0.131], 0.0026);
    b.pin(steel, p(0.031 * side, h, d), p(0.038 * side, h, d), 0.033, 20);
    b.pin(bronze, p(0.038 * side, h, d), p(0.042 * side, h, d), 0.015, 12);
    b.pin(dull, p(0.042 * side, h, d), p(0.049 * side, h, d), 0.011, 6);
    b.pin(steel, p(0.026 * side, h, d), p(0.031 * side, h, d), 0.026, 18);
  }
  b.pin(nylon, p(-0.027, h, d), p(0.027, h, d), 0.017, 20);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    b.pin(
      bronze,
      p(0.037, h + 0.025 * Math.sin(a), d + 0.025 * Math.cos(a)),
      p(0.04, h + 0.025 * Math.sin(a), d + 0.025 * Math.cos(a)),
      0.0036,
      6,
    );
  }
  b.pin(bronze, p(0.0375, h, d), p(0.039, h, d), 0.024, 20);
  b.pin(bronze, p(0.033, 0.007, 0.104), p(0.045, 0.007, 0.104), 0.0048, 10);
  b.pin(dull, p(0.04, 0.007, 0.104), p(0.04, 0.009, 0.145), 0.0026, 8);
  b.pin(steel, p(0.04, 0.009, 0.144), p(0.04, 0.005, 0.146), 0.00195, 8);
  const wind = Array.from({ length: 61 }, (_, i) => {
    const angle = ((i - 60) * Math.PI) / 6;
    return p(((i - 60) * 0.021) / 60, h + 0.019 * Math.cos(angle), d + 0.019 * Math.sin(angle));
  });
  wire(b, wind, 0.002);
  b.pin(steel, p(0, 0, d), p(0, 0, 0.302), 0.002, 8);
  b.block(dull, p(0, 0, 0.211), [0.064, 0.019, 0.01], 0.002);
  b.pin(bronze, p(0, 0, 0.203), p(0, 0, 0.223), 0.006, 12);
  b.pin(nylon, p(0, 0, 0.246), p(0, 0, 0.296), 0.009, 12, 0.006);
  b.pin(steel, p(0, 0, 0.296), p(0, 0, 0.3), 0.0129, 12);
}

function isMesh(node: T.Object3D): node is T.Mesh {
  return node instanceof T.Mesh;
}

export function mountings(ctx: VehicleContext, material: T.Material) {
  const b = new Parts();
  for (const side of [-1, 1]) {
    const p: At = (u, h, d) => [x + u, waterLevel + h, -1.5 + side * (7.5 - d)];
    socket(b, p);
    if (side < 0) spring(b, p);
    else reel(b, p);
  }
  const root = b.build(ctx, () => material);
  for (const part of root.children) {
    if (!isMesh(part)) continue;
    const g = part.geometry;
    g.deleteAttribute('uv');
    const tint = g.getAttribute('color');
    const stock = g.getAttribute('finish');
    const rgba = new Uint8Array(4 * tint.count);
    const finish = new Uint16Array(2 * tint.count);
    for (let i = 0; i < tint.count; i++) {
      for (let j = 0; j < 3; j++)
        rgba[i * 4 + j] = Math.round(255 * Math.sqrt(tint.array[i * 3 + j]!));
      rgba[i * 4 + 3] = 255;
      finish[i * 2] = Math.round(65535 * stock.getX(i));
      finish[i * 2 + 1] = Math.round(65535 * stock.getY(i));
    }
    g.setAttribute('color', new T.Uint8BufferAttribute(rgba, 4, true));
    g.setAttribute('finish', new T.Uint16BufferAttribute(finish, 2, true));
  }
  root.name = 'Training lane';
  return root;
}
