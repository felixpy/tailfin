import { dot, exp, float, mix, vec3 } from 'three/tsl';
import { RADIUS_KM, type Direction, type Scalar } from './orbital-field';

const scaleHeight = 7.62;
const curvature = (8 * scaleHeight) / (Math.PI * RADIUS_KM);

export function throughAtmosphere(
  color: Direction,
  ray: Direction,
  sun: Direction,
  normal: Direction,
  height: Scalar,
  incidence: Scalar,
) {
  const altitude = height.max(0).toConst();
  const density = exp(altitude.div(-scaleHeight)).toConst();
  const outward = dot(normal, ray).max(0).toConst();
  const mu = incidence.max(outward).toConst();
  const slant = float(2).div(mu.add(mu.pow2().add(curvature).sqrt()));
  const far = altitude.smoothstep(0, 10).mul(outward.smoothstep(0, 0.1).oneMinus());
  const chord = density.mul(far.add(1));
  const grazing = float(1).div(incidence.pow2().mul(136).add(1)).toConst();
  const haze = incidence.smoothstep(0.04, 0.68).oneMinus().mul(0.17);
  const column = slant.mul(chord).mul(grazing.mul(0.6).add(0.23).add(haze)).toConst();
  const extinction = exp(vec3(-0.057, -0.097, -0.204).mul(column))
    .oneMinus()
    .toConst();

  const elevation = dot(normal, sun).toConst();
  const alignment = dot(ray, sun).clamp(-1, 1).toConst();
  const dip = altitude.mul(2 / RADIUS_KM).sqrt();
  const lit = elevation.add(dip.mul(0.73)).smoothstep(-0.091, 0.072);
  const phase = alignment.pow2().mul(0.28).add(0.83);
  const irradiance = elevation.smoothstep(-0.086, 0.61).mul(0.61).add(0.5).mul(lit).mul(phase);
  const aerosol = density.mul(grazing.mul(0.69).add(0.31)).toConst();
  const scatter = vec3(0.047, 0.2, 0.5).add(vec3(0.53, 0.55, 0.51).mul(aerosol));

  const lowSun = elevation.add(0.021).add(altitude.mul(0.0032));
  const twilight = exp(lowSun.pow2().mul(-276)).toConst();
  const forward = float(1).div(alignment.oneMinus().mul(17).add(1));
  const sunset = vec3(1, 0.255, 0.051)
    .mul(forward.pow2().mul(1.58).add(0.285))
    .mul(aerosol)
    .mul(twilight);
  const source = scatter
    .mul(irradiance)
    .mul(twilight.mul(-0.76).add(1))
    .add(sunset)
    .add(vec3(0.0012, 0.003, 0.006));

  const oxygen = exp(height.sub(91).div(11).pow2().negate());
  const glow = oxygen.mul(elevation.smoothstep(-0.22, -0.045).oneMinus());
  return mix(color, source, extinction).add(vec3(0.003, 0.009, 0.009).mul(glow));
}
