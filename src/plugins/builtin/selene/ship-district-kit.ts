import * as T from 'three/webgpu';
import { cabinFinish } from './ship-district-glazing';
import type { VehicleContext } from '@/plugins/sdk';
import { Yard, polar, type Paint } from './ship-fabrication';
import type { Finishes } from './ship-surfaces';

export const orbit = 6000;
export const coal = 0x191e23,
  basalt = 0x373b3d,
  zinc = 0x777774,
  frost = 0xe8e7e0;
export const at = (s: number, r: number, z: number, across = 0) => polar(s / orbit, r, z, across);
export type Shell = Yard['alloy'];

export class District extends Yard {
  readonly windows = new Yard();

  place(
    ctx: VehicleContext,
    wheel: T.Group,
    paint: Finishes,
    glazing: Finishes['blanket'],
    count = 3,
  ) {
    this.attach(ctx, wheel, paint, count);
    const { p, n, uv } = this.windows.blanket;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i]!,
        y = p[i + 1]!,
        z = p[i + 2]!,
        r = Math.hypot(x, y);
      const axial = Math.abs(n[i + 2]!) > 0.55;
      const radial = Math.abs(x * n[i]! + y * n[i + 1]!) > 0.65 * r;
      const u = axial || radial ? orbit * Math.atan2(y, x) : z;
      const v = !axial && radial ? z : orbit - r;
      const j = (i / 3) * 2;
      uv[j] = u / (7.2 * 64);
      uv[j + 1] = v / (3.8 * 32);
    }
    const alloy = this.windows.alloy.i.length ? cabinFinish(ctx) : paint.alloy;
    this.windows.attach(ctx, wheel, { ...paint, blanket: glazing, alloy }, count);
  }
}

export function box(
  surface: Shell,
  color: Paint,
  s: number,
  r: number,
  z: number,
  width: number,
  height: number,
  depth: number,
) {
  surface.block(color, at(s, r, z), height, width, depth, s / orbit);
}

export function arc(
  surface: Shell,
  color: Paint,
  s: number,
  r: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  cut = 0,
) {
  const r0 = r - height / 2,
    r1 = r + height / 2;
  const z0 = z - depth / 2,
    z1 = z + depth / 2;
  const start = s - width / 2,
    end = s + width / 2;
  const bevel = Math.min(cut, width * 0.25, height * 0.44);
  const slices = Math.max(1, Math.ceil((width - 2 * bevel) / 155));
  const point = (d: number, k: number) => {
    const edge = Math.max(0, bevel - Math.min(d - start, end - d));
    return at(d, k === 1 || k === 2 ? r1 - edge : r0 + edge, k < 2 ? z0 : z1);
  };
  const cap = (d: number, reverse: boolean) => {
    const a = point(d, 0),
      b = point(d, 1),
      c = point(d, 2),
      e = point(d, 3);
    if (reverse) surface.face(color, e, c, b, a);
    else surface.face(color, a, b, c, e);
  };
  cap(start, false);
  cap(end, true);
  const edgeTint = new T.Color(color).multiplyScalar(0.79);
  const paint = new T.Color(color);
  const seam = (l: number, g: number) => {
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4;
      const a = point(l, k),
        b = point(g, k),
        c = point(g, j),
        e = point(l, j);
      const n = c.clone().sub(a).cross(e.clone().sub(b)).normalize();
      const shade = k % 2 ? edgeTint : paint;
      const u0 = (l - start) / Math.min(width, 384),
        u1 = (g - start) / Math.min(width, 384);
      const v = k % 2 ? depth : height;
      surface.quad(
        surface.vertex(a, n, shade, u0, 0),
        surface.vertex(b, n, shade, u1, 0),
        surface.vertex(c, n, shade, u1, Math.max(1, v / 166)),
        surface.vertex(e, n, shade, u0, Math.max(1, v / 166)),
      );
    }
  };
  if (bevel) seam(start, start + bevel);
  for (let i = 0; i < slices; i++) {
    const length = (width - 2 * bevel) / slices;
    seam(start + bevel + i * length, start + bevel + (i + 1) * length);
  }
  if (bevel) seam(end - bevel, end);
}
