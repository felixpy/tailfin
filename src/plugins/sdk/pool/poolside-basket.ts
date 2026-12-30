import * as T from 'three/webgpu';
import { patch, type Parts, type Point } from './furniture-parts';
import type { TowelPlacement } from './towels-data';

const x = 2.305;
const z = 8.245;
const tray = 0.123;
export const cleanTowels: TowelPlacement = {
  kind: 'stack',
  seat: 'flat',
  x,
  y: tray,
  z,
  yaw: 0.04,
};
const corner = 0.055;
const front = 0.178;
const end = 0.124;
const run = front + end + (Math.PI * corner) / 2;

function outline(u: number, h: number, dr: number): Point {
  const quadrant = Math.floor(u * 4);
  const t = u * 4 - quadrant;
  const walk = (quadrant % 2 ? 1 - t : t) * run;
  const a = Math.min(Math.PI / 2, Math.max(0, (walk - front) / corner));
  const r = corner + dr;
  const xx = Math.min(walk, front) + r * Math.sin(a);
  const zz = Math.min(end, run - walk) + r * Math.cos(a);
  return [u > 0.5 ? -xx : xx, h, u > 0.25 && u < 0.75 ? -zz : zz];
}

function wicker(b: Parts) {
  const count = 160,
    rows = 38;
  const g = patch(
    count,
    rows,
    (u, v) => {
      const i = Math.round(u * count),
        j = Math.round(v * rows);
      const nib = (i + j) % 2 ? -0.00155 : 0.00155;
      const valley = j % 2 ? -0.0019 : 0;
      return outline(u, 0.012 + 0.162 * v, -0.015 * (1 - v) + nib + valley);
    },
    true,
  );
  const uv = g.getAttribute('uv');
  const colors: number[] = [];
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i);
    const shade =
      (Math.round(v * rows) % 2 ? 0.63 : 1) * (0.93 + 0.09 * Math.cos(300 * Math.PI * u + 6 * v));
    colors.push(shade, shade * 0.972, shade * 0.917);
    uv.setXY(i, u * run * 4, 0.162 * v);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  b.add('linen', 0xc09a68, g, [0, 0, 0]);
  const lip = patch(128, 10, (u, v) => {
    const a = Math.PI * 2 * v;
    return outline(u, 0.173 + 0.008 * Math.sin(a), 0.008 * Math.cos(a) - 0.003);
  });
  b.add('teak', 0xae7544, lip, [0, 0, 0]);
  const liner = patch(
    80,
    2,
    (u, v) => outline(u, tray + (1 - v) * 0.051, -0.009 - 0.006 * v),
    true,
  );
  b.add('linen', 0x74482f, liner, [0, 0, 0]);
  const shelf = patch(80, 1, (u, v) => {
    const [xx, y, zz] = outline(u, tray, -0.015);
    return [xx * (1 - v), y, zz * (1 - v)];
  });
  b.add('teak', 0x70492f, shelf, [0, 0, 0]);
  for (const side of [-1, 1]) {
    const anchors: Point[] = [
      [side * 0.225, 0.153, -0.063],
      [side * 0.235, 0.172, -0.069],
      [side * 0.239, 0.216, -0.047],
      [side * 0.24, 0.221, 0.021],
      [side * 0.239, 0.2, 0.062],
      [side * 0.234, 0.166, 0.066],
      [side * 0.225, 0.145, 0.061],
    ];
    const path = new T.CatmullRomCurve3(anchors.map((p) => new T.Vector3(...p)));
    b.add('linen', 0x9e6d45, new T.TubeGeometry(path, 24, 0.006, 8), [0, 0, 0]);
    for (const s of [-1, 1]) {
      b.add(
        'metal',
        0xba9460,
        new T.CylinderGeometry(0.009, 0.009, 0.01, 12).rotateZ(Math.PI / 2),
        [side * 0.23, 0.15, s * 0.063],
      );
    }
  }
}

export function hamper(b: Parts) {
  b.place(x, z, 0, (k) => {
    k.contact([0, 0, 0], 0.792, 0.659, 0.51);
    k.contact([0, 0, 0], 0.565, 0.439, 0.74);
    const sole = patch(80, 3, (u, v) => {
      if (v === 1) return [0, 0, 0];
      return outline(1 - u, v === 0 ? 0.016 : 0, -0.014 - 0.016 * v);
    });
    k.add('teak', 0x65402c, sole, [0, 0, 0]);
    wicker(k);
  });
}
