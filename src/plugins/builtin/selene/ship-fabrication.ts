import * as T from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';
import { hullPaint } from './ship-exposure';
import type { Finishes } from './ship-surfaces';

export type Paint = number | T.Color;
export type V = T.Vector3;
export const tau = Math.PI * 2;
export const pt = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
export const polar = (a: number, r: number, z: number, slide = 0) =>
  pt(Math.cos(a) * r - Math.sin(a) * slide, Math.sin(a) * r + Math.cos(a) * slide, z);
export const white = 0xeeeae0,
  ivory = 0xc7bfb0,
  steel = 0xa49580,
  iron = 0x635d59,
  ink = 0x211e1b,
  ochre = 0xd68130;
type Profile = ReadonlyArray<readonly [z: number, r: number, ao?: number]>;

interface Lathe {
  angle?: number;
  span?: number;
  origin?: V;
  tiles?: number;
}

class Shell {
  readonly reveals = new Map<number, readonly [number, number, number, number]>();
  readonly p: number[] = [];
  readonly n: number[] = [];
  readonly c: number[] = [];
  readonly uv: number[] = [];
  readonly i: number[] = [];

  vertex(p: V, n: V, c: T.Color, u: number, v: number) {
    this.p.push(p.x, p.y, p.z);
    this.n.push(n.x, n.y, n.z);
    this.c.push(c.r, c.g, c.b);
    this.uv.push(u, v);
    return this.p.length / 3 - 1;
  }

  quad(a: number, b: number, c: number, d: number) {
    this.i.push(a, b, c, c, d, a);
  }

  face(tint: Paint, a: V, b: V, c: V, d: V) {
    const n = c.clone().sub(a).cross(d.clone().sub(b)).normalize();
    const color = new T.Color(tint);
    const i = this.vertex(a, n, color, 0, 0);
    const j = this.vertex(c, n, color, 1, 1);
    if (!a.equals(b)) this.i.push(i, this.vertex(b, n, color, 1, 0), j);
    if (!a.equals(d)) this.i.push(j, this.vertex(d, n, color, 0, 1), i);
  }

