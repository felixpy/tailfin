import type { Node } from 'three/webgpu';
import { Fn, If, float, mix, output, positionLocal, vec2, vec3, vec4 } from 'three/tsl';
import type { VehicleContext } from '../index';
import { waterLight } from './irradiance';
import { clubOpening } from './vault-aperture';
import { clubStrips } from './club-lanterns';
import { windowTables } from './lounge-plan';
import { capCentre, flaskCentre, level, tableTop } from './club-deck-layout';

type U = Node<'vec2'>;
type F = Node<'float'>;

const { wash, port } = clubStrips;
const fixture = vec3(wash.x - wash.length * 0.36, wash.y, wash.z);
const returnLight = vec3(1, 0.704, 0.425);

export function transomImage(ray: Node<'vec3'>) {
  const reach = float(wash.y).sub(positionLocal.y).div(ray.y.max(0.01));
  const at = positionLocal.add(ray.mul(reach));
  const miss = at.x
    .sub(wash.x)
    .abs()
    .sub(wash.length / 2)
    .min(
      at.x
        .sub(port.x)
        .abs()
        .sub(port.length / 2),
    )
    .max(0);
  const blur = reach.mul(0.031).add(wash.width * 0.5);
  const gap = vec2(miss, at.z.sub(wash.z)).div(blur);
  const strip = gap.dot(gap).negate().exp().mul(ray.y.smoothstep(0.08, 0.24));
  return returnLight
    .mul(strip)
    .mul((wash.flux * wash.width) / Math.PI)
    .div(blur);
}

export function transomSpill(normal: Node<'vec3'>) {
  const offset = positionLocal.sub(vec3(windowTables[0][0], tableTop, windowTables[0][1]));
  return Fn(() => {
    const light = vec3(0).toVar();
    If(offset.dot(offset).lessThan(0.28 ** 2), () => {
      function radiance(d: Node<'vec3'>, power: number) {
        return d.dot(normal).max(0).mul(d.y).mul(power).div(d.dot(d).pow2());
      }
      const window = fixture.sub(positionLocal);
      const side = vec3(port.x, port.y, port.z).sub(positionLocal);
      const energy = radiance(window, wash.width * wash.length * wash.flux).add(
        radiance(side, port.width * port.length * port.flux),
      );
      const edge = offset.length().smoothstep(0.215, 0.28).oneMinus();
      light.assign(returnLight.mul(energy).mul(edge));
    });
    return light;
  })();
}

export function tableShadow(ctx: VehicleContext) {
  const { sun, energy } = waterLight(ctx);
  const table = vec2(...windowTables[0]);
  const at = positionLocal;
  const flask = at.xz.sub(vec2(flaskCentre[0], flaskCentre[2]));
  const cap = at.xz.sub(vec2(...capCentre));
  const lamp = fixture.sub(at);
  const pixel = at.xz.fwidth().length().mul(0.42).clamp(0.0002, 0.024);
  function shade(slope: U, spread: F) {
    const d = slope.dot(slope).max(0.00001);
    function distance(offset: U, from: number, to: number) {
      const h = offset.dot(slope).negate().div(d).clamp(from, to);
      return offset.add(slope.mul(h)).length();
    }
    function shadow(gap: F, r: number, softness: number) {
      return gap.sub(r).div(spread.add(softness)).smoothstep(-1, 1).oneMinus();
    }
    const lid = shadow(distance(cap, 0, 0.022), 0.025, 0.001);
    const foot = shadow(distance(flask, 0, 0.013), 0.039, 0.0012);
    const collar = shadow(distance(flask, 0.197, 0.201), 0.023, 0.003);
    const full = distance(flask, 0.011, level);
    const liquid = shadow(full, 0.036, 0.002);
    const wall = shadow(distance(flask, level, 0.179), 0.037, 0.003);
    const rim = shadow(distance(flask, 0.18, 0.22), 0.021, 0.003);
    const hard = lid.max(foot).max(collar.mul(0.61));
    const soft = liquid.mul(0.57).max(wall.mul(0.19)).max(rim.mul(0.26));
    const line = full.div(spread.add(0.009)).pow2().negate().exp().mul(foot.oneMinus());
    return vec3(hard.max(soft).oneMinus()).add(vec3(0.29, 0.64, 0.62).mul(line));
  }
  return Fn(() => {
    const gain = vec3(1).toVar();
    If(
      at.y.sub(tableTop).abs().lessThan(0.00025).and(at.xz.sub(table).length().lessThan(0.211)),
      () => {
        const source = clubOpening(at, sun);
        const direct = source.clearance
          .smoothstep(-0.04, 0.06)
          .mul(sun.y.smoothstep(0, 0.14))
          .mul(energy.r.smoothstep(0.003, 0.21));
        const sunlight = shade(sun.xz.div(sun.y.max(0.035)), pixel.add(0.001));
        const warm = shade(lamp.xz.div(lamp.y), pixel.add(0.012));
        const solar = mix(vec3(1), sunlight, direct.mul(0.68));
        gain.assign(solar.mul(mix(vec3(1), warm, direct.oneMinus().mul(0.455))));
      },
    );
    return vec4(output.rgb.mul(gain), output.a);
  })();
}
