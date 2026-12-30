import { float, mix, vec2, vec3, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { VehicleContext } from '../index';
import { waterLight } from './irradiance';
import { clubOpening, focusAt } from './shell-caustic';
import { wallLamp } from './shell-lamp-volume';
import { waterDatum } from './shell-dimensions';
import { x as cable } from './lane-axis';

type F = Node<'float'>;
type Pair = Node<'vec2'>;

const depth = 1.378;
const loss = vec3(-0.346, -0.128, -0.076);

function fixtures(at: Pair) {
  const drop = depth + wallLamp.y - waterDatum;
  const p = at.add(vec2(0, 1.5));
  const r = vec4(3.8, 3.8, 7.5, 7.5)
    .add(p.xxyy.mul(vec4(1, -1, 1, -1)))
    .max(0);
  const r2 = r.pow2().add(drop * drop);
  const flux = r.mul(drop);
  const sum = (dir: number) => {
    const relative = p.yyxx.sub(
      vec4(wallLamp.pitch, wallLamp.pitch, wallLamp.end, wallLamp.end).mul(dir),
    );
    return flux.div(r2.add(relative.pow2()).pow2());
  };
  const beam = sum(1)
    .add(sum(-1))
    .add(sum(0).mul(vec4(1, 1, 0, 0)));
  return beam.dot(vec4(0.196)).min(0.32);
}

export function floorIrradiance(ctx: VehicleContext, at: Pair, day: F) {
  const { sun, energy, skylight } = waterLight(ctx);
  const tangent = sun.xz.div(1.333);
  const run = float(depth).div(tangent.dot(tangent).oneMinus().sqrt()).toVar();
  const entry = at.add(tangent.mul(run)).toVar();
  const aperture = clubOpening(vec3(entry.x, waterDatum, entry.y), sun);
  const penumbra = aperture.run.mul(0.00467).add(0.029).clamp(0.028, 0.159);
  const rim = vec2(3.8, 7.5).sub(entry.add(vec2(0, 1.5)).abs());
  const light = aperture.clearance
    .div(penumbra)
    .smoothstep(-1, 1)
    .mul(rim.x.min(rim.y).smoothstep(-0.018, 0.043))
    .mul(sun.y.smoothstep(0.012, 0.16));
  const shade =
    ctx.id === 'nadir'
      ? entry.x.sub(cable).abs().smoothstep(0.019, 0.102).mul(0.73).add(0.27)
      : float(1);
  const corner = float(3.8)
    .sub(at.x.abs())
    .min(float(7.5).sub(at.y.add(1.5).abs()));
  const ao = corner.smoothstep(0, 0.71).mul(0.39).add(0.61);
  const wash = at.y
    .add(9)
    .mul(0.25)
    .add(1)
    .reciprocal()
    .add(at.x.add(7.16).mul(0.178).add(1).reciprocal());
  const cell = focusAt(entry.div(1.14), float(depth));
  const concentrated = cell.mul(12.5).add(0.71);
  const key = energy.rgb
    .mul(loss.mul(run).exp())
    .mul(sun.y.max(0).mul(light).mul(shade).mul(concentrated));
  const fill = skylight.rgb
    .mul(vec3(0.257, 0.365, 0.418))
    .mul(wash)
    .mul(day);
  const bounce = mix(vec3(0.033, 0.046, 0.052), vec3(0.054, 0.083, 0.095), day);
  const lamp = vec3(0.26, 0.89, 0.79).mul(fixtures(at));
  return key.add(fill.add(lamp).add(bounce).mul(ao)).toVar();
}
