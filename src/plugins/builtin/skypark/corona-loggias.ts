import { Matrix4, Vector3, type Group } from 'three/webgpu';
import type { Frontage } from './corona-balconies';
import type { Surfaces } from './corona-finishes';
import { frame, loft, rail, slab } from './corona-loft';
import { Skin, radial } from './corona-geometry';
import { proximity } from './proximity';
import { chair, contactField } from './corona-chair';
import type { ShipContext } from './spec';

interface Setting {
  outer: boolean;
  phase: number;
  mount: Matrix4;
}
const baysByShip = new WeakMap<Surfaces, Setting[]>();
const bedsByShip = new WeakMap<Surfaces, Setting[]>();

export function seating(s: Surfaces, front: Frontage, y: number, bays: number) {
  const { angle, span, steps, glass, direction } = front;
  let settings = baysByShip.get(s);
  if (!settings) {
    settings = [];
    baysByShip.set(s, settings);
  }
  let pots = bedsByShip.get(s);
  if (!pots) {
    pots = [];
    bedsByShip.set(s, pots);
  }
  const step = span / steps;
  for (let i = 0; i < bays; i += 3) {
    const hash = Math.sin(angle * 534.3 + y * 31.55 + i * 72.31) * 840.21;
    const t = hash - Math.floor(hash);
    const slot = Math.min(bays - i, 3);
    if (slot < 2 || t < 0.143) continue;
    const chairBay = Math.floor(((t * 5.33) % 1) * slot);
    if (t > 0.568 && slot === 3) {
      const side = chairBay === 0 || (chairBay === 1 && hash > 0) ? 1 : -1;
      const v = (i + 1.5 + side * 1.263) / bays;
      const azimuth = angle + span * (v - 0.5);
      const skew = (((v * steps) % 1) - 0.5) * step;
      const depth = (glass * Math.cos(step / 2)) / Math.cos(skew) - direction * 0.869;
      const pot = new Matrix4().makeRotationY(t * 19.27);
      const scale = 0.88 + 0.161 * Math.sin(hash * 27);
      pot.scale(new Vector3(scale, scale, scale));
      pot.setPosition(radial(azimuth, depth, y));
      pots.push({ outer: glass > 1355, phase: azimuth, mount: pot });
    }
    const u = (i + chairBay + 0.39 + t * 0.22) / bays;
    const phi = angle + span * (u - 0.5);
    const offset = (((u * steps) % 1) - 0.5) * step;
    const r = (glass * Math.cos(step / 2)) / Math.cos(offset) - direction * (0.841 + t * 0.19);
    const mount = new Matrix4().makeRotationY(
      -phi + offset + (direction < 0 ? Math.PI : 0) + (t - 0.5) * 0.158,
    );
    mount.setPosition(radial(phi, r, y));
    settings.push({ outer: glass > 1355, phase: phi, mount });
  }
}

function turned(
  s: Skin,
  colour: number,
  x: number,
  z: number,
  path: readonly (readonly [number, number])[],
  segments = 14,
) {
  const ring = (k: number, i: number) => {
    const [r, h] = path[k]!;
    const a = (i * Math.PI * 2) / segments;
    return new Vector3(x + r * Math.sin(a), h, z - r * Math.cos(a));
  };
  for (let k = 1; k < path.length; k++) {
    for (let i = 0; i < segments; i++) {
      s.face(colour, [ring(k - 1, i), ring(k, i), ring(k, i + 1), ring(k - 1, i + 1)]);
    }
  }
  s.face(
    colour,
    Array.from({ length: segments }, (_, i) => ring(path.length - 1, segments - i)),
  );
}

