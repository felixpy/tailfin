import { stoneOrigin } from './paving';
import * as T from 'three/webgpu';
import type { VehicleContext } from '../index';
import { shellFinishes } from './shell-finish';

export type Point = readonly [x: number, y: number, z: number];
type Kind = keyof ReturnType<typeof shellFinishes>;
export type Stock = readonly [
  kind: Kind,
  pigment: number,
  roughness: number,
  metal: number,
  gain?: number,
];

export const slab: Stock = ['stone', 0xd6c9b0, 0.59, 0];
export const edge: Stock = ['stone', 0xe9dec9, 0.52, 0];
export const teak: Stock = ['wood', 0xc18b5e, 0.49, 0];
export const heart: Stock = ['wood', 0x905c3a, 0.44, 0];
export const bronze: Stock = ['metal', 0xb39972, 0.32, 0.79];
export const satin: Stock = ['metal', 0xd4bc95, 0.25, 0.78];
export const reveal: Stock = ['metal', 0x514a40, 0.37, 0.64];
export const joint: Stock = ['metal', 0x302f2c, 0.7, 0.1];
export const gasket: Stock = ['metal', 0x172528, 0.73, 0.04];
export const cove: Stock = ['light', 0xffcc91, 0, 0, 1.86];
export const glass: Stock = ['window', 0xffffff, 0, 0];

class Batch {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly colors: number[] = [];
  readonly uv: number[] = [];
  readonly finish: number[] = [];
  readonly indices: number[] = [];

  build(ctx: VehicleContext, material: T.Material) {
    const shape = ctx.bag.track(new T.BufferGeometry());
    shape.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    shape.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
    shape.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    shape.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    shape.setAttribute('finish', new T.Float32BufferAttribute(this.finish, 2));
    shape.setIndex(this.indices);
    const mesh = new T.Mesh(shape, material);
    mesh.name = material.name;
    mesh.castShadow = mesh.receiveShadow =
      !material.transparent && !(material instanceof T.MeshBasicMaterial);
    return mesh;
  }
}

export class Shell {
  private readonly batches = new Map<Kind, Batch>();
  private readonly cube = new T.BoxGeometry();
  private readonly eased = new T.BoxGeometry(1, 1, 1, 3, 3, 3);
  private readonly color = new T.Color();

  private shift: Point = [0, 0, 0];

  translated([x, y, z]: Point, build: (b: Shell) => void) {
    const start = this.shift;
    this.shift = [start[0] + x, start[1] + y, start[2] + z];
    try {
      build(this);
    } finally {
      this.shift = start;
    }
  }

  private begin([kind, tint, , , gain = 1]: Stock, value: number) {
    const batch = this.batches.get(kind) ?? new Batch();
    this.batches.set(kind, batch);
    this.color.setHex(tint).multiplyScalar(gain * value);
    return batch;
  }

  block(
    stock: Stock,
    [x, y, z]: Point,
    [width, height, depth]: Point,
    fillet = 0,
    value = 1,
    roll = 0,
  ) {
    const radius = Math.min(fillet, 0.48 * width, 0.48 * height, 0.48 * depth);
    const geometry = radius ? this.eased : this.cube;
    const vs = geometry.getAttribute('position');
    const ns = geometry.getAttribute('normal');
    const b = this.begin(stock, value);
    const offset = b.positions.length / 3;
    const ca = Math.cos(roll),
      sa = Math.sin(roll);
    const origin = stoneOrigin(x, y, z);
    for (let i = 0; i < vs.count; i++) {
      let px = vs.getX(i),
        py = vs.getY(i),
        pz = vs.getZ(i);
      let nx = ns.getX(i),
        ny = ns.getY(i),
        nz = ns.getZ(i);
      const side = nx !== 0,
        top = ny !== 0;
      if (radius) {
        nx = Math.round(2 * px);
        ny = Math.round(2 * py);
        nz = Math.round(2 * pz);
        const inv = 1 / Math.hypot(nx, ny, nz);
        nx *= inv;
        ny *= inv;
        nz *= inv;
        px = Math.sign(px) * (width * 0.5 - radius) + nx * radius;
        py = Math.sign(py) * (height * 0.5 - radius) + ny * radius;
        pz = Math.sign(pz) * (depth * 0.5 - radius) + nz * radius;
      } else {
        px *= width;
        py *= height;
        pz *= depth;
      }
      b.positions.push(
        this.shift[0] + x + ca * px - sa * py,
        this.shift[1] + y + sa * px + ca * py,
        this.shift[2] + z + pz,
      );
      b.normals.push(ca * nx - sa * ny, sa * nx + ca * ny, nz);
      b.colors.push(this.color.r, this.color.g, this.color.b);
      b.uv.push((side ? pz : px) + origin, (top ? pz : py) - origin);
      b.finish.push(stock[2], stock[3]);
    }
    for (const j of geometry.index!.array) b.indices.push(j + offset);
  }

