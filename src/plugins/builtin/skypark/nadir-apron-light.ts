import {
  fwidth,
  materialColor,
  materialRoughness,
  mix,
  uv,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import type { MeshPhysicalNodeMaterial, Node } from 'three/webgpu';
import { at } from './nadir-apron-layout';

function footprint(
  x: Node<'float'>,
  y: Node<'float'>,
  halfW: number,
  halfD: number,
  radius: number,
) {
  const edge = vec2(x.abs().sub(halfW), y.abs().sub(halfD)).max(0);
  return edge
    .dot(edge)
    .div(radius * radius)
    .add(1)
    .reciprocal();
}

export function apronLight(apron: MeshPhysicalNodeMaterial) {
  const st = uv().mul(26);
  const side = st.x.abs();
  const port = st.x.lessThan(0);
  const [z0, , x0] = at(0, 0),
    [z1, , x1] = at(1, 0);
  const relative = st.sub(vec2(x0, z0));
  const x = relative.dot(vec2(z1 - z0, x0 - x1));
  const forward = relative.dot(vec2(x1 - x0, z1 - z0));
  const main = footprint(x.abs().sub(5), forward.add(2.91).abs().sub(1.02), 0.59, 0.254, 0.472);
  const nose = footprint(x, forward.sub(19.18), 0.536, 0.182, 0.357);
  const tug = footprint(
    side.sub(port.select(151, 131)),
    st.y.sub(port.select(862, 854)),
    2.198,
    5.69,
    0.821,
  );
  const crane = footprint(side.sub(131), st.y.sub(port.select(840, 806)), 17.82, 11.17, 1.719);
  const feet = main.max(nose).max(tug).max(crane);
  const clearance = feet.mul(-0.886).add(1);
  const track = x
    .abs()
    .sub(5)
    .abs()
    .div(0.434)
    .pow2()
    .add(1)
    .reciprocal()
    .mul(forward.sub(9.4).div(23.5).pow2().add(1).reciprocal());
  const stop = forward.sub(19.18).abs();
  const line = x.abs().sub(0.107).max(forward.sub(26.3).abs().sub(25.8));
  const transverse = x.abs().sub(1.16).max(stop.sub(0.111));
  const paint = line
    .min(transverse)
    .div(fwidth(st).length().max(0.004))
    .smoothstep(-0.5, 0.5)
    .oneMinus()
    .mul(0.777)
    .mul(vertexColor().r);
  const worn = materialColor.rgb.mul(track.mul(-0.312).add(1));
  apron.colorNode = mix(worn, vec3(0.897, 0.465, 0.063), paint).mul(clearance);
  apron.roughnessNode = materialRoughness
    .add(track.mul(0.139))
    .add(paint.mul(0.135))
    .clamp(0.341, 0.789);
  const delta = side.sub(50.5).abs().sub(9.5).abs().min(side.sub(132).abs().sub(9).abs());
  const rail = delta.div(13).pow2().add(st.y.sub(811).abs().div(88).pow(4)).add(1).reciprocal();
  const doorstep = st.length().sub(736).abs().div(15).pow2().add(1).reciprocal();
  const lobby = side.div(36).pow(4).add(1).reciprocal();
  const gate = st.length().sub(732).div(22).pow2().add(1).reciprocal();
  const leads = side.sub(48.93).abs().sub(9.5).abs().min(side.sub(130.43).abs().sub(9).abs());
  const lamp = footprint(
    leads,
    st.y.sub(side.lessThan(91).select(756, 744)).div(26).add(0.5).fract().sub(0.5).mul(26),
    0.16,
    0.84,
    0.9,
  );
  apron.emissiveNode = vec3(0.073, 0.053, 0.034)
    .mul(rail)
    .add(vec3(0.21, 0.107, 0.051).mul(doorstep))
    .add(vec3(0.6, 0.302, 0.113).mul(lobby).mul(gate))
    .add(vec3(0.348, 0.194, 0.081).mul(lamp).mul(st.y.sub(815).abs().smoothstep(66, 77).oneMinus()))
    .mul(vertexColor().r)
    .mul(clearance);
}
