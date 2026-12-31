import {
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  type Node,
  RGBAFormat,
} from 'three/webgpu';
import { Fn, If, float, fwidth, mix, positionLocal, positionView, texture, vec2 } from 'three/tsl';
import { lightVector } from './promenade-envelope-light';
import { eavePoint, lowerLip, lowerLounge, upperLounge } from './sky-gate-foredeck';
import { fore, section } from './sky-gate-flank';
import { spanX } from './sky-gate-span';
import { storey } from './sky-gate-cabins';
import type { ShipContext } from './spec';

const [, inside, outside, base] = section(upperLounge.level);
const centre = spanX((inside + outside) / 2);
const roof = lowerLounge.level + lowerLounge.floors * storey;
const size = 512;

export function corniceSection() {
  const stations = Array.from({ length: size + 1 }, (_, i) => {
    const point = eavePoint(upperLounge.angle * ((2 * i) / size - 1));
    const x = point.x - centre;
    const z = point.z - fore;
    const radius = Math.hypot(x, z);
    return { ...point, phase: x / (radius - z), radius };
  });
  const left = stations[0]!.phase;
  const span = stations[size]!.phase - left;
  const pixels = new Uint16Array(size * 4);
  let j = 1;
  for (let i = 0; i < size; i++) {
    const phase = left + (span * (i + 0.5)) / size;
    while (j < size && stations[j]!.phase < phase) j++;
    const a = stations[j - 1]!;
    const b = stations[j]!;
    const t = (phase - a.phase) / (b.phase - a.phase);
    const pack = (u: number, v: number) => DataUtils.toHalfFloat(u + (v - u) * t);
    pixels[i * 4] = pack(a.radius - base, b.radius - base);
    pixels[i * 4 + 1] = pack(a.nx, b.nx);
    pixels[i * 4 + 2] = pack(a.nz, b.nz);
    pixels[i * 4 + 3] = pack(a.rake, b.rake);
  }
  const map = new DataTexture(pixels, size, 1, RGBAFormat, HalfFloatType);
  map.name = 'Sky Gate · foredeck eave section';
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return { map, left, span };
}

export function eaveShadow(ctx: ShipContext) {
  const { map, left, span } = corniceSection();
  const arc = texture(ctx.bag.track(map));
  const sun = lightVector(ctx);
  const [lipHeight, lipReach] = lowerLip[2];
  return (shadow: Node<'float'> = float(1)) =>
    Fn(() => {
      const result = shadow.toVar();
      const p = positionLocal;
      const pixel = fwidth(positionView).length().toConst();
      const belt = p.y
        .sub(roof)
        .smoothstep(1.6, 6.55)
        .mul(p.y.sub(upperLounge.level).smoothstep(-7.2, lowerLip[0][0]).oneMinus())
        .mul(p.z.negate().add(fore).smoothstep(127, 205));
      If(belt.greaterThan(0).and(sun.y.greaterThan(0.01)), () => {
        const height = sun.y.max(0.01);
        const distance = p.y
          .negate()
          .add(upperLounge.level + lipHeight)
          .div(height);
        const at = p.xz.sub(vec2(centre, fore)).add(sun.xz.mul(distance));
        const radius = at.length().max(1);
        const u = at.x.div(radius.sub(at.y).max(1)).sub(left).div(span);
        const profile = arc.sample(vec2(u, 0.5)).level(float(0));
        const face = profile.yz;
        const gap = radius.sub(base).sub(profile.x).mul(face.dot(at).div(radius));
        const slope = face.dot(sun.xz).div(height).add(profile.w);
        let edge = gap;
        for (const [y, reach] of lowerLip.slice(0, 5)) {
          if (y === lipHeight) continue;
          edge = edge.min(gap.add(slope.mul(y - lipHeight)).add(lipReach - reach));
        }
        const feather = distance.mul(0.096).add(0.52).add(pixel);
        const visibility = edge.smoothstep(feather.negate(), feather);
        const ends = u.min(u.oneMinus()).smoothstep(0, 0.023);
        const weight = belt.mul(ends).mul(sun.y.smoothstep(0.01, 0.04));
        result.assign(mix(shadow, visibility, weight));
      });
      return result;
    })();
}
