import * as T from 'three/webgpu';
import { float, uniform, vec2, vec3 } from 'three/tsl';
import type { CrewSteps } from '../deck/locomotion';
import { handhold } from './elevator-model-grip';
import { observationPort } from './elevator-model-trim';

type V = T.Node<'vec3'>;

export function railContact(p: V) {
  const x = p.x.abs();
  const dz = p.z.sub(observationPort.z).abs().sub(handhold.offset);
  const dy = p.y.sub(handhold.center).abs().sub(handhold.pitch);
  const sockets = dz
    .pow2()
    .add(dy.pow2())
    .smoothstep(0.037 ** 2, 0.071 ** 2)
    .oneMinus();
  const grip = dz
    .pow2()
    .add(dy.max(0).pow2())
    .smoothstep(0.003 ** 2, 0.09 ** 2)
    .oneMinus();
  const wall = x.sub(2.11).abs().smoothstep(0.005, 0.024).oneMinus();
  const fillet = x
    .sub(2.015)
    .abs()
    .smoothstep(0.026, 0.066)
    .oneMinus()
    .mul(dy.abs().sub(0.022).abs().smoothstep(0.004, 0.023).oneMinus())
    .mul(dz.abs().smoothstep(0.02, 0.036).oneMinus());
  return sockets.mul(0.48).add(grip.mul(0.184)).mul(wall).add(fillet.mul(0.264)).oneMinus();
}

export function stationContact(p: V) {
  const center = vec2(p.x.add(1.122), p.y.sub(1.362));
  const radius = center.length();
  const near = p.z.sub(1.6675).abs().smoothstep(0.002, 0.016).oneMinus();
  const boss = radius.smoothstep(0.087, 0.139).oneMinus();
  const grip = center.x
    .abs()
    .smoothstep(0.01, 0.069)
    .oneMinus()
    .mul(center.y.add(0.169).abs().smoothstep(0.071, 0.113).oneMinus());
  const guard = center.x
    .abs()
    .sub(0.083)
    .abs()
    .smoothstep(0.009, 0.044)
    .oneMinus()
    .mul(center.y.add(0.191).abs().smoothstep(0.098, 0.127).oneMinus());
  const recess = radius
    .sub(0.068)
    .abs()
    .smoothstep(0.002, 0.012)
    .oneMinus()
    .mul(p.z.sub(1.648).abs().smoothstep(0.003, 0.016).oneMinus());
  const x = p.x.abs().sub(1.624);
  const dy = p.y.sub(1.149).abs().sub(0.363);
  const pad = vec2(x, dy).length().smoothstep(0.049, 0.097).oneMinus();
  const rail = vec2(x, dy.max(0)).length().smoothstep(0.006, 0.088).oneMinus();
  const bracket = pad
    .mul(0.51)
    .add(rail.mul(0.22))
    .mul(p.z.sub(1.701).abs().smoothstep(0.002, 0.014).oneMinus());
  const bell = vec2(p.x.sub(1.122), p.y.sub(1.161)).length().smoothstep(0.063, 0.095).oneMinus();
  return near
    .mul(boss.mul(0.69).max(grip.mul(0.66)).max(guard.mul(0.54)))
    .add(bell.mul(0.58).mul(near))
    .add(bracket)
    .add(recess.mul(0.56))
    .oneMinus();
}

export type Footprint = (origin: T.Vector3, yaw: number, steps?: CrewSteps) => void;

export function riderContact(p: V) {
  const pose = uniform(new T.Vector4(0, 0, 1, 0));
  const left = uniform(new T.Vector3()),
    right = uniform(new T.Vector3());
  const present = uniform(0);
  const track: Footprint = (foot, yaw, steps) => {
    present.value = steps ? 1 : 0;
    if (!steps) return;
    pose.value.set(foot.x, foot.z, Math.cos(yaw), Math.sin(yaw));
    left.value.copy(steps.left.goal);
    right.value.copy(steps.right.goal);
  };
  const rotate = (v: T.Node<'vec2'>) =>
    vec2(v.x.mul(pose.z).sub(v.y.mul(pose.w)), v.x.mul(pose.w).add(v.y.mul(pose.z)));
  const relative = rotate(p.xz.sub(pose.xy)).toVar();
  const boot = (sole: V) => {
    const local = relative.sub(vec2(sole.x, float(0.054).sub(sole.y)));
    const kernel = local.mul(vec2(10, 5.86));
    const ground = kernel.dot(kernel).mul(-1.24).exp();
    return ground.mul(sole.z.smoothstep(0.007, 0.157).oneMinus());
  };
  const broad = relative.dot(relative).mul(-6.9).exp().mul(0.4);
  const sole = boot(left).max(boot(right));
  const floor = p.y.abs().smoothstep(0.015, 0.151).oneMinus().mul(present);
  const occlusion = broad.add(sole.mul(0.52)).mul(floor).oneMinus();
  function shadow(sun: V) {
    const bearing = rotate(sun.xz);
    const point = vec3(relative.x, p.y, relative.y);
    const direction = vec3(bearing.x, sun.y, bearing.y);
    const cast = (center: V, radii: V) => {
      const to = center.sub(point).div(radii);
      const light = direction.div(radii).normalize();
      const depth = light.dot(to).max(0);
      const delta = to.sub(light.mul(depth));
      return delta.dot(delta).smoothstep(0.4, 1.8).oneMinus();
    };
    const upper = cast(vec3(0, 1.235, 0.039), vec3(0.267, 0.524, 0.218));
    const helmet = cast(vec3(0, 1.656, -0.048), vec3(0.141, 0.195, 0.166));
    const leg = (foot: V) =>
      cast(vec3(foot.x, 0.478, foot.y.negate().mul(0.42)), vec3(0.097, 0.497, 0.124));
    return upper.max(helmet).max(leg(left)).max(leg(right)).mul(0.91).mul(present).oneMinus();
  }
  return { track, occlusion, shadow };
}
