import * as THREE from 'three/webgpu';
import { fwidth, vec2 } from 'three/tsl';

export function fasteners(uv: THREE.Node<'vec2'>, width: number, height: number) {
  const grid = vec2(width, height);
  const along = uv.fract().mul(grid);
  const outer = uv.add(0.5).fract().sub(0.5).mul(grid);
  const inner = along.sub(vec2(along.y.greaterThan(234).select(502, 269), 234));
  const seam = vec2(
    outer.x.abs().lessThan(inner.x.abs()).select(outer.x, inner.x),
    outer.y.abs().lessThan(inner.y.abs()).select(outer.y, inner.y),
  );
  const vertical = seam.x.abs().lessThan(seam.y.abs());
  const center = seam.sub(seam.sign().mul(5));
  const pitch = along.mod(33).sub(16);
  const offset = vertical.select(vec2(center.x, pitch.y), vec2(pitch.x, center.y));
  const radius = offset.length();
  const px = fwidth(uv.mul(grid)).length().mul(0.7).max(0.045);
  const weight = px.smoothstep(1.05, 3.2).oneMinus();
  const ring = (r: number) => radius.sub(r).div(px).smoothstep(-0.5, 0.5).oneMinus();
  const footprint = ring(0.92).mul(weight);
  const metal = ring(0.69).sub(ring(0.207)).mul(weight);
  const bevel = offset.mul(ring(0.74).sub(ring(0.39)).mul(weight)).mul(0.342);
  return { footprint, metal, bevel };
}
