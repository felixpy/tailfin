import * as T from 'three/webgpu';
import type { VehicleContext } from '../index';
import type { Point } from './shell-parts';
import { Parts, rubber, steel, type Stock } from './shaft-parts';
import { rescueFinish } from './rescue-finish';
import {
  centre,
  level,
  enamel,
  shell,
  tape,
  walnut,
  braid,
  lifebuoy,
  fitting,
} from './rescue-ring';

const bronze: Stock = ['alloy', 0xd2ae7f, 0.264, 0.694];
const canvas: Stock = ['tile', 0xeb5227, 0.674, 0.016];
const hook = -4.692,
  pole = -4.395;

function fin(i: number) {
  const x = -6.078 + 0.099 * i;
  const f = -9.955 + 0.416 * ((x + 0.75) / 6.03) ** 2;
  return { x, z: f + 0.13 + 0.047 * Math.cos(i * 0.203) + 0.008 * Math.cos(i * 2.632) };
}

function anchor(b: Parts, i: number, y: number, back: number) {
  const { x, z } = fin(i);
  fitting(b, rubber, [x, y, z + 0.003], [0.048, 0.072, 0.006], 0.002);
  b.pin(steel, [x, y, z + 0.005], [x, y, back + 0.001], 0.017, 12);
  b.pin(bronze, [x, y, z + 0.004], [x, y, z + 0.011], 0.022, 16, 0.019);
}

function rails(b: Parts) {
  for (const y of [level - 0.279, level + 0.281]) {
    fitting(b, enamel, [centre, y, -9.495], [0.789, 0.077, 0.022], 0.005);
    fitting(b, walnut, [centre, y, -9.482], [0.765, 0.041, 0.006], 0.002);
    for (const i of [5, 12]) {
      anchor(b, i, y, -9.506);
      const { x } = fin(i);
      b.pin(steel, [x, y, -9.481], [x, y, -9.476], 0.009, 8);
      b.pin(rubber, [x, y, -9.477], [x, y, -9.4755], 0.003, 6);
    }
  }
}

function stowedPole(b: Parts) {
  const z = -9.583;
  const at = (y: number, dx = 0, dz = 0): Point => [pole + dx, y, z + dz];
  for (const y of [0.729, 1.752]) {
    anchor(b, 17, y, -9.683);
    fitting(b, enamel, at(y, 0, -0.087), [0.075, 0.096, 0.026], 0.005);
    fitting(b, walnut, at(y, 0, -0.072), [0.047, 0.086, 0.006], 0.002);
    b.pin(steel, at(y, 0, -0.071), at(y, 0, -0.019), 0.014);
    const clamp = new T.LatheGeometry(
      [
        [0.017, -0.02],
        [0.023, -0.02],
        [0.024, -0.017],
        [0.024, 0.017],
        [0.023, 0.02],
        [0.017, 0.02],
        [0.017, -0.02],
      ].map(([r, h]) => new T.Vector2(r, h)),
      16,
      0.89,
      Math.PI * 2 - 1.78,
    );
    b.add(enamel, clamp.translate(...at(y)));
  }
  b.pin(steel, at(0.337), at(1.833), 0.017, 18);
  b.pin(rubber, at(0.302), at(0.625), 0.0185, 18);
  b.pin(walnut, at(0.348), at(0.592), 0.0193, 18);
  for (const h of [0.341, 0.596, 1.791]) b.pin(bronze, at(h), at(h + 0.007), 0.0198, 18);
  b.pin(steel, at(1.824), at(1.961), 0.0136, 16);
  b.pin(steel, at(1.951), at(2.061), 0.0108, 14);
  for (const h of [1.816, 1.941]) {
    b.pin(enamel, at(h), at(h + 0.043), 0.021, 18, 0.018);
    fitting(b, rubber, at(h - 0.002, 0.019, 0.008), [0.012, 0.048, 0.011], 0.003);
    b.pin(bronze, at(h + 0.011, 0.02, -0.006), at(h + 0.011, 0.02, 0.016), 0.005, 8);
  }
  b.hose(
    steel,
    [
      at(2.044),
      at(2.096),
      at(2.162, -0.017),
      at(2.213, -0.063),
      at(2.244, -0.121),
      at(2.246, -0.189),
      at(2.216, -0.255),
      at(2.147, -0.312),
      at(2.043, -0.353),
      at(1.998, -0.381),
    ],
    0.0105,
    37,
  );
  b.pin(enamel, at(1.993, -0.384), at(2.025, -0.364), 0.014, 14, 0.012);
  b.pin(shell, at(2.015, -0.37), at(2.03, -0.361), 0.0127, 14);
}

