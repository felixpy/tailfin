import {
  float,
  Fn,
  If,
  mix,
  modelViewMatrix,
  normalLocal,
  positionLocal,
  positionViewDirection,
  reflect,
  vec3,
  vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { dockingPad as pad } from './ship-ports';
import { paintedColor } from '@/plugins/sdk/surface';

export const floodStations = [-13610, -13050, -12350, -11900] as const;
export const floodOffset = 329;
export const amberLevel = -335.5;

export function lampReflections() {
  const p = positionLocal;
  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const n = normalLocal.normalize();
  const ray = reflect(eye.negate(), n);
  const front = ray.z.negate().max(0.01);
  const distance = p.z.add(11952).div(front).max(0);
  const radius = p.xy.add(ray.xy.mul(distance)).length();
  const aperture = radius.smoothstep(251, 270).oneMinus().mul(front.smoothstep(0.05, 0.24));
  const gap = float(812).sub(p.x.mul(ray.x.greaterThan(0).select(1, -1)));
  const span = gap.div(ray.x.abs().max(0.02));
  const y = p.y.add(ray.y.mul(span)),
    z = p.z.add(ray.z.mul(span));
  const lateral = z
    .add(13610)
    .abs()
    .min(z.add(13050).abs())
    .min(z.add(12350).abs())
    .min(z.add(11900).abs());
  const level = z.add(12350).mul(0.127).add(506);
  const tint = mix(vec3(1, 0.8, 0.59), vec3(0.62, 0.85, 1), ray.x.smoothstep(-0.2, 0.2));
  const width = span.mul(0.016).add(11);
  const column = lateral.div(width).pow2();
  const white = column
    .add(y.sub(level).div(width.add(39)).pow2())
    .negate()
    .exp();
  const amber = column
    .add(y.sub(amberLevel).div(width.add(23)).pow2())
    .negate()
    .exp();
  const coating = eye.dot(n).abs().clamp().oneMinus().mul(1.6).add(0.56);
  return tint
    .mul(white)
    .add(vec3(0.87, 0.35, 0.1).mul(amber))
    .mul(aperture)
    .mul(coating);
}

export function bayLighting(metal: number) {
  return Fn(() => {
    const p = positionLocal;
    const radiance = vec3(0).toVar();
    If(
      p.z
        .lessThan(-10500)
        .and(p.z.greaterThan(-14450))
        .and(p.x.abs().lessThan(902))
        .and(p.y.abs().lessThan(878)),
      () => {
        const n = normalLocal.normalize().toVar();
        const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize().toVar();
        const albedo = paintedColor.rgb;
        const diffuse = albedo.mul(1 - 0.65 * metal);
        const reflection = reflect(eye.negate(), n);
        const k = mix(vec3(0.038), albedo, metal);
        const specular = mix(k, vec3(1), n.dot(eye).abs().clamp().oneMinus().pow(5));
        function source(x: number, y: number, z: number, radius: number) {
          const d = vec3(x, y, z).sub(p);
          const range2 = d.dot(d).add(1);
          const ray = d.mul(range2.inverseSqrt()).toVar();
          const facing = n.dot(ray).max(0);
          const extent = y > 0 ? 38 : 20.5;
          const h = reflection.dot(d).max(0).mul(reflection.y).sub(d.y).clamp(-extent, extent);
          const toward = d.add(vec3(0, h, 0)).normalize();
          const miss = reflection.dot(toward).clamp().oneMinus();
          const width = float(0.104 - 0.125 * metal).add(float(484).div(range2.add(484)));
          const lobe = width.div(width.add(miss).pow2()).mul(0.19);
          const rolloff = float(radius * radius).div(range2.add(radius * radius * 0.23));
          return diffuse.mul(facing.add(0.082)).add(specular.mul(lobe).mul(facing)).mul(rolloff);
        }
        const key = source(-808, 414, -13050, 646).mul(vec3(1, 0.831, 0.614));
        const rim = source(808, 510, -12350, 581).mul(vec3(0.615, 0.79, 1));
        const lower = source(808, amberLevel, -13050, 479)
          .add(source(-808, amberLevel, -12350, 437))
          .mul(vec3(1, 0.447, 0.149));
        const upperRail = p.z
          .sub(-13610)
          .abs()
          .min(p.z.sub(-13050).abs())
          .min(p.z.sub(-12350).abs())
          .min(p.z.sub(-11900).abs());
        const row = p.x.abs().sub(813).abs();
        const upperHeight = p.z.add(12350).mul(0.127).add(506);
        const dist = row
          .mul(1.76)
          .pow2()
          .add(upperRail.pow2())
          .add(p.y.sub(upperHeight).mul(0.81).pow2());
        const spot = diffuse.mul(vec3(1, 0.836, 0.62)).mul(float(28509).div(dist.add(9249)));
        const lowerFalloff = row
          .mul(1.48)
          .pow2()
          .add(upperRail.pow2())
          .add(p.y.sub(amberLevel).mul(0.89).pow2());
        const amber = diffuse
          .mul(vec3(1, 0.39, 0.108))
          .mul(float(22950).div(lowerFalloff.add(6241)));
        const mask = p.x
          .abs()
          .smoothstep(871, 902)
          .oneMinus()
          .mul(p.y.abs().smoothstep(665, 878).oneMinus())
          .mul(p.z.smoothstep(-14450, -14055))
          .mul(p.z.smoothstep(-11424, -10500).oneMinus());
        radiance.assign(key.add(rim).add(lower).add(spot).add(amber).mul(mask));
      },
    );
    const along = p.z.sub(pad.station);
    const rise = p.y.sub(pad.height);
    If(
      along.abs().lessThan(468).and(rise.abs().lessThan(260)).and(p.x.abs().greaterThan(1450)),
      () => {
        const s = p.x.greaterThan(0).select(1, -1);
        const at = vec3(along.mul(s).negate(), rise, p.x.abs().sub(pad.axis)).div(pad.scale);
        const local = (x: Node<'vec3'>) => vec3(x.z.mul(s).negate(), x.y, x.x.mul(s)).normalize();
        const n = local(normalLocal);
        const eye = local(vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz);
        const mirror = reflect(eye.negate(), n);
        const albedo = paintedColor.rgb;
        const diffuse = albedo.mul(1 - metal * 0.76);
        const sheen = mix(vec3(0.044), albedo, metal);
        const from = (d: Node<'vec3'>, power: number) => {
          const distance = d.dot(d).add(1);
          const ray = d.mul(distance.inverseSqrt());
          const gloss = mirror
            .dot(ray)
            .clamp()
            .pow(12 + 24 * metal);
          const falloff = float(power).div(distance.add(4080));
          return diffuse
            .add(sheen.mul(gloss).mul(3.1))
            .mul(n.dot(ray).max(0).add(0.073))
            .mul(falloff);
        };
        const lamp = (a: number) =>
          from(
            vec3(Math.cos(a) * pad.lampRadius, Math.sin(a) * pad.lampRadius, pad.lampDepth).sub(at),
            2420,
          );
        const guide = lamp(Math.PI / 3)
          .add(lamp(Math.PI))
          .add(lamp((5 * Math.PI) / 3))
          .mul(vec3(1, 0.57, 0.255));
        const frame = vec3(
          at.x.greaterThan(0).select(pad.side, -pad.side),
          at.y.greaterThan(0).select(pad.level, -pad.level),
          pad.depth,
        );
        const trim = from(frame.sub(at), 5160)
          .mul(mix(vec3(1, 0.51, 0.215), vec3(0.53, 0.767, 1), at.y.smoothstep(-38, 38)))
          .mul(at.x.abs().smoothstep(252, 400));
        const edge = at.x
          .abs()
          .smoothstep(673, 824)
          .oneMinus()
          .mul(at.y.abs().smoothstep(343, 433).oneMinus())
          .mul(at.z.smoothstep(-151, -62));
        radiance.assign(guide.add(trim).mul(edge));
      },
    );
    return radiance;
  })();
}
