import * as T from 'three/webgpu';
import { brass, tau, type Kit, type Piece, type Finish } from './club-kit-parts';
import { trainingFin } from './club-kit-fins';

export const rail = { x: -3.73, y: 1.56, z: 9.9805, width: 1.313 };
const teak: Finish = [0x855032, 0.394];
const sleeve: Finish = [0x3c423d, 0.46];
const pegs = [0.449, 0.064] as const;
const fins = [-0.252, -0.479] as const;
const offset = 0.077;

function peg(b: Piece, x: number) {
  const profile = [
    [0.013, 0.034],
    [0.013, 0.101],
    [0.018, 0.105],
    [0.017, 0.112],
    [0, 0.112],
  ] as const;
  b.sheet(sleeve, 10, 1, (u, v) => [
    x + 0.022 * (1 - v) * Math.sin(tau * u),
    0.022 * (1 - v) * Math.cos(tau * u),
    -0.03448,
  ]);
  b.sheet(
    brass,
    12,
    profile.length - 1,
    (u, v) => {
      const [radius, d] = profile[Math.round(v * (profile.length - 1))]!;
      return [x + Math.sin(tau * u) * radius, Math.cos(tau * u) * radius, -d];
    },
    (_, v) => 0.68 + 0.32 * v,
  );
}

function board(b: Piece, x: number) {
  const outline = new T.Shape();
  outline.moveTo(0, 0.235);
  outline.bezierCurveTo(0.102, 0.235, 0.149, 0.193, 0.149, 0.112);
  outline.bezierCurveTo(0.149, 0.01, 0.122, -0.063, 0.147, -0.201);
  outline.bezierCurveTo(0.15, -0.234, 0.123, -0.247, 0.088, -0.228);
  outline.bezierCurveTo(0.041, -0.202, 0.025, -0.189, 0, -0.189);
  outline.bezierCurveTo(-0.025, -0.189, -0.041, -0.202, -0.088, -0.228);
  outline.bezierCurveTo(-0.123, -0.247, -0.15, -0.234, -0.147, -0.201);
  outline.bezierCurveTo(-0.122, -0.063, -0.149, 0.01, -0.149, 0.112);
  outline.bezierCurveTo(-0.149, 0.193, -0.102, 0.235, 0, 0.235);
  for (const dx of [offset, -offset]) {
    const slot = new T.Path();
    slot.absarc(dx, 0.146, 0.026, 0, Math.PI, false);
    slot.absarc(dx, 0.072, 0.026, Math.PI, tau, false);
    outline.holes.push(slot);
  }
  const shape = new T.ExtrudeGeometry(outline, {
    depth: 0.028,
    bevelSize: 0.004,
    bevelThickness: 0.005,
    bevelSegments: 1,
    curveSegments: 6,
  })
    .rotateY(Math.PI)
    .translate(x, -0.155, -0.041);
  const p = shape.getAttribute('position');
  const uv = shape.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const lip = 0.074 + Math.max(-0.074, p.getZ(i));
    const grip = Math.abs(Math.abs(p.getX(i) - x) - offset) < 0.033 && p.getY(i) > -0.113;
    uv.setXY(i, lip, grip ? 1 : 0);
  }
  b.add(
    shape,
    [0xeca445, 0.585],
    (lip, grip) => 1 - 0.39 * T.MathUtils.smoothstep(lip, 0, 0.038) - grip * 0.139,
  );
  for (const [inset, w, tint] of [
    [0, 0.024, 0xffefc9],
    [-0.033, 0.005, 0x1c6866],
  ] as const) {
    b.sheet([tint, 0.511], 11, 1, (u, v) => [
      x +
        0.127 -
        0.065 * (1 - (1 - u) ** 3) +
        u * 0.014 +
        inset * Math.sqrt(u) -
        (0.0005 + w * u) * v,
      -0.148 - u * 0.217,
      -0.07421,
    ]);
  }
}

function shadow(
  k: Kit,
  x: number,
  rows: readonly (readonly [number, number])[],
  soft: number,
  opacity: number,
) {
  const { xyz, uv, index, alpha } = k.contact;
  for (const [i, [y, width]] of rows.entries()) {
    for (const [j, dx] of [
      -width - soft,
      -width + soft * 0.25,
      width - soft * 0.25,
      width + soft,
    ].entries()) {
      const n = alpha.length;
      xyz.push(rail.x + x + dx, rail.y + y, rail.z - 0.0006);
      uv.push(0, 0);
      alpha.push(i && i < rows.length - 1 && j && j < 3 ? opacity : 0);
      if (i && j) index.push(n - 5, n - 4, n - 1, n - 4, n, n - 1);
    }
  }
}

function beam(k: Kit, b: Piece, y: number, height: number) {
  const half = rail.width * 0.5;
  b.block(teak, [0, y, -0.017], [rail.width, height, 0.034], 0.007);
  b.block(brass, [0, y + height * 0.5 - 0.009, -0.034], [rail.width - 0.019, 0.003, 0.004]);
  for (const side of [-1, 1]) {
    const x = side * (half - 0.028);
    b.block(brass, [x, y, -0.019], [0.018, height + 0.001, 0.034], 0.002);
    b.sheet(sleeve, 8, 1, (u, v) => [
      x + 0.0048 * (1 - v) * Math.sin(u * tau),
      y + 0.0048 * (1 - v) * Math.cos(u * tau),
      -0.0365,
    ]);
  }
  const p = height * 0.5;
  shadow(
    k,
    -0.006,
    [
      [y + p + 0.017, half],
      [y + p - 0.002, half],
      [y - p - 0.005, half],
      [y - p - 0.045, half],
    ],
    0.042,
    0.59,
  );
}

export function gearRack(k: Kit) {
  const start = k.xyz.length / 3;
  const b = k.item([rail.x, rail.y, rail.z]);
  beam(k, b, 0, 0.098);
  beam(k, b, -0.313, 0.052);
  for (const x of pegs) {
    peg(b, x - offset);
    peg(b, x + offset);
  }
  board(b, pegs[0]);
  shadow(
    k,
    pegs[0] - 0.026,
    [
      [0.11, 0.062],
      [0.038, 0.109],
      [-0.077, 0.153],
      [-0.303, 0.141],
      [-0.376, 0.149],
      [-0.436, 0.137],
    ],
    0.041,
    0.39,
  );
  for (const [i, x] of fins.entries()) {
    peg(b, x);
    trainingFin(b, x, i === 0 ? 1 : -1);
    shadow(
      k,
      x - 0.026,
      [
        [0.016, 0.035],
        [-0.073, 0.046],
        [-0.222, 0.057],
        [-0.38, 0.082],
        [-0.485, 0.089],
        [-0.544, 0.071],
      ],
      0.053,
      0.44,
    );
  }

  for (let i = start; i < k.xyz.length / 3; i++) {
    const dx = -2.62 - k.xyz[3 * i]!,
      dz = 9.875 - k.xyz[3 * i + 2]!;
    const distance = dx * dx + dz * dz;
    const cosine = (dx * k.normals[3 * i]! + dz * k.normals[3 * i + 2]!) / Math.sqrt(distance);
    const spill = (0.115 + 0.247 * Math.max(0, cosine)) / (distance + 0.124);
    k.uv[2 * i + 1] = -1 - spill;
  }
}
