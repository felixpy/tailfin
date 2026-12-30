import {
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardNodeMaterial,
  type Node,
} from 'three/webgpu';
import {
  transpose,
  dot,
  mix,
  modelViewMatrix,
  normalLocal,
  positionLocal,
  positionView,
  reflect,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import { bays, length, origin, point } from './sky-gate-longeron-frame';
import { downlight, hatchField, hatchPlate } from './sky-gate-longeron-field';
import { sightGlass } from './sky-gate-longeron-pane';
import { hullShift } from './sky-gate-span';
import type { ShipContext } from './spec';

export function hatchLighting(
  ctx: ShipContext,
  ceramic: MeshStandardNodeMaterial,
  alloy: MeshStandardNodeMaterial,
  trim: MeshStandardNodeMaterial,
) {
  const { bag } = ctx;
  const { width, height, range } = downlight;
  const field = bag.track(new DataTexture(hatchField(), width, height));
  field.name = 'Sky Gate · hatch downlight';
  field.minFilter = LinearMipmapLinearFilter;
  field.magFilter = LinearFilter;
  field.generateMipmaps = true;
  field.needsUpdate = true;

  const pitch = length / bays;
  const distance = positionLocal.z.sub(point(0, 0, 0)[2]);
  const z = distance.div(pitch).fract().sub(0.5).mul(pitch);
  const flank = positionLocal.x.sub(origin - hullShift);
  const x = flank.abs().sub(56);
  const layer = uv().x.mul(1248).round();
  const h = uv().y.mul(912);
  const wall = layer.equal(hatchPlate.wall);
  const deck = layer.equal(hatchPlate.pavement);
  const leaf = layer.equal(hatchPlate.leaf);
  const horizontal = deck.or(layer.equal(hatchPlate.sill));
  const base = wall.or(deck).select(1, 0);
  const metal = layer.greaterThan(hatchPlate.leaf).select(1, 0);
  const address = vec2(
    z.div(2 * range).add(0.5),
    horizontal.select(x, h.sub(downlight.floor)).div(range),
  );
  const sampled = texture(field, address.clamp());
  const pool = sampled.mul(sampled);
  const upright = wall.select(pool.r, leaf.select(pool.g, pool.a));
  const flux = horizontal.select(pool.b, upright);
  const run = distance.min(distance.negate().add(length)).smoothstep(pitch, pitch + 1);
  const mask = z
    .abs()
    .smoothstep(2.74, range)
    .oneMinus()
    .mul(run)
    .mul(x.smoothstep(2.37, 3.78).oneMinus());

  const view = transpose(modelViewMatrix).mul(vec4(positionView, 0)).xyz.normalize();
  const ray = reflect(view, normalLocal);
  const dy = h.negate().add(downlight.y);
  const travel = dy.max(0).div(ray.y.max(0.06));
  const dx = x.sub(downlight.x).mul(flank.sign());
  const along = z.add(ray.z.mul(travel)).abs().sub(downlight.half).max(0);
  const offset = vec2(dx.add(ray.x.mul(travel)), along);
  const spread = travel.mul(mix(0.26, 0.133, metal)).add(0.068);
  const lobe = dot(offset, offset)
    .negate()
    .div(spread.mul(spread))
    .exp()
    .mul(ray.y.smoothstep(0.05, 0.18))
    .mul(dy.smoothstep(0, 0.08));
  const gloss = lobe.mul(flux).mul(mix(0.27, 1.36, metal));
  const light = vec3(dx.negate(), dy, z.clamp(-downlight.half, downlight.half).sub(z)).normalize();
  const incidence = dot(light, normalLocal).mul(dot(view, normalLocal).sign().negate()).clamp();
  const gain = layer.equal(hatchPlate.grip).select(1.55, 1);
  const facing = mix(1, incidence.mul(0.98).add(0.17), metal);
  const coating = mix(
    mix(trim.colorNode as Node<'vec3'>, alloy.colorNode as Node<'vec3'>, metal),
    ceramic.colorNode as Node<'vec3'>,
    base,
  );
  const wash = vertexColor().rgb.mul(coating).mul(flux).mul(facing).mul(gain);
  const lamp = wash
    .add(gloss)
    .mul(vec3(1, 0.679, 0.414))
    .mul(mask);

  const material = bag.track(
    new MeshStandardNodeMaterial({
      name: 'Sky Gate · inspection access',
      vertexColors: true,
      side: DoubleSide,
    }),
  );
  const pane = layer.equal(hatchPlate.pane);
  material.colorNode = pane.select(vec3(0.18, 0.24, 0.29), coating);
  material.roughnessNode = pane.select(
    0.094,
    mix(
      mix(trim.roughnessNode as Node<'float'>, alloy.roughnessNode as Node<'float'>, metal),
      ceramic.roughnessNode as Node<'float'>,
      base,
    ),
  );
  material.metalnessNode = pane.select(
    0.14,
    mix(mix(trim.metalness, alloy.metalnessNode as Node<'float'>, metal), ceramic.metalness, base),
  );
  material.aoNode = mix(1, ceramic.aoNode as Node<'float'>, base);
  const opaque = (ceramic.emissiveNode as Node<'vec3'>).mul(base).add(lamp);
  material.emissiveNode = sightGlass(ctx, pane, ray, z, h, opaque);
  return material;
}