function terraceSet(s: Skin) {
  const oak = 0x83604a;
  const brass = 0xc1a472;
  const sand = 0xcbb795;
  const canvas = 0xeee4d0;
  for (const side of [-1, 1]) {
    const pose = chair(side);
    const point = frame(pose.x, 0, pose.z, pose.yaw);
    for (const sign of [-1, 1]) {
      const x = sign * 0.293;
      for (const end of [-1, 1]) {
        const base = point(x, 0, end * 0.259);
        const tip = point(x, 0.603, end * 0.194);
        const axis = (i: number, k: number) => new Vector3(i * 0.021, 0, k * 0.023);
        const heel = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ] as const;
        for (let j = 0; j < 4; j++) {
          const [x0, z0] = heel[j]!;
          const [x1, z1] = heel[(j + 1) % 4]!;
          const start = axis(x0, z0);
          const stop = axis(x1, z1);
          s.face(
            oak,
            [
              base.clone().add(stop),
              base.clone().add(start),
              tip.clone().add(start),
              tip.clone().add(stop),
            ],
            [0.61, 0.61, 1, 1],
          );
        }
      }
      rail(s, oak, point, x, 0.619, 0.021, 0.071, 0.048, 0.559);
      rail(s, brass, point, x, 0.592, -0.191, 0.047, 0.033, 0.055);
    }
    rail(s, oak, point, 0, 0.356, 0, 0.599, 0.057, 0.494);
    loft(
      s,
      sand,
      [
        [-0.29, 0, 0.225, 0.468, 0.4],
        [-0.253, 0, 0.269, 0.489, 0.379],
        [0.211, 0, 0.267, 0.464, 0.379],
      ],
      point,
      slab,
    );
    loft(
      s,
      oak,
      [
        [0.185, 0, 0.295, 0.845, 0.36],
        [0.243, 0, 0.294, 0.945, 0.385],
        [0.316, 0, 0.257, 0.931, 0.581],
      ],
      point,
      slab,
    );
    loft(
      s,
      canvas,
      [
        [0.074, 0, 0.208, 0.72, 0.476],
        [0.121, 0, 0.257, 0.866, 0.446],
        [0.183, 0, 0.247, 0.914, 0.462],
        [0.218, 0, 0.238, 0.844, 0.654],
      ],
      point,
      slab,
    );
  }
  turned(
    s,
    0x4a504f,
    0,
    -0.122,
    [
      [0.175, 0],
      [0.176, 0.024],
      [0.047, 0.068],
      [0.03, 0.523],
      [0.139, 0.537],
    ],
    12,
  );
  turned(
    s,
    brass,
    0,
    -0.122,
    [
      [0.281, 0.529],
      [0.284, 0.557],
    ],
    18,
  );
  turned(
    s,
    canvas,
    0,
    -0.122,
    [
      [0.277, 0.553],
      [0.276, 0.565],
      [0.257, 0.568],
    ],
    18,
  );
  turned(
    s,
    0x326350,
    -0.046,
    -0.219,
    [
      [0.045, 0.567],
      [0.072, 0.619],
      [0.067, 0.744],
      [0.038, 0.781],
      [0.04, 0.805],
    ],
    10,
  );
  turned(
    s,
    brass,
    -0.046,
    -0.219,
    [
      [0.042, 0.788],
      [0.042, 0.799],
    ],
    10,
  );
  turned(
    s,
    canvas,
    0.117,
    -0.035,
    [
      [0.081, 0.567],
      [0.084, 0.579],
      [0.035, 0.579],
      [0.051, 0.65],
    ],
    10,
  );
  turned(
    s,
    0x503525,
    0.117,
    -0.035,
    [
      [0.043, 0.65],
      [0.043, 0.652],
    ],
    10,
  );
}

const bracesByShip = new WeakMap<Surfaces, Setting[]>();