function bag(b: Parts) {
  const at = (y: number, x = 0, z = 0): Point => [hook + x, y, -9.538 + z];
  anchor(b, 14, 1.183, -9.664);
  fitting(b, enamel, at(1.183, 0, -0.114), [0.079, 0.081, 0.024], 0.007);
  b.pin(steel, at(1.183, 0, -0.103), at(1.183), 0.009);
  b.pin(bronze, at(1.183, 0, -0.005), at(1.183, 0, 0.004), 0.017, 16);
  braid(
    b,
    [
      at(1.09, -0.041),
      at(1.135, -0.04),
      at(1.186, -0.017, -0.016),
      at(1.197, 0, -0.017),
      at(1.186, 0.017, -0.016),
      at(1.131, 0.039),
      at(1.09, 0.043),
    ],
    0.005,
    24,
  );
  const shape = [
    [0.068, 0.728],
    [0.076, 0.742],
    [0.079, 0.803],
    [0.078, 0.938],
    [0.076, 0.983],
    [0.072, 1.014],
    [0.053, 1.051],
    [0.045, 1.064],
    [0.051, 1.079],
    [0.061, 1.096],
    [0.059, 1.109],
    [0.049, 1.109],
    [0.038, 1.071],
    [0.003, 1.045],
  ] as const;
  const pouch = new T.LatheGeometry(
    shape.map(([r, h]) => new T.Vector2(r, h)),
    32,
  );
  const p = pouch.getAttribute('position'),
    uv = pouch.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const wave = Math.cos(8 * Math.atan2(z, x) + y * 5);
    const r = 1 + wave * (0.009 + 0.064 * T.MathUtils.smoothstep(y, 0.998, 1.067));
    p.setXYZ(i, x * r, y, z * r * 0.891);
    uv.setXY(i, uv.getX(i) * 11, y * 24);
  }
  pouch.computeVertexNormals();
  b.add(canvas, pouch.translate(hook, 0, -9.538));
  for (const [stock, y, h, r] of [
    [enamel, 0.709, 0.049, 0.079],
    [tape, 0.951, 0.026, 0.079],
    [enamel, 1.051, 0.027, 0.054],
  ] as const) {
    b.add(
      stock,
      new T.CylinderGeometry(r, r, h, 24).scale(1, 1, 0.891).translate(...at(y + h / 2)),
    );
  }
  fitting(b, rubber, at(1.068, 0, 0.051), [0.037, 0.026, 0.023], 0.005);
  const webbing = [
    [0.077, 0.742],
    [0.08, 0.756],
    [0.082, 0.803],
    [0.081, 0.938],
    [0.081, 0.978],
    [0.076, 1.014],
    [0.057, 1.051],
    [0.054, 1.066],
  ] as const;
  for (const s of [-1, 1]) {
    const strap = new T.LatheGeometry(
      webbing.map(([r, h]) => new T.Vector2(r, h)),
      4,
      0.52 * s - 0.12,
      0.24,
    );
    b.add(enamel, strap.scale(1, 1, 0.891).translate(...at(0)));
  }
  const coil = new T.TorusGeometry(0.028, 0.0049, 7, 18);
  b.add(tape, coil.rotateX(Math.PI / 2).translate(...at(1.078)));
  braid(b, [at(1.072, -0.021), at(1.083, -0.007, 0.016), at(1.073, 0.022, 0.002)], 0.0046, 9);
  b.pin(bronze, at(1.068, 0, 0.061), at(1.068, 0, 0.065), 0.006, 10);
}

function sign(b: Parts, shaft: boolean) {
  const y = 1.959,
    z = -9.517;
  for (const j of [8, 9]) anchor(b, j, y, z - 0.009);
  fitting(b, steel, [centre, y, z], [0.232, 0.088, 0.018], 0.006);
  fitting(b, enamel, [centre, y, z + 0.01], [0.219, 0.078, 0.004], 0.0015);
  const stroke = (x: number, h: number, x1: number, h1: number) => {
    const w = 0.001 * Math.hypot(x - x1, h - h1);
    b.add(
      tape,
      new T.BoxGeometry(w + 0.002, 0.004, 0.0015)
        .rotateZ(Math.atan2(h1 - h, x1 - x))
        .translate(centre + (0.001 * (x + x1)) / 2, y + (0.001 * (h + h1)) / 2, z + 0.0126),
    );
  };
  for (const [x, h, x1, h1] of [
    [-72, -17, -72, 17],
    [-89, 1, -72, 18],
    [-72, 18, -55, 1],
    [-31, 15, -31, -15],
    [-31, -15, -13, -15],
    [-2, 15, -2, -15],
    [10, -15, 10, 15],
    [10, 15, 29, 15],
    [10, 1, 25, 1],
    [39, 15, 61, 15],
    [50, 15, 50, -15],
  ] as const)
    stroke(x, h, x1, h1);
  for (const offset of shaft ? [-0.009, 0.009] : [0])
    b.pin(
      bronze,
      [centre + 0.085, y + offset, z + 0.011],
      [centre + 0.085, y + offset, z + 0.014],
      0.005,
      12,
    );
}

function contacts(b: Parts) {
  for (let i = 3; i <= 18; i++) {
    const { x, z } = fin(i);
    b.add(
      ['liner', 0xffffff, 0, 0],
      new T.PlaneGeometry(0.049, 2.18).translate(x, 1.304, z + 0.00055),
    );
  }
}

export function addRescuePost(ctx: VehicleContext, room: T.Group, shaft: boolean) {
  const b = new Parts();
  rails(b);
  lifebuoy(b);
  stowedPole(b);
  bag(b);
  sign(b, shaft);
  contacts(b);
  const post = b.build(ctx, (context, kind) => rescueFinish(context, kind, shaft));
  post.name = shaft ? 'Dive · rescue post' : 'Pool · rescue post';
  room.add(post);
  return post;
}
