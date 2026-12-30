import * as T from 'three/webgpu';
import { attribute, fwidth, mix, mx_noise_float, positionLocal, vec2, vec3 } from 'three/tsl';
import { proceduralBumpNormal } from '@/plugins/sdk/surface';
import type { ShipContext } from './spec';
import { pedestal } from './bridge-footings';

export function knurledBar(mesh: T.Mesh, ctx: ShipContext) {
  const m = ctx.bag.track(
    new T.MeshStandardNodeMaterial({
      name: 'Bridge · moulded steadying bar',
      color: 0x303135,
      roughness: 0.51,
      envMapIntensity: 0.24,
    }),
  );
  const uv = mesh.geometry.getAttribute('uv');
  const cut = new T.BufferAttribute(new Float32Array(uv.count * 2), 2);
  for (let i = 0; i < uv.count; i++) {
    cut.setXY(i, uv.getX(i) * 26 * 2 * Math.PI, (uv.getY(i) - 0.5) * 734 * pedestal.scale);
  }
  mesh.geometry.setAttribute('barCut', cut);
  mesh.material = m;
  const v = attribute('barCut', 'vec2') as T.Node<'vec2'>;
  const span = v.y.abs().sub(119).abs();
  const band = span.smoothstep(60.4, 61.2).oneMinus();
  const cuff = span.sub(64).abs().smoothstep(0.2, 1.1).oneMinus();
  const pitch = v.y.mul(1.26);
  const groove = pitch.add(v.x).cos().max(pitch.sub(v.x).cos()).smoothstep(0.28, 0.99);
  const scale = fwidth(pitch).max(fwidth(v.x)).smoothstep(1.3, 3.6).oneMinus();
  const cutDepth = band.mul(groove).add(cuff);
  const relief = band.mul(mix(0.51, groove, scale)).add(cuff);
  m.colorNode = vec3(m.color.r, m.color.g, m.color.b).mul(relief.mul(0.39).oneMinus());
  m.roughnessNode = relief.mul(0.2).add(0.44);
  m.normalNode = proceduralBumpNormal(cutDepth.negate(), scale.mul(0.00045));
  return mesh;
}

export function padFinish(ctx: ShipContext) {
  const saddle = ctx.id === 'corona';
  const m = ctx.bag.track(
    new T.MeshStandardNodeMaterial({
      name: 'Bridge · bound wrist rest',
      color: saddle ? 0x71472d : 0x30363d,
      roughness: 0.52,
      envMapIntensity: 0.32,
    }),
  );
  const point = attribute('padCut', 'vec2') as T.Node<'vec2'>;
  const q = point.abs().sub(saddle ? vec2(287, 17) : vec2(134, 25));
  const line = q.max(0).length().add(q.x.max(q.y).min(0)).sub(8);
  const fold = line.abs().smoothstep(0.35, 2.7).oneMinus();
  const width = fwidth(line).mul(0.52).max(0.1);
  const slot = line.add(2.4).abs();
  const seam = slot.sub(0.61).div(width).smoothstep(-1, 1).oneMinus();
  const along = point.x.abs().add(point.y.abs());
  const twist = along.mul(1.54).sin().smoothstep(-0.7, -0.29);
  const stitch = seam.mul(mix(twist, 0.65, width.smoothstep(0.5, 1.1)));
  const grain = mx_noise_float(positionLocal.mul(593));
  const fine = fwidth(positionLocal).length().smoothstep(0.00062, 0.0021).oneMinus();
  const stipple = grain.mul(fine);
  const dubbin = line.smoothstep(-1, 4).mul(line.smoothstep(5, 13).oneMinus());
  const hide = vec3(m.color.r, m.color.g, m.color.b)
    .mul(stipple.mul(0.11).add(1))
    .mul(fold.mul(0.69).oneMinus());
  m.colorNode = mix(hide, saddle ? vec3(0.54, 0.32, 0.16) : vec3(0.23, 0.21, 0.18), stitch);
  m.roughnessNode = dubbin.mul(-0.14).add(0.51).add(stipple.mul(0.063)).add(fold.mul(0.24));
  const cord = slot.smoothstep(0.05, 0.75).oneMinus().mul(twist);
  const relief = grain.mul(0.141).add(cord.mul(0.38)).sub(fold);
  m.normalNode = proceduralBumpNormal(relief, fine.mul(0.00058).add(0.00022));
  return m;
}

export function binding(mesh: T.Mesh, curved = false) {
  const g = mesh.geometry;
  const p = g.getAttribute('position');
  const cut = new T.BufferAttribute(new Float32Array(p.count * 2), 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const crown = curved ? (10 - 31 * (x / 559) ** 2) * 1.66 : 0;
    cut.setXY(i, pedestal.scale * x, pedestal.scale * (p.getZ(i) - crown));
  }
  g.setAttribute('padCut', cut);
  return mesh;
}
