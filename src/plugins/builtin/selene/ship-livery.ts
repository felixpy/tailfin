import { CanvasTexture, SRGBColorSpace } from 'three/webgpu';
import { mix, positionLocal, texture, vec2, vec3 } from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { shipNames } from '@/plugins/sdk/orbital-names';

export function registry(ctx: VehicleContext) {
  if (typeof document === 'undefined') return vec3(1);
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 192;
  const c = canvas.getContext('2d');
  if (!c) return vec3(1);
  c.fillStyle = '#fff';
  c.fillRect(0, 0, 768, 192);
  c.fillStyle = '#c35329';
  c.beginPath();
  c.arc(131, 95, 66, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#fff';
  c.beginPath();
  c.arc(157, 79, 55, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#35404a';
  c.beginPath();
  c.arc(163, 77, 14, 0, Math.PI * 2);
  c.fill();
  c.font = '900 151px Helvetica Neue, Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.fillText(shipNames.selene.code, 474, 150, 470);
  const map = ctx.bag.track(new CanvasTexture(canvas));
  map.name = 'Selene · hull identifier';
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const p = positionLocal;
  const flip = p.x.greaterThan(0).select(-1, 1);
  const st = vec2(p.z.add(7970).mul(flip).div(665), p.y.sub(565).div(166));
  const stamp = texture(map, st.add(0.5));
  const valid = st.x
    .abs()
    .max(st.y.abs())
    .smoothstep(0.444, 0.5)
    .oneMinus()
    .mul(p.x.abs().smoothstep(1430, 1480));
  return mix(vec3(1), stamp.rgb, valid);
}
