import {
  BufferAttribute,
  MathUtils,
  Matrix3,
  Matrix4,
  SkinnedMesh,
  Vector3,
  type BufferGeometry,
  type Node,
} from 'three/webgpu';
import {
  attribute,
  float,
  modelViewMatrix,
  positionGeometry,
  positionLocal,
  uniform,
  varying,
  vec3,
  vec4,
} from 'three/tsl';
import type { Model } from '../index';

const { smoothstep, lerp } = MathUtils;
const { abs, atan2 } = Math;

function outward(p: Vector3, axis: Vector3) {
  return axis.set(p.x * 1.42, p.y - 1703, p.z + 19).normalize();
}

function settle(p: Vector3, shift: Vector3) {
  const front = smoothstep(-p.z, 34, 103);
  const top = smoothstep(p.y, 1747, 1808);
  const temple = smoothstep(abs(p.x), 47, 78) * smoothstep(p.y, 1697, 1772);
  const length = (12.4 + 10.3 * front) * top + 6.2 * temple;
  outward(p, shift).multiplyScalar(-length);
  shift.y -= top * (3.1 + front);
  shift.z += top * front * 3.8;
  return shift;
}

function isSkin(object: unknown): object is SkinnedMesh {
  return object instanceof SkinnedMesh;
}

const rings = 7;
const density = 218;
const followers = 3;

function cell(p: Vector3) {
  return Math.floor(p.x / 24) + 16 * Math.floor(p.y / 24) + 256 * Math.floor(p.z / 24);
}

function nearest(grid: Map<number, Vector3[]>, target: Vector3) {
  const origin = cell(target);
  let tip = target;
  let best = Infinity;
  for (let z = -256; z <= 256; z += 256) {
    for (let y = -16; y <= 16; y += 16) {
      for (let x = -1; x <= 1; x++) {
        const neighbours = grid.get(origin + x + y + z);
        if (!neighbours) continue;
        for (const vertex of neighbours) {
          const score = vertex.distanceToSquared(target);
          if (score < best) {
            best = score;
            tip = vertex;
          }
        }
      }
    }
  }
  return tip;
}

