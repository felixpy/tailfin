import { BufferAttribute, MathUtils, PlaneGeometry } from 'three/webgpu';
import { type Joinery, type Pt, type Stock, brass, ebony, pearl, tint, fine } from './suite-kit';
import { type Suite, wrist, writingHeight as level } from './suite-plan';
import { cup } from './suite-porcelain';

export const lampX = 3.011;
const saucer = [2.862, level, 0.633] as const;
const journal = [2.719, level, 0.164] as const;
const yaw = -0.175;
const c = Math.cos(yaw),
  s = Math.sin(yaw);

const smooth = MathUtils.smoothstep;
function shadow(x: number, z: number) {
  const dx = x - journal[0],
    dz = z - journal[2];
  const book = Math.max(Math.abs(dx * c - dz * s) - 0.107, Math.abs(dx * s + dz * c) - 0.078);
  const lamp = Math.hypot(x - lampX, z - wrist[2]) - 0.123;
  const rim = Math.hypot(x - saucer[0], z - saucer[2]) - 0.052;
  const f = 0.026 / (wrist[1] - level);
  const bx = dx - f * (x - wrist[0]),
    bz = dz - f * (z - wrist[2]);
  const cast = Math.max(Math.abs(bx * c - bz * s) - 0.107, Math.abs(bx * s + bz * c) - 0.078);
  const saucerFoot = z - saucer[2];
  const offset = MathUtils.clamp(saucerFoot, 0, 0.199);
  const cupShadow = Math.hypot(x - saucer[0], saucerFoot - offset) - 0.042;
  const gap = Math.min(book, lamp, rim);
  return (
    (0.56 + 0.44 * smooth(cast, -0.009, 0.016)) *
    (0.856 + 0.144 * smooth(cupShadow, -0.003, 0.02 + offset * 0.118)) *
    (0.386 + 0.614 * smooth(gap, -0.004, 0.021)) *
    (0.847 + 0.153 * smooth(Math.min(book, lamp, rim - 0.01), 0, 0.066)) *
    (0.42 + 0.58 * smooth(3.158 - x, 0, 0.121))
  );
}

