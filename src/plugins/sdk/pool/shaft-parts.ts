import * as T from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { VehicleContext } from '../index';

type Pt = readonly [number, number, number];
export type Finish = 'alloy' | 'tile' | 'lamp' | 'liner' | 'acrylic' | 'print' | 'stone';
export type Stock = readonly [Finish, number, number, number, number?];
type Factory = (ctx: VehicleContext, kind: Finish) => T.Material;

export const axis = -1.5;
export const surface = -0.072;
export const ledge = -1.55;
export const bed = surface - 33;
export const shoulder = -8;
export const pitch = (shoulder - bed) / 5;
export const bore = 9;
export const frame = 1.735;
export const corner = 0.39;
export const bearing = -Math.PI / 2;
export const sector = Math.PI / 6;
export const wetFace = bore + 0.04;
export const thickness = 0.24;
export const ruleAngle = bearing + sector * 0.5;
export const lampSeats = [
  [bearing - 0.27, 1],
  [bearing + 0.386, 3],
  [bearing - 0.49, 4],
] as const;
export const titanium: Stock = ['alloy', 0x26343c, 0.34, 0.74];
export const lip: Stock = ['alloy', 0x566970, 0.285, 0.72];
export const guide: Stock = ['lamp', 0xa9d7d6, 0, 0, 0.238];
export const porcelain: Stock = ['liner', 0x345565, 0.524, 0.01];

export const steel: Stock = ['alloy', 0xb2c2c3, 0.24, 0.8];
export const shell: Stock = ['alloy', 0xe2e6df, 0.31, 0.41];
export const slate: Stock = ['alloy', 0x3b545d, 0.37, 0.64];
export const rubber: Stock = ['alloy', 0x14282e, 0.7, 0.045];
export const signal: Stock = ['alloy', 0xff7224, 0.39, 0.08];
export const ice: Stock = ['lamp', 0xc3f8ff, 0, 0, 2.68];
export const ceramic: Stock = ['tile', 0xd3e5dc, 0.2, 0.013];

class Batch {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly uv: number[] = [];
  readonly color: number[] = [];
  readonly finish: number[] = [];
  readonly elements: number[] = [];

  mesh(ctx: VehicleContext, kind: Finish, materialFor: Factory) {
    const geometry = ctx.bag.track(new T.BufferGeometry());
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.color, 3));
    geometry.setAttribute('finish', new T.Float32BufferAttribute(this.finish, 2));
    geometry.setIndex(this.elements);
    const material = materialFor(ctx, kind);
    const mesh = new T.Mesh(geometry, material);
    mesh.name = material.name;
    mesh.castShadow = mesh.receiveShadow = !material.transparent && kind !== 'lamp';
    if (material.transparent) mesh.renderOrder = -4;
    return mesh;
  }
}

export class Parts {
  private readonly batches = new Map<Finish, Batch>();
  private readonly color = new T.Color();

  add(stock: Stock, g: T.BufferGeometry) {
    const [kind, tint, rough, metal, gain = 1] = stock;
    const b = this.batches.get(kind) ?? new Batch();
    this.batches.set(kind, b);
    this.color.setHex(tint).multiplyScalar(gain);
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      uv = g.getAttribute('uv');
    const offset = b.positions.length / 3;
    for (let i = 0; i < p.count; i++) {
      b.positions.push(p.getX(i), p.getY(i), p.getZ(i));
      b.normals.push(n.getX(i), n.getY(i), n.getZ(i));
      b.color.push(this.color.r, this.color.g, this.color.b);
      b.finish.push(rough, metal);
      b.uv.push(uv.getX(i), uv.getY(i));
    }
    if (g.index) for (const i of g.index.array) b.elements.push(i + offset);
    else for (let i = 0; i < p.count; i++) b.elements.push(i + offset);
    g.dispose();
  }

  block(stock: Stock, at: Pt, size: Pt, r = 0, yaw = 0) {
    const g = r > 0 ? new RoundedBoxGeometry(...size, 1, r) : new T.BoxGeometry(...size);
    this.add(stock, g.rotateY(yaw).translate(...at));
  }

  pin(stock: Stock, from: Pt, to: Pt, r: number, segments = 12, top = r) {
    const start = new T.Vector3(...from);
    const direction = new T.Vector3(...to).sub(start);
    const h = direction.length();
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());
    this.add(
      stock,
      new T.CylinderGeometry(top, r, h, segments)
        .translate(0, h / 2, 0)
        .applyQuaternion(q)
        .translate(...from),
    );
  }

  hose(stock: Stock, points: Pt[], r: number, segments = 40) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    this.add(stock, new T.TubeGeometry(curve, segments, r, 10, false));
  }

  arc(
    stock: Stock,
    profile: readonly (readonly [number, number])[],
    segments = 144,
    start = 0,
    length = Math.PI * 2,
  ) {
    const path = profile.map((p) => new T.Vector2(...p));
    this.add(stock, new T.LatheGeometry(path, segments, start, length).translate(0, 0, axis));
  }

  panel(stock: Stock, angle: number, r: number, y: number, size: Pt, fillet = 0, offset = 0) {
    this.block(stock, polar(angle, r, y, offset), size, fillet, -angle);
  }

  build(ctx: VehicleContext, materialFor: Factory) {
    const root = new T.Group();
    root.name = 'Dive · pressure well';
    for (const [kind, b] of this.batches) root.add(b.mesh(ctx, kind, materialFor));
    return root;
  }
}

export function polar(angle: number, r: number, y: number, offset = 0): Pt {
  return [
    Math.sin(angle) * r + Math.cos(angle) * offset,
    y,
    axis - Math.cos(angle) * r + Math.sin(angle) * offset,
  ];
}
