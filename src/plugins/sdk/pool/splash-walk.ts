import { Group, MathUtils, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import type { Ripple } from './splash-track';

const { lerp, smoothstep } = MathUtils;
const patch = () => ({ centre: new Vector3(), radius: 0 });
const row = () => ({ ...patch(), left: patch(), right: patch() });
type Patch = ReturnType<typeof patch>;
function leg(avatar: Group, side: 'L' | 'R') {
  const bones = ['Ankle' + side, 'Knee' + side, 'Hip' + side, 'Chest', 'Nape'].map((name) =>
    avatar.getObjectByName(name),
  );
  const points = bones.map(() => new Vector3());
  const axes = new Matrix4(),
    probe = new Vector3(),
    spot = patch();
  let lowest = Infinity;
  let wetAt = Infinity;
  const sole = [
    [-0.042, -0.054],
    [0, -0.061],
    [0.115, -0.069],
    [0.181, -0.068],
    [0.205, -0.062],
  ] as const;
  const sign = side === 'L' ? -1 : 1;
  const width = [0.052, 0.075, 0.107, 0.172, 0.138];
  function read(inverse: Matrix4 | null, eye: Vector3, yaw: number, level: number) {
    const { centre } = spot;
    if (!inverse || !bones.every(Boolean)) {
      const drop = Math.max(0, 1.562 - eye.y);
      const falling = drop - Math.min(drop, 0.084) * (1 - smoothstep(drop, 0.084, 0.26));
      const forward = 0.062 * (1 - smoothstep(falling, 0.15, 0.51));
      const offset = sign * (0.057 + 0.027 * smoothstep(falling, 0.18, 0.61));
      centre.set(
        eye.x + offset * Math.cos(yaw) - forward * Math.sin(yaw),
        0,
        eye.z - offset * Math.sin(yaw) - forward * Math.cos(yaw),
      );
      spot.radius = 0.059 + 0.026 * smoothstep(falling, 0.22, 0.59);
      return -level - falling;
    }
    for (let i = 0; i < bones.length; i++) {
      points[i]!.setFromMatrixPosition(bones[i]!.matrixWorld).applyMatrix4(inverse);
    }
    const ankle = points[0]!;
    let bottom = ankle.y;
    if (ankle.y > -0.002) {
      axes.multiplyMatrices(inverse, bones[0]!.matrixWorld);
      let weight = 0;
      centre.setScalar(0);
      for (const [y, z] of sole) {
        probe.set(0, y, z).applyMatrix4(axes);
        bottom = Math.min(bottom, probe.y);
        const w = 1 - smoothstep(probe.y, -0.023, 0.009);
        weight += w;
        centre.addScaledVector(probe, w);
      }
      if (weight) centre.divideScalar(weight);
      else centre.copy(ankle);
      centre.lerp(ankle, 1 - smoothstep(ankle.y, 0, 0.046));
      spot.radius = 0.039 + (0.027 * weight) / sole.length;
    } else {
      for (let i = 1; i < points.length; i++) {
        const p = points[i - 1]!,
          q = points[i]!;
        if (q.y < 0 && i + 1 < points.length) continue;
        const u = q.y > 0 ? -p.y / (q.y - p.y) : 1;
        centre.lerpVectors(p, q, u);
        spot.radius = lerp(width[i - 1]!, width[i]!, u);
        break;
      }
    }
    centre.y = 0;
    return bottom;
  }
  function step(dt: number, inverse: Matrix4 | null, eye: Vector3, root: Group) {
    const before = lowest;
    lowest = read(inverse, eye, root.rotation.y, root.position.y);
    if (lowest > 0 || wetAt !== Infinity) return;
    const fraction =
      Number.isFinite(before) && before > 0 ? Math.max(0, -lowest / (before - lowest)) : 0.55;
    return dt * fraction;
  }
  return {
    spot,
    step,
    get start() {
      return wetAt;
    },
    open(t: number) {
      wetAt = t;
    },
  };
}

function interpolate(out: Patch, a: Patch, b: Patch, f: number) {
  out.centre.lerpVectors(a.centre, b.centre, f);
  out.radius = lerp(a.radius, b.radius, f);
}

export class WalkTrack {
  private readonly root: Group;
  private readonly eye: Vector3;
  private readonly avatar: Group;
  private readonly axes = new Matrix4();
  private readonly inverse = new Quaternion();
  private readonly samples: ReturnType<typeof row>[] = [];
  private readonly feet: ReturnType<typeof leg>[];
  readonly line = row();
  split = 1;
  age = -1;
  closedAt = Infinity;
  constructor(root: Group, eye: Vector3, avatar: Group) {
    this.root = root;
    this.eye = eye;
    this.avatar = avatar;
    this.inverse.copy(root.quaternion).invert();
    this.feet = [leg(avatar, 'L'), leg(avatar, 'R')];
  }
  at(t: number, side?: number) {
    const sample = this.samples[Math.min(this.samples.length - 1, Math.max(0, Math.floor(t * 90)))];
    if (!sample || side === undefined) return sample;
    return side ? sample.right : sample.left;
  }
  start(side: number) {
    return this.feet[side]!.start;
  }
  observe(dt: number, disturb: Ripple) {
    const { eye, root, line, avatar, feet, samples } = this;
    if (this.age >= 0) this.age += dt;
    if (this.closedAt !== Infinity) return;
    const rig = avatar.visible && avatar.parent;
    if (rig) {
      avatar.updateWorldMatrix(true, true);
      this.axes.copy(rig.matrixWorld).invert();
      this.axes.elements[13] -= root.position.y;
    }
    const landed = feet.map((foot) => foot.step(dt, rig ? this.axes : null, eye, root));
    if (this.age < 0) {
      if (landed.every((h) => h === undefined)) return;
      this.age = Math.max(...landed.map((h) => h ?? 0));
    }
    const height = eye.y - root.position.y;
    this.split = smoothstep(height, 0.655, 1.074);
    let live = 0;
    line.centre.setScalar(0);
    for (let i = 0; i < 2; i++) {
      const foot = feet[i]!,
        h = landed[i];
      const { centre, radius } = foot.spot;
      if (h !== undefined) {
        foot.open(Math.max(0, this.age - h));
        disturb(centre.x, centre.z);
      }
      const p = i ? line.right : line.left;
      p.centre
        .subVectors(centre, root.position)
        .setY(0)
        .applyQuaternion(this.inverse)
        .divide(root.scale);
      p.radius = radius / root.scale.x;
      if (foot.start === Infinity) continue;
      live++;
      line.centre.add(p.centre);
    }
    line.centre.divideScalar(live);
    line.radius = lerp(0.165, 0.086, this.split) / root.scale.x;
    for (const p of [line.left, line.right]) interpolate(p, line, p, this.split);
    if (height < 0.24 || this.age >= 0.55) this.closedAt = this.age;
    const origin = samples.at(-1) ?? line;
    const start = samples.length - 1;
    const target = Math.floor(Math.min(0.55, this.age) * 90);
    for (let i = start + 1; i <= target; i++) {
      const f = (i - start) / (target - start),
        next = row();
      interpolate(next, origin, line, f);
      interpolate(next.left, origin.left, line.left, f);
      interpolate(next.right, origin.right, line.right, f);
      samples.push(next);
    }
  }
}
