import {
  Float32BufferAttribute,
  MathUtils,
  LatheGeometry,
  Vector2,
  Shape,
  ExtrudeGeometry,
} from 'three/webgpu';
import { type Joinery, type Stock, type Pt, copper, tint, ebony, brass, fine } from './suite-kit';

const china: Stock = [0xe9e2cf, 0.156, 0.008, 0, -9];
const coffee: Stock = [0xede5d1, 0.136, 0.031, 0, -8];
const meniscus = fine([0x8f531c, 0.145, 0.012]);

function turn(k: Joinery, center: Pt, paint: Stock, profile: Pt[], spoon?: number) {
  const g = new LatheGeometry(
    profile.map(([r, y]) => new Vector2(r, y)),
    spoon !== undefined ? 124 : paint === china ? 64 : 44,
  );
  const pos = g.getAttribute('position');
  const shade = new Float32Array(pos.count);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const j = i % profile.length;
    shade[i] = profile[j]![2];
    if (spoon !== undefined && j >= 7) {
      const x = pos.getX(i),
        z = pos.getZ(i);
      const a = x * Math.cos(spoon) - z * Math.sin(spoon) - 0.062;
      const b = x * Math.sin(spoon) + z * Math.cos(spoon) + 0.019;
      const bowl = Math.hypot(a, b * 0.731);
      const stem = Math.hypot(a, b - MathUtils.clamp(b, 0.011, 0.092));
      const gap = Math.min(bowl - 0.005, stem - 0.002);
      shade[i] = shade[i]! * (0.61 + 0.39 * MathUtils.smoothstep(gap, -0.002, 0.01));
    }
    if (paint === meniscus || paint === coffee) {
      const a = Math.atan2(pos.getX(i), pos.getZ(i)) + center[2] * 5;
      const wave = Math.cos(a) * 0.012 + Math.sin(8 * a) * 0.0032 + Math.sin(13 * a) * 0.0023;
      if ((paint === meniscus && j > 1) || (paint === coffee && j === 0)) {
        pos.setXYZ(i, pos.getX(i) * (1 + wave), pos.getY(i), pos.getZ(i) * (1 + wave));
        shade[i] = shade[i]! * (1 + wave * 6.1);
      }
      if (paint === coffee) uv.setXY(i, 0.5 + pos.getX(i) / 0.074, 0.5 + pos.getZ(i) / 0.074);
    }
  }
  g.setAttribute('thread', new Float32BufferAttribute(shade, 1));
  k.add(paint, g.translate(...center));
}