function comb(geo: BufferGeometry, head: number) {
  const index = geo.index!;
  const start = geo.getAttribute('position').count;
  const count = start + 2 * rings * followers * density;
  const pos = new Float32Array(count * 3);
  const norm = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const bones = new Uint8Array(count * 4);
  const weights = new Float32Array(count * 4);
  const shape = new Int16Array(count * 4);
  const faces = new (count < 65535 ? Uint16Array : Uint32Array)(
    index.count + 6 * (rings - 1) * followers * density,
  );
  pos.set(geo.getAttribute('position').array);
  norm.set(geo.getAttribute('normal').array);
  uv.set(geo.getAttribute('uv').array);
  bones.set(geo.getAttribute('skinIndex').array);
  weights.set(geo.getAttribute('skinWeight').array);
  faces.set(index.array);
  let next = start;
  let offset = index.count;
  let seed = 39;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const grid = new Map<number, Vector3[]>();
  const fringe: Vector3[] = [],
    quiff: Vector3[] = [],
    crown: Vector3[] = [],
    back: Vector3[] = [],
    sides: Vector3[] = [];
  const shift = new Vector3();
  function record(i: number, pigmentation: number) {
    const scale = 32767 / 32;
    shape[i * 4] = shift.x * scale;
    shape[i * 4 + 1] = shift.y * scale;
    shape[i * 4 + 2] = shift.z * scale;
    shape[i * 4 + 3] = pigmentation * 32767;
  }
  for (let i = 0; i < start; i++) {
    if (pos[3 * i + 1]! < 1.665) continue;
    const p = new Vector3().fromArray(pos, i * 3).multiplyScalar(1000);
    const angle = atan2(abs(p.x), -p.z - 17);
    const border =
      1678 +
      Math.max(0, 1.17 - angle) * 148 +
      22 * smoothstep(angle, 1.17, 1.39) -
      20 * smoothstep(angle, 1.56, 1.76);
    const fade =
      smoothstep(angle, 0.76, 1.05) *
      (1 - smoothstep(angle, 1.59, 1.84)) *
      smoothstep(abs(p.x), 53, 65) *
      (1 - smoothstep(p.y - border, -1, 23));
    if (fade) shape[i * 4 + 3] = -32767 * fade;
    if (p.y < 1697) continue;
    const boundary = 1762 - 10 * smoothstep(angle, 0.53, 0.76) - 56 * smoothstep(angle, 0.73, 1.04);
    const margin = p.y - boundary;
    if (margin < -4) continue;
    settle(p, shift).multiplyScalar(smoothstep(margin, -4, 11));
    record(i, -fade);
    const key = cell(p);
    const group = grid.get(key);
    if (group) group.push(p);
    else grid.set(key, [p]);
    if (angle < 1.06 && margin < 6) fringe.push(p);
    if (p.y > 1766 && p.z < -65) quiff.push(p);
    if (p.y > 1787 && p.z < 30) crown.push(p);
    if (p.z > 33 && p.y > 1754) back.push(p);
    if (abs(p.x) > 66 && p.y > 1716 && p.y < 1783) sides.push(p);
  }
  if (!fringe.length || !crown.length || !quiff.length || !sides.length || !back.length) return;
  const radial = new Vector3(),
    axis = new Vector3(),
    p = new Vector3(),
    temp = new Vector3();
  const n = new Vector3(),
    endNormal = new Vector3(),
    flow = new Vector3(),
    across = new Vector3();
  const crest = new Vector3(-1, 0.56, 0.24),
    temple = new Vector3(0, 0.91, 0),
    nape = new Vector3(0.08, -0.83, 0.75);
  for (let g = 0; g < density; g++) {
    const edge = g < 60;
    const field = edge ? fringe : g < 108 ? quiff : g < 154 ? crown : g < 194 ? sides : back;
    const root = field[Math.floor(random() * field.length)]!;
    outward(root, n);
    const side = smoothstep(abs(root.x), 44, 80);
    const rear = smoothstep(root.z, 15, 59);
    temple.z = -Math.sign(root.x) * (0.36 + (root.y - 1725) * 0.004);
    flow.crossVectors(n, crest).lerp(temple, side).lerp(nape, rear).projectOnPlane(n).normalize();
    across.crossVectors(n, flow).normalize();
    const length = (edge ? 12 : 31) + 24 * random() - side * 7 - rear * 13;
    const target = root
      .clone()
      .addScaledVector(flow, length)
      .addScaledVector(n, (-length * length) / 198)
      .addScaledVector(across, 13 * random() - 6);
    const tip = nearest(grid, target);
    const bend = 10 * random() - 5;
    const rise = (edge ? 1.5 : 3.1) + 3.5 * random() - side * 0.8;
    const chord = root.distanceToSquared(tip);
    const bow = chord / 780;
    const taper = smoothstep(chord, 32, 207) * (edge ? smoothstep(root.y, 1722, 1757) : 1);
    outward(tip, endNormal);
    const value = 0.31 + 0.38 * random();
    for (let h = 0; h < followers; h++) {
      const width =
        h === 0 ? (edge ? 0.48 : 1.03 - side * 0.42) + 0.87 * random() : 0.31 + 0.25 * random();
      const roll = (random() - 0.5) * (h === 0 ? 1.56 : 2.12);
      const flare = (random() - 0.5) * 5.2;
      const lift = (rise + (h === 0 ? -1.3 : 1.87 * random())) * (1 - 0.51 * rear) * taper;
      const loose = h === 2 ? (0.7 + random() * 2.2 - rear * 1.3) * taper : -0.9;
      const base = edge && h !== 2 ? lerp(-1.4, 0.17, taper) : -1.2;
      const shade = value + 0.23 * random();
      const sweep = 0.24 * random() - 0.12;
      for (let j = 0; j < rings; j++) {
        const t = j / (rings - 1);
        const arc = 4 * t * (1 - t);
        radial.copy(n).lerp(endNormal, t).normalize();
        const along = t + arc * sweep;
        const spread = flare * (0.28 + t);
        const height = (bow + lift) * arc + lerp(base, loose, t);
        p.copy(root)
          .lerp(tip, along)
          .addScaledVector(radial, height)
          .addScaledVector(across, spread + bend * arc);
        settle(p, shift)
          .addScaledVector(radial, -0.56 * lift * arc - 0.64 * Math.max(0, loose) * t * t)
          .addScaledVector(across, -0.72 * spread);
        const half = width * 0.5 * (0.08 + 0.92 * arc);
        axis.copy(across).applyAxisAngle(flow, roll + t * 0.35);
        for (let sign = -1; sign <= 1; sign += 2) {
          const i = next++;
          temp
            .copy(p)
            .addScaledVector(axis, sign * half)
            .multiplyScalar(0.001)
            .toArray(pos, 3 * i);
          temp
            .copy(radial)
            .addScaledVector(across, sign * 0.41 + roll * 0.31)
            .addScaledVector(flow, (2 * t - 1) * 0.3)
            .normalize()
            .toArray(norm, 3 * i);
          bones[4 * i] = head;
          weights[4 * i] = 1;
          record(i, shade * (0.73 + 0.27 * arc));
        }
        if (j) {
          const v = next - 4;
          faces.set([v, v + 2, v + 1, v + 1, v + 2, v + 3], offset);
          offset += 6;
        }
      }
    }
  }
  geo.setIndex(new BufferAttribute(faces, 1));
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('normal', new BufferAttribute(norm, 3));
  geo.setAttribute('uv', new BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new BufferAttribute(bones, 4));
  geo.setAttribute('skinWeight', new BufferAttribute(weights, 4));
  geo.setAttribute('wetHair', new BufferAttribute(shape, 4, true));
}

