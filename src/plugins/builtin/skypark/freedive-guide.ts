import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Mesh,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  Path,
  Shape,
  ShapeGeometry,
  TorusGeometry,
  type Node,
} from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  attribute,
  color,
  float,
  fract,
  fwidth,
  mix,
  normalLocal,
  positionLocal,
  smoothstep,
  uniform,
  uv,
  vec2,
  vertexColor,
} from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { portReturn } from '@/plugins/sdk/pool/submerged-light';
import { guideX, guideZ, startAngle, targetDepth, type Freediver } from './freedive-motion';

const cream = 0xf2edda,
  orange = 0xf45d24,
  alloy = 0xb3c5c9,
  dark = 0x152830,
  boot = 0x09181f;
const tau = Math.PI * 2;
const lampAngle = startAngle + 0.23;
const lensRadius = 0.306;
const halfLens = 0.057;

function reflectedLight(signal: Color, dye: Node<'vec3'>) {
  const p = positionLocal;
  const axis = vec2(Math.sin(lampAngle), Math.cos(lampAngle));
  const a = p.xz.dot(axis).abs();
  const b = p.xz.dot(vec2(Math.cos(lampAngle), -Math.sin(lampAngle))).abs();
  const radius = p.xz.length();
  const d2 = a
    .max(b)
    .sub(lensRadius)
    .pow2()
    .add(a.min(b).sub(halfLens).max(0).pow2())
    .add(p.y.pow2());
  const spill = float(0.0013).div(d2.add(0.0013));
  const hub = radius.smoothstep(0.065, 0.127);
  const rim = radius.smoothstep(0.238, 0.295);
  const contact = hub.mul(0.46).add(0.54).mul(rim.mul(-0.37).add(1));
  const face = normalLocal.y.abs().mul(p.y.abs().smoothstep(0.024, 0.05).oneMinus());
  const bounce = uniform(signal).mul(spill).mul(dye.mul(0.65).add(0.185));
  return { bounce, occlusion: mix(float(1), contact, face) };
}

