import type { Point, Shell, Stock } from './shell-parts';

export const pearl: Stock = ['metal', 0xe4decf, 0.44, 0.052];
export const ash: Stock = ['metal', 0x9fa49b, 0.43, 0.103];
export const coal: Stock = ['metal', 0x142226, 0.53, 0.14];
export const jade: Stock = ['metal', 0x20504a, 0.235, 0.31];
export const brass: Stock = ['metal', 0xc09763, 0.296, 0.71];
export const walnut: Stock = ['wood', 0x865338, 0.49, 0];
export const honey: Stock = ['wood', 0xb17a4e, 0.44, 0];
export const fumed: Stock = ['wood', 0x4a3026, 0.53, 0];
export const leather: Stock = ['metal', 0x9c5e41, 0.557, 0.004];
export const linen: Stock = ['stone', 0xd9c8ab, 0.83, 0];
export const glow: Stock = ['light', 0xffc587, 0, 0, 1.59];
export { landingHeight as deck } from './orbit-terrace-plan';

export type Opening = readonly [
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  radius: number,
];

function corner([x, y, z, w, h, r]: Opening, i: number): Point {
  const quadrant = Math.floor(i / 7) % 4;
  const t = ((quadrant + (i % 7) / 6 - 1) * Math.PI) / 2;
  return [
    x,
    y + (quadrant === 0 || quadrant === 3 ? -1 : 1) * (h * 0.5 - r) + r * Math.sin(t),
    z + (quadrant < 2 ? 1 : -1) * (w * 0.5 - r) + r * Math.cos(t),
  ];
}

export function rim(b: Shell, paint: Stock, outer: Opening, inner: Opening) {
  for (let i = 0; i < 28; i++) {
    b.face(paint, [corner(outer, i), corner(inner, i), corner(inner, i + 1), corner(outer, i + 1)]);
  }
}

export function pane(b: Shell, paint: Stock, outline: Opening) {
  const [x, y, z, w, h, r] = outline;
  const half = h / 2 - r;
  const at = (a: number, k: number): Point => [x, y + a, z + k];
  b.face(paint, [at(-half, -w / 2), at(half, -w / 2), at(half, w / 2), at(-half, w / 2)]);
  for (const sign of [-1, 1]) {
    const arc = (t: number, s: number) =>
      at(sign * (half + r * Math.sin(t)), s * (w / 2 - r + r * Math.cos(t)));
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 12,
        t = ((i + 1) * Math.PI) / 12;
      b.face(paint, [arc(a, -sign), arc(t, -sign), arc(t, sign), arc(a, sign)]);
    }
  }
}

export function lightCup(b: Shell, x: number, y: number, z: number, r: number) {
  b.rod(coal, [x, y + 0.011, z], [x, y - 0.008, z], r * 1.21, 24);
  b.rod(brass, [x, y - 0.006, z], [x, y - 0.014, z], r * 1.069, 24);
  b.rod(glow, [x, y - 0.013, z], [x, y - 0.017, z], r, 24);
}
