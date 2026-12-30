import {
  MathUtils,
  Vector3,
  type BufferGeometry,
  type Material,
  type Group,
  type Mesh,
} from 'three/webgpu';
import { madeBed, pillows, type Panel } from '@/plugins/sdk/deck/linen';
import { Joinery, chalk, type Stock } from './suite-kit';
import { contacts, fitThrow } from './suite-drape';
import { linenColors } from './suite-weave';
import type { ShipContext } from './spec';
import { suites, type Suite } from './suite-plan';

function lining(face: BufferGeometry, cotton: boolean, m: number) {
  const thickness = cotton ? 0.022 : 0.012;
  const back = face.clone();
  const p = back.getAttribute('position'),
    shade = back.getAttribute('thread'),
    uv = back.getAttribute('uv');
  const outer = face.getAttribute('position'),
    normal = face.getAttribute('normal');
  const point = new Vector3(),
    axis = new Vector3(),
    edge = new Vector3(),
    tilt = new Vector3();
  const neighbors = [-1, 1, -m, m, m - 1, 1 - m];
  for (let i = 0; i < p.count; i++) {
    point.fromBufferAttribute(outer, i);
    axis.fromBufferAttribute(normal, i);
    let depth = thickness;
    if (i >= m && i < p.count - m && i % m !== 0 && i % m !== m - 1) {
      for (const step of neighbors) {
        edge.fromBufferAttribute(outer, i + step).sub(point);
        tilt.fromBufferAttribute(normal, i + step).sub(axis);
        if (edge.dot(tilt) > 0)
          depth = Math.min(depth, 0.8 * Math.sqrt(edge.lengthSq() / tilt.lengthSq()));
      }
    }
    point.addScaledVector(axis, -depth);
    p.setXYZ(i, point.x, point.y, point.z);
    shade.setX(i, (cotton ? 0.79 : 0.936) * shade.getX(i));
    uv.setXY(i, uv.getX(i) * 12, uv.getY(i) * 9);
  }
  const index = back.getIndex()!;
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i + 1);
    index.setX(i + 1, index.getX(i + 2));
    index.setX(i + 2, a);
  }
  back.computeVertexNormals();
  return back;
}

function windowCushion(k: Joinery, s: Suite, panels: Panel[]) {
  pillows(
    panels,
    (g) => {
      g.scale(0.693, 1.045, 0.771).rotateX(1.098).rotateY(0.136).translate(-2.51, 0.733, -2.637);
      const p = g.getAttribute('position'),
        color = g.getAttribute('color'),
        uv = g.getAttribute('uv');
      for (let i = 0; i < p.count; i++) {
        const y = Math.max(0.579, p.getY(i));
        const edge = Math.min(uv.getX(i), 0.043 * (panels[2]!.n - 1) - uv.getX(i));
        const band = edge > 0.064 && edge < 0.107 ? 1.55 : 1;
        color.setX(i, color.getX(i) * band * (0.39 + 0.61 * MathUtils.smoothstep(y, 0.58, 0.692)));
        p.setY(i, y);
        uv.setXY(i, uv.getX(i) * 1.43, uv.getY(i) * 1.64);
      }
      g.computeVertexNormals();
      g.setAttribute('thread', color);
      k.add(s.id === 'sky-gate' ? [0x377069, 0.82, 0, 2] : s.accent, g);
    },
    true,
  );
}

function settle(panel: Panel): Panel {
  const { n, m } = panel;
  let xyz = panel.xyz.slice();
  let next = new Float32Array(xyz.length);
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < n; i++) {
      const across = i > 0 && i < n - 1 ? m * 3 : 0;
      for (let j = 0; j < m; j++) {
        const along = j > 0 && j < m - 1 ? 3 : 0;
        const k = (i * m + j) * 3;
        const weight = 0.14 * (1 - MathUtils.smoothstep(xyz[k + 1]!, 0.02, 0.073));
        for (let l = k; l < k + 3; l++) {
          const delta =
            xyz[l + along]! + xyz[l - along]! + xyz[l + across]! + xyz[l - across]! - xyz[l]! * 4;
          next[l] = xyz[l]! + weight * delta;
        }
      }
    }
    [xyz, next] = [next, xyz];
  }
  return { n, m, xyz };
}

export function bedding(
  ctx: Pick<ShipContext, 'id' | 'bag'>,
  panels: Panel[],
  room: Group,
  material: Material,
) {
  const layers = new Joinery();
  const { wool, cotton } = linenColors(ctx.id);
  const prepared = panels.slice();
  prepared[0] = settle(panels[0]!);
  const blanket = fitThrow(prepared[0], panels[1]!);
  prepared[1] = blanket;
  const shade = contacts(blanket);
  madeBed(prepared, (g, fabric) => {
    const p = g.getAttribute('position'),
      uv = g.getAttribute('uv'),
      color = g.getAttribute('color');
    const pitch = fabric === 'wool' ? 2.35 : fabric === 'cotton' ? 4.24 : 4.59;
    const sheet = fabric === 'cotton' ? panels[0]! : blanket;
    const face = fabric !== 'ticking' && p.count === sheet.n * sheet.m;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      let light = color.getX(i);
      if (fabric === 'ticking') {
        const loft = Math.max(0, y - 0.008);
        const h = loft * 0.87 * MathUtils.smoothstep(loft, 0, 0.023);
        p.setY(i, h);
        light *= 0.41 + 0.59 * MathUtils.smoothstep(h, 0.002, 0.085);
      } else if (fabric === 'cotton') {
        const oldBand = 0.72 + 0.28 * MathUtils.smoothstep(Math.abs(z + 0.13), 0.18, 0.39);
        if (p.count === panels[0]!.n * panels[0]!.m) light /= oldBand;
        light = (0.22 + 0.78 * light) * shade(x, y, z);
      } else if (face) {
        light = 0.31 + 0.69 * light;
        const edge = Math.min(i % blanket.m, blanket.m - 1 - (i % blanket.m));
        if (edge === 3 || edge === 5) light *= 0.793;
      } else {
        light = 0.457 + 0.61 * light;
      }
      color.setX(i, light);
      if (face) uv.setXY(i, Math.floor(i / sheet.m) / (sheet.n - 1), (i % sheet.m) / (sheet.m - 1));
      else uv.setXY(i, uv.getX(i) * pitch, uv.getY(i) * pitch);
    }
    if (fabric === 'ticking') g.computeVertexNormals();
    g.setAttribute('thread', color);
    const colorStock = fabric === 'ticking' ? chalk : fabric === 'cotton' ? cotton : wool;
    const hem: Stock = [colorStock[0], colorStock[1], 0, 2];
    g.translate(-2.482, 0.569, 0);
    if (face) layers.add(hem, lining(g, fabric === 'cotton', sheet.m));
    layers.add(face ? colorStock : hem, g);
  });
  windowCushion(layers, suites[ctx.id], panels);
  const bed: Mesh = layers.bake(ctx, room, material, room.name + ' linen')!;
  return bed;
}
