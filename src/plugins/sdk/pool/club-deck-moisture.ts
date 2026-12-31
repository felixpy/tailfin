import { circle, patch, type Parts, type Point } from './furniture-parts';

export function pearls(b: Parts, drops: readonly (readonly [x: number, z: number, r: number])[]) {
  for (const [x, z, radius] of drops) {
    const bead = patch(8, 3, (u, v) => {
      const a = u * circle;
      const t = (v * Math.PI) / 2;
      const r = radius * Math.cos(t);
      return [r * Math.sin(a), radius * 0.47 * Math.sin(t), 0.79 * r * Math.cos(a)];
    });
    b.add('glass', 0xf7fdf9, bead.rotateY(x * 137), [x, 0.00008, z]);
  }
}

export function dampRing(b: Parts, at: Point, radius: number) {
  for (const [start, sweep] of [
    [0.22, 2.146],
    [2.63, 0.706],
    [3.47, 2.64],
  ] as const) {
    const film = patch(Math.ceil(10 * sweep), 4, (u, v) => {
      const a = start + u * sweep;
      const taper = Math.min(1, 15 * u, 15 * (1 - u));
      const width = 0.0029 + 0.0007 * Math.sin(11 * a) + 0.00125 * Math.cos(4 * a);
      const r = radius + 0.0006 * Math.cos(8 * a) + width * (1 - 2 * v) * (0.04 + 0.96 * taper);
      return [r * Math.sin(a), 0.00008 + 0.00061 * Math.sin(Math.PI * v) * taper, r * Math.cos(a)];
    });
    b.add('glass', 0x97a8a2, film, at);
  }
}
