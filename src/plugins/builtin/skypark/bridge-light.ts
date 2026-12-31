import * as T from 'three/webgpu';
import {
  color,
  diffuseContribution,
  float,
  materialAO,
  mix,
  normalView,
  positionView,
  positionViewDirection,
  reflect,
  roughness,
  specularColorBlended,
  texture,
  uniform,
  vec3,
  vec4,
} from 'three/tsl';
import type { ShipContext } from './spec';
import { bridgeTransfer } from './bridge-transfer';
import { instrumentStock } from './bridge-finish';
import { matchContactChannels } from './bridge-handling';
import { rigidPart, type unwrapBridge } from './bridge-atlas';
import { mullions } from './bridge-glass';

type V = T.Node<'vec3'>;

function returns(ctx: ShipContext, room: T.Group) {
  let key: T.DirectionalLight | undefined;
  const local = new T.Quaternion(),
    ray = new T.Vector3(),
    target = new T.Vector3();
  const forward = uniform(new T.Vector4()),
    side = uniform(new T.Vector4());
  const energy = new T.Color();
  const sun = uniform(energy).onRenderUpdate(({ scene }) => {
    if (!key?.parent) {
      const directional = scene?.getObjectByProperty('isDirectionalLight', true);
      key = directional instanceof T.DirectionalLight ? directional : undefined;
    }
    if (!key) return energy.setRGB(0, 0, 0);
    key.getWorldPosition(ray).sub(key.target.getWorldPosition(target)).normalize();
    ray.applyQuaternion(room.getWorldQuaternion(local).invert());
    const { x, y, z } = ray;
    const floor = 1.86 / Math.max(0.01, y);
    const front = Math.min(floor, 5.95 / Math.max(0.01, Math.abs(x)), 7.84 / Math.max(0.01, -z));
    forward.value.set(-x * front, 0.21 - y * front, -5.53 - z * front, Math.max(0, -z));
    const flank = Math.min(
      floor,
      11.9 / Math.max(0.01, Math.abs(x)),
      (z > 0 ? 2.61 : 5.24) / Math.max(0.01, Math.abs(z)),
    );
    side.value.set(
      Math.sign(x) * 5.93 - x * flank,
      0.21 - y * flank,
      -2.93 - z * flank,
      Math.abs(x),
    );
    return energy.copy(key.color).multiplyScalar(key.intensity / Math.PI);
  });
  const day = uniform(1).onRenderUpdate(() =>
    T.MathUtils.smoothstep(ctx.lighting.sunElevation, -7, 19),
  );
  function source(p: V, n: V, point: typeof forward, radius: number) {
    const v = point.xyz.sub(p);
    const d = v.dot(v).add(0.16);
    const facing = v.dot(n).div(d.sqrt()).clamp();
    return facing
      .mul(0.84)
      .add(0.16)
      .mul(point.w)
      .mul(float(radius).div(d.add(radius)));
  }
  function bounce(p: V, n: V) {
    const projected = source(p, n, forward, 12).add(source(p, n, side, 5));
    return sun.rgb.mul(vec3(0.244, 0.201, 0.152)).mul(projected);
  }
  return { day, bounce, sun, direction: uniform(ray) };
}

