import { CanvasTexture, Texture, type Node } from 'three/webgpu';
import {
  dFdx,
  dFdy,
  texture,
  dot,
  float,
  mix,
  modelViewMatrix,
  positionLocal,
  positionViewDirection,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';

import type { VehicleContext } from '@/plugins/sdk';

function interiorMap({ bag }: VehicleContext) {
  if (import.meta.env.SSR) return bag.track(new Texture());
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 1024;
  const paint = canvas.getContext('2d');
  const map = bag.track(new CanvasTexture(canvas));
  map.flipY = false;
  if (!paint) return map;
  paint.fillStyle = '#626262';
  paint.fillRect(0, 0, canvas.width, canvas.height);
  const stop = new AbortController();
  bag.add(() => stop.abort());
  async function load() {
    const response = await fetch(new URL('./ship-gallery.webp', import.meta.url), {
      signal: stop.signal,
    });
    if (!response.ok) return;
    const image = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' });
    if (!bag.isDisposed) {
      paint?.drawImage(image, 0, 0);
      map.needsUpdate = true;
    }
    image.close();
  }
  void load().catch(() => undefined);
  return map;
}

const half = vec2(14.4, 7.6);

function edge(p: Node<'vec2'>) {
  const corner = p.abs().sub(half).add(2.07);
  return float(2.07).sub(corner.max(0).length()).sub(corner.x.max(corner.y).min(0));
}

export function gallery(
  ctx: VehicleContext,
  grid: Node<'vec2'>,
  design: Node<'float'>,
  footprint: Node<'vec2'>,
  near: Node<'float'>,
  face: Node<'float'>,
) {
  const radial = positionLocal.xy.normalize();
  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const slope = vec2(dot(eye.xy, vec2(radial.y, radial.x.negate())), dot(eye.xy, radial)).div(
    face.max(0.11),
  );
  const p = grid.fract().mul(2).sub(1).mul(half);
  const resolution = footprint.x.max(footprint.y);
  const detail = resolution.smoothstep(0.047, 0.21).oneMinus();
  const px = footprint.x.mul(half.x).max(footprint.y.mul(half.y)).max(0.032);
  const pass = (distance: Node<'float'>) => distance.div(px).add(0.5).clamp();
  const outer = edge(p);
  const inner = edge(p.add(slope.mul(1.4)));
  const frame = pass(outer.sub(0.72));
  const clear = frame.min(pass(inner.sub(0.91)));
  const seat = pass(outer.sub(0.27)).sub(frame).mul(detail);
  const jamb = frame.sub(clear);
  const pane = p.x.add(3.6).div(7.2).fract().sub(0.5).abs().mul(7.2);
  const bar = pass(float(0.108).sub(pane)).mul(detail);
  const opening = mix(0.79, clear.mul(bar.oneMinus()), near);

  const until = half.sub(slope.sign().mul(p)).div(slope.abs().max(0.001));
  const z = until.x.min(until.y).min(14.4);
  const hit = p.add(slope.mul(z));
  const mirror = design.mul(16).fract().greaterThan(0.5).select(-1, 1);
  const offset = hit
    .div(half)
    .mul(vec2(mirror, 1))
    .mul(float(0.5).sub(z.div(57.6)));
  const id = design.mul(15.99).floor();
  const tile = vec2(id.mod(4), id.div(4).floor());
  const coord = offset.clamp(-0.486, 0.486).add(0.5).add(tile).mul(0.25);
  const tex = texture(interiorMap(ctx), coord).grad(dFdx(grid).mul(0.18), dFdy(grid).mul(0.18));
  const mezz = p.add(slope.mul(2.4));
  const above = mezz.y.add(5.04);
  const post = mezz.x.div(2.4).fract().sub(0.5).abs().mul(2.4);
  const rails = pass(float(0.045).sub(above.abs())).max(
    pass(float(0.042).sub(post))
      .mul(above.smoothstep(-1.4, -1))
      .mul(above.smoothstep(0, 0.13).oneMinus()),
  );
  const mask = rails.mul(z.smoothstep(2.1, 2.6)).mul(detail);
  const luminance = tex.rgb.mul(tex.rgb).mul(4.65).mul(mask.mul(-0.78).add(1));
  const glow = mix(vec3(0.53), luminance, resolution.smoothstep(0.073, 0.36).oneMinus());
  const reveal = vec3(0.037, 0.047, 0.052)
    .add(seat.mul(0.11))
    .sub(jamb.mul(0.03))
    .add(bar.mul(0.012));
  return { opening, glow, reveal };
}
