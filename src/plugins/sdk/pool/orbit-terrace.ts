import * as T from 'three/webgpu';
import type { Point, Shell } from './shell-parts';
import { brass, coal, deck, fumed, honey, jade, walnut } from './orbit-terrace-profile';
import { restCabin } from './orbit-terrace-lounge';
import { observationSalon } from './orbit-terrace-salon';
import { terrace } from './orbit-terrace-plan';

const { first, going, rise, left, right, end: farEdge, turn } = terrace;
const wall = -13.126;

function planks(b: Shell, x: number, back: number, y: number, z0: number, z1: number) {
  const width = x - back;
  const n = Math.ceil(width / 0.221);
  for (let i = 0; i < n; i++) {
    const u = x - (width * i) / n - 0.002,
      v = x - (width * (i + 1)) / n + 0.002;
    let start = z0 + 0.002;
    let end = Math.min(z1, start + 2.26 + ((i * 1.37) % 1.78));
    while (start < z1 - 0.01) {
      if (z1 - end < 0.694) end = z1;
      const finish = end - 0.002;
      b.face(
        honey,
        [
          [u, y, start],
          [v, y, start],
          [v, y, finish],
          [u, y, finish],
        ],
        0.931 + 0.056 * Math.sin(i * 77.1 + end),
        u * 2.44,
        start,
      );
      start = end + 0.002;
      end = Math.min(z1, start + 3.61);
    }
  }
}

function edge(b: Shell, x: number, y: number, z0: number, z1: number, stair: boolean) {
  const z = (z0 + z1) * 0.5,
    w = z1 - z0 - 0.004;
  const h = stair ? rise : 2 * rise;
  b.block(fumed, [(wall + x - 0.035) / 2, y - h * 0.5 - 0.004, z], [x - 0.035 - wall, h - 0.01, w]);
  b.block(walnut, [x - 0.048, y - h * 0.54, z], [0.036, h * 0.755, w - 0.002], 0.005);
  b.block(coal, [x - 0.041, y - 0.046, z], [0.051, 0.027, w - 0.002]);
  b.block(honey, [x - 0.041, y - 0.019, z], [0.082, 0.038, w], 0.009);
  b.block(brass, [x - 0.042, y - 0.0014, z], [0.019, 0.005, w - 0.006]);
  for (const offset of [0.101, 0.137]) {
    b.block(coal, [x - offset, y - 0.001, z], [0.013, 0.005, w - 0.008]);
  }
}

function returns(b: Shell) {
  for (let i = 0; i < 3; i++) {
    const x = first - going * 2 * i,
      y = (i + 1) * rise * 2,
      z = farEdge + turn * i;
    for (const [a, c] of [
      [z, left],
      [right, 9.94],
    ] as const) {
      edge(b, x, y, a, c, false);
      planks(b, x - 0.081, i === 2 ? wall : x - going * 2 - 0.046, y, a, c);
    }
    b.block(
      walnut,
      [(wall + x) / 2, y - 0.187, z + 0.017],
      [x - wall - 0.025, 0.286, 0.034],
      0.006,
    );
    b.block(honey, [(wall + x) / 2, y - 0.022, z + 0.03], [x - wall - 0.013, 0.043, 0.065], 0.007);
    if (i < 2) planks(b, x - going * 2 - 0.046, wall, y, z, z + 0.423);
  }
  const drain = -4.56;
  b.block(coal, [drain, 0.001, 1.04], [0.039, 0.0024, 17.8]);
  for (const s of [-1, 1]) b.block(brass, [drain + s * 0.014, 0.002, 1.04], [0.004, 0.003, 17.8]);
  for (let i = 0; i < 18; i++)
    b.block(walnut, [drain, 0.002, 1.04 + (i - 8.5) * 0.985], [0.038, 0.004, 0.023]);
}