function glints(p: V, d: V, daylight: ReturnType<typeof returns>, lamp: V, ctx: ShipContext) {
  const { day, sun, direction } = daylight;
  const front = p.z.add(5.534).max(0.002).div(d.z.negate().max(0.001));
  const wing = p.x.mul(d.x.sign()).negate().add(5.928).max(0.002).div(d.x.abs().max(0.001));
  const distance = front.min(wing);
  const hit = p.add(d.mul(distance));
  const side = front.greaterThan(wing);
  const horizon = side.select(
    hit.z.add(2.933).abs().negate().add(2.47),
    hit.x.abs().negate().add(5.734),
  );
  const { top, foot } = mullions[ctx.id];
  const strut = hit.y
    .add(1.212)
    .mul((top - foot) / 2803)
    .add(0.001 * foot);
  const clearance = hit.x.abs().sub(strut).abs().sub(0.1);
  const reveal = hit.y.sub(0.24).abs().negate().add(side.select(1.15, 1.3)).min(horizon);
  const blur = roughness.mul(roughness).mul(0.56).add(0.016);
  const cone = distance.mul(blur).add(0.022);
  const shadow = clearance.div(cone).smoothstep(-1, 1).oneMinus().mul(float(0.19).div(cone).min(1));
  const aperture = reveal
    .div(cone)
    .smoothstep(-1, 1)
    .mul(distance.smoothstep(12, 16).oneMinus())
    .mul(side.select(1, shadow.oneMinus()));
  const horizonTint = mix(
    vec3(1.37, 1.23, 1.05),
    vec3(0.27, 0.46, 0.71),
    d.y.smoothstep(-0.08, 0.29),
  );
  const silver = direction
    .dot(d)
    .smoothstep(0.14, 0.96)
    .mul(d.y.abs().smoothstep(0.055, 0.43).oneMinus());
  const cloud = sun.rgb.mul(vec3(1.82, 1.5, 1.17)).mul(silver);
  const sky = horizonTint
    .add(cloud)
    .mul(aperture)
    .mul(day)
    .mul(cone.mul(0.16).add(0.8).reciprocal());
  const reach = p.y.negate().add(1.723).div(d.y.max(0.001));
  const ceiling = p.add(d.mul(reach));
  const dx = ceiling.x.abs();
  const across = dx.sub(1.55).abs().min(dx.sub(4.01).abs());
  const width = reach.abs().mul(blur).add(0.054);
  const flux = across.div(width).smoothstep(0, 1.35).oneMinus().mul(float(0.096).div(width).min(1));
  const end = ceiling.z.add(1.301).abs().negate().add(3.36).div(width).smoothstep(-1, 1);
  const strip = lamp
    .mul(flux)
    .mul(end)
    .mul(d.y.smoothstep(0.01, 0.16))
    .mul(reach.smoothstep(0, 0.14));
  const ceilingReturn = lamp.mul(d.y.smoothstep(0.12, 0.68)).mul(day.mul(0.155).add(0.041));
  return sky.add(strip.mul(day.mul(3.08).add(0.87))).add(ceilingReturn);
}

function finish(ctx: ShipContext, mat: T.MeshStandardMaterial | T.MeshStandardNodeMaterial) {
  if (mat instanceof T.MeshStandardNodeMaterial) return mat;
  return ctx.bag.track(
    new T.MeshStandardNodeMaterial({
      name: mat.name,
      color: mat.color,
      metalness: mat.metalness,
      roughness: mat.roughness,
      map: mat.map,
      vertexColors: mat.vertexColors,
      envMapIntensity: mat.envMapIntensity,
      bumpMap: mat.bumpMap,
      bumpScale: mat.bumpScale,
      roughnessMap: mat.roughnessMap,
      aoMap: mat.aoMap,
      aoMapIntensity: mat.aoMapIntensity,
    }),
  );
}

