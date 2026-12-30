import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  MathUtils,
  Matrix4,
  Mesh,
  Vector3,
  type Bone,
  type Material,
} from 'three/webgpu';
import { joint } from '@/plugins/sdk/model';
import type { biped } from '@/plugins/sdk/articulation';
import { uniform } from 'three/tsl';
import type { Dye } from './outfit';
import { nylon } from './poses-nylon';
import type { ShipContext } from './spec';

const { PI, sin, cos } = Math;
const { lerp, smoothstep } = MathUtils;
const ARM_CELLS = 6;
const LEG_CELLS = 7;

type Sides = ReturnType<typeof biped>['sides'];
function anchors(ctx: ShipContext, { side, sign: s, measure }: Sides[number]) {
  const elbowAt = measure.upperArm / (measure.upperArm + measure.forearm);
  const kneeAt = measure.thigh / (measure.thigh + measure.shin);
  const contacts: { bone: Bone; offset: Vector3; point: Vector3 }[] = [];
  function pin(name: string, x = 0, y = 0, z = 0) {
    const point = new Vector3();
    contacts.push({ bone: joint(ctx.model, name), offset: new Vector3(x * s, y, z), point });
    return point;
  }
  const shoulder = pin('Arm' + side, 0, -0.007, -0.014);
  const elbow = pin('Elbow' + side, 0, -0.004, -0.016);
  const wrist = pin('Wrist' + side, 0, 0, 0.014);
  const chest = pin('Chest', Math.abs(measure.shoulder.x) * 0.707, -0.016);
  const hip = pin('Hip' + side);
  const knee = pin('Knee' + side);
  const ankle = pin('Ankle' + side);
  const gathered = new Vector3();
  function update(inverse: Matrix4, release: number) {
    for (const { bone, offset, point } of contacts) {
      point.copy(offset).applyMatrix4(bone.matrixWorld).applyMatrix4(inverse);
    }
    gathered.lerpVectors(shoulder, hip, 0.42);
    gathered.x += 0.067 * s;
    gathered.y -= 0.072;
    elbow.lerp(gathered, release);
    gathered.lerpVectors(shoulder, hip, 0.86);
    gathered.x += 0.116 * s;
    gathered.y -= 0.087;
    wrist.lerp(gathered, release);
  }
  return { s, shoulder, elbow, wrist, chest, hip, knee, ankle, elbowAt, kneeAt, update };
}
type Anchors = ReturnType<typeof anchors>;

function leg(p: Vector3, a: Anchors, v: number) {
  if (v < a.kneeAt) p.lerpVectors(a.hip, a.knee, v / a.kneeAt);
  else p.lerpVectors(a.knee, a.ankle, (v - a.kneeAt) / (1 - a.kneeAt));
}

function flank(p: Vector3, a: Anchors, v: number) {
  if (v < 0.13) p.lerpVectors(a.shoulder, a.chest, v / 0.13);
  else if (v < 0.385) p.lerpVectors(a.chest, a.hip, (v - 0.13) / 0.255);
  else leg(p, a, (v - 0.385) / 0.615);
  p.x += a.s * 0.024 * smoothstep(v, 0.21, 0.43);
}

function normals(
  position: BufferAttribute,
  normal: BufferAttribute,
  columns: number,
  rows: number,
  right: boolean,
) {
  const stride = (columns + 1) * 3;
  const p = position.array;
  let k = 0;
  for (let side = 0; side < 2; side++) {
    const facing = right === (side === 0) ? -1 : 1;
    for (let row = 0; row <= rows; row++) {
      const above = row > 0 ? stride : 0,
        below = row < rows ? stride : 0;
      for (let i = 0; i <= columns; i++, k += 3) {
        const l = i > 0 ? k - 3 : k,
          r = i < columns ? k + 3 : k;
        const a = k - above,
          b = k + below;
        const ux = p[r]! - p[l]!,
          uy = p[r + 1]! - p[l + 1]!,
          uz = p[r + 2]! - p[l + 2]!;
        const vx = p[b]! - p[a]!,
          vy = p[b + 1]! - p[a + 1]!,
          vz = p[b + 2]! - p[a + 2]!;
        const x = uy * vz - uz * vy,
          y = uz * vx - ux * vz,
          z = ux * vy - uy * vx;
        const factor = facing / Math.sqrt(x * x + y * y + z * z + 1e-20);
        normal.setXYZ(k / 3, x * factor, y * factor, z * factor);
      }
    }
  }
  normal.needsUpdate = true;
}

