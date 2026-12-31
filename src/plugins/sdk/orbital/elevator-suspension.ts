import { Parts, type V, warm, gun, zinc, dark, rubber, aqua, amber, orange } from './room-parts';
import { guideAnchors } from './elevator-model-guide';
import {
  anodized,
  cast,
  ceramic,
  carbon,
  hardChrome,
  piston,
  railX,
  railZ,
} from './elevator-model-yard';

function tensioner(p: Parts, s: number) {
  const x = s * railX;
  const at = (u: number, y: number, z = 0): V => [x + s * u, y, z + railZ];
  p.rod(gun, at(0, 4.311), at(0, 5.35), 0.375, 20);
  p.rod(zinc, at(0, 4.347), at(0, 4.529), 0.431, 20);
  p.rod(anodized, at(0, 4.387), at(0, 4.434), 0.439, 20);
  p.rod(hardChrome, at(0, 4.51), at(0, 4.93), 0.39, 20);
  p.rod(cast, at(-0.736, 5.291), at(0.736, 5.291), 0.582, 28);
  p.rod(ceramic, at(-0.541, 5.291), at(0.541, 5.291), 0.627, 32);
  for (const d of [-1, 1]) {
    p.rod(carbon, at(0.529 * d, 5.291), at(0.591 * d, 5.291), 0.701, 32);
    p.rod(zinc, at(0.74 * d, 5.291), at(0.804 * d, 5.291), 0.245, 20);
    p.rod(gun, at(0.771 * d, 5.291), at(0.853 * d, 5.291), 0.184, 16);
    p.rod(anodized, at(0.849 * d, 5.291), at(0.867 * d, 5.291), 0.104, 8);
    p.rod(cast, at(0.632 * d, 5.291), at(0.632 * d, 6.861, 1.442), 0.138);
    p.rod(gun, at(0.635 * d, 5.291), at(0.635 * d, 5.013, 2.057), 0.191);
    p.rod(zinc, at(0.394 * d, 4.188, 0.226), at(0.474 * d, 5.107, 0.419), 0.076);
    p.rod(anodized, at(0.394 * d, 4.188, -0.196), at(0.394 * d, 4.188, 0.274), 0.082);
    p.rod(rubber, at(0.263 * d, 4.188, -0.124), at(0.263 * d, 4.188, 0.158), 0.085, 14);
    p.rod(cast, at(0.408 * d, 4.188, -0.143), at(0.207 * d, 4.188, -0.143), 0.069, 12);
    p.rod(gun, at(0.39 * d, 4.188, -0.142), at(0.201 * d, 4.188, 0.11), 0.06, 10);
    piston(p, at(0.636 * d, 5.53, 0.417), at(0.63 * d, 6.16, 2.487), 0.1);
    p.rod(zinc, at(0.631 * d, 6.161, 2.484), at(0.63 * d, 5.016, 2.059), 0.085);
  }
  p.rod(cast, at(-0.749, 6.848, 1.441), at(0.749, 6.848, 1.441), 0.185);
  p.rod(cast, at(-0.757, 5.029, 2.061), at(0.757, 5.029, 2.061), 0.213);
  p.rod(gun, at(0, 5.293, -0.584), at(0, 5.293, -0.698), 0.193, 18);
  p.rod(warm, at(0, 5.293, -0.695), at(0, 5.293, -0.713), 0.112, 18);
}

function strongback(p: Parts) {
  for (const s of [-1, 1]) {
    tensioner(p, s);
    const x = railX * s;
    p.rod(cast, [x, 5.029, 3.305], [x, 3.675, 15.64], 0.182);
    p.rod(zinc, [x, 6.846, 2.694], [x, 6, 16.61], 0.158);
    for (let i = 0; i < 5; i++) {
      const a = i / 5,
        b = (i + 1) / 5;
      const lower = (t: number): V => [x, 5.029 - 1.354 * t, 3.305 + 12.335 * t];
      const upper = (t: number): V => [x, 6.846 - 0.846 * t, 2.694 + 13.916 * t];
      p.rod(gun, upper(a), lower(a), 0.083);
      p.rod(cast, upper(i % 2 ? a : b), lower(i % 2 ? b : a), 0.114);
      if (i === 0 || i === 3) p.rod(gun, lower(a), [1.259 * s, 2.617, lower(a)[2] + 0.622], 0.124);
    }
    p.rod(gun, [x, 6, 16.61], [x, 3.675, 15.64], 0.232);
    p.rod(zinc, [x, 3.675, 15.64], [s * 1.082, 3.27, 15.64], 0.202);
    p.rod(cast, [x, 3.675, 15.64], [s * 2.2, 1.445, 15.64], 0.215);
    const stay: V = [s * 7.9, 101, 181];
    const tie: V = [s * 8.8, 75, 181];
    p.rod(cast, [x, 6.846, 2.694], stay, 0.143);
    p.rod(hardChrome, [x, 6.846, 2.694], [s * 3.063, 9.564, 7.833], 0.204);
    p.rod(gun, [x, 6, 16.61], tie, 0.189);
    p.rod(ceramic, [s * 3.072, 9.698, 8.08], [s * 3.11, 10.451, 9.51], 0.23);
    p.rod(orange, [s * 3.075, 9.734, 8.178], [s * 3.087, 9.981, 8.644], 0.238);
    for (const pt of [stay, tie]) {
      const [a, b] = pt;
      p.rod(gun, [a, b, 178.5], pt, 1.45, 16);
      p.rod(cast, [a, b, 177.21], [a, b, 179.03], 0.838, 16);
    }
  }
  for (const y of [5.023, 6.842]) {
    const z = y > 6 ? 2.68 : 3.322;
    p.rod(cast, [-railX, y, z], [railX, y, z], 0.17);
    for (const s of [-1, 1]) {
      p.rod(zinc, [0, y, z], [s * railX, 5.337, 5.977], 0.1);
      p.rod(gun, [s * railX, 5.337, 5.977], [s * railX, 4.768, 5.977], 0.106);
    }
  }
}