function fieldbook(k: Joinery, suite: Suite) {
  const at = (a: number, b: number, d: number): Pt => [
    journal[0] + a * c + d * s,
    level + b,
    journal[2] - a * s + d * c,
  ];
  const cover = suite.id === 'corona' ? suite.accent : suite.upholstery;
  const block = (m: Stock, p: Pt, size: Pt, radius: number) =>
    k.block(m, at(...p), size, radius, 0, yaw);
  block(cover, [0, 0.0015, 0], [0.214, 0.003, 0.156], 0.0013);
  block(tint(pearl, 0.78), [0, 0.013, 0], [0.209, 0.02, 0.151], 0.002);
  for (let i = 1; i <= 7; i++)
    block(
      tint(pearl, 0.429 + 0.22 * Math.sin(i * 3.41) ** 2),
      [0, 0.003 + i * 0.0025, 0],
      [0.20922, 0.00032, 0.15124],
      0,
    );
  block(cover, [0, 0.02425, 0], [0.214, 0.0025, 0.156], 0.0011);
  const leather = new PlaneGeometry(0.212, 0.154, 38, 32).rotateX(-Math.PI / 2);
  const p = leather.getAttribute('position'),
    uv = leather.getAttribute('uv');
  const grain = new Float32Array(p.count);
  const slope = suite.id === 'corona' ? -0.351 : suite.id === 'nadir' ? 0.213 : 0.287;
  const penZ = (a: number) => 0.018 + slope * a;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    const fold = Math.exp(-(((z + 0.061) / 0.0032) ** 2));
    const distance = Math.hypot(Math.max(Math.abs(x) - 0.069, 0), penZ(x) - z);
    const tie = Math.abs(z - 0.054);
    grain[i] =
      (0.31 + 0.69 * smooth(distance, 0.001, 0.015)) *
      (1 - 0.36 * fold) *
      (0.57 + 0.43 * smooth(tie, 0.003, 0.009));
    p.setY(i, -0.00039 * fold);
    uv.setXY(i, x * 5, z * 5);
  }
  leather.computeVertexNormals();
  leather.setAttribute('thread', new BufferAttribute(grain, 1));
  k.add(cover, leather.rotateY(yaw).translate(...at(0, 0.026, 0)));
  block(cover, [0, 0.013, -0.074], [0.214, 0.025, 0.009], 0.004);
  block(ebony, [0, 0.0264, 0.054], [0.215, 0.001, 0.008], 0.0004);
  for (const end of [-1, 1])
    block(ebony, [end * 0.107, 0.013, 0.054], [0.001, 0.026, 0.008], 0.0004);
  const foil = (x: number, z: number): Pt => at(x, 0.02623, z - 0.029);
  for (const side of [-1, 1]) {
    k.pin(suite.trim, foil(side * 0.001, -0.011), foil(side * 0.006, 0), 0.00067, 7);
    k.pin(suite.trim, foil(side * 0.006, 0), foil(side * 0.001, 0.011), 0.00067, 7);
    for (let line = 0; line < 3; line++)
      k.pin(
        suite.trim,
        foil(side * (0.008 - line * 0.0013), line * 0.0027),
        foil(side * (0.025 - 0.005 * line), line * 0.0027 - 0.004),
        0.00061,
        7,
      );
  }
  k.pin(suite.trim, foil(0, -0.014), foil(0, 0.014), 0.00076, 8);
  const pen = (v: number, y = 0.03274 - v * 0.007): Pt => at(v, y, penZ(v));
  const ink: Stock = [0x431f19, 0.184, 0.126, 1];
  k.pin(ink, pen(-0.068), pen(-0.021), 0.0072, 22, 0.00698);
  k.pin(ink, pen(-0.021), pen(0.069), 0.00688, 22, 0.00616);
  for (const v of [-0.068, -0.028, -0.023]) k.pin(brass, pen(v), pen(v + 0.0018), 0.00746, 24);
  k.pin(ebony, pen(-0.071), pen(-0.0679), 0.0052, 24, 0.00721);
  k.pin(brass, pen(-0.064, 0.039), pen(-0.063, 0.043), 0.0016, 10);
  k.pin(suite.trim, pen(-0.063, 0.043), pen(-0.034, 0.041), 0.00146, 10, 0.00091);
  k.pin(brass, pen(-0.034, 0.041), pen(-0.033, 0.039), 0.00136, 10);
  k.pin(brass, pen(0.068), pen(0.07), 0.00643, 20);
  k.pin(ebony, pen(0.07), pen(0.074), 0.00616, 20, 0.0042);
}

export function worktop(k: Joinery, suite: Suite, top: Stock) {
  k.block(top, [2.874, 0.7495, 0.229], [0.889, 0.079, 2.331], 0.017);
  const cuts = (start: number, intervals: [number, number][]) => {
    const values = [start];
    for (const [end, count] of intervals) {
      for (let i = 1; i <= count; i++) values.push(start + ((end - start) * i) / count);
      start = end;
    }
    return values;
  };
  const u = cuts(2.447, [
    [2.568, 4],
    [2.771, 13],
    [2.943, 19],
    [3.154, 13],
    [3.301, 5],
  ]);
  const v = cuts(-0.919, [
    [-0.593, 11],
    [-0.289, 21],
    [-0.016, 7],
    [0.331, 27],
    [0.536, 8],
    [0.731, 25],
    [0.858, 9],
    [1.377, 14],
  ]);
  const g = new PlaneGeometry(1, 1, u.length - 1, v.length - 1);
  const p = g.getAttribute('position'),
    uv = g.getAttribute('uv');
  const shade = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = u[i % u.length]!,
      z = v[Math.floor(i / u.length)]!;
    const d = Math.min(0.427 - Math.abs(x - 2.874), 1.148 - Math.abs(z - 0.229));
    p.setXYZ(i, x, level - 0.0072 * (1 - smooth(d, 0, 0.018)), z);
    uv.setXY(i, z / 1.46, x / 0.17);
    shade[i] = shadow(x, z);
  }
  g.setAttribute('thread', new BufferAttribute(shade, 1));
  g.computeVertexNormals();
  k.add(fine(top), g);
  cup(k, ...saucer);
  fieldbook(k, suite);
}
