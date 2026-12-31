import * as THREE from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';
import { cabinFinish } from './room-finish';

export type V = readonly [number, number, number];
export type Coating = readonly [color: number, roughness: number, metal: number];
export type Paint = Coating | number;
export const rubber: Coating = [0x11171c, 0.79, 0.08];
export const shadow: Coating = [0x06080a, 0.86, 0.02];
export const zinc: Coating = [0x96a6a9, 0.24, 0.81];
export const gun: Coating = [0x485863, 0.33, 0.63];
export const dark: Coating = [0x293339, 0.47, 0.34];
export const slate: Coating = [0x586973, 0.43, 0.36];
export const bone: Coating = [0xb2afa1, 0.47, 0.27];
export const orange: Coating = [0xdd5829, 0.4, 0.21];
export const ochre: Coating = [0xe6a241, 0.43, 0.25];
export const warm: Coating = [0xff884d, -2.8, 0];
export const amber: Coating = [0xff491d, -2.1, 0];
export const aqua: Coating = [0x6de9ff, -2.45, 0];
export const pearl: Coating = [0xd8fcff, -2.8, 0];

const axisY = new THREE.Vector3(0, 1, 0);
const zero: V = [0, 0, 0];

class Batch {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly surface: number[] = [];
  private readonly color: number[] = [];
  private readonly indices: number[] = [];
  add(g: THREE.BufferGeometry, [color, rough, metal]: Coating, wear?: Float32Array) {
    const p = g.getAttribute('position');
    const normal = g.getAttribute('normal');
    const uvs = g.getAttribute('uv');
    const c = new THREE.Color(color);
    if (rough < 0) c.multiplyScalar(-rough);
    const offset = this.position.length / 3;
    for (let i = 0; i < p.count; i++) {
      this.position.push(p.getX(i), p.getY(i), p.getZ(i));
      this.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      this.uv.push(uvs.getX(i), uvs.getY(i));
      const edge = metal > 0.13 ? (wear?.[i] ?? 0) : 0;
      this.surface.push(rough - edge * 0.22, metal + edge * 0.48);
      this.color.push(c.r + edge * 0.09, c.g + edge * 0.086, c.b + edge * 0.082);
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) this.indices.push(offset + g.index.getX(i));
    } else {
      for (let i = 0; i < p.count; i++) this.indices.push(offset + i);
    }
    g.dispose();
  }
  mesh(ctx: VehicleContext, material: THREE.Material) {
    const geometry = ctx.bag.track(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geometry.setAttribute('finish', new THREE.Float32BufferAttribute(this.surface, 2));
    geometry.setIndex(this.indices);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = material.name;
    return mesh;
  }
}

export function cabinPanel(center: V, size: V, bevel = 0, rotation: V = zero) {
  const [x, y, z] = size;
  const radius = Math.min(x * 0.49, y * 0.49, z * 0.49, bevel);
  const g = radius ? new THREE.BoxGeometry(1, 1, 1, 3, 3, 3) : new THREE.BoxGeometry(x, y, z);
  const normal = g.getAttribute('normal');
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  const offset = 7.1 * center[1] + 2.3 * center[0] - center[2];
  const wear = radius ? new Float32Array(p.count) : undefined;
  for (let i = 0; i < p.count; i++) {
    const side = normal.getX(i) !== 0,
      top = normal.getY(i) !== 0;
    if (wear) {
      const a = p.getX(i),
        b = p.getY(i),
        c = p.getZ(i);
      const nx = Math.round(a * 2),
        ny = Math.round(b * 2),
        nz = Math.round(c * 2);
      const inverse = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      wear[i] = (1 - inverse) * (0.57 + 0.35 * Math.cos(offset * 7 + a * 5 + c * 9 + b * 6));
      normal.setXYZ(i, nx * inverse, ny * inverse, nz * inverse);
      p.setXYZ(
        i,
        Math.sign(a) * (x * 0.5 - radius) + nx * inverse * radius,
        Math.sign(b) * (y * 0.5 - radius) + ny * inverse * radius,
        Math.sign(c) * (z * 0.5 - radius) + nz * inverse * radius,
      );
    }
    const u = side ? p.getZ(i) : p.getX(i);
    const v = top ? p.getZ(i) : p.getY(i);
    uv.setXY(i, 1.3 * u + offset, 1.3 * v - offset);
  }
  if (rotation[0]) g.rotateX(rotation[0]);
  if (rotation[1]) g.rotateY(rotation[1]);
  if (rotation[2]) g.rotateZ(rotation[2]);
  g.translate(...center);
  return { g, wear };
}

export class Parts {
  private readonly lit = new Batch();
  private readonly solid = new Batch();

  add(paint: Paint, g: THREE.BufferGeometry, wear?: Float32Array) {
    const coat: Coating = typeof paint === 'number' ? [paint, 0.43, 0.29] : paint;
    const target = coat[1] < 0 ? this.lit : this.solid;
    target.add(g, coat, wear);
  }
  box(paint: Paint, center: V, size: V, bevel = 0, rotation: V = zero) {
    const { g, wear } = cabinPanel(center, size, bevel, rotation);
    this.add(paint, g, wear);
  }

  rod(paint: Paint, a: V, b: V, radius: number, sides = 10) {
    const start = new THREE.Vector3(...a);
    const end = new THREE.Vector3(...b);
    const dir = end.clone().sub(start);
    const length = dir.length();
    const g = new THREE.CylinderGeometry(radius, radius, length, sides);
    const normal = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      const cap = Math.abs(normal.getY(i)) > 0.5;
      const u = uv.getX(i) * (cap ? 2 * radius : 2 * Math.PI * radius);
      const v = uv.getY(i) * (cap ? 2 * radius : length);
      uv.setXY(i, 1.3 * u + start.x, 1.3 * v + start.y);
    }
    const center = start.lerp(end, 0.5);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(axisY, dir.normalize()));
    this.add(paint, g.translate(center.x, center.y, center.z));
  }
  wire(paint: Paint, path: V[], radius: number, sides = 7) {
    const curve = new THREE.CatmullRomCurve3(path.map((v) => new THREE.Vector3(...v)));
    const g = new THREE.TubeGeometry(curve, path.length * 4, radius, sides, false);
    const uv = g.getAttribute('uv');
    const length = curve.getLength();
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * length * 1.3, uv.getY(i) * 2.6 * Math.PI * radius);
    }
    this.add(paint, g);
  }

  meshes(ctx: VehicleContext) {
    const lit = ctx.bag.track(
      new THREE.MeshBasicMaterial({
        name: 'Selene · fluorescent tubes and telltales',
        vertexColors: true,
      }),
    );
    return [this.solid.mesh(ctx, cabinFinish(ctx)), this.lit.mesh(ctx, lit)];
  }
}
