import type { DataTexture, MeshStandardNodeMaterial, Node } from 'three/webgpu';
import {
  attribute,
  float,
  fwidth,
  mix,
  positionLocal,
  texture,
  varying,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import { bandCoverage, stripCoverage } from './strip-coverage';
import { bayWidth } from './sky-gate-cabins';
import { suitePitch } from './sky-gate-loggias';

export function casingFinish(
  material: MeshStandardNodeMaterial,
  sheet: DataTexture,
  daylight: Node<'float'>,
  footprint: Node<'float'>,
) {
  const coord = varying(attribute('casing', 'float')).setInterpolation('perspective', 'centroid');
  const colors = varying(vertexColor()).setInterpolation('perspective', 'centroid').rgb;
  const facing = texture(
    sheet,
    vec2(positionLocal.z, positionLocal.y.add(positionLocal.x)).mul(vec2(1 / 69, 1 / 43)),
  );
  const x = coord.abs();
  const pixel = fwidth(coord).max(0.0001);
  const pier = coord.greaterThan(0);
  const course = x.div(suitePitch).fract().mul(suitePitch);
  const near = coord.notEqual(0).select(pixel.smoothstep(0.067, 0.276).oneMinus(), 0);
  const trim = bandCoverage(course.sub(0.065), float(0.041), pixel).mul(near);
  const shoe = pier.select(trim, 0);
  const spring = bandCoverage(course.sub(4.5), float(0.014), pixel);
  const anchor = bandCoverage(course.sub(0.125), float(0.012), pixel);
  const join = bandCoverage(course.sub(2.28), float(0.009), pixel);
  const period = bayWidth / 2;
  const seam = stripCoverage(x.div(period), float(0.017 / period), pixel.div(period));
  const gasket = pier.select(anchor.max(join).max(spring), seam).mul(near);
  const recess = course.smoothstep(4.06, 4.61).max(course.smoothstep(0, 0.24).oneMinus());
  const shade = pier.select(recess, 0).mul(near);
  const relief = gasket.mul(0.84).oneMinus().mul(shade.mul(0.35).oneMinus());
  const sliver = footprint.smoothstep(0.115, 0.29);
  const enamel = vec3(facing.a.mul(0.57).add(0.43).mul(sliver.mul(0.58).oneMinus()));
  material.vertexColors = false;
  material.colorNode = mix(enamel, vec3(0.465, 0.295, 0.135), shoe)
    .mul(relief)
    .mul(colors);
  const gloss = mix(facing.g.mul(0.54).add(0.204), 0.694, sliver);
  material.roughnessNode = mix(mix(gloss, 0.31, shoe), 0.82, gasket);
  material.metalnessNode = mix(0.13, 0.78, shoe);
  material.aoNode = facing.r.mul(0.64).add(0.57).min(1).mul(relief);
  material.emissiveNode = colors
    .mul(
      vec3(0.096, 0.119, 0.14)
        .mul(daylight)
        .add(vec3(0.056, 0.036, 0.024))
        .mul(sliver.mul(-0.45).add(1)),
    )
    .mul(relief)
    .mul(shoe.mul(-0.64).add(1));
}