export function cup(k: Joinery, x: number, y: number, z: number, angle = -0.39) {
  const base: Pt = [x, y, z];
  turn(
    k,
    base,
    china,
    [
      [0, 0.002, 0.31],
      [0.046, 0.002, 0.34],
      [0.047, 0, 0.35],
      [0.052, 0, 0.36],
      [0.053, 0.0025, 0.58],
      [0.079, 0.012, 0.87],
      [0.083, 0.016, 0.96],
      [0.083, 0.018, 1],
      [0.081, 0.019, 1.02],
      [0.071, 0.015, 1],
      [0.053, 0.009, 0.93],
      [0.042, 0.008, 0.826],
      [0.039, 0.0065, 0.689],
      [0.033, 0.0065, 0.489],
      [0, 0.0065, 0.25],
    ],
    angle,
  );
  k.hoop(copper, [x, y + 0.017, z], 0.083, 0.00074, true);
  turn(k, base, china, [
    [0, 0.0065, 0.27],
    [0.031, 0.0065, 0.32],
    [0.032, 0.01, 0.57],
    [0.038, 0.016, 0.83],
    [0.042, 0.028, 0.98],
    [0.044, 0.048, 1],
    [0.046, 0.09, 1],
    [0.0455, 0.093, 1],
    [0.044, 0.094, 1],
    [0.042, 0.093, 1],
    [0.041, 0.09, 0.97],
    [0.04, 0.081, 0.79],
    [0.039, 0.075, 0.55],
    [0.037, 0.03, 0.43],
    [0.031, 0.016, 0.4],
    [0, 0.016, 0.33],
  ]);
  k.hoop(copper, [x, y + 0.083, z], 0.0458, 0.0009, true);
  k.hoop(tint(copper, 0.72), [x, y + 0.079, z], 0.0456, 0.00045, true);
  turn(k, base, meniscus, [
    [0.0405, 0.078, 0.54],
    [0.0396, 0.076, 0.9],
    [0.0378, 0.0755, 0.78],
    [0.0366, 0.0753, 0.48],
  ]);
  turn(k, base, coffee, [
    [0.0366, 0.0753, 0.82],
    [0.032, 0.0752, 0.95],
    [0, 0.0752, 1],
  ]);
  const point = (r: number, h: number): Pt => [
    x + r * Math.sin(angle),
    y + h,
    z + r * Math.cos(angle),
  ];
  k.curve(
    china,
    [
      point(0.046, 0.073),
      point(0.063, 0.077),
      point(0.078, 0.069),
      point(0.078, 0.051),
      point(0.064, 0.035),
      point(0.041, 0.026),
    ],
    0.0056,
  );
  for (const h of [0.027, 0.073])
    k.bead(china, point(h < 0.036 ? 0.043 : 0.046, h), [0.0051, 0.008, 0.0051]);
  teaspoon(k, base, angle);
}

function teaspoon(k: Joinery, [x, y, z]: Pt, angle: number) {
  const silver = fine([0xe1d8c5, 0.213, 0.881]);
  const origin: Pt = [
    x + 0.062 * Math.cos(angle) - 0.019 * Math.sin(angle),
    y + 0.01316,
    z - 0.062 * Math.sin(angle) - 0.019 * Math.cos(angle),
  ];
  const bowl = new LatheGeometry(
    [
      new Vector2(0, 0),
      new Vector2(0.006, 0.0008),
      new Vector2(0.011, 0.003),
      new Vector2(0.0136, 0.0057),
      new Vector2(0.0133, 0.0066),
      new Vector2(0.011, 0.0043),
      new Vector2(0.006, 0.0018),
      new Vector2(0, 0.0013),
    ],
    24,
  );
  k.add(
    silver,
    bowl
      .scale(1, 1, 1.412)
      .rotateX(0.096)
      .rotateZ(0.304)
      .rotateY(angle)
      .translate(...origin),
  );
  const handle = new Shape();
  handle.moveTo(-0.0025, -0.017);
  handle.bezierCurveTo(-0.0011, -0.045, -0.0047, -0.079, -0.0049, -0.093);
  handle.quadraticCurveTo(0, -0.102, 0.0049, -0.093);
  handle.bezierCurveTo(0.0047, -0.079, 0.0011, -0.045, 0.0025, -0.017);
  handle.closePath();
  const handleMetal = new ExtrudeGeometry(handle, {
    depth: 0.00081,
    bevelThickness: 0.00037,
    bevelSize: 0.00034,
    bevelSegments: 2,
    curveSegments: 7,
  });
  k.add(
    silver,
    handleMetal
      .rotateX(-Math.PI / 2 - 0.039)
      .translate(0, 0.00349, 0)
      .rotateY(angle)
      .translate(...origin),
  );
}

const celadon: Stock = [0x346361, 0.153, 0.009, 0, -9];

