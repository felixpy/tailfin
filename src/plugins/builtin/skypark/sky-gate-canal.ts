import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGFormat,
  Vector4,
  type Node,
} from 'three/webgpu';
import {
  cameraPosition,
  fwidth,
  mix,
  modelWorldMatrixInverse,
  positionWorld,
  reflect,
  texture,
  uniformArray,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { ShipContext } from './spec';
import { conservatories, enclosures as halls } from './sky-gate-districts';
import { channel } from './sky-gate-orangerie';

const samples = 384;
const rows = 72;

function silhouettes(ctx: ShipContext, spray: DataTexture) {
  const mask = spray.image.data;
  if (!(mask instanceof Uint8Array)) throw new Error('Canopy coverage requires RGBA8');
  const data = new Uint8Array(samples * rows * halls.length * 2 * 2);
  for (const [i, { local, roof, banks }] of halls.entries()) {
    const scale = samples / (roof.length * 2);
    const height = rows / (local.half * 0.91 + 3);
    for (const { k, trees } of banks) {
      const start = (2 * i + (k > 0 ? 1 : 0)) * rows;
      for (const {
        trunk: [, y, z],
        width,
        tall,
        seed,
      } of trees) {
        const centre = (z - local.z) * scale + samples * 0.5;
        const bottom = (y - local.y) * height;
        const rise = tall * height;
        const reach = width * scale;
        for (
          let x = Math.max(0, Math.floor(centre - reach));
          x <= Math.min(samples - 1, centre + reach);
          x++
        )
          for (let v = Math.floor(bottom); v <= Math.min(rows - 1, bottom + rise); v++) {
            const u = (x + 0.5 - centre) / reach;
            const t = (v + 0.5 - bottom) / rise;
            let coverage = 0,
              light = 0;
            for (const s of [-1, 0, 1]) {
              const a = Math.floor((0.5 + (u + s * t * t * 0.54) * 0.66) * spray.image.width);
              const b = Math.floor(t * (1 + Math.abs(s) * 0.42) * spray.image.height);
              if (a < 0 || b < 0 || a >= spray.image.width || b >= spray.image.height) continue;
              const j = (b * spray.image.width + a) * 4;
              coverage = Math.max(coverage, mask[j + 3]!);
              light = Math.max(light, mask[j + 1]!);
            }
            const out = ((start + v) * samples + x) * 2;
            data[out] = Math.max(data[out]!, coverage);
            data[out + 1] = Math.max(
              data[out + 1]!,
              light * (0.6 + 0.24 * Math.sin(seed) + 0.16 * t),
            );
          }
      }
    }
  }
  const map = ctx.bag.track(new DataTexture(data, samples, rows * halls.length * 2, RGFormat));
  map.name = 'Sky Gate · reflected groves';
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

function joint(t: Node<'float'>, width: number) {
  const pixel = fwidth(t).max(0.001);
  return t
    .sub(t.round())
    .abs()
    .sub(width)
    .div(pixel)
    .add(0.5)
    .clamp()
    .oneMinus()
    .mul(pixel.smoothstep(0.15, 1.2).oneMinus());
}

export function canalReflection(
  ctx: ShipContext,
  spray: DataTexture,
  day: Node<'float'>,
  normal: Node<'vec3'>,
  sky: Node<'vec3'>,
) {
  const map = silhouettes(ctx, spray);
  const chart = uv().x.negate().sub(2);
  const index = chart.floor().clamp(0, halls.length - 1);
  const dimensions = uniformArray<'vec4'>(
    halls.map(
      ({ local, roof }, i) =>
        new Vector4(local.half, roof.length, roof.bays, conservatories[i]!.lobes),
    ),
    'vec4',
  ).element(index.toUint());
  const radius = dimensions.x;
  const length = dimensions.y;
  const bays = dimensions.z;
  const view = cameraPosition.sub(positionWorld).normalize();
  const local = modelWorldMatrixInverse.mul(vec4(view, 0)).xyz.normalize();
  const ray = reflect(local.negate(), normal);
  const start = chart.fract();
  const x0 = uv().y.mul(radius).mul(channel).mul(start.mul(Math.PI).sin().mul(0.265).add(0.71));
  const along = ray.z.div(length.mul(2));
  const far = ray.z.greaterThan(0).select(start.oneMinus(), start).div(along.abs().max(0.00001));
  const toward = ray.x.sign();
  const plane = (f: number) => radius.mul(f).sub(x0.mul(toward)).div(ray.x.abs().max(0.001));
  const bank = plane(0.48);
  const treeZ = start.add(bank.mul(along));
  const treeY = bank.mul(ray.y).div(radius.mul(0.91).add(3));
  const terrace = index.mul(2).add(toward.greaterThan(0).select(1, 0));
  const st = vec2(treeZ, treeY)
    .clamp(0.014, 0.986)
    .add(vec2(0, terrace))
    .div(vec2(1, halls.length * 2));
  const silhouette = texture(map, st).rg;
  const treeMask = treeY
    .lessThan(1)
    .and(bank.lessThan(far))
    .select(silhouette.r.mul(1.58).min(1), 0);
  const skyRay = ray.y.max(0.01);
  const roofZ = start.add(radius.mul(1.18).add(9).div(skyRay).mul(along)).clamp();
  const wave = roofZ
    .mul(dimensions.w)
    .add(0.17)
    .mul(Math.PI * 2)
    .cos();
  const crest = roofZ.mul(Math.PI).sin().mul(wave.mul(-0.21).add(0.81));
  const roofH = crest.mul(0.96).add(0.49).mul(radius).add(11.107);
  const rise = roofH.div(skyRay);
  const at = rise.min(far).min(plane(0.88));
  const cross = ray.x.mul(at).add(x0).div(radius);
  const course = start.add(at.mul(along)).mul(bays);
  const rib = joint(course, 0.033).max(joint(cross.mul(3.4), 0.014));
  const end = far.lessThan(rise).and(far.lessThan(plane(0.88)));
  const panes = end.select(joint(cross.mul(7), 0.028), rib);
  const glass = vec3(0.122, 0.2, 0.26)
    .mul(ray.y.clamp().mul(0.77).add(0.69))
    .add(sky.min(1.64).mul(0.073));
  const canopy = mix(glass, vec3(0.032, 0.051, 0.063), panes);
  const trees = vec3(0.041, 0.085, 0.039)
    .mul(silhouette.g)
    .add(vec3(0.006, 0.014, 0.009));
  const light = mix(canopy, trees, treeMask).mul(day.mul(0.91).add(0.09));
  const lip = uv().y.abs().oneMinus().mul(radius.mul(channel));
  const tip = start.min(start.oneMinus()).sub(bays.reciprocal()).mul(length.mul(2));
  const edge = lip.min(tip);
  const wet = edge.smoothstep(0.025, 0.29).mul(0.78).add(0.22);
  const fresnel = normal.dot(local).abs().clamp().oneMinus().pow(4.4).mul(0.967).add(0.033);
  return {
    inside: chart.greaterThan(0),
    light: light.mul(fresnel).mul(wet),
    through: fresnel.oneMinus().mul(wet),
  };
}
