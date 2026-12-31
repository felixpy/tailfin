import * as T from 'three/webgpu';
import { barLamps } from './orbit-terrace-light';
import { ash, brass, coal, fumed, jade, linen, walnut } from './orbit-terrace-profile';
import { cup } from './orbit-terrace-service';
import type { Point, Shell, Stock } from './shell-parts';

export function stool(b: Shell, z: number) {
  const at = (y: number): Point => [-8.17, y, z];
  b.rod(coal, at(6.93), at(6.951), 0.198, 24);
  b.rod(brass, at(6.949), at(6.964), 0.189, 24);
  b.rod(coal, at(6.961), at(7.634), 0.061, 16);
  b.rod(ash, at(6.96), at(6.998), 0.092, 20);
  b.rod(brass, at(7.579), at(7.633), 0.089, 20);
  b.rod(walnut, at(7.631), at(7.694), 0.273, 32);
  b.rod(brass, at(7.692), at(7.699), 0.274, 32);
  b.rod(jade, at(7.698), at(7.757), 0.267, 32);
  for (const side of [-1, 1]) {
    const t = z + 0.151 * side;
    b.rod(brass, [-7.994, 7.659, t], [-7.94, 7.885, t], 0.014, 12);
  }
  b.block(jade, [-7.941, 7.94, z], [0.089, 0.302, 0.464], 0.041, 1, -0.123);
}

function footRail(b: Shell) {
  const x = -8.448,
    y = 7.242;
  b.rod(brass, [x, y, 1.132], [x, y, 8.097], 0.023, 20);
  for (const z of [1.151, 3.46, 5.77, 8.078]) {
    const at = (dx: number): Point => [dx, y, z];
    b.rod(coal, at(-8.748), at(-8.723), 0.077, 20);
    b.rod(brass, at(-8.725), at(-8.711), 0.071, 20);
    b.rod(ash, at(-8.713), at(x), 0.019, 14);
    b.rod(brass, [x, y, z - 0.026], [x, y, z + 0.026], 0.029, 20);
  }
}

function carafe(b: Shell, x: number, y: number, z: number) {
  const turn = (finish: Stock, section: [number, number][]) => {
    const g = new T.LatheGeometry(
      section.map(([r, h]) => new T.Vector2(r, h)),
      24,
    );
    b.append(finish, g.translate(x, y, z), 0.538, 0.27);
  };
  turn(ash, [
    [0, 0],
    [0.074, 0],
    [0.078, 0.007],
    [0.08, 0.035],
    [0.076, 0.154],
    [0.07, 0.173],
    [0.048, 0.197],
    [0.046, 0.205],
  ]);
  turn(brass, [
    [0.046, 0.202],
    [0.05, 0.207],
    [0.05, 0.215],
    [0.045, 0.219],
  ]);
  turn(jade, [
    [0.045, 0.215],
    [0.051, 0.224],
    [0.048, 0.239],
    [0.023, 0.244],
    [0.022, 0.254],
    [0, 0.254],
  ]);
  const handle = new T.CubicBezierCurve3(
    new T.Vector3(0, 0.178, -0.059),
    new T.Vector3(0, 0.225, -0.152),
    new T.Vector3(0, 0.052, -0.138),
    new T.Vector3(0, 0.076, -0.075),
  );
  b.append(jade, new T.TubeGeometry(handle, 16, 0.012, 8).translate(x, y, z), 0.24, 0.075);
}

export function counterService(b: Shell) {
  footRail(b);
  const x = barLamps[0],
    z = barLamps[3];
  b.block(fumed, [x, 8.059, z], [0.424, 0.017, 0.691], 0.006);
  b.block(brass, [x, 8.069, z], [0.419, 0.006, 0.686], 0.002);
  b.block(coal, [x, 8.074, z], [0.398, 0.007, 0.665], 0.003);
  carafe(b, x - 0.046, 8.0775, z - 0.128);
  for (const side of [-1, 1]) {
    const t = z + 0.106 + side * 0.091;
    b.rod(linen, [x + 0.062, 8.0775, t], [x + 0.062, 8.087, t], 0.081, 24);
    cup(b, x + 0.062, 8.087, t, false, side < 0);
  }
}
