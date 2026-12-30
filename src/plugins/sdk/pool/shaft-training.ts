import { rubber, shell, signal, slate, steel, type Parts, type Stock } from './shaft-parts';

type P = [number, number, number];
const hose: Stock = ['alloy', 0xeab937, 0.54, 0.01];
const anodized: Stock = ['alloy', 0x164d5e, 0.32, 0.34];

function ladder(b: Parts, end: boolean) {
  const here = (across: number, height: number, depth: number): P =>
    end ? [across + 0.82, height, 6 + depth] : [-3.8 - depth, height, -6.46 + across];
  for (const s of [-1, 1]) {
    const at = (y: number, z: number) => here(s * 0.276, y, z);
    b.hose(
      steel,
      [
        at(-1.363, -0.011),
        at(-1.363, -0.115),
        at(-1.343, -0.179),
        at(-1.275, -0.204),
        at(-0.74, -0.204),
        at(0.174, -0.204),
        at(0.533, -0.204),
        at(0.666, -0.186),
        at(0.757, -0.12),
        at(0.814, -0.016),
        at(0.829, 0.12),
        at(0.819, 0.231),
        at(0.764, 0.349),
        at(0.665, 0.428),
        at(0.528, 0.465),
        at(0.288, 0.467),
        at(0.02, 0.467),
      ],
      0.022,
      65,
    );
    b.pin(steel, at(0.001, 0.467), at(0.035, 0.467), 0.078, 24, 0.063);
    b.pin(rubber, at(0.035, 0.467), at(0.045, 0.467), 0.042, 20);
    b.pin(rubber, at(-1.363, 0), at(-1.363, -0.041), 0.048, 20);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const f = (y: number) =>
        here(s * 0.276 + Math.sin(a) * 0.052, y, 0.467 + Math.cos(a) * 0.052);
      b.pin(slate, f(0.03), f(0.038), 0.008, 6);
    }
  }
  const size = (w: number, h: number, d: number): P => (end ? [w, h, d] : [d, h, w]);
  for (let i = 0; i < 5; i++) {
    const y = -0.166 - i * 0.257;
    b.block(steel, here(0, y, -0.204), size(0.545, 0.041, 0.111), 0.009);
    b.block(rubber, here(0, y + 0.021, -0.209), size(0.493, 0.008, 0.092), 0.003);
    for (let j = -1; j < 2; j++)
      b.block(slate, here(0, y + 0.025, -0.21 + j * 0.025), size(0.479, 0.004, 0.012));
    b.block(signal, here(0, y, -0.259), size(0.467, 0.015, 0.005));
  }
}

function cylinders(b: Parts, x: number, z: number) {
  const side = Math.sign(x);
  const at = (dx: number, y: number, dz: number): P => [x + dx * side, y, z + dz];
  b.block(slate, at(0, 0.071, 0), [0.617, 0.142, 1.774], 0.019);
  b.block(rubber, at(0, 0.147, 0), [0.559, 0.021, 1.731], 0.007);
  for (const r of [-0.824, 0.824]) {
    b.block(steel, at(0.231, 0.64, r), [0.072, 1.214, 0.075], 0.009);
    b.pin(steel, at(0.231, 0.338, r), at(-0.207, 0.338, r), 0.023);
    b.pin(steel, at(0.231, 0.711, r), at(-0.207, 0.711, r), 0.023);
    b.pin(steel, at(-0.207, 0.338, r), at(-0.207, 0.711, r), 0.023);
  }
  for (const y of [0.341, 0.632, 1.167]) {
    b.block(steel, at(0.225, y, 0), [0.063, 0.079, 1.663], 0.009);
  }
  for (let i = 0; i < 5; i++) {
    const d = (i - 2) * 0.311;
    const t = (y: number): P => at(0.03, y, d);
    const paint = i === 1 || i === 4 ? signal : shell;
    b.pin(rubber, t(0.156), t(0.258), 0.101, 24);
    b.pin(paint, t(0.247), t(0.785), 0.097, 24);
    b.pin(paint, t(0.785), t(0.827), 0.097, 24, 0.084);
    b.pin(paint, t(0.827), t(0.862), 0.084, 24, 0.039);
    b.pin(steel, t(0.862), t(0.887), 0.039, 16, 0.031);
    b.pin(steel, t(0.887), t(0.956), 0.026, 16);
    b.pin(steel, at(0.03, 0.93, d - 0.061), at(0.03, 0.93, d + 0.054), 0.017);
    b.pin(rubber, at(0.03, 0.93, d - 0.096), at(0.03, 0.93, d - 0.051), 0.029);
    b.pin(slate, at(0.029, 0.93, d), at(-0.042, 0.93, d), 0.029);
    b.pin(anodized, t(0.722), t(0.771), 0.0979, 24);
    for (const y of [0.341, 0.632]) {
      b.pin(rubber, t(y - 0.026), t(y + 0.026), 0.101, 20);
      b.block(slate, at(0.136, y, d), [0.117, 0.074, 0.128], 0.007);
      b.block(steel, at(-0.071, y, d + 0.025), [0.018, 0.065, 0.051], 0.004);
    }
    if (i % 2 > 0) continue;
    b.hose(
      i === 0 ? hose : rubber,
      [
        at(-0.04, 0.93, d),
        at(-0.124, 0.935, d),
        at(-0.21, 0.912, d - 0.068),
        at(-0.24, 0.795, d - 0.079),
        at(-0.243, 0.508, d - 0.067),
        at(-0.233, 0.403, d - 0.018),
        at(-0.22, 0.446, d + 0.086),
        at(-0.216, 0.677, d + 0.109),
        at(-0.179, 0.907, d + 0.086),
        at(-0.067, 1.018, d + 0.078),
        at(0.1, 1.155, d + 0.06),
        at(0.225, 1.155, d + 0.06),
      ],
      0.0085,
    );
  }
  for (const y of [0.351, 0.636]) {
    b.pin(slate, at(-0.201, y, -0.821), at(-0.201, y, 0.821), 0.015);
  }
}

export function training(b: Parts) {
  ladder(b, true);
  ladder(b, false);
  cylinders(b, 6.704, -6.153);
}
