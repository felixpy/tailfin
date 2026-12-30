import * as T from 'three/webgpu';
import { bevel } from './club-lockers-stock';
import { type Parts, type Point } from './furniture-parts';

const bronze = 0xc9a272;
const satin = 0xd9d2b9;
const walnut = 0x65432e;
const reveal = 0x241f1b;
const glaze = 0x255858;
const shelf = 0.915;
const tap = 4.81;
const middle = 5.05;

function cabinet(b: Parts) {
  const wall = (x: number, y: number, width: number, height: number, opacity: number) => {
    b.add(
      'shade',
      new T.Color().setScalar(opacity),
      new T.PlaneGeometry(width, height).rotateY(-Math.PI / 2),
      [x, y, middle],
    );
  };
  wall(7.106, 1.12, 2.36, 2.14, 0.73);
  b.add('teak', walnut, bevel(0.066, 1.131, 1.435, 0.006), [7.077, 1.118, middle]);
  b.add('ceramic', 0x23312e, bevel(0.017, 0.666, 1.41, 0.004), [7.037, 1.248, middle]);
  for (let col = 0; col < 23; col++) {
    for (let row = 0; row < 4; row++) {
      const n = Math.sin(col * 21.531 + row * 11.937);
      const color = new T.Color(glaze).multiplyScalar(1 + n * 0.135);
      const tile = bevel(0.016, 0.159, 0.058, 0.0028);
      tile.rotateY(n * 0.012);
      b.add('ceramic', color, tile, [
        7.021 + n * 0.00042,
        shelf + 0.083 + 0.161 * row,
        middle + 0.06 * (col - 11),
      ]);
    }
  }
  for (const sign of [-1, 1]) {
    b.add('metal', bronze, bevel(0.047, 0.662, 0.016, 0.002), [7.03, 1.242, middle + sign * 0.701]);
    b.add('teak', walnut, bevel(0.324, 0.29, 0.028, 0.004), [6.887, 0.715, middle + sign * 0.689]);
    b.add('metal', bronze, bevel(0.014, 0.258, 0.024, 0.003), [
      6.723,
      0.717,
      middle + sign * 0.689,
    ]);
  }
  b.add('teak', 0x73492e, bevel(0.342, 0.034, 1.411, 0.005), [6.88, 0.564, middle]);
  b.add('ceramic', 0x172528, bevel(0.315, 0.275, 0.776, 0.004), [6.884, 0.717, 4.765]);
  b.add('teak', 0x97603d, bevel(0.027, 0.229, 0.732, 0.004), [6.721, 0.704, 4.766]);
  b.add('metal', bronze, bevel(0.013, 0.008, 0.718, 0.002), [6.704, 0.813, 4.766]);
  b.add('teak', walnut, bevel(0.332, 0.273, 0.025, 0.002), [6.883, 0.717, 5.158]);
  b.add('metal', satin, bevel(0.306, 0.009, 0.442, 0.003), [6.884, 0.586, 5.411]);
  b.add('metal', bronze, bevel(0.007, 0.026, 0.44, 0.002), [6.73, 0.598, 5.411]);
  b.add('teak', reveal, bevel(0.355, 0.033, 1.405, 0.004), [6.881, 0.8685, middle]);
  b.add('ceramic', 0xd8d0b9, bevel(0.414, 0.03, 1.466, 0.005), [6.897, 0.9, middle]);
  b.add('metal', bronze, bevel(0.012, 0.014, 1.407, 0.002), [6.702, 0.8685, middle]);
  b.add('teak', walnut, bevel(0.371, 0.071, 1.442, 0.007), [6.91, 1.595, middle]);
  b.add('metal', bronze, bevel(0.007, 0.012, 1.433, 0.003), [6.724, 1.576, middle]);
  b.add('metal', 0x3a3023, bevel(0.069, 0.012, 1.364, 0.002), [6.795, 1.557, middle]);
  b.add('ceramic', new T.Color(3.6, 2.35, 1.22), bevel(0.041, 0.008, 1.323, 0.002), [
    6.795,
    1.55,
    middle,
  ]);
}

