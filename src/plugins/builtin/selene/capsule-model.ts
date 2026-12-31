import * as T from 'three/webgpu';
import {
  attribute,
  atan,
  float,
  normalLocal,
  texture,
  mix,
  positionLocal,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { Parts } from '@/plugins/sdk/orbital/room-parts';
import { panelFinish, planetLight } from '@/plugins/sdk/orbital/capsule-model-coating';
import { shell, tau } from '@/plugins/sdk/orbital/capsule-model-skin';
import { exterior } from './capsule-model-body';
import {
  canopyLamps,
  capsuleGlass,
  consoleAnchor,
  consolePitch,
  interior,
  portClearance,
} from './capsule-model-cabin';
import { instruments } from './capsule-model-display';
import { stenciling } from './capsule-model-stencil';
import { thermalField } from './capsule-plasma';
import { createCapsuleDock } from './capsule-dock';

export interface CapsuleReadings {
  elapsed: number;
  heat: number;
  chute: number;
  thrust: number;
  landed: boolean;
  altitude: number;
  speed: number;
  sink?: number;
  course?: number;
  landingSpeed?: number;
  range: number;
  offsetX: number;
  offsetZ: number;
}

function thermalLayer(shield: boolean) {
  const p = positionLocal;
  const coords = shield
    ? p.xz.mul(5.7)
    : vec2(atan(p.x, p.z).mul(56 / tau), p.y.mul(5.47).add(0.38));
  const uv = coords.fract();
  const dist = uv.sub(0.5).abs().negate().add(0.5);
  const edge = dist.x.min(dist.y);
  const aa = coords.fwidth().length().max(0.001);
  const resolved = aa.smoothstep(0.088, 0.58).oneMinus();
  const seam = edge.sub(0.011).div(aa).add(0.5).clamp().oneMinus();
  const shoulder = edge.sub(0.028).div(aa.add(0.015)).add(0.5).clamp().oneMinus().sub(seam);
  const sample = coords.floor().dot(vec2(14.729, 5.279)).sin().mul(563.7).fract();
  return sample
    .sub(0.5)
    .mul(0.134)
    .sub(seam.mul(0.41))
    .add(shoulder.mul(0.11))
    .mul(resolved)
    .add(0.927);
}

function finishCabin(ctx: VehicleContext, heat: T.Node<'float'>, limb: T.Node<'vec2'>) {
  const { mat, paint, metal, strip, ray, earth } = panelFinish(
    ctx,
    'Selene · descent module lining',
    { center: consoleAnchor, pitch: consolePitch },
  );
  const p = positionLocal,
    n = normalLocal.normalize();
  const offset = p.sub(vec3(...consoleAnchor));
  const y = offset.y.mul(Math.cos(consolePitch)).add(offset.z.mul(Math.sin(consolePitch)));
  const z = offset.z.mul(Math.cos(consolePitch)).sub(offset.y.mul(Math.sin(consolePitch)));
  const x = p.x.abs();
  const falloff = z.pow2().add(y.abs().sub(0.086).max(0).pow2()).add(x.sub(0.338).max(0).pow2());
  const nav = vec3(0.034, 0.165, 0.243)
    .mul(float(0.013).div(falloff.add(0.009)))
    .mul(z.smoothstep(-0.05, 0.013));
  const knob = vec2(x.sub(0.444).abs().sub(0.038), y.add(0.009)).length().sub(0.034);
  const bezel = x.sub(0.339).max(y.abs().sub(0.086));
  const consoleShade = knob
    .min(bezel)
    .smoothstep(-0.004, 0.019)
    .oneMinus()
    .mul(z.abs().smoothstep(0.005, 0.016).oneMinus());
  const gap = portClearance().add(0.142).abs();
  const seal = gap
    .smoothstep(0, 0.046)
    .oneMinus()
    .mul(p.xz.length().add(p.y.mul(0.4)).smoothstep(1.52, 1.566));
  const corner = p.y
    .add(1.163)
    .min(p.y.negate().add(1.25))
    .add(n.y.abs().mul(0.19))
    .smoothstep(-0.02, 0.17)
    .oneMinus();
  const shade = consoleShade.mul(0.69).max(seal.mul(0.32)).max(corner.mul(0.42)).oneMinus();
  const overhead = vec3(0.92, 0.78, 0.61).mul(n.y.mul(0.3).add(0.48)).mul(p.y.mul(0.2).add(0.85));
  const rim = vec3(0.18, 0.29, 0.46).mul(n.z.mul(-0.58).add(0.69));
  const reflection = vec3(1.21, 0.234, 0.063).mul(heat.pow2()).mul(n.z.negate().mul(0.56).add(0.6));
  let light = overhead.mul(0.61).add(rim).add(nav).add(reflection);
  const forward = ray.z.negate();
  const run = p.z
    .add(1.59)
    .add(p.y.mul(-0.4))
    .div(forward.add(ray.y.mul(0.4)).max(0.05));
  const through = p.add(ray.mul(run));
  const bounds = through.x.abs().sub(0.8).max(through.y.sub(0.16).abs().sub(0.402));
  const aperture = bounds
    .smoothstep(-0.11, 0.086)
    .oneMinus()
    .mul(run.smoothstep(-0.02, 0.12))
    .mul(forward.smoothstep(0.08, 0.42));
  let spec = earth(limb).mul(aperture);
  for (const { center, axis, color } of canopyLamps) {
    const delta = vec3(...center).sub(p);
    const arm = vec3(...axis);
    const diff = delta.sub(arm.mul(delta.dot(arm).clamp(-0.165, 0.165)));
    const irradiance = diff.dot(n).max(0).mul(0.011).div(diff.dot(diff).add(0.024).pow(1.5));
    light = light.add(vec3(...color).mul(irradiance));
    spec = spec.add(strip(vec3(...center), arm, 0.165, 0.01, vec3(...color)));
  }
  mat.colorNode = paint.mul(shade);
  mat.aoNode = shade;
  mat.emissiveNode = paint.mul(light).mul(metal.mul(-0.63).add(1)).add(spec).mul(shade);
  return mat;
}

function mount(ctx: VehicleContext, target: T.Group, parts: Parts, mat: T.Material) {
  const [opaque, lit] = parts.meshes(ctx);
  opaque!.name = mat.name;
  opaque!.material = mat;
  opaque!.castShadow = !mat.transparent;
  opaque!.receiveShadow = true;
  target.add(opaque!);
  if (lit!.geometry.index!.count) target.add(lit!);
  return opaque!;
}

export function createCapsuleModel(ctx: VehicleContext, field = thermalField(ctx), deck?: T.Group) {
  const root = new T.Group(),
    cabin = new T.Group();
  root.name = 'Selene · return capsule';
  cabin.name = 'Selene · flight deck';
  root.add(cabin);

  const hull = new Parts(),
    shield = new Parts(),
    exhaust = new Parts(),
    glass = new Parts(),
    inside = new Parts();
  shell(hull, inside, glass);
  exterior(hull, shield, exhaust);
  interior(inside);
  const heat = uniform(0);
  const planet = planetLight(ctx);
  const heatTint = vec3(2.98, 0.369, 0.036).mul(heat.pow2());
  const dose = uniform(0);
  const { mat: body, paint, earth } = panelFinish(ctx, 'Selene · ceramic backshell');
  const { mat: coupling, paint: collarPaint } = panelFinish(ctx, 'Selene · release collar');
  const dock = createCapsuleDock(ctx, coupling);
  const contact = uniform(0);
  const underRim = positionLocal.y.smoothstep(1.12, 1.773).pow2().mul(contact);
  const seal = portClearance().add(0.147).abs().smoothstep(0.001, 0.042).oneMinus().mul(0.37);
  const shade = underRim.mul(0.76).max(seal).oneMinus();
  coupling.emissiveNode = collarPaint.mul(vec3(0.093, 0.112, 0.143));
  coupling.aoNode = positionLocal.y
    .smoothstep(1.73, 2.12)
    .oneMinus()
    .mul(contact)
    .mul(-0.53)
    .add(1);
  const ceramic = attribute('finish', 'vec2')
    .y.sub(0.078)
    .abs()
    .smoothstep(0.001, 0.004)
    .oneMinus();
  const p = positionLocal;
  const azimuth = atan(p.x, p.z).div(tau);
  const rise = p.y.add(1.27).max(0);
  const wash = texture(field, vec2(azimuth, rise.mul(0.0086))).r;
  const streak = texture(field, vec2(azimuth.mul(3), rise.mul(0.016)).add(wash.mul(0.025))).r;
  const deposit = wash.mul(0.59).add(streak.mul(0.41));
  const soot = rise
    .mul(deposit.mul(2.35).sub(3.15))
    .exp()
    .mul(deposit.mul(0.88).add(0.37))
    .mul(dose)
    .clamp();
  const surface = paint.mul(mix(vec3(1), vec3(0.21, 0.148, 0.123), soot)).mul(shade);
  body.colorNode = surface.mul(thermalLayer(false).sub(1).mul(ceramic).add(1));
  body.aoNode = shade;
  body.emissiveNode = surface
    .mul(vec3(0.125, 0.153, 0.195))
    .add(earth(planet.limb).mul(shade).mul(soot.oneMinus()))
    .add(heatTint.mul(positionLocal.y.negate().smoothstep(0.71, 1.34)).mul(0.39));
  mount(ctx, root, hull, body);
  root.add(stenciling(ctx));

  const { mat: ablative, paint: tilePaint } = panelFinish(ctx, 'Selene · ablative tiles');
  const tiles = thermalLayer(true);
  const erosion = texture(field, p.xz.mul(0.037))
    .r.mul(0.57)
    .add(texture(field, p.xz.mul(0.241)).r.mul(0.43))
    .toVar();
  const shellTint = mix(
    tilePaint,
    vec3(0.021, 0.018, 0.016).mul(erosion.mul(1.66).add(0.45)),
    dose,
  );
  ablative.colorNode = shellTint.mul(tiles);
  ablative.emissiveNode = heatTint
    .mul(tiles)
    .mul(erosion.mul(1.03).add(0.39))
    .mul(positionLocal.xz.length().mul(0.205).add(0.48))
    .mul(positionLocal.y.smoothstep(-1.58, -1.37).mul(-0.79).add(1))
    .add(shellTint.mul(0.128));
  mount(ctx, root, shield, ablative);

  mount(ctx, cabin, inside, finishCabin(ctx, heat, planet.limb));
  const { map, update, panel } = instruments(ctx, cabin, deck);
  mount(ctx, root, glass, capsuleGlass(ctx, cabin, map));

  const thrust = uniform(0);
  const gas = ctx.bag.track(
    new T.MeshBasicNodeMaterial({
      name: 'Selene · touchdown motors',
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  const jet = positionLocal.y.add(2.7).max(0).pow2();
  gas.colorNode = vec3(3.7, 1.52, 0.49).mul(jet);
  gas.opacityNode = jet.mul(thrust);
  const plume = mount(ctx, root, exhaust, gas);
  plume.visible = false;
  return {
    root,
    dock,
    eye: new T.Vector3(0, 0.259, -0.796),
    animate(state: CapsuleReadings, onDeck: boolean, seated = 0) {
      contact.value = seated;
      heat.value = state.heat;
      planet.update(state.altitude);
      dose.value = 1 - T.MathUtils.smoothstep(state.range, 22500, 79700);
      thrust.value = state.thrust;
      plume.visible = state.thrust > 0.005 && !state.landed;
      panel.visible = onDeck;
      if (onDeck) update(state, root.quaternion);
    },
  };
}
