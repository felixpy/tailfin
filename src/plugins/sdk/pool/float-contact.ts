import type { Node } from 'three/webgpu';
import { float, Fn, If, mix, positionLocal, uniformArray, vec2, vec4 } from 'three/tsl';
import type { poolDrift } from './pool-drift';

export type SurfaceGear = ReturnType<typeof poolDrift>['rafts'];

export function floatContact(rafts: SurfaceGear, time: Node<'float'>, inside: Node<'float'>) {
  const bodies = uniformArray<'vec4'>(
    rafts.map((r) => r.wet),
    'vec4',
  );
  const motion = uniformArray<'vec4'>(
    rafts.map((r) => r.motion),
    'vec4',
  );
  return Fn(() => {
    const slope = vec2(0).toVar();
    const shade = float(0).toVar();
    const near = float(0).toVar();
    const band = mix(float(0.067), float(0.72), inside);
    for (const [i, raft] of rafts.entries()) {
      const data = bodies.element(i);
      const delta = positionLocal.xy.sub(data.xy);
      const reach = raft.r + 0.74;
      If(delta.dot(delta).lessThan(reach * reach), () => {
        const turn = motion.element(i);
        const length = delta.length().max(0.0001);
        const across = delta.div(length);
        const ring = raft.kind === 'ring';
        const board = raft.kind === 'board';
        const off = ring ? length.sub(data.z) : length;
        const radius = ring ? 0.068 : 0.078;
        const a = vec2(turn.x, turn.y);
        const b = vec2(turn.y.negate(), turn.x);
        const local = vec2(delta.dot(a), delta.dot(b));
        const edges = local.abs().sub(vec2(0.1, 0.189));
        const side = edges.max(0);
        const dist = board
          ? side.length().add(edges.x.max(edges.y).min(0)).sub(0.05)
          : off.abs().sub(radius);
        const outward = side.mul(local.sign());
        const normal = board
          ? a.mul(outward.x).add(b.mul(outward.y)).div(side.length().max(0.0001))
          : across.mul(off.sign());
        const gap = dist.max(0);
        const contact = gap.mul(board ? -65 : -28).exp();
        const cast = gap.mul(-8.7).exp();
        const along = across.dot(turn.zw);
        const wave = dist.mul(48).sub(time.mul(13.8)).add(along.mul(2.6)).cos();
        const stern = along.negate().max(0).add(data.w.mul(0.24)).min(1);
        const wake = gap.mul(-4.9).exp().mul(stern).mul(wave).mul(0.068);
        slope.addAssign(normal.mul(wake.sub(contact.mul(0.13))));
        shade.assign(shade.max(contact.mul(0.39).add(cast.mul(0.27))));
        near.assign(near.max(dist.smoothstep(0.009, band).oneMinus()));
      });
    }
    return vec4(slope, shade.mul(inside.mul(-0.95).add(1)), near);
  })().toConst();
}
