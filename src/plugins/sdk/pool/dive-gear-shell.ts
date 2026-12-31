import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  Vector3,
  type Material,
  type Object3D,
} from 'three/webgpu';

import type { GearContext } from './dive-gear';

export const point = (x: number, y: number, z: number) => new Vector3(x, y, z);
export type Point = Vector3;
type Tone = number | ((i: number, j: number) => number);

export class Shell {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly tex: number[] = [];
  private readonly faces: number[] = [];
  private readonly swatch = new Color();

  loft(count: number, rows: number, at: (i: number, j: number) => Point, tint: Tone, flip = false) {
    const base = this.positions.length / 3;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < count; i++) {
        const p = at(i, j);
        this.positions.push(p.x / 1000, p.y / 1000, p.z / 1000);
        this.tex.push(i / count, j / (rows - 1));
        const color = this.swatch.setHex(typeof tint === 'number' ? tint : tint(i, j));
        this.colors.push(color.r, color.g, color.b);
        if (!j) continue;
        const a = base + (j - 1) * count + i;
        const b = base + (j - 1) * count + ((i + 1) % count);
        const c = b + count,
          d = a + count;
        if (flip) this.faces.push(a, d, b, b, d, c);
        else this.faces.push(a, b, d, b, c, d);
      }
    }
  }

  cap(loop: Point[], center: Point, tint: number, flip = false) {
    const color = this.swatch.setHex(tint);
    const base = this.positions.length / 3;
    for (const p of [center, ...loop]) {
      this.positions.push(p.x / 1000, p.y / 1000, p.z / 1000);
      this.tex.push((p.x - center.x) / 80 + 0.5, (p.z - center.z) / 80 + 0.5);
      this.colors.push(color.r, color.g, color.b);
    }
    for (let i = 0; i < loop.length; i++) {
      const a = base + i + 1,
        b = base + ((i + 1) % loop.length) + 1;
      if (flip) this.faces.push(base, b, a);
      else this.faces.push(base, a, b);
    }
  }

  attach(ctx: GearContext, parent: Object3D, finish: Material, name: string) {
    const geo = ctx.bag.track(new BufferGeometry());
    geo.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    geo.setAttribute('uv', new Float32BufferAttribute(this.tex, 2));
    geo.setIndex(this.faces);
    geo.computeVertexNormals();
    const mesh = new Mesh(geo, finish);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
}