function wing(ctx: ShipContext, material: Material, a: Anchors, other?: Anchors) {
  const tail = !!other;
  const cells = tail ? LEG_CELLS : ARM_CELLS;
  const columns = cells * 6,
    rows = tail ? 30 : 40;
  const sheet = (columns + 1) * (rows + 1);
  const geometry = ctx.bag.track(new BufferGeometry());
  const position = new BufferAttribute(new Float32Array(sheet * 6), 3).setUsage(DynamicDrawUsage);
  const normal = new BufferAttribute(new Float32Array(sheet * 6), 3).setUsage(DynamicDrawUsage);
  const tex = new BufferAttribute(new Float32Array(sheet * 4), 2);
  const pattern = new BufferAttribute(new Float32Array(sheet * 4), 2);
  const color = new BufferAttribute(new Float32Array(sheet * 6), 3);
  const faces: number[] = [];
  const right = tail || a.s > 0;
  const hem = new Float32Array(sheet),
    puckers = new Float32Array(sheet),
    folds = new Float32Array(sheet);
  const chamber = new Float32Array(sheet);
  const loft = new Float32Array(sheet);
  const air = new Float32Array(sheet);
  const drape = new Float32Array(sheet);
  const span = Array.from({ length: columns + 1 }, (_, i) => {
    const u = i / columns;
    return { u, correction: new Vector3(), arch: sin(u * PI) };
  });

  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    for (let i = 0; i <= columns; i++) {
      const { u, arch } = span[i]!;
      const k = j * (columns + 1) + i;
      const rib = Math.sqrt(Math.abs(sin(PI * u * cells)));
      const crown = Math.sqrt(sin(v * PI));
      const pleat = 26 * u + 0.89 * sin(6 * v + 2.7 * u) + 0.33 * cos(17 * v + u);
      const gather = sin(pleat) + 0.26 * sin(2 * pleat + 0.6 * v);
      const strain =
        sin(46 * u - 23 * v + 2 * sin(7 * u + 9 * v)) + 0.74 * cos(83 * v + 12 * u + gather);
      const free = tail ? v : u;
      hem[k] = smoothstep(free, 0.8, 1) * (tail ? arch : sin(PI * v));
      folds[k] = (0.022 * gather + 0.002 * strain) * arch * (tail ? 0.36 + 0.64 * crown : crown);
      drape[k] = tail
        ? arch * v * (0.021 + 0.005 * gather)
        : 0.052 * u * sin(PI * v) + 0.018 * arch * crown;
      puckers[k] = (0.0023 * strain + 0.0016 * gather) * (0.34 + 0.66 * arch) * crown;
      const closure = smoothstep(1 - free, 0, 0.082) * (tail ? 1 : smoothstep(1 - v, 0, 0.246));
      chamber[k] = (0.014 + 0.024 * crown + 0.0096 * rib) * closure;
      loft[k] = (0.007 + 0.022 * crown + 0.0064 * rib) * closure;
      air[k] = tail ? arch * (0.013 + 0.065 * v ** 1.68) : 0.016 * arch * crown;
      const rootShade = tail
        ? smoothstep(Math.min(u, 1 - u), 0.05, 0.245)
        : smoothstep(u, 0.01, 0.31);
      const cuff = tail ? smoothstep(v, 0.02, 0.28) : smoothstep(v, 0.012, 0.13);
      const value = (0.58 + 0.25 * rootShade + 0.17 * cuff) * (0.89 + 0.092 * rib + 0.033 * strain);
      for (const base of [0, sheet]) {
        const n = k + base;
        pattern.setXY(n, u, v);
        tex.setXY(n, u * (tail ? 1.42 : 1.04), v * (tail ? 1.69 : 2.17));
        const shade = value * (base ? 0.936 : 1);
        color.setXYZ(n, shade, shade, shade);
        if (i === columns || j === rows) continue;
        const below = n + columns + 1;
        if (right === (base === 0)) faces.push(n, below, n + 1, n + 1, below, below + 1);
        else faces.push(n, n + 1, below, n + 1, below + 1, below);
      }
    }
  }
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('color', color);
  geometry.setAttribute('uv', tex);
  geometry.setAttribute('uv1', pattern);
  geometry.setIndex(faces);
  const cloth = new Mesh(geometry, material);
  cloth.name = tail ? 'Leg wing' : a.s > 0 ? 'Right arm wing' : 'Left arm wing';
  cloth.frustumCulled = false;
  cloth.castShadow = cloth.receiveShadow = true;

  const inner = new Vector3(),
    outer = new Vector3(),
    chord = new Vector3();
  function update(t: number, pressure: number, release: number, stance: number) {
    if (!tail) {
      for (const { u, correction } of span) {
        if (u < a.elbowAt) correction.lerpVectors(a.shoulder, a.elbow, u / a.elbowAt);
        else correction.lerpVectors(a.elbow, a.wrist, (u - a.elbowAt) / (1 - a.elbowAt));
        correction.sub(chord.lerpVectors(a.shoulder, a.wrist, u));
      }
    }
    const pulse = 0.0036 * pressure;
    const slack = 1 - pressure;
    for (let j = 0; j <= rows; j++) {
      const v = j / rows;
      if (other) {
        leg(inner, a, v);
        leg(outer, other, v);
        inner.x += 0.026;
        outer.x -= 0.026;
      } else {
        flank(inner, a, v);
        outer.lerpVectors(a.wrist, a.ankle, v);
        const edge = lerp(v, 1 - (1 - v) ** 2.89, 0.22 + 0.78 * pressure);
        outer.x = lerp(a.wrist.x, a.ankle.x, edge) - a.s * slack * 0.047 * sin(PI * v);
        const tuck = stance * smoothstep(v, 0.049, 0.474);
        const edgeBand = 1 - smoothstep(v, 0.689, 0.972);
        outer.lerp(inner, 0.958 * tuck);
        outer.x += a.s * 0.038 * tuck * (1 - tuck);
        outer.y = lerp(outer.y, inner.y - (0.026 + 0.009 * sin(PI * v)) * edgeBand, tuck);
        const fold = release * smoothstep(v, 0, 0.42);
        outer.lerp(inner, fold);
        outer.x += a.s * fold * 0.064 * (1 - v);
        outer.y -= fold * 0.059 * sin(PI * v);
        outer.x = a.s * Math.max(inner.x * a.s + 0.011, outer.x * a.s);
      }
      const gather = stance * smoothstep(v, 0.109, 0.399);
      const influence = (1 - v) ** 2 * (1 - gather);
      const width = Math.abs(inner.x - outer.x);
      const cuff = smoothstep(v, 0.025, 0.148);
      const flick = pulse * sin(25 * t - 9 * v + a.s);
      const scallop = tail ? 0.065 * pressure * v ** 2.51 : 0;
      const trough = (tail ? 0.124 : 0.062) * sin(PI * v * (tail ? 0.58 : 1));
      for (let i = 0; i <= columns; i++) {
        const { u, correction, arch } = span[i]!;
        const k = j * (columns + 1) + i;
        const seam = (tail ? Math.min(u, 1 - u) : u) * width;
        const taper = 0.096 + 0.904 * smoothstep(seam, 0.025, 0.161) * cuff;
        const x =
          lerp(inner.x, outer.x, u) +
          influence * correction.x +
          (tail ? 0 : a.s * folds[k]! * gather * 0.16);
        const bunch = stance * arch * (tail ? 1 : 0.135);
        const y =
          lerp(inner.y, outer.y, u) +
          influence * correction.y -
          air[k]! * pressure * taper +
          folds[k]! * slack * (tail ? 0.76 : 0.31 - 0.285 * gather) -
          bunch * trough +
          puckers[k]! * taper +
          flick * hem[k]!;
        const z =
          lerp(inner.z, outer.z, u) +
          influence * correction.z +
          scallop * arch -
          slack * drape[k]! +
          (tail ? bunch * v * v * 0.236 : 0);
        position.setXYZ(k, x, y - pressure * taper * chamber[k]!, z);
        position.setXYZ(k + sheet, x, y + pressure * taper * loft[k]!, z);
      }
    }
    position.needsUpdate = true;
    normals(position, normal, columns, rows, right);
  }
  return { cloth, update };
}

