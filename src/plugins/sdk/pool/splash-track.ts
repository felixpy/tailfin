import {
  Euler,
  MathUtils,
  Matrix4,
  Quaternion,
  Vector3,
  type Group,
  type Object3D,
} from 'three/webgpu';
import type { createDive } from './dive';
import { waterDatum } from './pool-entry';
import type { WalkTrack } from './splash-walk';

export type Jump = ReturnType<typeof createDive>;
export type Ripple = (x: number, z: number) => void;
const sampleHz = 90;
export type Track = EntryTrack | WalkTrack;
const stations = [
  ['Wrist', 0, 0.164, 0.033, 1.266, -0.082, 0.043],
  ['Elbow', 0, 0, 0.131, 0.831, -0.049, 0.061],
  ['Arm', 0, 0, 0.168, 0.543, -0.025, 0.105],
  ['Chest', 0, 0, 0, 0.345, 0.017, 0.169],
  ['Hip', 0, 0, 0.106, 0, -0.002, 0.128],
  ['Knee', 0, 0, 0.068, -0.445, -0.012, 0.078],
  ['Ankle', 0, 0, 0.041, -0.885, 0.012, 0.055],
  ['Ankle', 0.199, -0.04, 0.041, -1.081, -0.045, 0.035],
] as const;
const lengths = stations.length;
const sections = ['L', 'R'].flatMap((s, i) =>
  stations.map(([name, y, z, x, h, d, radius]) => ({
    name: name === 'Chest' ? name : name + s,
    offset: new Vector3(0, y, z),
    extended: new Vector3(i ? x : -x, h, d),
    radius,
  })),
);
const frame = () => sections.map(() => new Vector3());
function slice() {
  return { body: frame(), centre: new Vector3(), radius: 0, wet: [] as number[] };
}
type Slice = ReturnType<typeof slice>;

function waterline(row: Slice) {
  const { body, centre, wet } = row;
  centre.setScalar(0);
  wet.length = 0;
  let area = 0,
    radius = 0,
    top = -Infinity;
  for (let i = 0; i < body.length; i++) {
    const p = body[i]!,
      r = sections[i]!.radius;
    top = Math.max(top, p.y + r * 0.55);
    if (p.y < -0.014) wet.push(i);
    const weight = Math.max(0, 1 - Math.abs(p.y) / (r + 0.018)) ** 2;
    if (weight > 0) {
      centre.addScaledVector(p, weight);
      radius += weight * (r + Math.abs(p.x) * 0.37);
      area += weight;
    }
    if (i % lengths === 0) continue;
    const prev = body[i - 1]!;
    if (p.y > 0 === prev.y > 0) continue;
    const f = p.y / (p.y - prev.y);
    centre.addScaledVector(p, 1 - f).addScaledVector(prev, f);
    radius +=
      MathUtils.lerp(r, sections[i - 1]!.radius, f) +
      Math.abs(MathUtils.lerp(p.x, prev.x, f)) * 0.37;
    area++;
  }
  if (area > 0) centre.divideScalar(area);
  wet.sort((a, b) => body[b]!.y - body[a]!.y);
  centre.y = 0;
  row.radius = area > 0 ? MathUtils.clamp(radius / area, 0.047, 0.28) : 0;
  return top;
}

export class EntryTrack {
  private readonly last = frame();
  private readonly current = frame();
  private readonly orientation = new Quaternion();
  private readonly euler = new Euler();
  private readonly inverse = new Matrix4();
  private readonly contact = new Vector3();
  private links: (Object3D | undefined)[] = [];
  private readonly rows: Slice[] = [];
  private time = -1;
  private count = 0;
  readonly line = slice();
  readonly end = new Vector3();
  closedAt = Infinity;
  begin(jump: Jump, avatar: Group) {
    this.time = -1;
    this.count = 0;
    this.closedAt = Infinity;
    this.contact.copy(jump.contact);
    this.end.setScalar(0);
    this.line.centre.setScalar(0);
    this.links = sections.map((s) => avatar.getObjectByName(s.name));
  }
  at(t: number) {
    return this.rows[Math.min(this.count - 1, Math.max(0, Math.floor(t * sampleHz)))];
  }
  shed(
    t: number,
    offset: number,
    along: number,
    nearSurface: boolean,
    out: Vector3,
    speed: Vector3,
  ) {
    const row = this.at(t);
    if (!row?.wet.length) return false;
    const { wet, body } = row;
    const i = wet[Math.floor((nearSurface ? offset ** 2.2 : offset) * wet.length)]!;
    let j = i;
    if (i % lengths > 0 && body[i - 1]!.y < -0.014) j = i - 1;
    if (
      i % lengths < lengths - 1 &&
      body[i + 1]!.y < -0.014 &&
      (i === j || body[i + 1]!.y < body[j]!.y)
    )
      j = i + 1;
    const past = this.at(t - 1 / sampleHz)!;
    out.lerpVectors(body[i]!, body[j]!, along);
    speed
      .lerpVectors(past.body[i]!, past.body[j]!, along)
      .sub(out)
      .multiplyScalar(-sampleHz)
      .clampLength(0, 13.5);
    return true;
  }
  observe(jump: Jump, avatar: Group, disturb: Ripple) {
    const { pose, position } = jump;
    const t = pose.time;
    if (t <= this.time || this.time > 1.52) return;
    const parent = avatar.parent;
    const rig = parent && this.links.every(Boolean);
    if (rig) {
      avatar.updateWorldMatrix(true, true);
      this.inverse.copy(parent.matrixWorld).invert();
    } else {
      this.orientation.setFromEuler(this.euler.set(pose.pitch, pose.twist, pose.roll, 'ZXY'));
    }
    let lowest = this.current[0]!;
    for (let i = 0; i < sections.length; i++) {
      const spec = sections[i]!,
        p = this.current[i]!;
      if (rig) {
        p.copy(spec.offset).applyMatrix4(this.links[i]!.matrixWorld).applyMatrix4(this.inverse);
        p.y -= waterDatum;
      } else p.copy(spec.extended).applyQuaternion(this.orientation).add(position);
      p.sub(this.contact);
      if (p.y < lowest.y) lowest = p;
    }
    if (this.time < 0) {
      for (let i = 0; i < this.last.length; i++) this.last[i]!.subVectors(this.current[i]!, lowest);
      this.time = 0;
    }
    const target = Math.floor(Math.min(1.52, t) * sampleHz);
    for (; this.count <= target; this.count++) {
      const row = (this.rows[this.count] ??= slice());
      const clock = this.count / sampleHz;
      const alpha = t === this.time ? 1 : (clock - this.time) / (t - this.time);
      for (let i = 0; i < row.body.length; i++)
        row.body[i]!.lerpVectors(this.last[i]!, this.current[i]!, alpha);
      const top = waterline(row);
      if (this.closedAt === Infinity) {
        if (row.radius) this.end.copy(row.centre);
        if (top < 0 || clock >= 0.55) {
          this.closedAt = clock;
          disturb(this.contact.x + this.end.x, this.contact.z + this.end.z);
        }
      }
      if (!row.radius) row.centre.copy(this.end);
    }
    for (let i = 0; i < this.current.length; i++) {
      this.last[i]!.copy(this.current[i]!);
      this.line.body[i]!.copy(this.current[i]!);
    }
    waterline(this.line);
    if (!this.line.radius) this.line.centre.copy(this.end);
    this.time = t;
  }
}
