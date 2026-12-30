import {
  Color,
  Float32BufferAttribute,
  CylinderGeometry,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  MeshStandardMaterial,
  MeshStandardNodeMaterial,
  TorusGeometry,
  Vector3,
} from 'three/webgpu';
import { fract, fwidth, positionGeometry, smoothstep, varying, vec3 } from 'three/tsl';
import { slider } from './canopy-slider';
import { braid } from './canopy-cords';
import type { JumpPose, ShipContext } from './spec';
import type { ramAirWing } from './canopy-wing';

export type Pair = readonly [Vector3, Vector3];
const smooth = MathUtils.smoothstep;
const lateral = new Vector3(1, 0, 0);
const webbing = 0x1a2330;
const lowerCord = 0x242938;
const upperCord = 0x343d46;
const steering = 0x995527;
const toggle = 0xff690f;

function tape() {
  const geometry = new CylinderGeometry(1, 1, 1, 12, 3);
  const p = geometry.getAttribute('position');
  const n = geometry.getAttribute('normal');
  const color = [];
  const curve = (value: number) => Math.sign(value) * Math.abs(value) ** 0.45;
  for (let i = 0; i < p.count; i++) {
    const x = curve(p.getX(i)),
      z = curve(p.getZ(i)),
      h = p.getY(i);
    const y = Math.abs(h) > 0.4 ? h : Math.sign(h) * 0.402;
    p.setXYZ(i, x, y, z);
    if (n.getY(i) === 0) {
      const nx = x * x * x,
        nz = z * z * z;
      const length = Math.hypot(nx, nz);
      n.setXYZ(i, nx / length, 0, nz / length);
    }
    const shade = (Math.abs(h) > 0.4 ? 0.62 : 1) * (Math.abs(x) > 0.94 ? 0.82 : 1);
    color.push(shade, shade, shade);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(color, 3));
  return geometry;
}

function wovenTape() {
  const material = new MeshStandardNodeMaterial({
    name: 'Load-bearing webbing',
    vertexColors: true,
  });
  const weave = varying(positionGeometry.xy).setInterpolation('perspective', 'centroid');
  const x = weave.x.abs(),
    end = weave.y.abs();
  const row = x.sub(0.69).abs();
  const phase = weave.y.mul(72);
  const visible = smoothstep(0.18, 0.76, fwidth(phase)).oneMinus();
  const edge = smoothstep(0.026, 0.074, row).oneMinus();
  const dash = smoothstep(0.18, 0.4, fract(phase).sub(0.5).abs()).oneMinus();
  const hem = end.sub(0.444).abs().mul(19);
  const bar = smoothstep(0.045, 0.11, hem.sub(x).abs())
    .oneMinus()
    .mul(smoothstep(0.62, 0.71, x).oneMinus());
  const sewing = edge.mul(dash).max(bar).mul(visible);
  material.colorNode = vec3(sewing.mul(0.89).add(1));
  material.roughnessNode = sewing.mul(-0.14).add(0.77);
  return material;
}

function fittings({ bag }: ShipContext) {
  const rods = bag.track(new InstancedMesh(bag.track(tape()), bag.track(wovenTape()), 60));
  const rings = bag.track(
    new InstancedMesh(
      bag.track(new TorusGeometry(1, 0.162, 6, 18)),
      bag.track(new MeshStandardMaterial({ color: 0xb9c2c5, metalness: 0.78, roughness: 0.31 })),
      6,
    ),
  );
  for (const mesh of [rods, rings]) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.castShadow = mesh.receiveShadow = true;
  }
  rods.name = 'Suspension lines and webbing';
  rings.name = 'Slider grommets and brake guides';
  let count = 0;
  let hardware = 0;
  let painted = false;
  const y = new Vector3(),
    x = new Vector3(),
    z = new Vector3();
  const middle = new Vector3();
  const transform = new Matrix4();
  const paint = new Color();
  function span(a: Vector3, b: Vector3, width: number, tint: number, thickness = width) {
    const length = Math.max(y.subVectors(b, a).length(), 0.00001);
    if (length <= 0.00001) y.set(0, 1, 0);
    else y.multiplyScalar(1 / length);
    z.crossVectors(lateral, y);
    if (z.lengthSq() < 0.0001) z.set(-y.y, y.x, 0);
    z.normalize();
    x.crossVectors(y, z).multiplyScalar(width / 2);
    z.multiplyScalar(thickness / 2);
    middle.lerpVectors(a, b, 0.5);
    transform.makeBasis(x, y.multiplyScalar(length), z).setPosition(middle);
    rods.setMatrixAt(count, transform);
    if (!painted) rods.setColorAt(count, paint.setHex(tint));
    count++;
  }
  function eye(point: Vector3, axis: Vector3, radius: number) {
    z.copy(axis).normalize();
    y.crossVectors(z, lateral).normalize();
    x.crossVectors(y, z);
    transform.makeBasis(
      x.multiplyScalar(radius),
      y.multiplyScalar(radius),
      z.multiplyScalar(radius),
    );
    rings.setMatrixAt(hardware++, transform.setPosition(point));
  }
  function finish() {
    rods.count = count;
    rings.count = hardware;
    rods.instanceMatrix.needsUpdate = true;
    rings.instanceMatrix.needsUpdate = true;
    if (!painted && rods.instanceColor) rods.instanceColor.needsUpdate = true;
    painted = true;
    count = hardware = 0;
  }
  return { rods, rings, span, eye, finish };
}

