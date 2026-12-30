import * as T from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  float,
  mix,
  normalWorld,
  positionLocal,
  positionWorld,
  uniform,
  vec3,
  vertexColor,
} from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { railX } from './elevator-model-yard';
import type { ElevatorState } from './elevator-model';
import { timeScale } from './elevator-ride';

export function inductionRail(ctx: VehicleContext, limb: T.Node<'vec2'>) {
  const material = ctx.bag.track(
    new T.MeshStandardNodeMaterial({ name: 'Selene · induction rails' }),
  );
  const stock = attribute('finish', 'vec2');
  const paint = vertexColor().rgb;
  const view = cameraPosition.sub(positionWorld).normalize();
  const n = normalWorld.normalize();
  const facing = view.dot(n).clamp();
  const y = n.y.mul(facing).mul(2).sub(view.y);
  const earth = y.sub(limb.x).smoothstep(-0.205, 0.16).oneMinus();
  const fresnel = mix(vec3(0.042), paint, stock.y).add(facing.oneMinus().pow(5).mul(0.45));
  const returnLight = vec3(0.242, 0.36, 0.551).mul(earth).mul(limb.y).mul(fresnel);
  const drive = uniform(new T.Vector4());
  const distance = positionWorld.y.sub(drive.x);
  const lateral = positionLocal.x.abs().sub(railX).abs();
  const local = positionWorld.y.abs().smoothstep(16, 86).oneMinus();
  const witness = distance.div(4).add(0.5).fract().sub(0.5).abs().mul(4);
  const footprint = distance.fwidth().add(drive.y).max(0.002);
  const band = float(0.049)
    .sub(witness)
    .div(footprint)
    .add(0.5)
    .clamp()
    .mul(footprint.smoothstep(0.042, 0.39).oneMinus());
  const paintLine = band
    .mul(lateral.sub(0.095).abs().smoothstep(0.019, 0.028).oneMinus())
    .mul(local);
  const anodizing = vec3(0.723, 0.244, 0.056).mul(paintLine);
  const spine = lateral.smoothstep(0.021, 0.034).oneMinus();
  const cycle = positionWorld.y.div(2.4).sub(drive.z);
  const pulse = cycle
    .fract()
    .sub(0.5)
    .abs()
    .smoothstep(0.037, 0.143)
    .oneMinus()
    .mul(cycle.fwidth().smoothstep(0.026, 0.18).oneMinus())
    .mul(drive.w);
  const indication = vec3(0.116, 0.592, 0.736).mul(pulse.add(0.046)).mul(spine).mul(local);
  material.colorNode = paint.mul(0.88).add(anodizing);
  material.roughnessNode = stock.x.add(0.039);
  material.metalnessNode = stock.y;
  material.emissiveNode = paint.mul(0.077).add(returnLight).add(indication);
  function update(ride: ElevatorState) {
    const rate = ride.speed * timeScale;
    const quiet = ctx.reduceFlashes();
    drive.value.set(
      ride.travel % 4,
      rate * (quiet ? 0.28 : 0.042),
      (ride.travel / (4096 * 2.4)) % 1,
      quiet ? 0 : T.MathUtils.smoothstep(rate, 0, 420),
    );
  }
  return { material, update };
}
