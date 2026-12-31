import {
  axis,
  ceramic,
  ice,
  ledge,
  rubber,
  slate,
  steel,
  type Parts,
  type Stock,
} from './shaft-parts';

function edge(b: Parts, side: boolean, s: number) {
  const run = side ? 15 : 7.6;
  const mid = side ? axis : 0;
  const line = (
    stock: Stock,
    y: number,
    inset: number,
    h: number,
    w: number,
    length = run,
    round = 0,
    shift = 0,
  ) => {
    const t = mid + shift;
    const q = s * ((side ? 3.8 : 7.5) + inset);
    b.block(
      stock,
      side ? [q, y, t] : [t, y, axis + q],
      side ? [w, h, length] : [length, h, w],
      round,
    );
  };
  line(ceramic, (ledge - 0.064) * 0.5, 0.055, -ledge - 0.064, 0.11, run);
  line(slate, -0.185, -0.002, 0.075, 0.005);
  line(rubber, ledge + 0.089, -0.009, 0.122, 0.018, run - 0.036);
  line(steel, ledge + 0.089, -0.017, 0.096, 0.024, run - 0.06);
  const count = side ? 5 : 3;
  for (let i = 0; i < count; i++) {
    const t = run * ((i + 0.5) / count - 0.5);
    line(ice, ledge + 0.092, -0.031, 0.027, 0.009, 1.05, 0.004, t);
    line(steel, -0.391, -0.012, 0.079, 0.025, 0.218, 0.009, t);
    line(rubber, -0.391, -0.027, 0.024, 0.006, 0.163, 0.002, t);
  }
}

function surround(b: Parts) {
  for (const s of [-1, 1]) {
    edge(b, true, s);
    edge(b, false, s);
    b.block(rubber, [s * 6.105, -0.43, 0], [2.175, 0.4, 20]);
  }
}

export function deck(b: Parts) {
  surround(b);
}
