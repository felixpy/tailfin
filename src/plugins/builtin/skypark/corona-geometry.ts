import * as THREE from 'three/webgpu';
import type { ShipContext } from './spec';

export const tau = 2 * Math.PI;
export const pitch = tau / 32;
export const nacelleAngle = (i: number) => (i * 4 + 2) * pitch;

export function radial(a: number, radius: number, height: number, x = 0) {
  const s = Math.sin(a);
  const c = Math.cos(a);
  return new THREE.Vector3(s * radius + c * x, height, -c * radius + s * x);
}

type Paint = number | THREE.Color;
type Texel = readonly [number, number];
export function tone(tint: Paint, amount = 1) {
  return new THREE.Color(tint).multiplyScalar(amount);
}

const start = 512;

function grow(buffer: Float32Array) {
  const next = new Float32Array(buffer.length * 2);
  next.set(buffer);
  return next;
}

export class Skin {
  private positions = new Float32Array(start * 3);
  private normals = new Float32Array(start * 3);
  private colours: Float32Array | Uint8Array;
  private uv?: Float32Array;
  private readonly packed: boolean;
  private readonly indices: number[] = [];
  private count = 0;
  private readonly across = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();
  private readonly paint = new THREE.Color();
  private lastTint = -1;

  private readonly lightVector = new THREE.Vector3();
  lamps: readonly THREE.Vector3[] = [];

  constructor(
    readonly finish: THREE.Material,
    { packed = false, mapped = false } = {},
  ) {
    this.packed = packed;
    this.colours = packed ? new Uint8Array(start * 4) : new Float32Array(start * 3);
    if (mapped) this.uv = new Float32Array(start * 2);
  }

  private reserve() {
    this.positions = grow(this.positions);
    this.normals = grow(this.normals);
    if (this.uv) this.uv = grow(this.uv);
    if (this.colours instanceof Uint8Array) {
      const next = new Uint8Array(this.colours.length * 2);
      next.set(this.colours);
      this.colours = next;
    } else this.colours = grow(this.colours);
  }

  private irradiance(p: THREE.Vector3, n: THREE.Vector3) {
    let energy = 0.066 * Math.min(1, Math.max(0, (-p.y - 10) / 10)) * (0.63 - 0.37 * n.y);
    for (const lamp of this.lamps) {
      const dir = this.lightVector.subVectors(lamp, p);
      const d2 = dir.lengthSq();
      if (d2 > 10000) continue;
      const cosine = Math.max(0, dir.dot(n) / Math.sqrt(d2 + 1));
      energy += (((0.15 + 0.85 * cosine) * 154) / (d2 + 152)) * (1 - d2 / 10000) ** 2;
    }
    return Math.min(1.1, energy);
  }

  vertex(p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color, u: number, v: number) {
    const id = this.count++;
    const k = id * 3;
    if (k === this.positions.length) this.reserve();
    this.positions[k] = p.x;
    this.positions[k + 1] = p.y;
    this.positions[k + 2] = p.z;
    this.normals[k] = n.x;
    this.normals[k + 1] = n.y;
    this.normals[k + 2] = n.z;
    const colour = this.colours;
    if (this.packed) {
      const t = id * 4;
      colour[t] = Math.min(255, Math.round(Math.sqrt(c.r) * 255));
      colour[t + 1] = Math.min(255, Math.round(Math.sqrt(c.g) * 255));
      colour[t + 2] = Math.min(255, Math.round(Math.sqrt(c.b) * 255));
      colour[t + 3] = Math.round(this.irradiance(p, n) * 230);
    } else {
      colour[k] = c.r;
      colour[k + 1] = c.g;
      colour[k + 2] = c.b;
    }
    if (this.uv) {
      this.uv[id * 2] = u;
      this.uv[id * 2 + 1] = v;
    }
    return id;
  }

  quad(a: number, b: number, c: number, d: number) {
    this.indices.push(a, b, c, c, b, d);
  }

  strip(i: number) {
    this.quad(i, i + 2, i + 1, i + 3);
  }

  face(
    tint: Paint,
    points: THREE.Vector3[],
    shade?: readonly number[],
    mapping?: readonly Texel[],
  ) {
    const across = this.across.subVectors(points[1]!, points[0]!);
    const along = this.along.subVectors(points[2]!, points[0]!);
    const normal = this.normal.crossVectors(across, along).normalize();
    if (typeof tint === 'number' && tint !== this.lastTint) {
      this.paint.setHex(tint);
      this.lastTint = tint;
    }
    const c = typeof tint === 'number' ? this.paint : tint;
    if (this.uv && !mapping) along.crossVectors(normal, across.normalize());
    const base = this.count;
    for (let i = 0; i < points.length; i++) {
      const p = points[i]!;
      this.vertex(
        p,
        normal,
        shade ? tone(c, shade[i]) : c,
        mapping?.[i]?.[0] ?? (this.uv ? p.dot(across) / 68 : 0),
        mapping?.[i]?.[1] ?? (this.uv ? p.dot(along) / 34 : 0),
      );
      if (i > 1) this.indices.push(base, base + i - 1, base + i);
    }
  }

