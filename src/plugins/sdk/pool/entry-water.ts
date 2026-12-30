import { type Group, MathUtils, Vector3, Vector4, type Node } from 'three/webgpu';
import { Fn, If, cos, sin, uniform, vec2, vec3 } from 'three/tsl';
import type { VehicleContext } from '../index';
import { waveField } from './ripples';
import type { WalkTrack } from './splash-walk';

type Pair = Node<'vec2'>;
const fields = new WeakMap<VehicleContext, ReturnType<typeof makeField>>();
export function entryWater(ctx: VehicleContext) {
  const found = fields.get(ctx);
  if (found) return found;
  const state = makeField();
  fields.set(ctx, state);
  ctx.bag.add(() => fields.delete(ctx));
  return state;
}

function makeField() {
  const clock = uniform(0);
  const wake = uniform(new Vector3(0, 0, 80));
  const previous = uniform(new Vector3(0, 0, 80));
  const feet = [uniform(new Vector4(0, 0, 0, 0)), uniform(new Vector4(0, 0, 0, 0))] as const;
  const centre = uniform(new Vector3());
  const phase = uniform(0);
  const local = new Vector3();
  function rest() {
    centre.value.z = 0;
    for (const f of feet) f.value.w = 0;
  }
  function press(track: WalkTrack, root: Group, angle: number) {
    const t = track.age;
    const decay = Math.max(0, t - track.closedAt);
    const height = 1 - MathUtils.smoothstep(decay, 0.006, 0.159);
    if (t < 0 || height === 0) {
      rest();
      return;
    }
    let live = 0,
      x = 0,
      z = 0;
    for (const [i, foot] of feet.entries()) {
      const age = t - track.start(i);
      const spot = i ? track.line.right : track.line.left;
      const impulse = MathUtils.smoothstep(age, 0, 0.048) * height * (i ? track.split : 1);
      local
        .copy(spot.centre)
        .multiply(root.scale)
        .applyQuaternion(root.quaternion)
        .add(root.position);
      const radius = spot.radius * root.scale.x + 0.018 + 0.28 * decay;
      foot.value.set(local.x, local.z, radius, impulse);
      x += local.x * impulse;
      z += local.z * impulse;
      live += impulse;
    }
    if (live <= 0) {
      rest();
      return;
    }
    phase.value = angle + 12 * t;
    centre.value.set(x / live, z / live, Math.min(1, live));
  }

  function concentrate(p: Pair) {
    const d = p.sub(centre.xy);
    const edge = vec2(3.8025, 7.5025).sub(centre.xy.add(vec2(0, 1.5)).mul(d.sign()));
    const u = d.abs().div(edge.clamp(0.001, 1.57));
    return p.sub(d.mul(u.smoothstep(0.34, 1).oneMinus()).mul(centre.z.mul(0.811)));
  }
  function pressure(p: Pair) {
    return Fn(() => {
      const result = vec3(0).toVar();
      const reach = p.sub(centre.xy);
      If(centre.z.greaterThan(0).and(reach.dot(reach).lessThan(0.31)), () => {
        for (const [i, foot] of feet.entries()) {
          const d = p.sub(foot.xy);
          const r = d.dot(d).add(0.000064).sqrt();
          const radial = d.div(r);
          const k = i ? vec2(24, 51) : vec2(-37, 23);
          const j = i ? vec2(72, -38) : vec2(53, 67);
          const a = d.dot(k).add(phase.mul(i ? -0.81 : 1));
          const b = d.dot(j).sub(phase.mul(i ? 0.59 : 1.22));
          const m = sin(a).mul(0.27).add(sin(b).mul(0.12)).add(0.66);
          const dm = k.mul(cos(a).mul(0.27)).add(j.mul(cos(b).mul(0.12)));
          const q = r.sub(foot.z).sub(sin(b).mul(0.005));
          const dq = radial.sub(j.mul(cos(b).mul(0.005)));
          const amplitude = q
            .pow2()
            .mul(-610)
            .exp()
            .mul(foot.w)
            .mul(i ? 0.022 : 0.026);
          const slope = dm.sub(dq.mul(q.mul(1220).mul(m))).mul(amplitude);
          result.addAssign(vec3(slope, amplitude.mul(m)));
        }
      });
      return result;
    })().toConst();
  }
  function level(p: Pair) {
    return waveField(p, clock, wake, previous).altitude.add(pressure(p).z);
  }
  return { clock, wake, previous, rest, press, concentrate, pressure, level, feet };
}
