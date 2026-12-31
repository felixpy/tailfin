import type { Node } from 'three/webgpu';
import { float, mix, vec2, vec3 } from 'three/tsl';
import { x as divider, glassEdge } from './lane-axis';
import type { VehicleContext } from '../index';
import { floorIrradiance } from './basin-light';

type F = Node<'float'>;
type Pair = Node<'vec2'>;

const pitchX = (3.8 + glassEdge) / 2;
const pitchZ = 2.5;
const boxDepth = 0.165;
const flange = 0.053;
function bay(at: Pair) {
  const size = vec2(pitchX, pitchZ);
  const cell = at.add(vec2(3.8, 9)).div(size).floor().max(0).min(vec2(1, 5));
  return cell.add(0.5).mul(size).sub(vec2(3.8, 9)).toConst();
}

function reveal(at: Pair, rear: Pair, tangent: Pair, day: F) {
  const half = vec2(pitchX / 2 - flange, pitchZ / 2 - flange);
  const from = rear.sub(bay(at)).toConst();
  const travel = half.sub(from.mul(tangent.sign())).div(tangent.abs().max(0.00001)).toConst();
  const run = travel.x.min(travel.y);
  const cosine = tangent.dot(tangent).oneMinus().max(0).sqrt();
  const depth = run.mul(cosine).toConst();
  const blur = depth.fwidth().clamp(0.0008, 0.042);
  const open = depth.sub(boxDepth).div(blur).smoothstep(-0.53, 0.53);
  const incidence = travel.x.lessThan(travel.y).select(tangent.x, tangent.y).abs();
  const sky = depth.smoothstep(0.015, boxDepth).mul(0.77).add(0.23);
  const seam = (t: number, w: number) =>
    depth
      .sub(t)
      .abs()
      .sub(w)
      .div(blur)
      .smoothstep(-0.52, 0.52)
      .oneMinus()
      .mul(
        float(2 * w)
          .div(blur)
          .min(1),
      );
  const edge = seam(0.027, 0.0035).add(seam(boxDepth - 0.018, 0.0035));
  const alloy = mix(vec3(0.027, 0.049, 0.058), vec3(0.067, 0.103, 0.118), sky);
  const face = alloy.mul(incidence.mul(-0.23).add(1)).add(vec3(0.091, 0.12, 0.128).mul(edge));
  const lining = mix(vec3(0.012, 0.022, 0.024), face, depth.smoothstep(0.014, 0.022));
  return { open, light: lining.mul(sky).mul(day.mul(0.93).add(0.07)) };
}

export function glazedFloor(ctx: VehicleContext, at: Pair, rear: Pair, tangent: Pair, day: F) {
  const p = at.add(vec2(0, 1.5)).toVar();
  const width = at.fwidth().max(0.001).min(0.142).toVar();
  const band = (distance: F, radius: number, blur: F) =>
    float(radius).sub(distance).div(blur).smoothstep(-0.51, 0.51);
  const stone = p.x.sub(glassEdge).div(width.x).smoothstep(-0.51, 0.51);
  const stripe = p.x
    .sub(divider)
    .abs()
    .sub((divider - glassEdge) / 2)
    .abs();
  const finish = p.x.greaterThan(divider).select(3.39, 5.082);
  const span = at.y.add(8.082).min(finish.sub(at.y));
  const bar = band(span.abs(), 0.096, width.y).mul(band(stripe, 0.515, width.x));
  const lane = band(stripe, 0.113, width.x).mul(span.div(width.y).smoothstep(-0.51, 0.51)).max(bar);
  const groutCell = at.div(0.113);
  const seam = groutCell.fract().sub(0.5).abs().oneMinus().sub(0.5).mul(0.113);
  const mortar = band(seam.x, 0.00167, width.x)
    .max(band(seam.y, 0.00167, width.y))
    .mul(width.x.max(width.y).smoothstep(0.026, 0.089).oneMinus());
  const variation = groutCell
    .floor()
    .dot(vec2(17.83, 3.21))
    .sin()
    .mul(1.91)
    .sin()
    .mul(0.069)
    .add(1);
  const shade = mix(vec3(0.58, 0.68, 0.694), vec3(0.039, 0.092, 0.211), lane);
  const tile = mix(shade.mul(variation), vec3(0.245, 0.286, 0.29), mortar);
  const light = floorIrradiance(ctx, at, day);
  const lit = tile.mul(light);
  const center = bay(at);
  const edge = (q: Pair) => {
    const offset = vec2(pitchX / 2, pitchZ / 2).sub(q.sub(center).abs());
    return offset.x.min(offset.y);
  };
  const blur = width.x.max(width.y);
  const d = edge(at);
  const rail = band(d, flange, blur);
  const web = band(edge(rear), flange, blur);
  const bead = band(d.sub(0.034).abs(), 0.0035, blur).mul(float(0.007).div(blur).min(1));
  const beams = mix(vec3(0.006, 0.017, 0.023), vec3(0.039, 0.074, 0.076), rail)
    .add(bead.mul(vec3(0.174, 0.224, 0.228)))
    .mul(light.mul(1.34).add(0.12));
  return {
    color: mix(beams, lit, stone),
    opacity: stone.max(rail).max(web),
    well: reveal(at, rear, tangent, day),
  };
}
