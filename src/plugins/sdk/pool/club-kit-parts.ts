import * as T from 'three/webgpu';
import { bevel } from './club-lockers-stock';
import { benchTop, chartTable, plinth } from './gallery-plan';
import { patch, type Point } from './furniture-parts';

export type { Point };
export type Finish = readonly [color: number, roughness: number, metalness?: number];
export const metal: Finish = [0xc2c2b6, 0.24, 0.86];
export const dark: Finish = [0x16262a, 0.46];
export const brass: Finish = [0xd0a168, 0.26, 0.79];
export const tau = 2 * Math.PI;

class Contact {
  readonly xyz: number[] = [];
  readonly uv: number[] = [];
  readonly alpha: number[] = [];
  readonly index: number[] = [];
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('strength', new T.Float32BufferAttribute(this.alpha, 1));
    g.setIndex(this.index);
    return g;
  }
}

export class Kit {
  readonly contact = new Contact();
  readonly xyz: number[] = [];
  readonly normals: number[] = [];
  readonly color: number[] = [];
  readonly uv: number[] = [];
  readonly finish: number[] = [];
  readonly index: number[] = [];
  item(at: Point, yaw = 0) {
    return new Piece(this, at, yaw);
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.color, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('finish', new T.Float32BufferAttribute(this.finish, 2));
    g.setIndex(this.index);
    return g;
  }
}

type Shade = (u: number, v: number) => number;
export class Piece {
  private readonly c: number;
  private readonly s: number;
  constructor(
    private readonly kit: Kit,
    private readonly at: Point,
    yaw: number,
  ) {
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
  }

  add(g: T.BufferGeometry, [color, rough, metalness = 0]: Finish, shade?: Shade, print = false) {
    const k = this.kit;
    const [x, y, z] = this.at;
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      uv = g.getAttribute('uv');
    const start = k.xyz.length / 3;
    const tint = new T.Color(color);
    for (let i = 0; i < p.count; i++) {
      k.xyz.push(
        x + this.c * p.getX(i) + this.s * p.getZ(i),
        y + p.getY(i),
        z - this.s * p.getX(i) + this.c * p.getZ(i),
      );
      k.normals.push(
        this.c * n.getX(i) + this.s * n.getZ(i),
        n.getY(i),
        -this.s * n.getX(i) + this.c * n.getZ(i),
      );
      const u = uv.getX(i),
        v = uv.getY(i),
        light = shade?.(u, v) ?? 1;
      k.color.push(tint.r * light, tint.g * light, tint.b * light);
      k.uv.push(print ? u : -1, print ? v : -1);
      k.finish.push(rough, metalness);
    }
    if (g.index) for (const i of g.index.array) k.index.push(start + i);
    else for (let i = 0; i < p.count; i++) k.index.push(start + i);
    g.dispose();
  }

  sheet(
    finish: Finish,
    cols: number,
    rows: number,
    point: (u: number, v: number) => Point,
    shade?: Shade,
    print = false,
  ) {
    this.add(patch(cols, rows, point), finish, shade, print);
  }
  block(finish: Finish, at: Point, [w, h, d]: Point, r = 0) {
    const geometry = r ? bevel(w, h, d, r) : new T.BoxGeometry(w, h, d);
    this.add(geometry.translate(...at), finish);
  }
  turn(finish: Finish, profile: readonly (readonly [number, number])[], segments = 28) {
    this.sheet(finish, segments, profile.length - 1, (u, v) => {
      const [r, y] = profile[Math.round(v * (profile.length - 1))]!;
      return [r * Math.sin(u * tau), y, r * Math.cos(u * tau)];
    });
  }
  wire(finish: Finish, points: Point[], radius: number, steps = 14) {
    const path = new T.CatmullRomCurve3(points.map((a) => new T.Vector3(...a)));
    this.add(new T.TubeGeometry(path, steps, radius, radius < 0.003 ? 6 : 8), finish);
  }

  shadow(rx: number, rz: number, opacity: number, x = 0, z = 0) {
    const d = this.kit.contact;
    const [ox, y, oz] = this.at;
    const cx = ox + this.c * x + this.s * z,
      cz = oz - this.s * x + this.c * z;
    const w = Math.hypot(rx * this.c, rz * this.s),
      h = Math.hypot(rx * this.s, rz * this.c);
    const strip = (a: number, b: number) => {
      const base = d.alpha.length;
      if (b <= a) return;
      for (const dz of [-h, h])
        for (const px of [a, b]) {
          const dx = px - cx;
          d.xyz.push(px, y + 0.0006, cz + dz);
          d.uv.push((dx * this.c - dz * this.s) / rx, (dx * this.s + dz * this.c) / rz);
          d.alpha.push(opacity);
        }
      d.index.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    };
    if (y === plinth) return strip(cx - w, cx + w);
    if (ox < 0) {
      const end = chartTable.width / 2 - 0.012;
      return strip(Math.max(cx - w, chartTable.x - end), Math.min(cx + w, chartTable.x + end));
    }
    for (let i = 0; i < benchTop.count; i++) {
      const a = benchTop.x + benchTop.pitch * i;
      strip(Math.max(cx - w, a + 0.003), Math.min(cx + w, a + benchTop.width - 0.003));
    }
  }
}