  geometry({ bag }: ShipContext, instanced = false) {
    const g = bag.track(new THREE.BufferGeometry());
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(this.positions.subarray(0, this.count * 3), 3),
    );
    g.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(this.normals.subarray(0, this.count * 3), 3),
    );
    if (this.packed) {
      if (instanced) for (let i = 3; i < this.count * 4; i += 4) this.colours[i] = 14;
      g.setAttribute(
        'color',
        new THREE.Uint8BufferAttribute(this.colours.subarray(0, this.count * 4), 4, true),
      );
    } else
      g.setAttribute(
        'color',
        new THREE.Float32BufferAttribute(this.colours.subarray(0, this.count * 3), 3),
      );
    if (this.uv)
      g.setAttribute(
        'uv',
        new THREE.Float32BufferAttribute(this.uv.subarray(0, this.count * 2), 2),
      );
    g.setIndex(this.indices);
    if (this.finish instanceof THREE.MeshPhysicalNodeMaterial && this.finish.anisotropy) {
      g.computeTangents();
    }
    return g;
  }

  attach(ctx: ShipContext, root: THREE.Group, cast = true) {
    if (!this.indices.length) return;
    const m = new THREE.Mesh(this.geometry(ctx), this.finish);
    m.name = this.finish.name;
    m.castShadow = cast;
    m.receiveShadow = true;
    root.add(m);
  }
}

export type Section = readonly [radius: number, height: number, shade?: number];
interface Sweep {
  smooth?: boolean;
  axisZ?: boolean;
  offset?: THREE.Vector3;
  u?: number;
  v?: number;
  shiftV?: number;
}

export function sweep(
  surface: Skin,
  tint: Paint,
  section: readonly Section[],
  angle = 0,
  length = tau,
  steps = 320,
  options: Sweep = {},
) {
  const normals: THREE.Vector2[] = [];
  let distance = 0;
  const profile = section.map(([r, h, shade], i) => {
    if (i) {
      const [r0, h0] = section[i - 1]!;
      const n = new THREE.Vector2(h0 - h, r - r0);
      distance += n.length();
      normals.push(n.normalize());
    }
    return { r, h, c: tone(tint, shade), t: distance };
  });
  function point(a: number, r: number, h: number) {
    const p = radial(a, r, h);
    if (options.axisZ) p.set(p.x, p.z, -p.y);
    return p;
  }
  const at = (a: number, r: number, h: number) => {
    const p = point(a, r, h);
    return options.offset ? p.add(options.offset) : p;
  };
  const dv = (options.v ?? 1) / distance;
  const row = (k: number, n: THREE.Vector2) => {
    const p = profile[k]!;
    const v = (options.shiftV ?? 0) + dv * p.t;
    let end = 0;
    for (let i = 0; i <= steps; i++) {
      const a = angle + length * (i / steps);
      const u = (options.u ?? 1) * (i / steps);
      end = surface.vertex(at(a, p.r, p.h), point(a, n.x, n.y), p.c, u, v);
    }
    return end - steps;
  };
  let last = -1;
  for (let k = 0; k < normals.length; k++) {
    const n = normals[k]!;
    const outgoing =
      options.smooth && normals[k + 1]
        ? n
            .clone()
            .add(normals[k + 1]!)
            .normalize()
        : n;
    const first = options.smooth && k ? last : row(k, n);
    last = row(k + 1, outgoing);
    for (let i = 0; i < steps; i++) surface.quad(first + i, first + i + 1, last + i, last + i + 1);
  }
}

type Layer = readonly [distance: number, width: number, height: number, bevel: number];
export type CasingMap = (section: Layer, corner: number, face: number) => Texel;

export function casing(
  surface: Skin,
  tint: Paint,
  angle: number,
  x: number,
  y: number,
  layers: readonly Layer[],
  panels?: CasingMap,
) {
  const edges = layers.map(([r, w, h, t]) => {
    const a = w / 2;
    const b = h / 2;
    const path = [
      [-a + t, b],
      [a - t, b],
      [a, b - t],
      [a, t - b],
      [a - t, -b],
      [t - a, -b],
      [-a, t - b],
      [-a, b - t],
    ] as const;
    return path.map(([dx, dy]) => radial(angle, r, y + dy, x + dx));
  });
  for (let k = 1; k < edges.length; k++) {
    const p = edges[k - 1]!;
    const q = edges[k]!;
    for (let i = 0; i < p.length; i++) {
      const j = (i + 1) % p.length;
      const mapping = panels && [
        panels(layers[k - 1]!, i, i),
        panels(layers[k - 1]!, j, i),
        panels(layers[k]!, j, i),
        panels(layers[k]!, i, i),
      ];
      surface.face(tint, [p[i]!, p[j]!, q[j]!, q[i]!], undefined, mapping);
    }
  }
  surface.face(tint, edges[0]!.toReversed());
  surface.face(tint, edges.at(-1)!);
}