export function rigging(ctx: ShipContext, wing: ReturnType<typeof ramAirWing>) {
  const root = new Group();
  const gear = fittings(ctx);
  const reef = slider(ctx);
  const braidLines = braid(ctx);
  root.add(gear.rods, gear.rings, reef.mesh, braidLines.mesh);
  const ribs = Array.from({ length: 10 }, () => Array.from({ length: 5 }, () => new Vector3()));
  const center = new Vector3(),
    axis = new Vector3(),
    back = new Vector3();
  const fork = new Vector3(),
    link = new Vector3(),
    guide = new Vector3();
  const cascade = new Vector3(),
    tab = new Vector3();
  const grip = new Vector3(),
    outer = new Vector3(),
    clasp = new Vector3();
  const sleeve = new Vector3();

  function lines(
    state: JumpPose,
    origin: Vector3,
    risers: Pair,
    toggles: Pair | undefined,
    extension: number,
  ) {
    for (let rib = 0; rib < ribs.length; rib++) {
      const rows = ribs[rib]!;
      for (let i = 0; i < rows.length; i++) wing.anchor(rows[i]!, rib, i);
    }
    const d = state.deployment;
    const stretch = 0.084 + 0.916 * extension;
    const slide = 1 - smooth(d, 0.33, 0.843);
    const clearance = 0.604 + 0.39 * smooth(d, 0.22, 0.346) * (1 - smooth(d, 0.38, 0.52));
    const width = stretch * (0.39 + 0.61 * smooth(d, 0.24, 0.48));
    const gathered = smooth(d, 0.75, 0.933);
    const hands = smooth(d, 0.68, 0.94);
    center.lerpVectors(ribs[4]![1]!, ribs[5]![2]!, 0.5);
    axis.subVectors(center, origin).normalize();
    back.crossVectors(lateral, axis).normalize();
    for (const side of [0, 1] as const) {
      const sign = 2 * side - 1;
      const shoulder = risers[side];
      fork
        .copy(shoulder)
        .addScaledVector(axis, 0.119 * stretch)
        .addScaledVector(lateral, sign * 0.037 * stretch);
      gear.span(shoulder, fork, 0.033, webbing, 0.009);
      for (const group of [0, 1] as const) {
        const fore = group * 2 - 1;
        const eye = reef.eyes[2 * side + group]!;
        link
          .copy(fork)
          .addScaledVector(axis, 0.396 * stretch)
          .addScaledVector(lateral, sign * 0.129 * stretch)
          .addScaledVector(back, fore * 0.082 * stretch);
        gear.span(fork, link, 0.025, webbing, 0.006);
        sleeve.lerpVectors(fork, link, 0.897);
        gear.span(sleeve, link, 0.027, 0x516274, 0.008);
        eye
          .copy(center)
          .addScaledVector(axis, -clearance * stretch)
          .addScaledVector(lateral, sign * 0.367 * width)
          .addScaledVector(back, fore * 0.253 * width)
          .lerp(link, 1 - (0.89 * slide + 0.041 - 0.029 * gathered));
        gear.eye(eye, axis, 0.023);
        gear.span(link, eye, 0.013, lowerCord);
        if (group === 1) {
          guide.lerpVectors(fork, link, 0.806).addScaledVector(back, 0.013);
          gear.eye(guide, axis, 0.012);
        }
        for (let station = 0; station < 5; station++) {
          const rib = ribs[side === 0 ? 4 - station : 5 + station]!;
          const a = rib[group * 2]!;
          const b = rib[group * 2 + 1]!;
          cascade.lerpVectors(a, b, 0.5).lerp(eye, 0.387);
          braidLines.cord(eye, cascade, 0.0042, lowerCord);
          for (const termination of [a, b]) {
            tab
              .subVectors(cascade, termination)
              .setLength(0.043 * stretch)
              .add(termination);
            braidLines.cord(cascade, tab, 0.0032, upperCord);
            gear.span(tab, termination, 0.014, 0x344657, 0.004);
          }
        }
      }

      const rear = reef.eyes[2 * side + 1]!;
      grip.copy(guide).addScaledVector(axis, -0.102 * stretch);
      if (toggles) grip.lerp(toggles[side], hands);
      clasp.copy(grip).addScaledVector(axis, 0.067);
      outer
        .copy(grip)
        .addScaledVector(lateral, sign * 0.042)
        .addScaledVector(axis, 0.016);
      gear.span(clasp, grip, 0.019, toggle, 0.009);
      gear.span(clasp, outer, 0.015, toggle, 0.006);
      gear.span(outer, grip, 0.016, toggle, 0.006);
      braidLines.cord(clasp, guide, 0.005, steering);
      braidLines.cord(guide, rear, 0.005, steering);
      cascade.set(0, 0, 0);
      for (let i = 0; i < 4; i++) cascade.add(ribs[side === 0 ? i : 9 - i]![4]!);
      cascade.multiplyScalar(0.25).lerp(rear, 0.384);
      braidLines.cord(rear, cascade, 0.0048, steering);
      for (let i = 0; i < 4; i++)
        braidLines.cord(cascade, ribs[side === 0 ? i : 9 - i]![4]!, 0.0035, steering);
    }
    gear.finish();
    braidLines.finish();
    reef.update(axis, slide, stretch);
  }
  return { root, lines };
}
