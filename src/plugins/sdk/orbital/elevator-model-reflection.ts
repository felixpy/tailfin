import type { Node } from 'three/webgpu';
import {
  attribute,
  float,
  mix,
  normalLocal,
  positionLocal,
  reflect,
  step,
  texture,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { enamel } from './room-finish';
import { backPanel, doorSkin, observationPort, pull } from './elevator-model-trim';

type F = Node<'float'>;
type V = Node<'vec3'>;
export interface WindowLight {
  limb: Node<'vec2'>;
  opening: F;
}

export function cabinRadiance(origin: V, direction: V, rough: F, sheet: F, windows: WindowLight) {
  const limits = mix(vec3(-2.126, 0, -2.177), vec3(2.126, 2.819, 2.35), step(vec3(0), direction));
  const span = limits.sub(origin).abs().div(direction.abs().max(0.0001));
  const distance = span.x.min(span.y).min(span.z);
  const hit = origin.add(direction.mul(distance)).toVar();
  const spread = rough.pow2().mul(distance).mul(0.93).add(0.025);
  const across = spread.mul(sheet.mul(0.46).add(1));
  const above = spread.mul(sheet.mul(-0.22).add(1));
  const fade = (delta: F, width: F) => delta.div(width).smoothstep(-1, 1);
  const inside = (delta: F, half: number, width: F) =>
    fade(delta.abs().sub(half), width).oneMinus();

  const rear = fade(hit.z.add(1.698), spread).oneMinus();
  const screen = inside(hit.x, backPanel.width / 2, across)
    .mul(inside(hit.y.sub(backPanel.y), backPanel.height / 2, above))
    .mul(rear);
  const side = hit.x.abs().smoothstep(2.033, 2.126);
  const wainscot = fade(hit.y.sub(0.943), above).max(side);
  const lining = mix(vec3(0.101, 0.06, 0.036), vec3(0.341, 0.303, 0.249), wainscot);
  const { limb, opening } = windows;
  const gap = opening.mul(observationPort.stroke).min(observationPort.halfWidth);
  const aperture = fade(hit.z.sub(observationPort.z).abs().sub(gap), across)
    .oneMinus()
    .mul(gap.smoothstep(0, 0.035))
    .mul(inside(hit.y.sub(observationPort.y), observationPort.halfHeight, above))
    .mul(side);
  const sky = mix(
    vec3(0.003, 0.005, 0.009),
    vec3(0.159, 0.328, 0.558),
    limb.x.smoothstep(-0.189, -0.061),
  );
  const horizon = fade(direction.y.sub(limb.x), rough.pow2().add(0.039));
  const daylight = mix(vec3(0.218, 0.307, 0.392), sky, horizon).mul(limb.y);
  const wall = mix(lining.mul(screen.mul(-0.78).add(1)), daylight, aperture);
  const cap = fade(hit.y.sub(2.64), above);
  const foot = fade(hit.y.sub(0.172).add(side.mul(0.096)), above).oneMinus();
  const floor = mix(wall, vec3(0.043, 0.04, 0.04), foot);
  return mix(floor, vec3(0.52, 0.454, 0.361), cap);
}

export function cabinReflection(
  ctx: VehicleContext,
  p: V,
  ray: V,
  paint: V,
  metal: F,
  windows: WindowLight,
) {
  const stock = attribute('finish', 'vec2');
  const n = normalLocal.normalize();
  const handle = positionLocal.x.abs().sub(pull.x);
  const dy = p.y.sub(pull.y);
  const sheet = p.z
    .sub(doorSkin.front)
    .abs()
    .smoothstep(0.0006, 0.0021)
    .oneMinus()
    .mul(n.z.negate().smoothstep(0.92, 0.99))
    .mul(metal);
  const plate = p.z
    .sub(1.8595)
    .abs()
    .smoothstep(0.0005, 0.002)
    .oneMinus()
    .mul(p.y.smoothstep(0.222, 0.25).oneMinus());
  const cut = texture(enamel(ctx).value, uv().mul(vec2(0.076, 0.731)));
  const flake = cut.g.sub(0.5);
  const roll = cut.r.sub(0.75).mul(0.039).add(cut.a.sub(0.5).mul(0.104));
  const reach = handle
    .abs()
    .sub(0.058)
    .max(0)
    .pow2()
    .add(dy.abs().sub(0.123).max(0).pow2())
    .smoothstep(0.001, 0.021)
    .oneMinus();
  const polish = reach.mul(sheet).mul(cut.r).mul(0.074);
  const rough = stock.x
    .add(flake.mul(0.218))
    .sub(polish)
    .add(plate.mul(cut.b).mul(0.094))
    .clamp(0.208, 0.88);
  const view = n.mul(ray.dot(n).mul(2)).sub(ray);
  const normal = n.add(vec3(roll.mul(sheet), roll.mul(plate), 0)).normalize();
  const direction = reflect(view.negate(), normal);
  const facing = normal.dot(view).clamp();
  const base = mix(vec3(0.037), paint, metal);
  const fresnel = mix(base, vec3(0.92), facing.oneMinus().pow(5));
  const bounced = cabinRadiance(p, direction, rough, sheet, windows);
  return bounced.mul(fresnel).mul(rough.mul(-0.49).add(1));
}

export function doorContact(p: V) {
  const sheet = p.z.sub(doorSkin.front).abs().smoothstep(0.004, 0.037).oneMinus();
  const edge = positionLocal.x.abs().sub(doorSkin.center).abs();
  const fold = float(doorSkin.width / 2)
    .sub(edge)
    .min(float(doorSkin.height / 2).sub(p.y.sub(1.204).abs()));
  const reveal = fold.abs().smoothstep(0.001, 0.012).oneMinus().mul(0.29);
  const jamb = p.x.abs().smoothstep(0.631, 0.757).mul(0.55);
  const sill = p.y.sub(0.224).abs().smoothstep(0, 0.025).oneMinus().mul(0.26);
  const recess = reveal.max(jamb).max(sill).mul(sheet);
  const socket = p.x
    .abs()
    .sub(1.624)
    .pow2()
    .add(p.y.sub(1.149).abs().sub(0.363).pow2())
    .smoothstep(0.046 ** 2, 0.095 ** 2)
    .oneMinus()
    .mul(p.z.sub(1.701).abs().smoothstep(0.001, 0.023).oneMinus());
  return recess.max(socket.mul(0.56)).oneMinus();
}
