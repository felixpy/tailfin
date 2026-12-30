import type { Node } from 'three/webgpu';
import { float, Fn, If, mix, modelWorldMatrix, vec2, vec3, vec4 } from 'three/tsl';
import type { VehicleContext } from '../index';
import { basinReturn } from './basin-return';
import { glazedFloor } from './glazed-floor';
import type { laneOptics } from './lane-optics';
import type { waterPaths } from './optics';
import { apertureThroughShoe, lowerShoe, perimeter } from './shell-bed-transmission';
import {
  bearing,
  glassAbsorption,
  glassIndex,
  plateThickness,
  seating,
  waterIndex,
} from './shell-laminate';

type F = Node<'float'>;
type V = Node<'vec3'>;

function transfer(sin2: F) {
  const glass = sin2
    .negate()
    .add(glassIndex ** 2)
    .sqrt();
  const water = sin2
    .negate()
    .add(waterIndex ** 2)
    .max(0)
    .sqrt();
  const air = sin2.oneMinus().max(0).sqrt();
  const power = (a: F, b: F) => a.sub(b).div(a.add(b).max(0.00001)).pow2();
  function layer(a: F, b: F, c: F) {
    const front = power(a, b);
    const back = power(b, c);
    return front.oneMinus().mul(back.oneMinus()).div(front.mul(back).oneMinus().max(0.00001));
  }
  const s = layer(water, glass, air);
  const p = layer(water.div(waterIndex ** 2), glass.div(glassIndex ** 2), air);
  const shift = float(plateThickness).div(glass);
  const coating = vec3(...glassAbsorption)
    .mul(shift.mul(-glassIndex))
    .exp();
  return { shift, transmission: coating.mul(s.add(p).mul(0.5)) };
}

function plane(p: V) {
  return vec2(p.x, p.y.negate().sub(1.5));
}

export function apertureOptics(
  ctx: VehicleContext,
  paths: ReturnType<typeof waterPaths>,
  depth: number,
  water: F,
  daylight: F,
) {
  if (!ctx.reflectSky) return;
  const tangent = paths.passed.xy.mul(vec2(waterIndex, -waterIndex));
  const { shift, transmission } = transfer(tangent.dot(tangent));
  const front = plane(paths.hit);
  const rear = front.add(tangent.mul(shift));
  const bond = perimeter(front).sub(seating).smoothstep(0, 0.035).mul(0.4).add(0.6);
  const opening = apertureThroughShoe(rear, tangent);
  const edge = perimeter(front).sub(seating).min(perimeter(rear).sub(bearing));
  const floor = paths.hit.z.add(depth).abs().smoothstep(0.003, 0.04).oneMinus();
  const cover = edge.div(edge.fwidth().clamp(0.002, 0.08)).smoothstep(-0.55, 0.55).mul(floor);
  function clearance(camera: V, ray: V) {
    const direct = ray.xy.mul(vec2(1, -1)).div(ray.z.negate().max(0.001));
    const straight = plane(camera).add(direct.mul(camera.z.add(depth)));
    const foot = straight.add(direct.mul(plateThickness + 0.15));
    return perimeter(straight).min(perimeter(foot)).sub(bearing);
  }
  const trace = cover.mul(water).mul(paths.exit.z.negate().smoothstep(0, 0.023));
  const finite = edge.smoothstep(0.015, 0.16).oneMinus().mul(water);
  const sample = mix(paths.refracted, paths.wallUv, finite);

  const origin = vec3(rear.x, rear.y.add(1.5).negate(), -depth - plateThickness);
  const world = modelWorldMatrix.mul(vec4(origin, 1)).xyz;
  const heading = modelWorldMatrix.mul(vec4(paths.exit, 0)).xyz;
  const exterior = ctx.reflectSky(world, heading, 'terrain');
  const support = lowerShoe(rear, tangent, daylight);
  return {
    sample,
    resolve(
      { through, cover: cable, origin: camera, ray }: ReturnType<typeof laneOptics>,
      nearest: F,
    ) {
      const space = clearance(camera, paths.eye.negate()).min(clearance(camera, ray));
      const shared = space.smoothstep(0.025, 0.32).mul(edge.smoothstep(0.16, 0.36));
      const aligned = shared.mul(paths.cloud.smoothstep(0.18, 0.96));
      const clear = cable.max(nearest).oneMinus();
      const weight = aligned.oneMinus().mul(trace).mul(clear).toConst();
      const light = Fn(() => {
        const result = vec3(0).toVar();
        If(weight.mul(opening).greaterThan(0), () => {
          result.assign(exterior);
        });
        return result;
      })();
      const exit = mix(support, light, opening).mul(transmission).mul(bond);
      const lattice = glazedFloor(ctx, front, rear, tangent, daylight);
      const border = basinReturn(ctx, camera, ray, paths.hit, front, depth, daylight, floor);
      const visible = water.mul(clear);
      const footprint = floor.mul(visible);
      const panel = lattice.opacity.mul(footprint);
      const lining = lattice.well.open.oneMinus().mul(footprint).mul(opening);
      const curb = border.opacity.mul(visible);
      const frame = panel.max(curb).max(lining);
      const sky = mix(through.rgb, exit, weight);
      const glass = mix(sky, lattice.well.light.mul(transmission).mul(bond), lining);
      const glazing = mix(glass, lattice.color, panel);
      return {
        color: mix(glazing, border.color, curb),
        cloud: weight.oneMinus().mul(frame.oneMinus()),
        frame,
      };
    },
  };
}