export function illuminate(
  ctx: ShipContext,
  room: T.Group,
  atlas: ReturnType<typeof unwrapBridge>,
  tint: number,
) {
  const transfer = bridgeTransfer(ctx, atlas);
  const { coat, map } = instrumentStock(ctx);
  const daylight = returns(ctx, room);
  const { day, bounce, sun, direction } = daylight;
  const matrix = new T.Matrix4();
  const view = uniform(matrix).onRenderUpdate(({ camera }) => {
    if (camera) matrix.copy(room.matrixWorld).invert().multiply(camera.matrixWorld);
    return matrix;
  });
  const p = view.mul(vec4(positionView, 1)).xyz;
  const normal = view.mul(vec4(normalView, 0)).xyz.normalize();
  const toward = view.mul(vec4(positionViewDirection, 0)).xyz.normalize();
  const reflected = reflect(toward.negate(), normal);
  const facing = normal.y.mul(0.45).sub(normal.z.mul(0.32)).add(0.5).clamp();
  const cabin = p.x.abs().negate().add(5.97).min(p.z.add(5.59)).smoothstep(-0.05, 0.08);
  const atmosphere = mix(0.84, transfer.clear, transfer.ready);
  const ao = atmosphere.pow2().mul(0.9).add(0.1);
  const sky = mix(facing.mul(0.105), transfer.sky, transfer.ready);
  const strength = mix(facing.mul(0.016), transfer.lamp, transfer.ready);
  const lamp = color(tint).rgb.mul(vec3(1.13, 0.98, 0.85));
  const jamb = vec3(p.x.abs().sub(1.165), p.y.add(0.352).abs().sub(1.074).max(0), p.z.sub(2.102));
  const sconce = vec3(1, 0.68, 0.39)
    .mul(float(0.0038).div(jamb.dot(jamb).add(0.012)))
    .mul(day.mul(0.61).add(0.49));
  const strips = lamp.mul(
    strength.mul(day.mul(6.35).add(5.3)).add(ao.mul(day.mul(0.014).add(0.052))),
  );
  const screen = vec3(0.45, 0.81, 1)
    .mul(transfer.display)
    .mul(transfer.ready)
    .mul(mix(3.1, 1.3, day));
  const fill = vec3(0.83, 0.87, 0.94).mul(day).mul(sky.mul(1.58));
  const flux = fill.add(strips).add(screen).add(bounce(p, normal).add(sconce).mul(ao));
  const grazing = normal.dot(toward).clamp().oneMinus().pow(5).mul(0.84);
  const f = mix(specularColorBlended, vec3(1), grazing);
  const sharp = roughness.pow2().mul(0.92).oneMinus();
  const radiance = glints(p, reflected, daylight, lamp, ctx);
  const returnLight = radiance.mul(f).mul(sharp).mul(ao);
  const broad = specularColorBlended.mul(roughness.mul(0.34).add(0.05));
  const light = flux.mul(diffuseContribution.add(broad)).add(returnLight).mul(cabin);
  const surfaces = new Map<T.Material, T.MeshStandardNodeMaterial>();
  room.traverse((part) => {
    if (!rigidPart(part)) return;
    const source = part.material;
    if (!(source instanceof T.MeshStandardMaterial || source instanceof T.MeshStandardNodeMaterial))
      return;
    if (source.name === 'Bridge · backlit key legends' && source.emissiveMap) {
      source.alphaMap = source.emissiveMap;
      source.map = source.emissiveMap = null;
      source.color.set(0xe5ebf1);
      source.alphaTest = 0.065;
      source.transparent = true;
      source.depthWrite = false;
      return;
    }
    if (source instanceof T.MeshPhysicalMaterial && source.emissiveMap) {
      const glass = ctx.bag.track(
        new T.MeshPhysicalNodeMaterial({
          name: source.name,
          color: source.color,
          roughness: 0.22,
          specularIntensity: 0.12,
          envMapIntensity: 0.062,
        }),
      );
      const gain = uniform(1).onRenderUpdate(() => source.emissiveIntensity);
      const coatReturn = vec3(0.022, 0.037, 0.046).mul(radiance.min(0.86)).mul(grazing.add(0.45));
      glass.emissiveNode = texture(source.emissiveMap).rgb.mul(gain).add(coatReturn);
      part.material = glass;
      return;
    }
    if (
      source.emissiveMap ||
      (source.emissiveIntensity > 0 && source.emissive.getHex() !== 0) ||
      source.name === 'Bridge · exposed rail stock'
    )
      return;
    const g: T.BufferGeometry = part.geometry;
    if (!g.hasAttribute('bridgeUV'))
      g.setAttribute(
        'bridgeUV',
        new T.BufferAttribute(new Uint16Array(g.getAttribute('position').count * 2), 2, true),
      );
    const touched = matchContactChannels(source, [g]);
    let surface = surfaces.get(source);
    if (!surface) {
      surface = finish(ctx, source);
      coat(surface, touched);
      surfaces.set(source, surface);
      surface.emissiveNode = light;
      const ambient = mix(1, ao.mul(0.67), cabin);
      surface.aoNode = surface.aoMap ? materialAO.mul(ambient) : ambient;
    }
    part.material = surface;
  });
  return { map, power: sun.rgb, angle: direction.dot(toward.negate()).clamp() };
}
