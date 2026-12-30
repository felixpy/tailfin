import {
  BufferGeometry,
  Float32BufferAttribute,
  MathUtils,
  LatheGeometry,
  Vector2,
  Shape,
  ShapeGeometry,
} from 'three/webgpu';
import { Joinery, type Pt, type Stock, iron, ebony, tint } from './suite-kit';
import { chairBase, type Suite } from './suite-plan';

const { x, z } = chairBase;
const sweep = 1.352;
const steps = 72;

function back(u: number, v: number, offset: number): Pt {
  const arm = MathUtils.smoothstep(Math.abs(u), 0.21, 1);
  const a = u * sweep;
  const y = 0.405 + v * (0.598 - 0.238 * arm - 0.036 * u * u);
  const r = 0.348 + v * (0.032 - 0.018 * arm) - 0.015 * Math.sin(Math.PI * v) + offset;
  return [x - r * Math.cos(a), y, z + r * Math.sin(a)];
}

type Row = readonly [height: number, offset: number, shade: number];
function cap(k: Joinery, stock: Stock, side: number, points: number[]) {
  const sn = Math.sin(side * sweep),
    cs = Math.cos(side * sweep);
  const shape = new Shape(
    Array.from({ length: points.length / (3 * (steps + 1)) }, (_, row) => {
      const at = 3 * (row * (steps + 1) + (side > 0 ? steps : 0));
      const px = points[at]!,
        py = points[at + 1]!,
        pz = points[at + 2]!;
      return new Vector2(-Math.sign(side) * ((x - px) * cs + (pz - z) * sn), py);
    }),
  );
  const g = new ShapeGeometry(shape);
  g.rotateY(side * sweep + (side < 0 ? Math.PI : 0)).translate(x, 0, z);
  k.add(tint(stock, 0.82), g);
}