export function makeWingsuit(ctx: ShipContext, frame: Bone, dye: Dye, sides: Sides) {
  const slack = uniform(0);
  const sleeve = nylon(ctx, ARM_CELLS, false, dye, slack);
  const tail = nylon(ctx, LEG_CELLS, true, dye, slack);
  const left = anchors(ctx, sides[0]!),
    right = anchors(ctx, sides[1]!);
  const pieces = [
    wing(ctx, sleeve, left),
    wing(ctx, sleeve, right),
    wing(ctx, tail, left, right),
  ] as const;
  const inverse = new Matrix4();
  for (const panel of pieces) {
    panel.cloth.visible = false;
    frame.add(panel.cloth);
  }
  return (wingsuit: boolean, t: number, pressure: number, deployment: number, stance: number) => {
    for (const panel of pieces) panel.cloth.visible = wingsuit;
    if (!wingsuit) return;
    slack.value = 1 - pressure;
    inverse.copy(frame.matrixWorld).invert();
    const release = smoothstep(deployment, 0.048, 0.172);
    left.update(inverse, release);
    right.update(inverse, release);
    pieces[0].update(t, pressure * (1 - release), release, stance);
    pieces[1].update(t, pressure * (1 - release), release, stance);
    const hang = Math.max(stance, 0.76 * smoothstep(deployment, 0.27, 0.73));
    pieces[2].update(t, pressure * (1 - smoothstep(deployment, 0.074, 0.32)), 0, hang);
  };
}