function spout(b: Parts) {
  const base: Point = [6.963, shelf, tap];
  b.contact(base, 0.162, 0.157, 0.62);
  b.turned(
    'metal',
    bronze,
    base,
    [
      [0.045, 0],
      [0.045, 0.006],
      [0.043, 0.009],
      [0.028, 0.014],
      [0.026, 0.017],
      [0.026, 0.095],
      [0.023, 0.104],
      [0.016, 0.104],
    ],
    24,
  );
  b.turned(
    'ceramic',
    0x182527,
    base,
    [
      [0.0265, 0.021],
      [0.0265, 0.024],
      [0.026, 0.025],
    ],
    20,
  );
  const bend = new T.CurvePath<T.Vector3>();
  const axis = (x: number, y: number) => new T.Vector3(x, y, tap);
  bend.add(new T.LineCurve3(axis(6.963, 1.013), axis(6.963, 1.286)));
  bend.add(
    new T.CubicBezierCurve3(
      axis(6.963, 1.286),
      axis(6.963, 1.396),
      axis(6.805, 1.396),
      axis(6.805, 1.286),
    ),
  );
  bend.add(new T.LineCurve3(axis(6.805, 1.286), axis(6.805, 1.262)));
  b.add('metal', satin, new T.TubeGeometry(bend, 52, 0.014, 16), [0, 0, 0]);
  b.turned(
    'metal',
    bronze,
    [6.805, 1.247, tap],
    [
      [0.009, 0.001],
      [0.014, 0],
      [0.016, 0.002],
      [0.016, 0.02],
      [0.014, 0.023],
    ],
    20,
  );
  b.add('ceramic', reveal, new T.CylinderGeometry(0.01, 0.011, 0.003, 20), [6.805, 1.248, tap]);
  b.add('metal', bronze, new T.CylinderGeometry(0.019, 0.019, 0.032, 20).rotateX(Math.PI / 2), [
    6.963,
    0.979,
    tap + 0.032,
  ]);
  b.add('metal', satin, bevel(0.019, 0.107, 0.012, 0.004).rotateZ(0.18), [
    6.955,
    1.022,
    tap + 0.052,
  ]);
  b.add('ceramic', glaze, bevel(0.015, 0.037, 0.003, 0.001).rotateZ(0.18), [
    6.95,
    1.053,
    tap + 0.058,
  ]);
  b.add('metal', bronze, bevel(0.19, 0.005, 0.352, 0.002), [6.805, shelf + 0.0025, tap]);
  b.add('ceramic', 0x162121, bevel(0.176, 0.004, 0.34, 0.001), [6.805, shelf + 0.005, tap]);
  for (let i = -12; i <= 12; i++) {
    b.add('metal', satin, bevel(0.17, 0.007, 0.008, 0.0015), [
      6.805,
      shelf + 0.008,
      tap + i * 0.0134,
    ]);
  }
}

function vessel(b: Parts, at: Point, inverted: boolean, color: number) {
  const path = (strip: [number, number][], paint: number) => {
    const profile: [number, number][] = inverted
      ? strip.toReversed().map(([r, y]) => [r, 0.109 - y])
      : strip;
    b.turned('ceramic', paint, at, profile, 24);
  };
  path(
    [
      [0, 0.003],
      [0.026, 0.003],
      [0.027, 0],
      [0.031, 0],
      [0.033, 0.004],
      [0.0385, 0.098],
      [0.039, 0.105],
      [0.037, 0.109],
      [0.035, 0.109],
      [0.034, 0.101],
      [0.028, 0.013],
      [0, 0.013],
    ],
    color,
  );
  path(
    [
      [0.0378, 0.082],
      [0.0388, 0.091],
      [0.0384, 0.093],
    ],
    glaze,
  );
  b.contact(at, 0.132, 0.13, 0.54);
}

function tray(b: Parts) {
  const x = 6.867,
    z = 5.397;
  b.contact([x, shelf, z], 0.382, 0.563, 0.55);
  b.add('teak', walnut, bevel(0.29, 0.012, 0.415, 0.005), [x, shelf + 0.006, z]);
  for (let i = -5; i <= 5; i++)
    b.add('teak', i % 3 ? 0x956643 : 0x845533, bevel(0.261, 0.006, 0.031, 0.002), [
      x,
      shelf + 0.015,
      z + i * 0.035,
    ]);
  for (const sign of [-1, 1])
    b.add('metal', bronze, bevel(0.011, 0.028, 0.41, 0.002), [x + sign * 0.139, shelf + 0.014, z]);
  for (const [dx, dz, c] of [
    [0.056, -0.122, 0xf2ead6],
    [0.06, -0.011, 0xe1d8bd],
    [-0.051, -0.023, 0xf0e9d4],
    [-0.042, 0.113, 0xf0e9d4],
  ] as const)
    vessel(b, [x + dx, shelf + 0.018, z + dz], true, c);
  vessel(b, [6.848, 0.5905, 5.481], false, 0xd9d3bd);
}

export function waterStation(b: Parts) {
  cabinet(b);
  spout(b);
  tray(b);
}