function panel(k: Joinery, stock: Stock, half: number, profile: Row[], padded = false) {
  const position: number[] = [],
    uv: number[] = [],
    thread: number[] = [],
    indices: number[] = [];
  const wood = stock[3] === 1;
  const stride = steps + 1;
  for (const [j, [v, delta, ao]] of profile.entries()) {
    for (let i = 0; i <= steps; i++) {
      const u = ((2 * i) / steps - 1) * half;
      const magnitude = Math.abs(u);
      const seam = Math.exp(-(((magnitude - 0.379) / 0.019) ** 2));
      const press =
        MathUtils.smoothstep(v, 0.14, 0.39) * (1 - MathUtils.smoothstep(v, 0.88, 0.959));
      const settle = Math.sin((u + 0.092) * 9.24) * Math.sin(v * 4.38);
      const set = padded ? press * (0.0088 * seam + 0.0057 * settle + 0.0045 * magnitude ** 6) : 0;
      const p = back(u, v, delta + set);
      position.push(...p);
      thread.push(
        ao * (i === 0 || i === steps ? 0.84 : 1) * (padded ? 1 - 0.328 * seam * press : 1),
      );
      const arc = 0.356 * u * sweep;
      if (wood) uv.push(arc / 1.46, p[1] / 0.17);
      else uv.push(arc / 0.26, p[1] / 0.28);
      if (!j || !i) continue;
      const a = (j - 1) * stride + i - 1;
      indices.push(a, a + 1, a + stride, a + stride, a + 1, a + stride + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('thread', new Float32BufferAttribute(thread, 1));
  g.setIndex(indices);
  g.computeVertexNormals();
  k.add(stock, g);
  for (const sign of [-1, 1]) cap(k, stock, sign * half, position);
}

function shell(k: Joinery, s: Suite) {
  const { trim, wood, upholstery } = s;
  panel(k, wood, 1, [
    [0.007, -0.018, 0.46],
    [0, -0.009, 0.62],
    [0.006, -0.002, 0.75],
    [0.021, 0, 0.85],
    [0.17, 0, 1],
    [0.36, 0, 1],
    [0.58, 0, 1],
    [0.82, 0, 1],
    [0.973, 0, 1],
    [0.993, -0.002, 1.1],
    [1, -0.008, 1.14],
    [0.997, -0.014, 0.91],
    [0.981, -0.018, 0.82],
    [0.84, -0.018, 0.63],
    [0.5, -0.018, 0.56],
    [0.2, -0.018, 0.46],
    [0.007, -0.018, 0.46],
  ]);
  panel(
    k,
    upholstery,
    0.975,
    [
      [0.966, -0.016, 0.4],
      [0.969, -0.027, 1],
      [0.954, -0.04, 1.04],
      [0.946, -0.043, 0.941],
      [0.942, -0.043, 0.644],
      [0.938, -0.046, 1.089],
      [0.926, -0.047, 0.971],
      [0.92, -0.046, 0.673],
      [0.914, -0.048, 1],
      [0.731, -0.051, 1],
      [0.55, -0.053, 0.97],
      [0.421, -0.054, 0.91],
      [0.291, -0.049, 0.83],
      [0.179, -0.041, 0.44],
      [0.131, -0.017, 0.3],
    ],
    true,
  );
  panel(k, trim, 1, [
    [0.938, -0.003, 0.62],
    [0.942, 0.001, 1],
    [0.955, 0.001, 1],
    [0.959, -0.003, 0.62],
  ]);
  for (const sign of [-1, 1]) {
    for (const u of [0.31, 0.79]) {
      const at = (d: number) => back(sign * u, 0.065, d);
      k.pin(tint(trim, 0.58), at(-0.003), at(0.002), 0.01);
      k.pin(trim, at(0.002), at(0.003), 0.006);
    }
  }
}

function pad(k: Joinery, stock: Stock) {
  const rows: Row[] = [
    [0, 0, 0.34],
    [0, 0.278, 0.46],
    [0.006, 0.309, 0.54],
    [0.023, 0.32, 0.88],
    [0.059, 0.32, 1],
    [0.073, 0.316, 0.94],
    [0.077, 0.313, 0.657],
    [0.078, 0.316, 0.763],
    [0.081, 0.317, 1.09],
    [0.084, 0.316, 1.124],
    [0.085, 0.312, 0.651],
    [0.089, 0.311, 0.975],
    [0.098, 0.301, 1],
    [0.101, 0.295, 0.739],
    [0.104, 0.289, 1.036],
    [0.109, 0.259, 1],
    [0.109, 0.211, 1],
    [0.103, 0.163, 0.971],
    [0.098, 0.099, 0.958],
    [0.096, 0.051, 0.957],
    [0.096, 0, 0.952],
  ];
  const g = new LatheGeometry(
    rows.map(([v, r]) => new Vector2(r, v)),
    76,
  );
  const p = g.getAttribute('position'),
    uv = g.getAttribute('uv');
  const thread = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const [h, r, ao] = rows[i % rows.length]!;
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const pressure = Math.sin(a * 13.0 - 3.76 * r) * Math.cos(a * 9.0 + r * 8.46);
    const stretch =
      MathUtils.smoothstep(r, 0.18, 0.3) * (1 - MathUtils.smoothstep(r, 0.297, 0.316));
    const fray = (Math.sin(a * 7.0 + r * 10.6) * 0.0016 + 0.0032 * pressure) * stretch;
    const sag =
      MathUtils.smoothstep(r, 0, 0.14) *
      (1 - MathUtils.smoothstep(r, 0.142, 0.269)) *
      (0.0034 * Math.sin(a + 0.769) - 0.0012);
    p.setY(i, h + (h > 0.09 ? fray + sag : 0));
    const contact =
      MathUtils.smoothstep(r, 0.209, 0.306) * (1 - MathUtils.smoothstep(Math.abs(a), 0.987, 1.53));
    thread[i] = ao * (1 - 0.519 * contact);
    const roll = 1 + Math.max(0, 0.088 - h) * 2.97;
    uv.setXY(i, p.getX(i) * 4.68 * roll, p.getZ(i) * 4.68 * roll);
  }
  g.setAttribute('thread', new Float32BufferAttribute(thread, 1));
  g.computeVertexNormals();
  k.add(stock, g.translate(x, 0.417, z));
}

export function chair(room: Joinery, s: Suite) {
  const angle = s.id === 'corona' ? -0.393 : s.id === 'sky-gate' ? -0.219 : 0.146;
  const k = new (class extends Joinery {
    override add(stock: Stock, g: BufferGeometry) {
      room.add(stock, g.translate(-x, 0, -z).rotateY(angle).translate(x, 0, z));
    }
  })();
  const { wood, trim, upholstery } = s;
  k.profile(
    iron,
    [x, 0, z],
    [
      [0, 0],
      [0.294, 0],
      [0.301, 0.005],
      [0.31, 0.017],
      [0.31, 0.032],
      [0.306, 0.041],
      [0.285, 0.046],
      [0.176, 0.052],
      [0.103, 0.08],
      [0.069, 0.118],
    ],
  );
  k.hoop(trim, [x, 0.037, z], 0.306, 0.004, true);
  k.disc(iron, [x, 0.164, z], 0.069, 0.151);
  k.disc(trim, [x, 0.233, z], 0.071, 0.012);
  k.disc(tint(trim, 0.64), [x, 0.286, z], 0.047, 0.112);
  k.disc(iron, [x, 0.343, z], 0.081, 0.053);
  k.profile(
    wood,
    [x, 0.345, z],
    [
      [0.065, 0],
      [0.182, 0.026],
      [0.309, 0.042],
      [0.338, 0.054],
      [0.341, 0.065],
      [0.336, 0.073],
      [0, 0.073],
    ],
  );
  pad(k, upholstery);
  k.pin(iron, [x, 0.341, z], [x + 0.031, 0.339, z + 0.263], 0.008);
  k.block(ebony, [x + 0.031, 0.339, z + 0.276], [0.092, 0.016, 0.037], 0.007);
  shell(k, s);
}
