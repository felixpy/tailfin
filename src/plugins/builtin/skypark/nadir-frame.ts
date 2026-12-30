import * as THREE from 'three/webgpu';
import { makePaint } from './nadir-paint';
import type { ShipContext } from './spec';

export const turn = Math.PI * 2;
type Section = readonly [radius: number, height: number, shade?: number];
export type Station = readonly [radius: number, height: number, tangent?: number];
type Finish = THREE.Material;
interface Skin {
  steps?: number;
  angle?: number;
  arc?: number;
  tiles?: number;
  courses?: number;
  windowOffset?: readonly [level: number, column: number];
  flutes?: number;
  depth?: number;
  taper?: number;
  center?: THREE.Vector3;
  visibility?: (radius: number, y: number, angle: number) => number;
}

class Batch {
  readonly xyz: number[] = [];
  readonly rgb: number[] = [];
  readonly uv: number[] = [];
  readonly normals: number[] = [];
  readonly triangles: number[] = [];

  build() {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(this.xyz, 3));
    shape.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    shape.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    shape.setAttribute('color', new THREE.Float32BufferAttribute(this.rgb, 3));
    shape.setIndex(this.triangles);
    return shape;
  }
}

const up = new THREE.Vector3(0, 1, 0);

export function polar(angle: number, [r, y, offset = 0]: Station) {
  const s = Math.sin(angle),
    c = Math.cos(angle);
  return new THREE.Vector3(r * s + offset * c, y, -r * c + offset * s);
}

export class Frame {
  readonly paint;
  private readonly bag;
  private readonly skins = new Map<Finish, Batch>();
  private readonly stamps = new Map<THREE.BufferGeometry, Map<Finish, THREE.Matrix4[]>>();
  private readonly block;
  private readonly tube;
  private readonly globe;

  constructor(ctx: ShipContext, paint = makePaint(ctx)) {
    this.bag = ctx.bag;
    this.paint = paint;
    this.block = this.bag.track(new THREE.BoxGeometry());
    this.tube = this.bag.track(new THREE.CylinderGeometry(1, 1, 1, 8));
    this.globe = this.bag.track(new THREE.SphereGeometry(1, 10, 7));
  }