export function swimHair(model: Model, wet: Node<'float'>) {
  const mesh = model.byName.get('Streamline');
  if (!isSkin(mesh)) return;
  const { skeleton, geometry } = mesh;
  const id = skeleton.bones.findIndex((bone) => bone.name === 'Helmet');
  if (id < 0) return;
  if (!geometry.hasAttribute('wetHair')) comb(geometry, id);
  if (!geometry.hasAttribute('wetHair')) return;
  const joint = skeleton.bones[id]!;
  const inverse = skeleton.boneInverses[id]!;
  const local = new Matrix4();
  const rotation = new Matrix3();
  const frame = uniform(rotation).onObjectUpdate(() => {
    local
      .copy(mesh.matrixWorld)
      .invert()
      .multiply(joint.matrixWorld)
      .multiply(inverse)
      .multiply(mesh.bindMatrix);
    return rotation.setFromMatrix4(local);
  });
  const shape = attribute('wetHair', 'vec4');
  const fibre = shape.w.greaterThan(0);
  const depth = modelViewMatrix.mul(vec4(positionLocal, 1)).z.negate();
  const distant = depth.smoothstep(1.45, 3.2).mul(float(fibre));
  const shift = frame.mul(shape.xyz).mul(wet.add(distant).mul(0.032));
  const axis = vec3(
    positionGeometry.x.mul(1.42),
    positionGeometry.y.sub(1.703),
    positionGeometry.z.add(0.019),
  );
  const crown = modelViewMatrix.mul(vec4(frame.mul(axis), 0)).xyz.normalize();
  return {
    position: positionLocal.add(shift),
    head: frame,
    pigment: varying(shape.w).setInterpolation('perspective', 'centroid'),
    crown: varying(crown).setInterpolation('perspective', 'centroid'),
  };
}
