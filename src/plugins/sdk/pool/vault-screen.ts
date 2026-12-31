import { bronze, heart, joint, reveal, satin, teak, type Shell, type Stock } from './shell-parts';
import { miters, ribCut } from './vault-rebates';

const cut = ribCut(-0.134);
const backing = ribCut(-0.067);
const shoulder = -4.78;

function height(curve: typeof cut, x: number) {
  const i = curve.findIndex((p) => p.x >= x);
  if (i <= 0) return curve[0]!.y;
  const a = curve[i - 1]!,
    b = curve[i]!;
  return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
}

export function entryScreen(b: Shell, h: number) {
  const cap = h - 0.009;
  for (let j = 1; j < backing.length; j++) {
    const a = backing[j - 1]!,
      q = backing[j]!;
    if (a.x >= shoulder) break;
    const end = Math.min(shoulder, q.x);
    b.face(joint, [
      [end, 0.133, 9.971],
      [a.x, 0.133, 9.971],
      [a.x, Math.min(h, a.y), 9.971],
      [end, Math.min(h, height(backing, end)), 9.971],
    ]);
  }
  const head = (x: number) => Math.min(cap, height(cut, x));
  for (let i = 0; i < 22; i++) {
    const x = -4.844 - i * 0.1;
    const grain = i % 4 === 0 ? heart : teak;
    const face = 9.969 - (0.043 + 0.008 * Math.cos(i * 1.277));
    const side = (x0: number, z0: number, x1: number, z1: number, gain: number) => {
      b.face(
        grain,
        [
          [x0, 0.141, z0],
          [x1, 0.141, z1],
          [x1, head(x1), z1],
          [x0, head(x0), z0],
        ],
        gain,
        x,
        x * 0.47,
      );
    };
    const lo = x - 0.0415,
      hi = x + 0.0415;
    side(hi, 9.974, hi, face + 0.004, 0.63);
    side(hi, face + 0.004, hi - 0.004, face, 0.96);
    side(hi - 0.004, face, lo + 0.004, face, 0.86);
    side(lo + 0.004, face, lo, face + 0.004, 0.96);
    side(lo, face + 0.004, lo, 9.974, 0.63);
    b.face(
      grain,
      [
        [lo, head(lo), face],
        [lo, head(lo), 9.974],
        [hi, head(hi), 9.974],
        [hi, head(hi), face],
      ],
      0.55,
    );
  }
  const profile = [cut[0]!];
  for (let i = 1; i < cut.length; i++) {
    const a = cut[i - 1]!,
      c = cut[i]!;
    const x = c.y > cap ? a.x + ((c.x - a.x) * (cap - a.y)) / (c.y - a.y) : c.x;
    if (x >= shoulder) break;
    profile.push({ x, y: head(x) });
    if (c.y >= cap) break;
  }
  profile.push({ x: shoulder, y: head(shoulder) });
  const rail = miters(profile);
  for (let i = 1; i < rail.length; i++) {
    const a = rail[i - 1]!,
      c = rail[i]!;
    const strip = (m: Stock, d: number, z: number, e: number, t: number) =>
      b.face(m, [a.at(d, z), c.at(d, z), c.at(e, t), a.at(e, t)], 1, a.distance);
    strip(reveal, 0.018, 9.964, 0.018, 9.905);
    strip(bronze, 0.018, 9.905, -0.025, 9.905);
    strip(satin, -0.025, 9.905, -0.032, 9.911);
    strip(joint, -0.032, 9.911, -0.032, 9.964);
  }
}