  ribbon(
    finish: Finish,
    rows: readonly THREE.Vector3[][],
    shade: readonly number[] = [],
    surface?: (
      at: THREE.Vector3,
      normal: THREE.Vector3,
      column: number,
      row: number,
    ) => readonly [number, number, number?],
  ) {
    const batch = this.skins.get(finish) ?? new Batch();
    this.skins.set(finish, batch);
    const upSpan = new THREE.Vector3(),
      across = new THREE.Vector3();
    const v = new Float64Array(rows[0]!.length);
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j]!,
        last = row.length - 1;
      const closed = row[0]!.distanceToSquared(row[last]!) < 1e-9;
      const upper = rows[Math.min(j + 1, rows.length - 1)]!,
        lower = rows[Math.max(0, j - 1)]!;
      const tint = shade[j] ?? 1;
      let u = 0;
      for (let i = 0; i <= last; i++) {
        const at = row[i]!;
        const left = i === 0 ? (closed ? last - 1 : 0) : i - 1;
        const right = i === last ? (closed ? 1 : last) : i + 1;
        across.subVectors(row[right]!, row[left]!);
        const normal = upSpan.subVectors(upper[i]!, lower[i]!).cross(across).normalize();
        const uv = surface?.(at, normal, i, j);
        const k = batch.xyz.length / 3;
        batch.xyz.push(at.x, at.y, at.z);
        batch.normals.push(normal.x, normal.y, normal.z);
        const brightness = tint * (uv?.[2] ?? 1);
        batch.rgb.push(brightness, brightness, brightness);
        if (i) u += at.distanceTo(row[i - 1]!);
        v[i] = v[i]! + at.distanceTo(lower[i]!);
        batch.uv.push(uv?.[0] ?? u / 47, uv?.[1] ?? v[i]! / 49);
        if (i && j) batch.triangles.push(k - last - 2, k - 1, k, k - last - 2, k, k - last - 1);
      }
    }
  }

  face(
    finish: Finish,
    angle: number,
    vertices: readonly Station[],
    shade: number | readonly number[] = 1,
    tint?: readonly [number, number, number],
    texel?: readonly [number, number],
  ) {
    const batch = this.skins.get(finish) ?? new Batch();
    this.skins.set(finish, batch);
    const first = batch.xyz.length / 3;
    const points = vertices.map((v) => polar(angle, v));
    const origin = points[0]!;
    const across = points[1]!.clone().sub(origin).normalize();
    const normal = across.clone().cross(points[2]!.clone().sub(origin)).normalize();
    const along = normal.clone().cross(across);
    const windows = finish === this.paint.cabin;
    const gauge =
      finish === this.paint.slate || finish === this.paint.white
        ? Math.min(
            1,
            Math.max(points[1]!.distanceTo(origin), points.at(-1)!.distanceTo(origin)) / 42 + 0.18,
          )
        : 1;
    const horizontal = points.at(-1)!.clone().sub(origin).normalize();
    for (let i = 0; i < points.length; i++) {
      const point = points[i]!;
      batch.xyz.push(point.x, point.y, point.z);
      batch.normals.push(normal.x, normal.y, normal.z);
      const tone = typeof shade === 'number' ? shade : shade[i]!;
      if (tint) batch.rgb.push(tone * tint[0], tone * tint[1], tone * tint[2]);
      else batch.rgb.push(tone, tone, tone);
      const v = point.clone().sub(origin);
      if (texel) batch.uv.push(...texel);
      else if (windows) batch.uv.push(point.y / 54, v.dot(horizontal) / 180);
      else batch.uv.push(v.dot(across) / (48 * gauge), v.dot(along) / (64 * gauge));
      if (i > 1) batch.triangles.push(first, first + i - 1, first + i);
    }
  }

  loft(
    finish: Finish,
    angle: number,
    sections: readonly (readonly [radius: number, y: number, width: number, depth: number])[],
    offset = 0,
    lean = 0,
    capped = true,
  ) {
    const corners = [
      [-0.76, 1],
      [0.76, 1],
      [1, 0.65],
      [1, -0.65],
      [0.76, -1],
      [-0.76, -1],
      [-1, -0.65],
      [-1, 0.65],
    ] as const;
    const start = sections[0]![1];
    const loops = sections.map(([r, y, w, d]) =>
      corners.map(
        ([x, z]) => [r + (d * z) / 2, y, offset + lean * (y - start) + (w * x) / 2] as const,
      ),
    );
    const cover = finish === this.paint.cabin ? this.paint.dark : finish;
    if (capped) this.face(cover, angle, loops[0]!, 0.59);
    for (let level = 1; level < loops.length; level++) {
      const bottom = loops[level - 1]!,
        top = loops[level]!;
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        this.face(finish, angle, [bottom[i]!, top[i]!, top[j]!, bottom[j]!], i === 4 ? 0.56 : 1);
      }
    }
    if (capped) this.face(cover, angle, loops.at(-1)!.toReversed());
  }

  skin(finish: Finish, section: readonly Section[], options: Skin = {}) {
    const {
      steps = 96,
      angle = 0,
      arc = turn,
      tiles = 1,
      courses = 1,
      flutes = 0,
      depth = 1.7,
      taper = 0,
    } = options;
    const batch = this.skins.get(finish) ?? new Batch();
    this.skins.set(finish, batch);
    let length = 0;
    const run = section.map(([r, y], i) => {
      if (i > 0) {
        const [r0, y0] = section[i - 1]!;
        length += Math.hypot(r - r0, y - y0);
      }
      return length;
    });
    section.forEach(([radius, y, shade = 1], j) => {
      const [r0, y0] = section[Math.max(0, j - 1)]!;
      const [r1, y1] = section[Math.min(section.length - 1, j + 1)]!;
      const slope = Math.atan2(r1 - r0, y1 - y0);
      const radial = Math.cos(slope),
        vertical = -Math.sin(slope);
      const v = run[j]! / length;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const station = i === steps && arc === turn && !taper ? 0 : u;
        const a = angle + (station - 0.5) * arc * (1 + taper * (v - 0.5));
        const s = Math.sin(a),
          c = Math.cos(a);
        const flute = flutes ? 0.5 + 0.5 * Math.cos(a * flutes) : 0;
        const dent = depth * flute ** 4;
        const r = radius - radial * dent;
        const along =
          -(2 * depth * flutes * flute ** 3 * Math.sin(a * flutes)) / Math.max(1, radius);
        const scale = 1 / Math.hypot(1, along);
        const k = batch.xyz.length / 3;
        batch.xyz.push(
          r * s + (options.center?.x ?? 0),
          y - vertical * dent + (options.center?.y ?? 0),
          -r * c + (options.center?.z ?? 0),
        );
        batch.normals.push(
          (radial * s + along * c) * scale,
          vertical * scale,
          (-radial * c + along * s) * scale,
        );
        const visibility = shade * (options.visibility?.(r, y, a) ?? 1);
        batch.rgb.push(visibility, visibility, visibility);
        if (finish === this.paint.cabin)
          batch.uv.push(
            v * courses + (options.windowOffset?.[0] ?? 0) / 8,
            u * tiles + (options.windowOffset?.[1] ?? 0) / 32,
          );
        else batch.uv.push(u * tiles, v * courses);
        if (i && j) {
          const first = k - steps - 2;
          if (radius > 0) batch.triangles.push(first, k - 1, k);
          if (r0 > 0) batch.triangles.push(first, k, first + 1);
        }
      }
    });
  }

  band(
    finish: Finish,
    radius: number,
    y: number,
    height: number,
    depth = 4,
    steps = Math.max(40, Math.ceil(radius / 8) * 8),
  ) {
    const b = y - height / 2,
      t = y + height / 2;
    const bevel = Math.min(depth * 0.32, height * 0.18);
    const ringSteps = 8 * Math.ceil(Math.PI / (8 * Math.acos(1 - 0.05 / radius)));
    this.skin(
      finish,
      [
        [radius - depth, b, 0.5],
        [radius - bevel, b, 0.85],
        [radius, b + bevel],
        [radius, t - bevel],
        [radius - bevel, t],
        [radius - depth, t, 0.7],
      ],
      { steps: Math.min(steps, ringSteps) },
    );
  }

  private stamp(
    shape: THREE.BufferGeometry,
    finish: Finish,
    at: THREE.Vector3,
    rotation: THREE.Quaternion,
    size: THREE.Vector3,
  ) {
    const byPaint = this.stamps.get(shape) ?? new Map<Finish, THREE.Matrix4[]>();
    if (!this.stamps.has(shape)) this.stamps.set(shape, byPaint);
    const stack = byPaint.get(finish) ?? [];
    stack.push(new THREE.Matrix4().compose(at, rotation, size));
    byPaint.set(finish, stack);
  }

  box(
    finish: Finish,
    angle: number,
    at: Station,
    width: number,
    height: number,
    depth: number,
    tilt = 0,
  ) {
    const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, -angle, 0, 'YXZ'));
    this.stamp(
      this.block,
      finish,
      polar(angle, at),
      rotation,
      new THREE.Vector3(width, height, depth),
    );
  }

  strut(finish: Finish, angle: number, from: Station, to: Station, width: number, depth?: number) {
    const delta = polar(0, to).sub(polar(0, from));
    const size = new THREE.Vector3(width, delta.length(), depth ?? width);
    const rotation = new THREE.Quaternion().setFromUnitVectors(up, delta.normalize());
    rotation.premultiply(new THREE.Quaternion().setFromAxisAngle(up, -angle));
    const at = polar(angle, from).lerp(polar(angle, to), 0.5);
    this.stamp(depth === undefined ? this.tube : this.block, finish, at, rotation, size);
  }

  sphere(finish: Finish, angle: number, at: Station, r: number) {
    this.stamp(
      this.globe,
      finish,
      polar(angle, at),
      new THREE.Quaternion(),
      new THREE.Vector3(r, r, r),
    );
  }

  beacon(angle: number, at: Station, radius: number) {
    this.sphere(this.paint.signal, angle, at, radius);
  }

  private mergeSmallRuns() {
    const point = new THREE.Vector3();
    const normalMatrix = new THREE.Matrix3();
    for (const [shape, finishes] of this.stamps) {
      const pos = shape.getAttribute('position');
      const normal = shape.getAttribute('normal');
      const uv = shape.getAttribute('uv');
      const indices = shape.getIndex();
      if (!indices) continue;
      for (const [finish, stack] of finishes) {
        const batch = this.skins.get(finish);
        if (!batch || pos.count * stack.length > 1900) continue;
        for (const m of stack) {
          const first = batch.xyz.length / 3;
          normalMatrix.getNormalMatrix(m);
          for (let i = 0; i < pos.count; i++) {
            point.fromBufferAttribute(pos, i).applyMatrix4(m);
            batch.xyz.push(point.x, point.y, point.z);
            point.fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix);
            batch.normals.push(point.x, point.y, point.z);
            batch.uv.push(uv.getX(i), uv.getY(i));
            batch.rgb.push(1, 1, 1);
          }
          for (let i = 0; i < indices.count; i++) batch.triangles.push(first + indices.getX(i));
        }
        finishes.delete(finish);
      }
    }
  }

  assemble() {
    this.mergeSmallRuns();

    const exterior = new THREE.Group();
    exterior.name = 'Nadir';
    const add = (mesh: THREE.Mesh, finish: Finish) => {
      mesh.name = finish.name;
      mesh.castShadow = !(finish instanceof THREE.MeshBasicMaterial);
      mesh.receiveShadow = mesh.castShadow;
      exterior.add(mesh);
    };
    for (const [finish, batch] of this.skins) {
      add(new THREE.Mesh(this.bag.track(batch.build()), finish), finish);
    }
    for (const [shape, byPaint] of this.stamps) {
      for (const [finish, stack] of byPaint) {
        const mesh = this.bag.track(new THREE.InstancedMesh(shape, finish, stack.length));
        stack.forEach((transform, i) => mesh.setMatrixAt(i, transform));
        add(mesh, finish);
      }
    }
    return exterior;
  }
}
