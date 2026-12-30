import * as T from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { VehicleContext } from '../index';
import { finishes } from './tower-finish';

export type Point = readonly [number, number, number];
export type Stock = readonly [key: keyof ReturnType<typeof finishes>, color: number];
export const level = 9.928;
export const stone: Stock = ['concrete', 0xe7e6dc];
export const metal: Stock = ['alloy', 0xc7bfae];
export const dark: Stock = ['alloy', 0x484842];
export const warm: Stock = ['alloy', 0xbb9360];
export const wood: Stock = ['teak', 0xb37543];
export const mat: Stock = ['grip', 0x59818b];

class Part {
  readonly p: number[] = [];
  readonly n: number[] = [];
  readonly uv: number[] = [];
  readonly rgb: number[] = [];
  readonly index: number[] = [];
}

export class Tower {
  private readonly parts = new Map<Stock[0], Part>();
  add([name, color]: Stock, g: T.BufferGeometry, unwrap = false) {
    const part = this.parts.get(name) ?? new Part();
    this.parts.set(name, part);
    const base = part.p.length / 3;
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    const tint = new T.Color(color);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      const nx = n.getX(i),
        ny = n.getY(i),
        nz = n.getZ(i);
      const contact = 0.69 + 0.31 * T.MathUtils.smoothstep(y, 0, 0.27);
      part.p.push(x, y, z);
      part.n.push(nx, ny, nz);
      part.rgb.push(tint.r * contact, tint.g * contact, tint.b * contact);
      if (unwrap) part.uv.push(uv.getX(i), uv.getY(i));
      else if (Math.abs(nx) > 0.7) part.uv.push(z, y);
      else part.uv.push(x, Math.abs(ny) > 0.7 ? z : y);
    }
    if (g.index) for (const j of g.index.array) part.index.push(j + base);
    else for (let i = 0; i < p.count; i++) part.index.push(i + base);
    g.dispose();
  }

  block(stock: Stock, center: Point, size: Point, r = 0) {
    const g = r ? new RoundedBoxGeometry(...size, 2, r) : new T.BoxGeometry(...size);
    this.add(stock, g.translate(...center));
  }

  rod(stock: Stock, a: Point, b: Point, radius: number, steps = 12) {
    const start = new T.Vector3(...a);
    const delta = new T.Vector3(...b).sub(start);
    const g = new T.CylinderGeometry(radius, radius, delta.length(), steps);
    const mid = start.addScaledVector(delta, 0.5);
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize()),
    );
    this.add(stock, g.translate(mid.x, mid.y, mid.z));
  }

  pipe(stock: Stock, points: Point[], radius: number, segments = points.length * 2) {
    const curve = new T.CatmullRomCurve3(points.map((pt) => new T.Vector3(...pt)));
    const g = new T.TubeGeometry(curve, segments, radius, 12);
    const uv = g.getAttribute('uv');
    const length = curve.getLength();
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, uv.getX(i) * length, uv.getY(i) * 2 * Math.PI * radius);
    this.add(stock, g, true);
  }

  quad(stock: Stock, p0: Point, p1: Point, p2: Point, p3: Point) {
    const a = new T.Vector3(...p0);
    const u = new T.Vector3(...p1).sub(a);
    const n = u
      .clone()
      .cross(new T.Vector3(...p3).sub(a))
      .normalize();
    const v = n.clone().cross(u.normalize());
    const g = new T.BufferGeometry();
    const p: number[] = [],
      tex: number[] = [];
    for (const pt of [p0, p1, p2, p3]) {
      const d = new T.Vector3(...pt).sub(a);
      p.push(...pt);
      tex.push(d.dot(u), d.dot(v));
    }
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(tex, 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    this.add(stock, g, true);
  }

  assemble(ctx: VehicleContext, diver?: T.Object3D) {
    const group = new T.Group();
    group.name = 'Pool · 10 m platform';
    const materials = finishes(ctx, diver, level);
    for (const [key, b] of this.parts) {
      const g = ctx.bag.track(new T.BufferGeometry());
      g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(b.rgb, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2));
      g.setIndex(b.index);
      const m = new T.Mesh(g, materials[key]);
      m.name = materials[key].name;
      m.castShadow = m.receiveShadow = key !== 'lens';
      group.add(m);
    }
    return group;
  }
}
