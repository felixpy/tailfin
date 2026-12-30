import { BufferAttribute, MathUtils, PlaneGeometry } from 'three/webgpu';
import type { Joinery, Stock } from './suite-kit';
import { atlasAngle, atlasCenter } from './suite-atlas';
import { fieldCase, type Suite } from './suite-plan';

const welt = [
  [0, 0, 0.31],
  [1, 0.16, 0.63],
  [1.28, 0.53, 0.96],
  [1.9, 0.64, 0.97],
  [2.4, 0.683, 0.482],
  [2.84, 0.728, 1.113],
  [3.79, 0.747, 1.127],
  [5.73, 0.759, 0.885],
  [7.41, 0.75, 0.504],
  [8.15, 0.775, 0.73],
  [11, 0.824, 0.94],
  [19, 0.89, 1],
  [23, 0.91, 0.978],
  [25, 0.914, 0.788],
  [28, 0.93, 1.019],
  [43, 0.96, 1],
  [62, 0.982, 1],
] as const;
const smooth = MathUtils.smoothstep;

function cuts(half: number, steps: number) {
  const edge = welt.map(([mm]) => half - mm * 0.001);
  const span = half - 0.075;
  const inside = Array.from({ length: steps + 1 }, (_, i) => span * ((2 * i) / steps - 1));
  return [...edge.map((d) => -d), ...inside, ...edge.toReversed()];
}

const cs = Math.cos(atlasAngle),
  sn = Math.sin(atlasAngle);
function support(x: number, z: number) {
  const u = x - atlasCenter[0],
    v = z - atlasCenter[2];
  return smooth(
    Math.max(Math.abs(u * cs - v * sn) - 0.208, Math.abs(u * sn + v * cs) - 0.142),
    0.036,
    0.128,
  );
}

export function cushion(k: Joinery, suite: Suite, back: boolean) {
  const h = back ? 0.119 : 0.137;
  const length = back ? 0.661 : 0.665;
  const width = back ? 0.184 : 0.293;
  const xs = cuts(length, 44);
  const zs = cuts(width, back ? 10 : 19);
  const g = new PlaneGeometry(1, 1, xs.length - 1, zs.length - 1);
  const p = g.getAttribute('position'),
    uv = g.getAttribute('uv');
  const shade = new Float32Array(p.count);
  const atlas = suite.id === 'sky-gate' && !back;
  const cloth = back || suite.id === 'corona' ? suite.upholstery : suite.accent;
  const stock: Stock = atlas ? [cloth[0], cloth[1], cloth[2], 2, -7] : cloth;
  for (let i = 0; i < p.count; i++) {
    const u = i % xs.length,
      v = Math.floor(i / xs.length);
    let x = xs[u]!,
      z = zs[v]!;
    const j = Math.min(u, v, xs.length - 1 - u, zs.length - 1 - v);
    const [, rise, light] = welt[j] ?? [0, 1, 1];
    const dx = Math.max(0, Math.abs(x) - length + 0.059);
    const dz = Math.max(0, Math.abs(z) - width + 0.059);
    if (dx * dz > 0) {
      const inset = 1 - Math.max(dx, dz) / Math.hypot(dx, dz);
      x -= Math.sign(x) * inset * dx;
      z -= Math.sign(z) * inset * dz;
    }
    const edge = Math.min(length - Math.abs(x), width - Math.abs(z));
    const w = x + 0.048 * Math.sin(9 * z + 0.8);
    const fold = Math.sin(39 * w + 2.17) * Math.cos(26 * w - 1.02);
    const tension = Math.exp(-(((edge - 0.046) / 0.052) ** 2));
    const bow = (0.0021 * fold + 0.0015 * Math.sin(26 * z + 5 * x)) * tension;
    const leant = (x + 0.398) ** 2 * 28 + (z + (back ? -0.076 : 0.121)) ** 2 * 76;
    const settle = Math.exp(-leant);
    const sheen = Math.exp(-((x - 0.161) ** 2 * 14 + (z - 0.058) ** 2 * 64));
    let y = rise * (h + bow + 0.0023 * Math.sin(8 * x + 1.4) - sheen * 0.008);
    if (back) y -= 0.017 * settle * rise;
    else y = MathUtils.lerp(y, 0.132, smooth(settle, 0.104, 0.527) * smooth(edge, 0.034, 0.058));
    x += 0.0012 * Math.sin(27 * z + 0.202) * rise;
    z += (0.0017 * Math.cos(21 * x) + 0.0007 * fold) * rise;
    const contact = back ? smooth(width - z, 0, 0.056) : smooth(z + width, 0.027, 0.133);
    shade[i] = light * (1 - 0.41 * settle) * (0.463 + 0.537 * contact) * (1 - 0.044 * sheen);
    const px = x - 2.138,
      pz = z - 2.494;
    if (!back && suite.id === 'nadir') {
      const relX = px - fieldCase.x,
        relZ = pz - fieldCase.z;
      const c = Math.cos(fieldCase.yaw),
        s = Math.sin(fieldCase.yaw);
      const gap = Math.max(
        Math.abs(c * relX - s * relZ) - fieldCase.width * 0.5,
        Math.abs(s * relX + c * relZ) - fieldCase.depth * 0.5,
      );
      const supported = (1 - smooth(gap, 0.038, 0.091)) * smooth(edge, 0.014, 0.052);
      y = MathUtils.lerp(y, fieldCase.y - 0.448, supported);
      shade[i] = shade[i]! * (0.401 + 0.599 * smooth(gap, -0.005, 0.046));
    }
    if (atlas) {
      y = MathUtils.lerp(
        y,
        atlasCenter[1] - 0.448,
        (1 - support(px, pz)) * smooth(edge, 0.014, 0.061),
      );
    }
    const turn = Math.max(0, 0.83 * h - y);
    uv.setXY(
      i,
      (x + Math.sign(x) * turn * smooth(Math.abs(x), 0.608, 0.659)) * 4.33,
      (z + Math.sign(z) * turn * smooth(Math.abs(z), width - 0.066, width - 0.008)) * 4.33,
    );
    p.setXYZ(i, x, y, z);
  }
  g.setAttribute('thread', new BufferAttribute(shade, 1));
  g.computeVertexNormals();
  if (back) g.rotateX(Math.PI * 0.5 - 0.173).translate(-2.138, 0.718, -2.892);
  else g.translate(-2.138, 0.448, -2.494);
  k.add(stock, g);
}
