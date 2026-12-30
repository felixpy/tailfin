import * as T from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { VehicleContext } from '../index';
import { surfaces } from './furniture-surfaces';
import { stoneOrigin } from './paving';
import { serviceRange } from './poolside-tea-form';

export type Point = [number, number, number];
export const circle = 2 * Math.PI;
const materialsByRoom = new WeakMap<VehicleContext, ReturnType<typeof surfaces>>();
type Finish = keyof ReturnType<typeof surfaces>;

export function patch(
  cols: number,
  rows: number,
  at: (u: number, v: number) => Readonly<Point>,
  seam = false,
) {
  const positions: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  const grid: number[] = [];
  const joins: [number, number][] = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const u = i / cols,
        v = j / rows;
      const point = at(u, v);
      const row = j * (cols + 1);
      const first = grid[row];
      const closed =
        first !== undefined &&
        point.every((x, k) => Math.abs(x - positions[first * 3 + k]!) < 1e-8);
      const split = closed && seam && i === cols && grid[row + i - 1] !== first;
      if (closed && !split) {
        grid.push(first);
      } else {
        if (split) joins.push([first, positions.length / 3]);
        grid.push(positions.length / 3);
        positions.push(...point);
        uv.push(u, v);
      }
      if (i && j) {
        const a = grid[row + i - cols - 2]!,
          b = grid[row + i - cols - 1]!,
          c = grid[row + i - 1]!,
          d = grid[row + i]!;
        if (a !== b) index.push(a, b, c);
        if (c !== d) index.push(b, d, c);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  const n = g.getAttribute('normal');
  for (const [a, b] of joins) {
    const v = new T.Vector3()
      .fromBufferAttribute(n, a)
      .add(new T.Vector3().fromBufferAttribute(n, b))
      .normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

function saw(g: T.BufferGeometry, seed: number) {
  g.computeBoundingBox();
  const extents = g.boundingBox!.getSize(new T.Vector3()).toArray();
  const axes = [0, 1, 2].toSorted((a, b) => extents[a]! - extents[b]!);
  const p = g.getAttribute('position');
  const grain = new Float32Array(p.count * 2);
  for (let j = 0; j < p.count; j++) {
    const thickness = p.getComponent(j, axes[0]!);
    grain[j * 2] = (p.getComponent(j, axes[1]!) + 0.48 * thickness + seed) / 0.46;
    grain[j * 2 + 1] = (p.getComponent(j, axes[2]!) + 0.23 * thickness - seed) / 2.12;
  }
  return new T.BufferAttribute(grain, 2);
}

class Batch {
  readonly positions: number[] = [];
  readonly colors: number[] = [];
  readonly normals: number[] = [];
  readonly uv: number[] = [];
  readonly shelfLight: number[] = [];
  readonly service: number[] = [];
  readonly index: number[] = [];
}

export class Parts {
  private readonly batches = new Map<Finish, Batch>();

  place(x: number, z: number, yaw: number, build: (local: Parts) => void, baseY = 0) {
    const local = new Parts();
    build(local);
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    for (const [finish, src] of local.batches) {
      const dst = this.batches.get(finish) ?? new Batch();
      this.batches.set(finish, dst);
      const base = dst.positions.length / 3;
      for (let i = 0; i < src.positions.length; i += 3) {
        const p = src.positions,
          n = src.normals;
        dst.positions.push(
          x + c * p[i]! + s * p[i + 2]!,
          p[i + 1]! + baseY,
          z - s * p[i]! + c * p[i + 2]!,
        );
        dst.normals.push(c * n[i]! + s * n[i + 2]!, n[i + 1]!, -s * n[i]! + c * n[i + 2]!);
      }
      for (const v of src.colors) dst.colors.push(v);
      for (const v of src.shelfLight) dst.shelfLight.push(v);
      for (const v of src.service) dst.service.push(v);
      const offset = finish === 'teak' ? stoneOrigin(x, baseY, z) : 0;
      for (const v of src.uv) dst.uv.push(v + offset);
      for (const id of src.index) dst.index.push(base + id);
    }
  }

  add(
    finish: Finish,
    tint: number | T.Color,
    g: T.BufferGeometry,
    [x, y, z]: Point,
    rx = 0,
    service = 0,
  ) {
    const b = this.batches.get(finish) ?? new Batch();
    this.batches.set(finish, b);
    const base = b.positions.length / 3;
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal');
    const grain = finish === 'teak' ? saw(g, stoneOrigin(x, y, z)) : null;
    const tex = g.getAttribute('uv'),
      shade = g.getAttribute('color');
    const light = g.getAttribute('shelfLight');
    if (light) for (let i = 0; i < light.count; i++) b.shelfLight.push(light.getX(i));
    const color = new T.Color(tint);
    const cos = Math.cos(rx),
      sin = Math.sin(rx);
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i),
        py = p.getY(i),
        pz = p.getZ(i);
      const nx = n.getX(i),
        ny = n.getY(i),
        nz = n.getZ(i);
      b.positions.push(px + x, py * cos - pz * sin + y, py * sin + pz * cos + z);
      if (finish === 'ceramic') {
        if (service) {
          const scale = 32767 / serviceRange;
          b.service.push(
            Math.round(px * 1000 * scale),
            Math.round(py * 1000 * scale),
            Math.round(pz * 1000 * scale),
            service * 4096,
          );
        } else b.service.push(0, 0, 0, 0);
      }
      b.normals.push(nx, ny * cos - nz * sin, ny * sin + nz * cos);
      b.colors.push(
        color.r * (shade?.getX(i) ?? 1),
        color.g * (shade?.getY(i) ?? 1),
        color.b * (shade?.getZ(i) ?? 1),
      );
      if (grain) b.uv.push(grain.getX(i), grain.getY(i));
      else if (finish === 'linen') b.uv.push(tex.getX(i) / 0.115, tex.getY(i) / 0.115);
      else b.uv.push(tex.getX(i), tex.getY(i));
    }
    if (g.index) for (const i of g.index.array) b.index.push(base + i);
    else for (let i = 0; i < p.count; i++) b.index.push(base + i);
    g.dispose();
  }

  box(finish: Finish, tint: number, position: Point, [w, h, d]: Point, r = 0, rx = 0) {
    const g = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d);
    this.add(finish, tint, g, position, rx);
  }

  turned(
    finish: Finish,
    tint: number,
    position: Point,
    section: [number, number][],
    segments = 28,
  ) {
    const g = new T.LatheGeometry(
      section.map(([r, y]) => new T.Vector2(r, y)),
      segments,
    );
    const bottom = section[0]![0] === 0 ? 3 : 0;
    const top = section.at(-1)![0] === 0 ? 3 : 0;
    if ((bottom || top) && g.index) {
      const stride = 6 * (section.length - 1);
      g.setIndex(
        Array.from(g.index.array).filter(
          (_, i) => i % stride >= bottom && i % stride < stride - top,
        ),
      );
    }
    this.add(finish, tint, g, position);
  }

  contact([x, y, z]: Point, width: number, depth: number, opacity: number) {
    this.add(
      'shade',
      new T.Color().setScalar(opacity),
      new T.PlaneGeometry(width, depth).rotateX(-Math.PI / 2),
      [x, y + 0.001, z],
    );
  }

  finish(ctx: VehicleContext) {
    let materials = materialsByRoom.get(ctx);
    if (!materials) {
      materials = surfaces(ctx);
      materialsByRoom.set(ctx, materials);
    }
    const root = new T.Group();
    root.name = 'Pool · quiet deck';
    for (const [key, b] of this.batches) {
      const g = ctx.bag.track(new T.BufferGeometry());
      g.setAttribute('position', new T.Float32BufferAttribute(b.positions, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(b.normals, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(b.colors, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2));
      if (b.shelfLight.length)
        g.setAttribute('shelfLight', new T.Float32BufferAttribute(b.shelfLight, 1));
      if (b.service.length)
        g.setAttribute('serviceFrame', new T.Int16BufferAttribute(b.service, 4, true));
      g.setIndex(b.index);
      const m = new T.Mesh(g, materials[key]);
      m.name = materials[key].name;
      m.castShadow = m.receiveShadow = key !== 'shade' && key !== 'glass';
      if (key === 'glass') m.renderOrder = 3;
      root.add(m);
    }
    return root;
  }
}