function incline(p: Parts) {
  const point = (t: number, x = 0, dy = 0): V => [x, 1.31 + 78.69 * t + dy, 15.36 + 164.64 * t];
  p.rod(carbon, point(0), point(1.012), 2.102, 28);
  for (let i = 0; i < 14; i++) {
    const a = i / 14,
      b = (i + 1) / 14;
    p.rod(ceramic, point(a + 0.001), point(b - 0.002), 2.144, 24);
    p.rod(cast, point(b - 0.003), point(b + 0.001), 2.391, 28);
    if (i % 3 === 2) p.rod(anodized, point(b - 0.001), point(b), 2.41, 28);
    for (const s of [-1, 1]) {
      const x = 2.622 * s;
      p.rod(gun, point(b, x, -1.753), point(b, x, 1.197), 0.128);
      p.rod(cast, point(b, x, 1.197), point(b, s * 1.581, 0.932), 0.151);
      p.rod(zinc, point(a, x, -1.753), point(b, x, 1.197), 0.096);
      if (i % 3 === 1) p.rod(warm, point(b, x, 0.648), point(b, x, 0.95), 0.167);
    }
  }
  for (const s of [-1, 1]) {
    const x = s * 2.622;
    p.rod(cast, point(0, x, -1.753), point(1.02, x, -1.753), 0.209);
    p.rod(gun, point(0, x, 1.197), point(1.02, x, 1.197), 0.157);
    p.rod(zinc, point(0, s * 1.936, -1.834), point(1.02, s * 1.936, -1.834), 0.127);
    p.rod(gun, point(0, x, -1.753), point(0, x, 1.197), 0.193);
    p.rod(cast, point(0, x, -1.753), point(0, s * 1.565, -1.54), 0.208);
    p.rod(cast, point(0, x, 1.197), point(0, s * 1.616, 1.19), 0.16);
  }
  p.rod(gun, [0, 80, 175], [0, 80, 181.37], 4.8, 32);
  p.rod(cast, [0, 80, 178], [0, 80, 181.38], 6.22, 32);
  p.rod(zinc, [0, 80, 174], [0, 80, 177], 3.998, 32);
}

export function guideFrame(p: Parts, upper: boolean) {
  for (const side of [-1, 1]) {
    const sign = upper ? -1 : 1;
    const rail = (y: number, dx = 0, dz = 0): V => [side * (4.845 + dx), sign * y, 3.53 + dz];
    const nodes = [-3, 1, 6, 13, 23, 36, 52];
    if (upper) {
      p.rod(cast, rail(-3), [side * 3.54, 5.023, 3.305], 0.193);
      p.rod(cast, rail(-3, 1.06, 2.013), [side * 2.919, 6.659, 5.29], 0.21);
    }
    p.rod(gun, rail(-3), rail(52), 0.147);
    p.rod(zinc, rail(-3, 1.06, 2.013), rail(52, 1.06, 2.013), 0.11);
    p.rod(hardChrome, rail(-3, -0.13, 0.14), rail(52, -0.13, 0.14), 0.045);
    for (let i = 0; i < nodes.length; i++) {
      const y = nodes[i]!;
      p.rod(cast, rail(y), rail(y, 1.06, 2.013), 0.113);
      p.rod(upper ? ceramic : anodized, rail(y - 0.23), rail(y + 0.23), 0.214, 12);
      p.rod(gun, rail(y - 0.067), rail(y + 0.067), 0.22, 12);
      p.rod(dark, rail(y, -0.17, -0.03), rail(y, -0.325, -0.03), 0.11, 12);
      p.rod(
        i === nodes.length - 1 ? amber : aqua,
        rail(y, -0.265, -0.03),
        rail(y, -0.351, -0.03),
        0.067,
        12,
      );
      if (i) {
        const prev = nodes[i - 1]!;
        p.rod(cast, rail(i % 2 ? prev : y), rail(i % 2 ? y : prev, 1.06, 2.013), 0.082);
      }
    }
    if (upper) p.rod(cast, rail(1, 1.06, 2.013), [2.14 * side, 1.48, 13.65], 0.22);
    else p.rod(cast, rail(6, 1.06, 2.013), [6.127 * side, -2.75, 9.65], 0.22);
  }
  for (const y of [3, 13, 36, 52]) {
    const level = (upper ? -1 : 1) * y;
    p.rod(gun, [-5.905, level, 5.543], [5.905, level, 5.543], 0.131);
    for (const side of [-1, 1]) {
      p.rod(
        cast,
        [side * 5.905, level, 5.543],
        [side * 3.84, level + (upper ? 1.096 : -1.096), 5.543],
        0.095,
      );
      p.rod(
        zinc,
        [side * 3.84, level + (upper ? 1.096 : -1.096), 5.543],
        [side * 2.104, level, 5.543],
        0.079,
      );
    }
  }
}

export function suspension(p: Parts) {
  strongback(p);
  guideAnchors(p, true);
  incline(p);
  guideFrame(p, true);
}