function spout(k: Joinery, base: Pt) {
  const wall = [
    [0.055, 0.051, 0.035, 0.52, 0.52],
    [0.086, 0.059, 0.032, 0.44, 0.79],
    [0.108, 0.074, 0.024, 0.754, 0.963],
    [0.122, 0.098, 0.019, 1.05, 1],
    [0.134, 0.131, 0.015, 1.124, 1],
    [0.149, 0.151, 0.014, 0.762, 1],
    [0.164, 0.162, 0.016, 0.58, 1],
    [0.171, 0.165, 0.018, 0.613, 1],
    [0.173, 0.166, 0.0175, 0.643, 1],
    [0.174, 0.167, 0.014, 0.654, 0.89],
    [0.17, 0.164, 0.0138, 0.63, 0.62],
    [0.149, 0.151, 0.0098, 0.762, 0.32],
    [0.134, 0.131, 0.01, 1.124, 0.118],
    [0.122, 0.098, 0.011, 1.05, 0.049],
    [0.122, 0.098, 0, 1.05, 0.028],
  ] as const;
  const neck = new LatheGeometry(
    wall.map(([, , r]) => new Vector2(r, 0)),
    28,
  );
  const p = neck.getAttribute('position');
  const shade = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const [x, h, , a, value] = wall[i % wall.length]!;
    const d = p.getX(i);
    p.setXYZ(i, x + Math.sin(a) * d, h - Math.cos(a) * d, p.getZ(i));
    shade[i] = value;
  }
  neck.computeVertexNormals();
  neck.setAttribute('thread', new Float32BufferAttribute(shade, 1));
  k.add(celadon, neck.translate(...base));
}

export function teapot(k: Joinery, at: Pt) {
  const [x, y, z] = at;
  turn(k, at, celadon, [
    [0, 0.002, 0.46],
    [0.058, 0.002, 0.37],
    [0.059, 0, 0.29],
    [0.065, 0, 0.32],
    [0.066, 0.005, 0.49],
    [0.063, 0.011, 0.61],
    [0.077, 0.018, 0.68],
    [0.089, 0.033, 0.78],
    [0.099, 0.052, 0.91],
    [0.104, 0.073, 0.975],
    [0.104, 0.091, 1],
    [0.098, 0.111, 1],
    [0.087, 0.129, 1],
    [0.076, 0.14, 1],
    [0.065, 0.145, 0.975],
    [0.063, 0.151, 0.855],
    [0.0655, 0.157, 0.98],
    [0.065, 0.159, 1],
    [0.062, 0.16, 0.905],
    [0.058, 0.158, 0.49],
    [0, 0.157, 0.37],
  ]);
  for (const h of [0.131, 0.133]) k.hoop(brass, [x, y + h, z], 0.087 - (h - 0.129), 0.00092, true);
  k.hoop(brass, [x, y + 0.159, z], 0.0647, 0.00124, true);
  turn(k, at, celadon, [
    [0.056, 0.157, 0.57],
    [0.061, 0.16, 0.627],
    [0.0615, 0.163, 1],
    [0.054, 0.169, 1],
    [0.041, 0.174, 1],
    [0.02, 0.178, 1],
    [0, 0.179, 0.88],
  ]);
  k.disc(brass, [x, y + 0.18, z], 0.017, 0.006, true, 0.011);
  k.profile(ebony, at, [
    [0.009, 0.182],
    [0.012, 0.187],
    [0.018, 0.191],
    [0.017, 0.196],
    [0.011, 0.2],
    [0, 0.201],
  ]);
  const grip: Pt[] = [
    [-0.078, 0.128, z],
    [-0.121, 0.144, z],
    [-0.151, 0.135, z],
    [-0.165, 0.108, z],
    [-0.155, 0.07, z],
    [-0.124, 0.049, z],
    [-0.089, 0.047, z],
  ];
  k.curve(
    ebony,
    grip.map(([dx, h]): Pt => [x + dx, y + h, z]),
    0.009,
  );
  k.pin(brass, [x - 0.077, y + 0.129, z], [x - 0.104, y + 0.14, z], 0.0133, 22, 0.0112);
  k.pin(brass, [x - 0.095, y + 0.047, z], [x - 0.113, y + 0.047, z], 0.0124, 22, 0.0106);
  spout(k, at);
}