  face(stock: Stock, points: readonly [Point, Point, Point, Point], value = 1, u = 0, v = 0) {
    const b = this.begin(stock, value);
    const offset = b.positions.length / 3;
    const first = new T.Vector3(...points[0]);
    const tangent = new T.Vector3(...points[1]).sub(first).normalize();
    const normal = tangent
      .clone()
      .cross(new T.Vector3(...points[3]).sub(first))
      .normalize();
    const cross = normal.clone().cross(tangent);
    const d = new T.Vector3();
    for (const p of points) {
      d.set(...p).sub(first);
      b.positions.push(p[0] + this.shift[0], p[1] + this.shift[1], p[2] + this.shift[2]);
      b.normals.push(normal.x, normal.y, normal.z);
      b.colors.push(this.color.r, this.color.g, this.color.b);
      b.uv.push(tangent.dot(d) + u, cross.dot(d) + v);
      b.finish.push(stock[2], stock[3]);
    }
    b.indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
  }

  rod(stock: Stock, from: Point, to: Point, radius: number, sides = 24) {
    const line = new T.Vector3(...to).sub(new T.Vector3(...from));
    const length = line.length();
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), line.normalize());
    const g = new T.CylinderGeometry(radius, radius, length, sides);
    g.translate(0, length / 2, 0)
      .applyQuaternion(q)
      .translate(...from);
    this.append(stock, g, 2 * Math.PI * radius, length);
  }

  append(
    stock: Stock,
    g: T.BufferGeometry,
    width = 1,
    height = 1,
    shade?: (u: number, v: number) => number,
  ) {
    const b = this.begin(stock, 1);
    const offset = b.positions.length / 3;
    const [x, y, z] = this.shift;
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      uv = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      b.positions.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z);
      b.normals.push(n.getX(i), n.getY(i), n.getZ(i));
      const u = uv.getX(i),
        v = uv.getY(i),
        gain = shade?.(u, v) ?? 1;
      b.uv.push(u * width, v * height);
      b.colors.push(this.color.r * gain, this.color.g * gain, this.color.b * gain);
      b.finish.push(stock[2], stock[3]);
    }
    if (g.index) for (const j of g.index.array) b.indices.push(offset + j);
    else for (let i = 0; i < p.count; i++) b.indices.push(offset + i);
    g.dispose();
  }

  assemble(ctx: VehicleContext) {
    this.cube.dispose();
    this.eased.dispose();
    const root = new T.Group();
    root.name = 'Pool · sky pavilion';
    const materials = shellFinishes(ctx, root);
    const window = this.batches.get('window');
    for (const [kind, batch] of this.batches) {
      if (kind === 'window') continue;
      const mesh = batch.build(ctx, materials[kind]);
      if (kind === 'bottom') mesh.renderOrder = -3;
      root.add(mesh);
    }
    if (window) {
      const pane = window.build(ctx, materials.window);
      pane.renderOrder = -4;
      root.add(pane);
    }
    return root;
  }
}
