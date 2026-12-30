import * as T from 'three/webgpu';
import type { Shell, Stock } from './shell-parts';
import { barShelf } from './irradiance-sources';
import { brass, coal, jade, pearl } from './orbit-terrace-profile';

const diffuser: Stock = ['light', 0xffd7a8, 0, 0, barShelf.gain];
const porcelain: Stock = ['metal', 0xf0ebe0, 0.216, 0.013];
const espresso: Stock = ['metal', 0x693718, 0.129, 0.03];

export function taskLight(b: Shell, x: number, ceiling: number, z: number, width: number) {
  const y = ceiling - 0.021;
  const start = z - width / 2;
  b.block(coal, [x, ceiling - 0.009, z], [0.112, 0.018, width + 0.028], 0.004);
  b.block(pearl, [x, ceiling - 0.0194, z], [0.062, 0.0028, width]);
  b.block(brass, [x - 0.047, ceiling - 0.014, z], [0.011, 0.028, width + 0.023]);
  b.block(jade, [x + 0.051, ceiling - 0.024, z], [0.014, 0.048, width + 0.031], 0.003);
  b.block(brass, [x + 0.052, ceiling - 0.048, z], [0.015, 0.004, width + 0.031]);
  for (const sign of [-1, 1])
    b.block(coal, [x, ceiling - 0.018, z + sign * (width * 0.5 + 0.006)], [0.097, 0.036, 0.012]);
  const spans = Math.ceil(width / 0.138);
  for (let j = 0; j < spans; j++) {
    const a = start + (width * j) / spans,
      c = start + (width * (j + 1)) / spans;
    b.face(diffuser, [
      [x - barShelf.width / 2, y, a],
      [x + barShelf.width / 2, y, a],
      [x + barShelf.width / 2, y, c],
      [x - barShelf.width / 2, y, c],
    ]);
  }
}

export function cup(b: Shell, x: number, y: number, z: number, turned = false, left = false) {
  const h = 0.089;
  const base = turned ? y + h : y;
  const body = turned ? pearl : porcelain;
  const profile = (paint: Stock, points: [number, number][]) => {
    const g = new T.LatheGeometry(
      points.map(([r, v]) => new T.Vector2(r, v)),
      36,
    );
    if (turned) g.rotateX(Math.PI);
    b.append(paint, g.translate(x, base, z), 2.64, 1.04);
  };
  profile(body, [
    [0, 0],
    [0.018, 0],
    [0.021, 0.0013],
    [0.025, 0],
    [0.03, 0],
    [0.03, 0.004],
    [0.033, 0.007],
    [0.036, 0.013],
    [0.039, 0.024],
    [0.042, 0.059],
    [0.043, 0.084],
    [0.042, 0.088],
    [0.041, h],
    [0.04, h],
    [0.0389, 0.087],
    [0.037, 0.041],
    [0.034, 0.021],
    [0.026, 0.013],
    [0, 0.013],
  ]);
  profile(jade, [
    [0.0428, 0.079],
    [0.0431, 0.0793],
    [0.0432, 0.0818],
    [0.0428, 0.082],
  ]);
  if (!turned) {
    profile(espresso, [
      [0.039, 0.075],
      [0.0369, 0.0733],
      [0.026, 0.073],
      [0, 0.073],
    ]);
    profile(
      ['metal', 0xbd8955, 0.39, 0],
      [
        [0.0389, 0.0754],
        [0.0376, 0.0745],
        [0.034, 0.07345],
      ],
    );
  }
  const arc = new T.CubicBezierCurve3(
    new T.Vector3(0.04, 0.07, 0),
    new T.Vector3(0.087, 0.079, 0),
    new T.Vector3(0.067, 0.029, 0),
    new T.Vector3(0.036, 0.025, 0),
  );
  const handle = new T.TubeGeometry(arc, 24, 0.0055, 10);
  if (turned) handle.rotateX(Math.PI);
  handle.rotateY(left ? 1.287 : -1.123);
  b.append(body, handle.translate(x, base, z), arc.getLength() * 9, 0.315);
}
