import { LatheGeometry, TorusGeometry, Vector2 } from 'three/webgpu';
import type { DeckFrame } from './deck-frame';
import { colors } from './swing-metal';
import type { Point } from './spec';

const { blue, carbon, shadow, silver, zinc } = colors;

function duct(f: DeckFrame, side: number, accent: number) {
  const { graphite: g, painted: p, steel: s } = f;
  const y = 0.344,
    z = side * 0.49;
  const at = (u: number, r = 0, a = 0): Point => [u, y + r * Math.cos(a), z + r * Math.sin(a)];
  const shroud = [
    [-0.16, 0.218],
    [-0.154, 0.231],
    [-0.13, 0.243],
    [-0.091, 0.246],
    [0.091, 0.246],
    [0.13, 0.243],
    [0.154, 0.231],
    [0.16, 0.218],
    [0.154, 0.21],
    [0.114, 0.206],
    [-0.114, 0.206],
    [-0.154, 0.21],
    [-0.16, 0.218],
  ].map(([u, r]) => new Vector2(r, u));
  g.add(blue, new LatheGeometry(shroud, 48).rotateZ(-Math.PI / 2).translate(0, y, z));
  g.rod(shadow, at(-0.027), at(0.027), 0.208, 48);
  s.rod(zinc, at(-0.118), at(0.118), 0.062, 32);
  for (const sign of [-1, 1]) {
    const ring = (u: number, r: number, w: number) =>
      new TorusGeometry(r, w, 8, 48).rotateY(Math.PI / 2).translate(...at(sign * u));
    s.add(silver, ring(0.153, 0.22, 0.01));
    p.add(accent, ring(0.092, 0.244, 0.005));
    g.add(carbon, ring(0.047, 0.245, 0.004));
    s.add(zinc, ring(0.028, 0.149, 0.002));
    g.rod(carbon, at(sign * 0.116), at(sign * 0.129), 0.056, 32);
    p.rod(accent, at(sign * 0.129), at(sign * 0.134), 0.033, 24);
    s.rod(silver, at(sign * 0.133), at(sign * 0.139), 0.018, 6);
    for (let i = 0; i < 9; i++) {
      const a = (i * 2 * Math.PI) / 9;
      g.beam(
        0x43515a,
        at(sign * 0.08, 0.056, a),
        at(sign * 0.068, 0.211, a + side * sign * 0.29),
        0.017,
        0.007,
        0.002,
      );
    }
  }
  const arm = (depth: number): Point => [0, y, depth * side];
  g.rod(carbon, arm(0.021), arm(0.25), 0.038, 20);
  for (const d of [0.11, 0.224]) s.rod(zinc, arm(d - 0.016), arm(d + 0.016), 0.046, 20);
  s.beam(zinc, [0, 0.167, 0], arm(0.196), 0.033, 0.025, 0.005);
  p.box(accent, arm(0.253), 0.16, 0.108, 0.035, 0.012);
}

export function driveHead(f: DeckFrame, accent: number) {
  const { graphite: g, painted: p, steel: s } = f;
  for (const side of [-1, 1]) {
    const z = 0.034 * side;
    s.add(zinc, new TorusGeometry(0.034, 0.013, 10, 36).translate(0, 0, z));
    s.beam(silver, [0, 0.03, z], [0, 0.107, 0.021 * side], 0.022, 0.04, 0.005);
    s.rod(silver, [0, 0, side * 0.046], [0, 0, side * 0.059], 0.036, 28);
    g.rod(blue, [0, 0, side * 0.059], [0, 0, side * 0.068], 0.029, 24);
    s.rod(zinc, [0, 0, side * 0.068], [0, 0, side * 0.072], 0.021, 6);
    duct(f, side, accent);
  }
  s.rod(silver, [0, 0, -0.101], [0, 0, 0.101], 0.0215, 28);
  s.rod(zinc, [0, 0.088, 0], [0, 0.571, 0], 0.036, 28);
  g.rod(carbon, [0, 0.122, 0], [0, 0.46, 0], 0.05, 28);
  p.rod(accent, [0, 0.451, 0], [0, 0.523, 0], 0.047, 28);
  for (let i = 0; i < 4; i++)
    g.rod(shadow, [0, 0.46 + i * 0.015, 0], [0, 0.465 + i * 0.015, 0], 0.048, 24);
}
