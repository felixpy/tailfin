import type { Node } from 'three/webgpu';
import { float, vec3 } from 'three/tsl';
import { loungeOffset } from './gallery-plan';
import {
  clubStrips,
  chartLamp,
  poolLanterns,
  pendants,
  readingLamps,
  teaLamps,
} from './club-lanterns';

type V = Node<'vec3'>;
type F = Node<'float'>;
export function bayCentre(z: F) {
  const { start, pitch: step, count } = clubStrips.gallery;
  return z
    .sub(start)
    .div(step)
    .floor()
    .clamp(0, count - 1)
    .add(0.5)
    .mul(step)
    .add(start);
}

const near = poolLanterns[0]!;
const pitch = poolLanterns[1]!.z - near.z;
const row = (z: F) =>
  z
    .sub(near.z)
    .div(pitch)
    .round()
    .clamp(0, poolLanterns.length - 1)
    .mul(pitch)
    .add(near.z);

function lobe(delta: V, normal: V) {
  const d = delta.toVar();
  const d2 = d.dot(d).add(0.034).toVar();
  const facing = d.dot(normal).div(d2.sqrt()).max(0);
  return facing.mul(0.395).add(0.095).div(d2).mul(d2.smoothstep(1.6, 6.25).oneMinus());
}

const [first, second] = pendants;
const spacing = second!.z - first!.z;
const upper = readingLamps[0]!;
const chandelier = (z: F) =>
  z
    .sub(first!.z)
    .div(spacing)
    .round()
    .clamp(0, pendants.length - 1)
    .mul(spacing)
    .add(first!.z);

function teaBay(z: F) {
  const [a, b, c] = teaLamps.centers;
  return z
    .lessThan((a + b) * 0.5)
    .select(float(a), z.lessThan((b + c) * 0.5).select(float(b), float(c)));
}

function readingShade(p: V, n: V) {
  const z = teaBay(p.z);
  const d = vec3(
    float(teaLamps.x + loungeOffset).sub(p.x),
    float(teaLamps.y).sub(p.y),
    z.sub(p.z),
  ).toVar();
  const r2 = d.dot(d).add(0.045).toVar();
  const unit = d.div(r2.sqrt()).toVar();
  const cosine = unit.dot(n).max(0);
  const beam = unit.y.smoothstep(-0.23, 0.75);
  const direct = cosine.mul(beam).mul(0.466);
  const bounce = unit.y.smoothstep(-0.52, 0.33).mul(0.051);
  return direct
    .add(bounce)
    .div(r2)
    .mul(r2.smoothstep(1.4, 3.64).oneMinus())
    .mul(p.y.smoothstep(2.9, 3.28))
    .mul(p.x.smoothstep(7.8, 8.55));
}

function mezzanineLight(p: V, n: V) {
  const a = vec3(float(upper.x).sub(p.x), float(upper.y).sub(p.y), row(p.z).sub(p.z));
  const inner = lobe(a, n).mul(0.816);
  const d = vec3(float(first!.x).sub(p.x), float(first!.y).sub(p.y), chandelier(p.z).sub(p.z));
  const overhead = lobe(d, n).mul(1.88);
  const cove = p.x.sub(5.733).pow2().add(p.y.sub(2.83).pow2()).add(0.13);
  const lip = float(0.086).div(cove).mul(p.y.smoothstep(2.1, 2.91)).mul(p.x.smoothstep(3.4, 4.66));
  const dz = p.z.sub(chartLamp.z);
  const wall = vec3(
    float(chartLamp.x + loungeOffset).sub(p.x),
    float(chartLamp.y).sub(p.y),
    dz.clamp(-chartLamp.half, chartLamp.half).sub(dz),
  );
  const chart = lobe(wall, n).mul(0.813).mul(wall.y.smoothstep(0.006, 0.196));
  return inner.add(chart).add(overhead).mul(p.y.smoothstep(2.56, 2.96)).add(lip);
}

export function poolWallLight(p: V, normal: V) {
  const dy = p.y.sub(near.y);
  const ay = dy.clamp(-near.half, near.half).sub(dy);
  const side = lobe(vec3(float(near.x).sub(p.x), ay, row(p.z).sub(p.z)), normal);
  const shade = lobe(
    vec3(
      float(8.732).sub(p.x),
      p.y.lessThan(2.89).select(float(2.42), float(5.27)).sub(p.y),
      row(p.z.add(pitch * 0.5))
        .sub(pitch * 0.5)
        .sub(p.z),
    ),
    normal,
  ).mul(p.x.smoothstep(6.99, 7.88));
  const aft = lobe(
    vec3(p.x.sign().mul(2.62).sub(p.x), p.y.clamp(0.79, 2.35).sub(p.y), float(9.875).sub(p.z)),
    normal,
  );
  const rise = float(2.415).sub(p.y);
  const service = lobe(
    vec3(float(6.768 + loungeOffset).sub(p.x), rise, p.z.clamp(6.4, 8.16).sub(p.z)),
    normal,
  ).mul(rise.smoothstep(0.01, 0.48));
  return vec3(1, 0.733, 0.465)
    .mul(readingShade(p, normal))
    .add(
      vec3(1, 0.519, 0.209).mul(
        side
          .add(shade.mul(1.4))
          .add(aft.mul(0.41))
          .add(service.mul(0.69))
          .add(mezzanineLight(p, normal)),
      ),
    );
}

export function lanternStreak(p: V, r: V, blur: F) {
  function hit(t: F, a: F, cosine: F) {
    const span = t.mul(blur).add(0.069).toVar();
    const b = p.y.add(r.y.mul(t)).sub(near.y).abs().sub(near.half).max(0);
    return a
      .pow2()
      .add(b.pow2())
      .div(span.pow2())
      .negate()
      .exp()
      .mul(cosine.smoothstep(0, 0.16))
      .mul(t.smoothstep(0, 0.08))
      .mul(0.56)
      .div(span)
      .div(span.mul(2.1).add(0.86));
  }
  const t = float(near.x).sub(p.x).div(r.x.max(0.002)).max(0).toVar();
  const z = p.z.add(r.z.mul(t));
  const d = float(first!.y).sub(p.y).div(r.y.max(0.001)).max(0).toVar();
  const center = p.add(r.mul(d)).toVar();
  const radial = center.x
    .sub(first!.x)
    .pow2()
    .add(center.z.sub(chandelier(center.z)).pow2());
  const width = blur.mul(d).add(0.143);
  const lamp = radial
    .div(width.pow2())
    .negate()
    .exp()
    .mul(r.y.smoothstep(0.01, 0.13))
    .mul(d.smoothstep(0, 0.18))
    .mul(0.154)
    .div(width.pow2());
  const reach = float(teaLamps.y).sub(p.y).div(r.y.max(0.04)).clamp(0, 2.5);
  const disk = p.add(r.mul(reach)).toVar();
  const offset = disk.x
    .sub(teaLamps.x + loungeOffset)
    .pow2()
    .add(disk.z.sub(teaBay(p.z)).pow2());
  const source = 0.092 ** 2;
  const footprint = reach.mul(blur).pow2().mul(2).add(source);
  const glint = offset
    .div(footprint)
    .negate()
    .exp()
    .mul(3.65 * source)
    .div(footprint)
    .mul(r.y.smoothstep(0.1, 0.4))
    .mul(reach.smoothstep(0.02, 0.12))
    .mul(p.y.smoothstep(2.87, 3.21));
  return lamp.add(hit(t, z.sub(row(z)).abs(), r.x)).add(glint);
}