  revolve(tint: Paint, profile: Profile, steps = 48, opt: Lathe = {}) {
    const { angle = 0, span = tau, origin = pt(0, 0, 0), tiles = 1 } = opt;
    for (let j = 1; j < profile.length; j++) {
      const [z0, r0, f0 = 1] = profile[j - 1]!;
      const [z1, r1, f1 = 1] = profile[j]!;
      const c0 = new T.Color(tint).multiplyScalar(f0);
      const c1 = new T.Color(tint).multiplyScalar(f1);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps,
          a = angle + span * t;
        const n = polar(a, z1 - z0, r0 - r1).normalize();
        const id = this.vertex(polar(a, r0, z0).add(origin), n, c0, t * tiles, 0);
        this.vertex(polar(a, r1, z1).add(origin), n, c1, t * tiles, 1);
        if (i && r0) this.i.push(id - 2, id, id + 1);
        if (i && r1) this.i.push(id + 1, id - 1, id - 2);
      }
    }
  }

  band(
    tint: Paint,
    z: number,
    r: number,
    w: number,
    depth: number,
    steps = 48,
    options: Lathe = {},
  ) {
    const a = z - w / 2,
      b = z + w / 2;
    this.revolve(
      tint,
      [
        [a, r - depth, 0.42],
        [a, r],
        [b, r],
        [b, r - depth, 0.42],
      ],
      steps,
      options,
    );
  }

  bar(tint: Paint, a: V, b: V, r: number, steps = 6) {
    const w = b.clone().sub(a).normalize();
    const x = w
      .clone()
      .cross(Math.abs(w.x) < 0.95 ? pt(1, 0, 0) : pt(0, 1, 0))
      .normalize();
    const y = w.clone().cross(x);
    const color = new T.Color(tint);
    for (let i = 0; i <= steps; i++) {
      const ang = (i * tau) / steps;
      const n = x.clone().multiplyScalar(Math.cos(ang)).addScaledVector(y, Math.sin(ang));
      const id = this.vertex(a.clone().addScaledVector(n, r), n, color, i / steps, 0);
      this.vertex(b.clone().addScaledVector(n, r), n, color, i / steps, 1);
      if (i) this.quad(id - 2, id, id + 1, id - 1);
    }
  }

  shoe(
    tint: Paint,
    a: number,
    r: number,
    z: number,
    height: number,
    width: number,
    length: number,
  ) {
    const shape = (radius: number, scale: number) => {
      const w = width * 0.5 * scale,
        h = length * 0.5 * scale,
        b = Math.min(w, h) * 0.42;
      const pts = [
        [-w + b, -h],
        [w - b, -h],
        [w, b - h],
        [w, h - b],
        [w - b, h],
        [b - w, h],
        [-w, h - b],
        [-w, b - h],
      ] as const;
      return pts.map(([u, v]) => polar(a, radius, z + v, u));
    };
    const base = shape(r, 1),
      cap = shape(r + height, 0.8);
    const rim = new T.Color(tint).multiplyScalar(0.69);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      this.face(rim, base[i]!, base[j]!, cap[j]!, cap[i]!);
    }
    for (let i = 1; i < 7; i += 2) {
      this.face(tint, cap[0]!, cap[i]!, cap[i + 1]!, cap[i + 2]!);
      this.face(rim, base[i + 2]!, base[i + 1]!, base[i]!, base[0]!);
    }
  }

  bolt(a: number, r: number, z: number, size: number) {
    const point = (i: number, k: number, t: number) => {
      const theta = (i * tau) / 6;
      return polar(a, r + k * size, z + t * size * Math.sin(theta), t * size * Math.cos(theta));
    };
    const center = polar(a, r + 0.58 * size, z);
    for (let i = 0; i < 6; i++) {
      this.face(
        iron,
        point(i, -0.2, 1),
        point(i + 1, -0.2, 1),
        point(i + 1, 0.58, 0.83),
        point(i, 0.58, 0.83),
      );
      this.face(
        ivory,
        point(i, 0.58, 0.83),
        point(i + 1, 0.58, 0.83),
        point(i + 1, 0.58, 0.49),
        point(i, 0.58, 0.49),
      );
      this.face(ink, point(i, 0.58, 0.49), point(i + 1, 0.58, 0.49), center, point(i, 0.58, 0.49));
    }
  }

  block(tint: Paint, o: V, dx: number, dy: number, dz: number, ang = 0) {
    const at = (x: number, y: number, z: number) =>
      polar(ang, (x * dx) / 2, (z * dz) / 2, (y * dy) / 2).add(o);
    const a = at(-1, -1, -1),
      b = at(1, -1, -1),
      c = at(1, 1, -1),
      d = at(-1, 1, -1);
    const e = at(-1, -1, 1),
      f = at(1, -1, 1),
      g = at(1, 1, 1),
      h = at(-1, 1, 1);
    this.face(tint, d, c, b, a);
    this.face(tint, e, f, g, h);
    this.face(tint, a, b, f, e);
    this.face(tint, b, c, g, f);
    this.face(tint, c, d, h, g);
    this.face(tint, d, a, e, h);
  }

  bend(radius: number) {
    const p = new T.Vector3(),
      n = new T.Vector3();
    for (let j = 0; j < this.p.length; j += 3) {
      p.fromArray(this.p, j);
      n.fromArray(this.n, j);
      const a = p.z / radius;
      polar(a, p.x + radius, -p.y).toArray(this.p, j);
      polar(a, n.x, -n.y, (n.z * radius) / (radius + p.x))
        .normalize()
        .toArray(this.n, j);
    }
  }
}

export class Yard {
  readonly alloy = new Shell();
  readonly enamel = new Shell();
  readonly foil = new Shell();
  readonly oxide = new Shell();
  readonly lit = new Shell();
  readonly blanket = new Shell();
  readonly shield = new Shell();

  attach(
    ctx: VehicleContext,
    dst: T.Group,
    finishes: Finishes,
    count = 1,
    start = 0,
    bend?: number,
  ) {
    for (const k of Object.keys(finishes) as Array<keyof Finishes>) {
      const s = this[k];
      if (!s.i.length) continue;
      if (bend) s.bend(bend);
      const g = ctx.bag.track(new T.BufferGeometry());
      g.setAttribute('position', new T.Float32BufferAttribute(s.p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(s.n, 3));
      if (k === 'lit') g.setAttribute('color', new T.Float32BufferAttribute(s.c, 3));
      else hullPaint(g, s.c);
      g.setAttribute('uv', new T.Float32BufferAttribute(s.uv, 2));
      if (k === 'lit' || k === 'shield') {
        const openings = new Float32Array((s.p.length / 3) * 4);
        for (const [index, bounds] of s.reveals) openings.set(bounds, 4 * index);
        g.setAttribute('reveal', new T.BufferAttribute(openings, 4));
      }
      g.setIndex(s.i);
      const mat = finishes[k];
      const m =
        count === 1 ? new T.Mesh(g, mat) : ctx.bag.track(new T.InstancedMesh(g, mat, count));
      if (m instanceof T.InstancedMesh) {
        for (let j = 0; j < count; j++)
          m.setMatrixAt(j, new T.Matrix4().makeRotationZ(start + (j * tau) / count));
      }
      m.name = mat.name;
      m.receiveShadow = true;
      m.castShadow = k !== 'lit';
      dst.add(m);
    }
  }
}