function flight(b: Shell) {
  for (let i = 0; i < 6; i++) {
    const x = first - i * going,
      y = (i + 1) * rise;
    edge(b, x, y, left, right, true);
    planks(b, x - 0.081, i === 5 ? wall : x - going - 0.046, y, left, right);
    for (const z of [left + 0.139, right - 0.139]) {
      const lamp = y - 0.072;
      b.block(coal, [x - 0.029, lamp, z], [0.025, 0.056, 0.205], 0.005);
      b.block(brass, [x - 0.017, lamp - 0.012, z], [0.01, 0.024, 0.171]);
      b.block(['light', 0xffbb73, 0, 0, 1.29], [x - 0.016, lamp, z], [0.01, 0.014, 0.159]);
      b.face(
        ['light', 0xffb766, 0, 0, 0.307],
        [
          [x - 0.01, lamp - 0.008, z - 0.081],
          [x - 0.01, lamp - 0.008, z + 0.081],
          [x - 0.019, lamp - 0.021, z + 0.094],
          [x - 0.019, lamp - 0.021, z - 0.094],
        ],
      );
    }
  }
  stairRail(b);
}

function stairRail(b: Shell) {
  const z = right - 0.045;
  for (const [x, y] of [
    [-4.78, rise],
    [-7.45, deck],
  ] as const) {
    b.block(coal, [x, y + 0.006, z], [0.18, 0.012, 0.084], 0.005);
    b.block(brass, [x, y + 0.016, z], [0.174, 0.016, 0.082], 0.006);
    b.rod(jade, [x, y + 0.021, z], [x, y + 0.047, z], 0.039, 24);
    b.rod(brass, [x, y + 0.044, z], [x, y + 0.053, z], 0.033, 24);
    for (const s of [-1, 1]) {
      const u = x + 0.063 * s;
      b.rod(coal, [u, y + 0.024, z], [u, y + 0.025, z], 0.008, 16);
      b.rod(brass, [u, y + 0.025, z], [u, y + 0.027, z], 0.006, 6);
    }
  }
  const at = (x: number, y: number) => new T.Vector3(x, y, z);
  const start = at(-5.064, 1.088),
    end = at(-7.108, 1.944);
  const path = new T.CurvePath<T.Vector3>();
  path.add(new T.LineCurve3(at(-4.78, rise + 0.04), at(-4.78, 0.972)));
  path.add(
    new T.CubicBezierCurve3(
      at(-4.78, 0.972),
      at(-4.78, 1.027),
      at(-4.825, 1.072),
      at(-4.88, 1.072),
    ),
  );
  path.add(new T.LineCurve3(at(-4.88, 1.072), at(-4.981, 1.072)));
  path.add(new T.QuadraticBezierCurve3(at(-4.981, 1.072), at(-5.026, 1.072), start));
  path.add(new T.LineCurve3(start, end));
  path.add(new T.QuadraticBezierCurve3(end, at(-7.18, 1.974), at(-7.25, 1.974)));
  path.add(new T.LineCurve3(at(-7.25, 1.974), at(-7.35, 1.974)));
  path.add(
    new T.CubicBezierCurve3(
      at(-7.35, 1.974),
      at(-7.405, 1.974),
      at(-7.45, 1.929),
      at(-7.45, 1.874),
    ),
  );
  path.add(new T.LineCurve3(at(-7.45, 1.874), at(-7.45, deck + 0.04)));
  b.append(brass, new T.TubeGeometry(path, 188, 0.023, 16), path.getLength(), 0.145);
  const point = (t: number): Point => start.clone().lerp(end, t).toArray();
  b.rod(walnut, point(0.007), point(0.993), 0.029, 24);
  for (const s of [0, 1]) {
    const inward = (t: number) => point(s ? 1 - t : t);
    b.rod(brass, inward(0), inward(0.012), 0.031, 24);
    b.rod(jade, inward(0.012), inward(0.015), 0.0295, 24);
  }
}

export function orbitTerrace(b: Shell) {
  b.block(coal, [-10.205, -0.066, 0], [6.01, 0.115, 20]);
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 16; i++)
      b.block(
        ['stone', 0xb8ada0, 0.63, 0],
        [-7.2 - (j + 0.5) * 1.5025, -0.024, (i - 7.5) * 1.25],
        [1.498, 0.048, 1.246],
      );
  returns(b);
  flight(b);
  restCabin(b);
  observationSalon(b);
}