function planters(s: Skin) {
  turned(
    s,
    0x36352f,
    0,
    0,
    [
      [0.168, 0],
      [0.173, 0.043],
    ],
    10,
  );
  turned(
    s,
    0xe5d7bf,
    0,
    0,
    [
      [0.166, 0.036],
      [0.212, 0.293],
      [0.235, 0.654],
      [0.215, 0.688],
    ],
    20,
  );
  turned(
    s,
    0xa78049,
    0,
    0,
    [
      [0.237, 0.619],
      [0.237, 0.653],
    ],
    20,
  );
  turned(
    s,
    0x4c3e2c,
    0,
    0,
    [
      [0.204, 0.685],
      [0.202, 0.692],
    ],
    12,
  );
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4;
    const spread = 0.11 + 0.037 * i;
    const peak = 1.944 - 0.057 * i + 0.19 * Math.sin(i * 8.27);
    const bow = 0.068 * Math.cos(i * 13.4);
    const p = (u: number, h: number, w: number) =>
      new Vector3(
        spread * u * Math.sin(a) + (w + bow * u * u) * Math.cos(a),
        h,
        spread * u * Math.cos(a) - (w + bow * u * u) * Math.sin(a),
      );
    const levels = [
      [0.164, 0.68, 0.013],
      [0.45, 0.717 + (peak - 0.717) * 0.51, 0.014],
      [0.558, peak - 0.208, 0.068],
      [0.773, peak - 0.028, 0.079],
      [0.897, peak + 0.086 - spread * 0.22, 0.046],
      [1, peak + 0.109 - spread * 0.412, 0.001],
    ] as const;
    for (const side of [-1, 1]) {
      const edges = levels.map(([u, h, w]) =>
        p(u - 0.281 * w, h + w * (0.211 + side * bow * 4.15), side * w),
      );
      const mid = levels.map(([u, h]) => p(u, h, 0));
      const tint = side < 0 ? 0x637f47 : 0x41604b;
      for (let k = 1; k < levels.length; k++) {
        const quad = [mid[k - 1]!, mid[k]!, edges[k]!, edges[k - 1]!];
        const shade = 0.26 + k * 0.171;
        const gains = [shade * 0.51, shade * 0.92, shade * 1.3, shade * 0.96];
        s.face(tint, quad, gains);
        s.face(tint, quad.toReversed(), gains.toReversed());
      }
    }
  }
}

export function shoulders(
  s: Surfaces,
  phi: number,
  r: number,
  dir: number,
  h: number,
  slope: number,
) {
  let settings = bracesByShip.get(s);
  if (!settings) {
    settings = [];
    bracesByShip.set(s, settings);
  }
  const shear = new Matrix4();
  shear.elements[6] = slope;
  const mount = new Matrix4().makeRotationY(-phi + (dir < 0 ? Math.PI : 0)).multiply(shear);
  mount.setPosition(radial(phi, r, h));
  settings.push({ outer: r > 1355, phase: phi, mount });
}

function haunch(s: Skin) {
  const contour = [
    [0, 0.581],
    [0.014, 0.393],
    [0.056, 0.267],
    [0.115, 0.174],
    [0.216, 0.089],
    [0.337, 0.036],
    [0.443, 0.013],
    [0.612, 0.0],
  ] as const;
  const face = 0xe4dece;
  for (const side of [-1, 1]) {
    const pt = (delta: number, v: number, z: number) => new Vector3(side * (0.155 + delta), -v, z);
    const front = contour.map(([d, v]) => pt(d, v, 0));
    const edge = contour.map(([d, v]) => pt(d + 0.013, v + 0.012, 0.023));
    const back = contour.map(([d, v]) => pt(d + 0.013, v + 0.012, 0.692));
    s.face(face, [pt(-0.003, -0.007, 0), ...(side === 1 ? front.toReversed() : front)]);
    for (let j = 1; j < contour.length; j++) {
      for (const [a, b, colour] of [
        [front, edge, 0xd3c49f],
        [edge, back, 0xb8ad96],
      ] as const) {
        const quad = [a[j - 1]!, a[j]!, b[j]!, b[j - 1]!];
        s.face(colour, side > 0 ? quad : quad.toReversed());
      }
    }
  }
  rail(s, 0x63533f, frame(), 0, -0.097, 0.028, 0.319, 0.017, 0.083);
}

export function fitLoggias(ctx: ShipContext, exterior: Group, s: Surfaces) {
  for (const [registry, asset, name, range] of [
    [baysByShip, terraceSet, 'terrace seats', 99],
    [bedsByShip, planters, 'ceramic planters', 107],
    [bracesByShip, haunch, 'pressure haunches', 143],
  ] as const) {
    const bays = registry.get(s);
    if (!bays?.length) continue;
    const set = new Skin(s.paint.finish, { packed: true });
    asset(set);
    const rig = set.geometry(ctx, true);
    for (const side of [true, false]) {
      const placements = bays
        .filter((v) => v.outer === side)
        .toSorted((a, b) => a.phase - b.phase)
        .map((x) => x.mount);
      exterior.add(proximity(ctx, 'Corona · ' + name, rig, set.finish, placements, range, 32));
      if (registry === baysByShip) exterior.add(contactField(ctx, placements));
    }
    registry.delete(s);
  }
}