function parts(ctx: VehicleContext) {
  const items: BufferGeometry[] = [];
  function add(g: BufferGeometry, paint: number) {
    const c = new Color(paint);
    const n = g.getAttribute('position').count;
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    g.setAttribute('color', new Float32BufferAttribute(colors, 3));
    g.setAttribute(
      'metal',
      new Float32BufferAttribute(new Float32Array(n).fill(paint === alloy ? 0.78 : 0.034), 1),
    );
    items.push(g);
  }
  function ring(y: number, r: number, t: number, paint: number) {
    add(
      new TorusGeometry(r, t, 8, r > 0.17 ? 72 : 32).rotateX(Math.PI / 2).translate(0, y, 0),
      paint,
    );
  }
  function sleeve(y: number, r: number, h: number, paint: number) {
    add(new CylinderGeometry(r, r, h, r > 0.17 ? 72 : 32).translate(0, y, 0), paint);
  }
  function finish(name: string, signal?: Color) {
    const geo = ctx.bag.track(mergeGeometries(items));
    for (const g of items) g.dispose();
    const material = ctx.bag.track(new MeshStandardNodeMaterial({ vertexColors: true }));
    const metal = attribute('metal', 'float');
    material.metalnessNode = metal;
    material.roughnessNode = metal.mul(-0.35).add(0.54);
    const dye = vertexColor().rgb;
    const fill = normalLocal.y.mul(0.072).add(0.195);
    const light = portReturn(ctx, dye, signal ? 0.76 : 0.42).add(dye.mul(fill));
    if (signal) {
      const { bounce, occlusion } = reflectedLight(signal, dye);
      material.emissiveNode = light.mul(occlusion).add(bounce);
      material.aoNode = occlusion;
    } else material.emissiveNode = light;
    const mesh = new Mesh(geo, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  return { add, ring, sleeve, finish };
}
type Parts = ReturnType<typeof parts>;

function clamp(plate: Parts, end: number) {
  const y = end * 0.091;
  plate.sleeve(end * 0.023, 0.084, 0.023, boot);
  plate.sleeve(end * 0.036, 0.078, 0.012, alloy);
  plate.sleeve(end * 0.047, 0.064, 0.012, dark);
  plate.sleeve(y, 0.05, 0.09, boot);
  const angle = startAngle - 0.32;
  for (const side of [-1, 1]) {
    plate.add(
      new CylinderGeometry(
        0.057,
        0.057,
        0.074,
        26,
        1,
        false,
        side < 0 ? Math.PI / 2 + 0.027 : -Math.PI / 2 + 0.027,
        Math.PI - 0.054,
      )
        .translate(0, y, 0)
        .rotateY(angle),
      orange,
    );
    for (const face of [-1, 1]) {
      plate.add(
        new RoundedBoxGeometry(0.051, 0.071, 0.021, 1, 0.005)
          .translate(side * 0.063, y, face * 0.013)
          .rotateY(angle),
        orange,
      );
      for (const [radius, length, z, paint, sides] of [
        [0.0135, 0.004, 0.025, alloy, 18],
        [0.0108, 0.01, 0.032, alloy, 6],
        [0.0051, 0.001, 0.0375, boot, 6],
      ] as const)
        plate.add(
          new CylinderGeometry(radius, radius, length, sides)
            .rotateX(Math.PI / 2)
            .translate(side * 0.071, y, face * z)
            .rotateY(angle),
          paint,
        );
    }
    plate.add(
      new CylinderGeometry(0.006, 0.006, 0.05, 10)
        .rotateX(Math.PI / 2)
        .translate(side * 0.071, y, 0)
        .rotateY(angle),
      dark,
    );
  }
  plate.sleeve(end * 0.134, 0.052, 0.011, alloy);
  plate.sleeve(end * 0.145, 0.039, 0.014, dark);
  plate.add(
    new CylinderGeometry(end > 0 ? 0.023 : 0.036, end > 0 ? 0.036 : 0.023, 0.062, 24).translate(
      0,
      end * 0.178,
      0,
    ),
    boot,
  );
  for (let i = 0; i < 3; i++) plate.ring(end * (0.16 + i * 0.014), 0.034 - i * 0.003, 0.0025, dark);
  plate.sleeve(end * 0.209, 0.025, 0.009, alloy);
}

function numerals() {
  const three = new Shape();
  three.moveTo(0, 0);
  three.lineTo(0, 12);
  three.lineTo(19, 12);
  three.quadraticCurveTo(28, 12, 28, 20);
  three.quadraticCurveTo(28, 28, 18, 28);
  three.lineTo(8, 28);
  three.lineTo(8, 39);
  three.lineTo(17, 39);
  three.quadraticCurveTo(26, 39, 26, 46);
  three.quadraticCurveTo(26, 53, 18, 53);
  three.lineTo(1, 53);
  three.lineTo(1, 65);
  three.lineTo(20, 65);
  three.quadraticCurveTo(39, 65, 39, 48);
  three.quadraticCurveTo(39, 37, 31, 34);
  three.quadraticCurveTo(41, 30, 41, 19);
  three.quadraticCurveTo(41, 0, 20, 0);
  three.closePath();
  const zero = new Shape();
  zero.absellipse(69, 32.5, 22, 33, 0, tau, false);
  const hole = new Path();
  hole.absellipse(69, 32.5, 9.5, 21, 0, tau, true);
  zero.holes.push(hole);
  return new ShapeGeometry([three, zero], 10).translate(-45.5, -32.5, 0).scale(0.001, 0.001, 0.001);
}

function depthTag(ctx: VehicleContext, signal: Color) {
  const tags = parts(ctx);
  const hanger = startAngle - 0.7;
  const x = Math.sin(hanger) * 0.282,
    z = Math.cos(hanger) * 0.282;
  const face = startAngle + 0.16;
  function mount(g: BufferGeometry, paint: number) {
    tags.add(g.rotateY(face).translate(x, 0, z), paint);
  }
  mount(new RoundedBoxGeometry(0.053, 0.023, 0.036, 1, 0.006).translate(0, -0.032, 0), dark);
  mount(new TorusGeometry(0.024, 0.004, 8, 28).rotateY(Math.PI / 2).translate(0, -0.058, 0), alloy);
  mount(new RoundedBoxGeometry(0.045, 0.042, 0.012, 1, 0.004).translate(0, -0.088, 0), orange);
  mount(new RoundedBoxGeometry(0.118, 0.158, 0.009, 2, 0.004).translate(0, -0.173, 0), cream);
  mount(new RoundedBoxGeometry(0.118, 0.028, 0.011, 1, 0.003).translate(0, -0.236, 0), orange);
  mount(
    new CylinderGeometry(0.01, 0.01, 0.016, 16).rotateX(Math.PI / 2).translate(0, -0.11, 0),
    alloy,
  );
  mount(
    new CylinderGeometry(0.005, 0.005, 0.017, 16).rotateX(Math.PI / 2).translate(0, -0.11, 0),
    boot,
  );
  for (const side of [-1, 1])
    mount(
      numerals()
        .rotateY(side < 0 ? Math.PI : 0)
        .translate(0, -0.17, side * 0.0049),
      boot,
    );
  return tags.finish('Depth tag', signal);
}

function targetPlate(ctx: VehicleContext, signal: Color) {
  const plate = parts(ctx);
  const disc = new Shape();
  disc.absarc(0, 0, 0.28, 0, tau, false);
  for (let j = 0; j < 8; j++) {
    const a = lampAngle + (j * tau) / 8;
    const hole = new Path();
    hole.absarc(0.145 * Math.sin(a), 0.145 * Math.cos(a), 0.031, 0, tau, true);
    disc.holes.push(hole);
  }
  const core = new ExtrudeGeometry(disc, {
    depth: 0.028,
    bevelSegments: 2,
    bevelSize: 0.003,
    bevelThickness: 0.003,
    curveSegments: 24,
  });
  plate.add(core.translate(0, 0, -0.014).rotateX(Math.PI / 2), cream);
  plate.ring(0, 0.283, 0.023, dark);
  plate.ring(0, 0.302, 0.016, boot);
  for (const end of [-1, 1]) {
    plate.ring(end * 0.017, 0.266, 0.005, alloy);
    plate.ring(end * 0.012, 0.298, 0.006, dark);
    clamp(plate, end);
  }
  for (let j = 0; j < 8; j++) {
    const angle = lampAngle + ((j + 0.5) * tau) / 8;
    for (const [r, h, paint, n] of [
      [0.017, 0.036, dark, 24],
      [0.013, 0.041, alloy, 20],
      [0.006, 0.042, boot, 6],
    ] as const)
      plate.add(new CylinderGeometry(r, r, h, n).translate(0, 0, 0.239).rotateY(angle), paint);
  }
  const lights: BufferGeometry[] = [];
  for (let j = 0; j < 4; j++) {
    const angle = lampAngle + (j * tau) / 4;
    plate.add(
      new RoundedBoxGeometry(0.145, 0.035, 0.058, 1, 0.012).translate(0, 0, 0.29).rotateY(angle),
      dark,
    );
    lights.push(
      new RoundedBoxGeometry(halfLens * 2, 0.043, 0.043, 2, 0.006)
        .translate(0, 0, lensRadius - 0.005)
        .rotateY(angle),
    );
  }
  const lenses = ctx.bag.track(mergeGeometries(lights));
  for (const g of lights) g.dispose();
  const material = ctx.bag.track(new MeshBasicNodeMaterial());
  material.colorNode = uniform(signal);
  const mark = new Mesh(lenses, material);
  mark.name = 'Thirty metre marker';
  const disk = plate.finish('Plate and rope clamps', signal);
  disk.add(mark, depthTag(ctx, signal));
  disk.position.y = -targetDepth;
  return disk;
}

export function diveGuide(ctx: VehicleContext, water: number) {
  const root = new Group();
  root.position.set(guideX, water, guideZ);
  root.name = 'Depth line';
  const collar = parts(ctx);
  collar.ring(0, 0.287, 0.112, orange);
  collar.ring(0.109, 0.288, 0.0085, cream);
  collar.ring(-0.08, 0.368, 0.0085, dark);
  collar.sleeve(-0.013, 0.069, 0.138, alloy);
  collar.sleeve(0.049, 0.074, 0.018, dark);
  collar.sleeve(0.066, 0.036, 0.034, cream);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    collar.add(new BoxGeometry(0.045, 0.012, 0.159).translate(0, -0.017, 0.125).rotateY(a), dark);
    collar.add(new TorusGeometry(0.114, 0.012, 5, 24).translate(0.287, 0, 0).rotateY(a), cream);
  }
  const buoy = collar.finish('Mooring float');
  const fixed = parts(ctx);
  fixed.sleeve(-32.998 + 0.029, 0.34, 0.058, alloy);
  fixed.sleeve(-32.887, 0.184, 0.167, dark);
  fixed.sleeve(-32.78, 0.119, 0.067, orange);
  for (let i = 1; i < 33; i++) {
    if (i === targetDepth) continue;
    const major = i % 5 === 0;
    fixed.sleeve(-i, major ? 0.039 : 0.023, major ? 0.19 : 0.043, major ? orange : dark);
    if (major) for (const y of [-0.054, 0.054]) fixed.sleeve(-i + y, 0.04, 0.018, cream);
  }
  const signal = new Color(0xffc273);
  root.add(targetPlate(ctx, signal));
  const fiber = ctx.bag.track(new MeshStandardNodeMaterial({ roughness: 0.89 }));
  const winding = uv().y.mul(732).add(uv().x.mul(5));
  const limit = smoothstep(0.25, 0.62, fwidth(winding)).oneMinus();
  const weave = smoothstep(0.52, 0.95, fract(winding)).mul(limit);
  const braid = mix(color(0xf9b74b), color(0x71472a), weave);
  fiber.colorNode = braid;
  fiber.emissiveNode = portReturn(ctx, braid, 0.32).add(braid.mul(0.088));
  fiber.roughnessNode = weave.mul(0.17).add(0.68);
  const line = new Mesh(
    ctx.bag.track(new CylinderGeometry(0.016, 0.016, 32.81, 12).translate(0, -16.405, 0)),
    fiber,
  );
  line.name = 'Guide braid';
  root.add(line, buoy, fixed.finish('Guide ferrules'));
  const amber = new Color(0xffbd68),
    mint = new Color(0x70ffe0);
  let glow = 0;
  function animate(s: Freediver, dt: number) {
    buoy.position.y = 0.017 + 0.009 * Math.sin(s.clock * 2.45);
    buoy.rotation.set(
      0.025 * Math.sin(s.clock * 2.5),
      0.032 * s.clock,
      0.022 * Math.cos(s.clock * 2.04),
    );
    const reached = s.maxDepth >= targetDepth;
    glow = MathUtils.damp(glow, reached ? 1 : 0, 10, dt);
    if (!reached) glow = 0;
    signal.lerpColors(amber, mint, glow).multiplyScalar(2.25);
  }
  return { root, animate };
}
