import { glass, type Point, type Shell, type Stock } from './shell-parts';

export const pearl: Stock = ['metal', 0xe8e3d9, 0.44, 0.065];
export const shell: Stock = ['metal', 0xb3b5af, 0.43, 0.11];
export const gun: Stock = ['metal', 0x3c484d, 0.38, 0.48];
export const shadow: Stock = ['metal', 0x151e24, 0.62, 0.05];
export const gold: Stock = ['metal', 0xd5bb92, 0.285, 0.71];
export const glassBack: Stock = ['metal', 0x1a2c33, 0.154, 0.32];
export const weave: Stock = ['stone', 0x46575c, 0.84, 0.01];
export const amber: Stock = ['light', 0xffc889, 0, 0, 1.42];

type Opening = readonly [
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  radius: number,
];

function edge([x, y, z, w, h, r]: Opening, corner: number, t: number): Point {
  const a = ((corner + t - 1) * Math.PI) / 2;
  return [
    x,
    y + (corner < 1 || corner === 3 ? -1 : 1) * (h / 2 - r) + r * Math.sin(a),
    z + (corner < 2 ? 1 : -1) * (w / 2 - r) + r * Math.cos(a),
  ];
}

export function surround(b: Shell, mat: Stock, outer: Opening, inner: Opening) {
  const divisions = 5;
  for (let c = 0; c < 4; c++) {
    for (let j = 0; j <= divisions; j++) {
      const next = j === divisions ? (c + 1) % 4 : c;
      const t = j / divisions,
        u = j === divisions ? 0 : (j + 1) / divisions;
      b.face(mat, [
        edge(outer, c, t),
        edge(outer, next, u),
        edge(inner, next, u),
        edge(inner, c, t),
      ]);
    }
  }
}

export function panel(b: Shell, mat: Stock, outline: Opening) {
  const [x, y, z, w, h, r] = outline;
  const at = (v: number, u: number): Point => [x, y + v, z + u];
  const half = h / 2 - r;
  b.face(mat, [at(-half, -w / 2), at(-half, w / 2), at(half, w / 2), at(half, -w / 2)]);
  for (const sign of [-1, 1]) {
    const line = (t: number, s: number) =>
      at(sign * (half + r * Math.sin(t)), s * (w / 2 - r + r * Math.cos(t)));
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI) / 10,
        k = ((i + 1) * Math.PI) / 10;
      b.face(mat, [line(a, -sign), line(a, sign), line(k, sign), line(k, -sign)]);
    }
  }
}

export function viewport(
  b: Shell,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  r: number,
) {
  const outline = (depth: number, inset: number): Opening => [
    x + depth,
    y,
    z,
    w - 2 * inset,
    h - 2 * inset,
    r - inset,
  ];
  surround(b, shell, outline(0.05, 0), outline(0, 0));
  surround(b, gun, outline(0, 0), outline(-0.021, 0.035));
  surround(b, shadow, outline(-0.021, 0.035), outline(0.023, 0.074));
  panel(b, glassBack, outline(0.024, 0.073));
  panel(b, glass, outline(0.012, 0.074));
}
