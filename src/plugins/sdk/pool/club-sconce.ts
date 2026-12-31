import { poolLanterns, readingLamps } from './club-lanterns';
import { bronze, joint, reveal, satin, type Point, type Shell, type Stock } from './shell-parts';

const opal: Stock = ['light', 0xffcf91, 0, 0, 8];
const enamel: Stock = ['metal', 0x294947, 0.28, 0.35];

export function sconces(b: Shell) {
  for (const { x, y, z, half, side } of [...poolLanterns, ...readingLamps]) {
    const at = (u: number, v: number, d: number): Point =>
      side ? [x - d, y + v, z + u] : [x + u, y + v, z + d];
    const slab = (finish: Stock, w: number, h: number, t: number, d: number) =>
      b.block(finish, at(0, 0, d), side ? [t, h, w] : [w, h, t], 0.009);
    slab(joint, 0.232, 0.79, 0.053, -0.167);
    slab(bronze, 0.219, 0.774, 0.022, -0.134);
    slab(enamel, 0.197, 0.749, 0.013, -0.117);
    const band = (mat: Stock, h: number, r: number, width: number) =>
      b.rod(mat, at(0, h - width / 2, 0), at(0, h + width / 2, 0), r, 32);
    for (const s of [-1, 1]) {
      const k = s * half;
      b.rod(bronze, at(0, k, -0.124), at(0, k, -0.038), 0.028);
      band(bronze, k, 0.082, 0.048);
      band(satin, k - s * 0.02, 0.084, 0.006);
      band(reveal, k + s * 0.032, 0.069, 0.017);
      band(satin, k + s * 0.043, 0.047, 0.006);
      for (const u of [-0.068, 0.068])
        b.rod(satin, at(u, s * 0.342, -0.117), at(u, s * 0.342, -0.105), 0.006, 10);
      b.rod(bronze, at(s * 0.069, -half, -0.012), at(s * 0.069, half, -0.012), 0.0055, 10);
    }
    band(satin, 0, 0.077, 0.019);
    band(reveal, 0, 0.078, 0.006);
    const flute = (i: number, v: number) => {
      const angle = (i * Math.PI) / 24;
      const r = i % 2 ? 0.071 : 0.068;
      return at(r * Math.sin(angle), v, r * Math.cos(angle));
    };
    const levels = [-half + 0.023, -half + 0.058, -0.018, 0.018, half - 0.058, half - 0.023];
    for (let i = 0; i < 48; i++) {
      for (let n = 1; n < levels.length; n++) {
        const lo = levels[n - 1]!,
          hi = levels[n]!;
        const mod = n === 1 || n === 5 ? 0.56 : n === 3 ? 0.74 : 1;
        b.face(
          opal,
          [flute(i, lo), flute(i + 1, lo), flute(i + 1, hi), flute(i, hi)],
          mod * (i % 2 ? 0.86 : 1),
        );
      }
    }
  }
}
