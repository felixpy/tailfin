import * as T from 'three/webgpu';
import { bore, bottom, level, flaskOffset, capOffset } from './club-deck-layout';
import { circle, patch, type Parts, type Point } from './furniture-parts';
import { dampRing, pearls } from './club-deck-moisture';

const neck = 0.0205;
const glass = 0xa1d8da;
const steel = 0xc5d0cb;
const enamel = 0xe35330;

function water(b: Parts) {
  const profile = [
    [bore, bottom],
    [bore, level + 0.0018],
    [0.0346, level + 0.00045],
    [0.033, level],
    [0.031, level],
    [0, level],
  ] as const;
  const liquid = patch(36, profile.length - 1, (u, v) => {
    const [r, y] = profile[Math.round(v * (profile.length - 1))]!;
    return [r * Math.sin(u * circle), y, r * Math.cos(u * circle)];
  });
  const tex = liquid.getAttribute('uv');
  const p = liquid.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    tex.setXY(i, p.getX(i) / bore - 2, p.getZ(i) / bore);
  }
  b.add('glass', 0x347d82, liquid, [0, 0, 0]);
}

function flask(b: Parts) {
  b.contact([0.012, 0, 0.012], 0.153, 0.167, 0.46);
  b.contact([0, 0, 0], 0.121, 0.121, 0.84);
  b.turned(
    'ceramic',
    0x255259,
    [0, 0, 0],
    [
      [0, 0.0026],
      [0.027, 0.0026],
      [0.029, 0],
      [0.034, 0],
      [0.0378, 0.003],
      [0.039, 0.007],
      [0.039, 0.012],
      [0.038, 0.013],
      [0.034, 0.013],
      [0.033, 0.011],
      [0, 0.011],
    ],
    36,
  );

  water(b);
  const wall = new T.LatheGeometry(
    [
      [0.037, bottom],
      [0.037, 0.165],
      [0.0367, 0.174],
      [0.035, 0.18],
      [0.031, 0.186],
      [0.023, 0.193],
      [0.021, 0.197],
      [neck, 0.202],
      [neck, 0.2185],
      [0.0202, 0.22],
      [0.0195, 0.2205],
      [0.018, 0.22],
      [0.0176, 0.219],
      [0.0176, 0.202],
      [0.018, 0.197],
      [0.02, 0.193],
      [0.029, 0.184],
      [0.033, 0.179],
      [0.0346, 0.174],
      [bore, 0.165],
      [bore, level + 0.0018],
    ].map(([r, y]) => new T.Vector2(r, y)),
    36,
  );
  const uv = wall.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + 2);
  b.add('glass', glass, wall, [0, 0, 0]);
  b.turned(
    'metal',
    steel,
    [0, 0, 0],
    [
      [0.021, 0.197],
      [0.023, 0.198],
      [0.023, 0.2005],
      [0.0225, 0.201],
      [neck, 0.201],
    ],
    36,
  );

  const thread = patch(64, 4, (u, v) => {
    const a = circle * 2 * u;
    const r = neck - 0.0002 + 0.0013 * Math.sin(v * Math.PI) * Math.min(1, 18 * u, 18 * (1 - u));
    return [Math.sin(a) * r, 0.204 + 0.0104 * u + 0.0024 * v, Math.cos(a) * r];
  });
  b.add('glass', glass, thread, [0, 0, 0]);
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4 + 0.27 * Math.sin(i * 17);
    const radius = 0.00121 + 0.00067 * Math.cos(i * 19.76);
    const y = 0.019 + (level - 0.027) * (0.5 + 0.5 * Math.sin(i * 7.13));
    const drop = new T.SphereGeometry(radius, 6, 4, 0, Math.PI);
    drop.scale(1, 1.1 + 0.32 * Math.sin(i), 0.71).rotateY(a);
    b.add('glass', 0xecf7eb, drop, [0.03684 * Math.sin(a), y, 0.03684 * Math.cos(a)]);
  }
}

function stopper(b: Parts) {
  b.contact([0.004, 0, 0.002], 0.089, 0.086, 0.76);
  b.turned(
    'ceramic',
    enamel,
    [0, 0, 0],
    [
      [0, 0.0009],
      [0.019, 0.0009],
      [0.0215, 0],
      [0.023, 0],
      [0.0245, 0.001],
      [0.025, 0.003],
      [0.025, 0.021],
      [0.0245, 0.022],
      [0.022, 0.022],
      [0.0217, 0.021],
      [0.0217, 0.004],
      [0.02, 0.0035],
      [0, 0.0035],
    ],
    32,
  );
  const grip = patch(80, 3, (u, v) => {
    const rib = Math.round(80 * u) % 2;
    const r = v === 0 || v === 1 ? 0.02495 : 0.02525 + rib * 0.0008;
    return [Math.sin(u * circle) * r, 0.003 + 0.017 * v, Math.cos(u * circle) * r];
  });
  b.add('ceramic', 0xc33e22, grip, [0, 0, 0]);
  b.turned(
    'ceramic',
    0xc4c3ad,
    [0, 0, 0],
    [
      [0.0217, 0.0035],
      [0.0216, 0.0056],
      [0.017, 0.0056],
      [0.0166, 0.0035],
    ],
  );
}

export function coldWater(b: Parts, [x, y, z]: Point) {
  b.place(
    x + flaskOffset[0],
    z + flaskOffset[1],
    0,
    (k) => {
      dampRing(k, [-0.032, 0, 0.053], 0.032);
      pearls(k, [
        [-0.052, 0.018, 0.0036],
        [-0.061, 0.026, 0.0018],
        [-0.022, 0.072, 0.0024],
        [-0.081, 0.027, 0.0014],
        [0.025, 0.036, 0.0033],
      ]);
      flask(k);
    },
    y,
  );
  b.place(x + capOffset[0], z + capOffset[1], 0, stopper, y);
}
