import * as T from 'three/webgpu';
import {
  attribute,
  float,
  positionLocal,
  positionWorld,
  uniform,
  vec3,
  vertexColor,
} from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { Parts, rubber, slate, dark, zinc, gun } from './room-parts';
import { anodized, railX as center, railZ as z } from './elevator-model-yard';
import type { ElevatorState } from './elevator-model';
import { carScale, timeScale } from './elevator-ride';
import { guideX, guideZ, guideAngle, stabilizer } from './elevator-model-guide';

export function tethers(ctx: VehicleContext, root: T.Group) {
  const p = new Parts();
  for (const s of [-1, 1]) {
    const x = s * center;
    p.box(dark, [x, 0.5, z], [0.323, 1, 0.114]);
    for (const side of [-1, 1]) {
      p.box(gun, [x + 0.134 * side, 0.5, z], [0.064, 1, 0.123]);
      p.box(zinc, [x + 0.169 * side, 0.5, z], [0.024, 1, 0.133]);
      p.box(rubber, [x + 0.095 * side, 0.5, z], [0.041, 1, 0.117]);
      p.box(slate, [x + 0.071 * side, 0.5, z], [0.011, 1, 0.119]);
      p.box(anodized, [x + 0.042 * side, 0.5, z], [0.013, 1, 0.119]);
      p.box(slate, [x + 0.196 * side, 0.5, z], [0.035, 1, 0.062]);
      p.box(gun, [x + 0.221 * side, 0.5, z], [0.024, 1, 0.086]);
    }
  }
  stabilizer(p);
  const [above] = p.meshes(ctx);
  const skin = ctx.bag.track(
    new T.MeshStandardNodeMaterial({ name: 'Selene · laminated induction track' }),
  );
  const cycle = 16384;
  const offset = uniform(0),
    contrast = uniform(1),
    exposure = uniform(0);
  const along = positionWorld.y.sub(offset);
  const across = positionLocal.x.abs().sub(center).abs();
  const paint = vertexColor().rgb;
  const mark = (stride: number, width: number) => {
    const phase = along.div(stride).add(0.5).fract().sub(0.5).abs().mul(stride);
    const blur = exposure.add(along.fwidth()).add(0.002);
    return float(width)
      .sub(phase)
      .div(blur)
      .add(0.5)
      .clamp()
      .mul(blur.smoothstep(width, width * 5).oneMinus());
  };
  const near = mark(2, 0.044).mul(0.74).add(mark(32, 0.37));
  const resolved = positionWorld.y.abs().smoothstep(24, 165).oneMinus();
  const far = mark(cycle, 1350).mul(resolved);
  const border = across.sub(0.135).abs().smoothstep(0.014, 0.022).oneMinus();
  const lane = across.smoothstep(0.026, 0.036).oneMinus();
  const guide = positionLocal.z.negate().smoothstep(2.6, 2.9);
  const groove = positionLocal.x
    .sub(guideX)
    .mul(Math.cos(guideAngle))
    .sub(positionLocal.z.sub(guideZ).mul(Math.sin(guideAngle)))
    .abs();
  const stripe = near
    .mul(border.add(guide.mul(groove.smoothstep(0.018, 0.027))))
    .add(mark(512, 13).mul(lane))
    .mul(resolved)
    .clamp();
  const pitch = positionWorld.y.div(1.42).sub(offset.div(cycle));
  const light = pitch.fract().sub(0.5).abs().smoothstep(0.042, 0.183).oneMinus();
  const detail = positionWorld.y
    .abs()
    .smoothstep(6, 22)
    .oneMinus()
    .mul(pitch.fwidth().smoothstep(0.07, 0.23).oneMinus())
    .mul(contrast);
  const grooveLight = guide
    .mul(groove.smoothstep(0.009, 0.015).oneMinus())
    .mul(light.mul(detail).mul(0.81).add(0.132));
  const stripeColor = vec3(0.92, 0.366, 0.061).mul(stripe);
  const coat = attribute('finish', 'vec2');
  skin.colorNode = paint.add(stripeColor.mul(0.63));
  skin.metalnessNode = coat.y.mul(stripe.mul(-0.6).add(1));
  skin.roughnessNode = coat.x;
  skin.emissiveNode = paint
    .mul(0.18)
    .add(stripeColor.mul(0.41))
    .add(vec3(0.15, 0.385, 0.5).mul(far).mul(lane).mul(contrast))
    .add(vec3(0.298, 0.848, 1.11).mul(grooveLight));
  const top = above!;
  top.name = skin.name;
  top.material = skin;
  const bottom = new T.Mesh(ctx.bag.track(top.geometry.clone().translate(0, -1, 0)), skin);
  bottom.name = skin.name;
  root.add(top, bottom);
  return (s: ElevatorState) => {
    top.scale.y = 5.5 + s.travel / carScale;
    bottom.scale.y = Math.max(2, (s.altitude - s.lowerAltitude) / carScale + 2);
    offset.value = (s.travel / carScale) % cycle;
    const reduced = ctx.reduceFlashes();
    contrast.value = reduced ? 0 : 1;
    const shutter = reduced ? 0.5 : 1 / 32;
    exposure.value = (Math.abs(s.speed) * timeScale * shutter) / carScale;
  };
}
