import * as T from 'three/webgpu';
import { positionLocal, vec2 } from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { Parts, orange, gun, zinc, shadow, dark, rubber, warm, type V } from './room-parts';
import {
  anodized,
  carbon,
  cast,
  ceramic,
  hardChrome,
  guidePort,
  railFace,
  railX,
  railZ,
  rollerLevels,
  structure,
  tau,
  wheelRadius,
  mount,
} from './elevator-model-yard';
import type { ElevatorState } from './elevator-model';
import { fixture, turn } from './capsule-model-skin';
import { guideCarriage, stabilizer } from './elevator-model-guide';
import { arm, bracePin, damper, damperOffset, damperPin } from './elevator-linkage';
import { inductionRail } from './elevator-rail-finish';
import { carScale, timeScale } from './elevator-ride';

export function buildWheels(ctx: VehicleContext, parent: T.Group, finish: T.Material) {
  const drum = new Parts(),
    face = new Parts(),
    index = new Parts();
  drum.rod(cast, [-0.197, 0, 0], [0.197, 0, 0], 0.314, 56);
  drum.rod(carbon, [-0.126, 0, 0], [0.126, 0, 0], 0.357, 64);
  for (const side of [-1, 1]) {
    const x = (r: number): V => [r * side, 0, 0];
    drum.rod(hardChrome, x(0.118), x(0.184), 0.357, 64);
    drum.rod(rubber, x(0.159), x(0.179), wheelRadius, 64);
    drum.rod(gun, x(0.176), x(0.19), 0.344, 64);
    const cap = fixture(drum, [0, 0, 0], 0, 0, (-side * Math.PI) / 2);
    turn(
      cap,
      ceramic,
      [
        [0.19, 0.301],
        [0.197, 0.301],
        [0.201, 0.298],
        [0.202, 0.295],
        [0.202, 0.248],
        [0.201, 0.246],
        [0.198, 0.245],
      ],
      64,
    );
    drum.rod(gun, x(0.196), x(0.205), 0.247, 64);
    drum.rod(anodized, x(0.203), x(0.208), 0.204, 64);
    drum.rod(dark, x(0.204), x(0.218), 0.175, 64);
    for (let i = 0; i < 8; i++) {
      const angle = (tau * i) / 8;
      const y = Math.sin(angle) * 0.273,
        z = Math.cos(angle) * 0.273;
      face.rod(shadow, [x(0.201)[0], y, z], [x(0.207)[0], y, z], 0.016, 10);
      face.rod(hardChrome, [x(0.206)[0], y, z], [x(0.213)[0], y, z], 0.009, 6);
    }
    const marker = new T.RingGeometry(0.251, 0.294, 10, 1, side === 1 ? 2.481 : 0.119, 0.542);
    index.add(orange, marker.rotateY((side * Math.PI) / 2).translate(x(0.203)[0], 0, 0));
  }
  function copies(p: Parts, name: string) {
    const [source] = p.meshes(ctx);
    const mesh = ctx.bag.track(new T.InstancedMesh(source!.geometry, finish, 8));
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const wheels = copies(drum, 'Selene · opposed traction rollers');
  const caps = copies(face, 'Selene · wheel fasteners');
  const marks = copies(index, 'Selene · inspection marks');
  const transform = new T.Matrix4();
  return (s: ElevatorState) => {
    let i = 0;
    const phase = (s.travel / (wheelRadius * carScale)) % tau;
    for (const side of [-1, 1])
      for (const y of rollerLevels)
        for (const d of [-1, 1]) {
          transform
            .makeRotationX(d * phase)
            .setPosition(side * railX, y, railZ + d * (wheelRadius + railFace));
          wheels.setMatrixAt(i, transform);
          marks.setMatrixAt(i, transform);
          caps.setMatrixAt(i++, transform);
        }
    const rate = s.speed * timeScale;
    caps.visible = rate < (ctx.reduceFlashes() ? 1.1 : 3.8);
    marks.visible = rate < (ctx.reduceFlashes() ? 4.4 : 19.5);
    marks.instanceMatrix.needsUpdate =
      caps.instanceMatrix.needsUpdate =
      wheels.instanceMatrix.needsUpdate =
        true;
  };
}

function socket(p: Parts, center: V, s: number, tie: boolean) {
  const [x, y, z] = center;
  const q = (u: number): V => [x + s * u, y, z];
  const r = tie ? 0.071 : 0.091;
  const span = tie ? 0.084 : 0.099;
  p.rod(cast, q(-span), q(span), r, 40);
  p.rod(carbon, q(span - 0.004), q(span + 0.009), r * 0.854, 40);
  p.rod(hardChrome, q(span + 0.008), q(span + 0.022), r * 0.713, 40);
  p.rod(gun, q(span + 0.021), q(span + 0.026), r * 0.548, 40);
  p.rod(anodized, q(span + 0.025), q(span + 0.039), r * 0.389, 6);
  p.rod(shadow, q(span + 0.038), q(span + 0.041), r * 0.179, 6);
}

function axle(p: Parts, s: number, y: number, d: number) {
  const at = (u: number, dy = 0, dz = 0): V => [
    (railX + u) * s,
    y + dy,
    railZ + d * (wheelRadius + railFace + dz),
  ];
  p.rod(gun, at(-0.55), at(0.469), 0.116, 40);
  p.rod(zinc, at(-0.396), at(-0.225), 0.204, 40);
  p.rod(carbon, at(0.219), at(0.346), 0.142, 40);
  const hub = fixture(p, at(0), 0, 0, (-s * Math.PI) / 2);
  turn(
    hub,
    cast,
    [
      [0.296, 0.136],
      [0.296, 0.177],
      [0.305, 0.19],
      [0.317, 0.191],
      [0.394, 0.191],
      [0.41, 0.184],
      [0.413, 0.176],
      [0.413, 0.152],
    ],
    56,
  );
  turn(
    hub,
    hardChrome,
    [
      [0.41, 0.159],
      [0.426, 0.159],
      [0.432, 0.154],
      [0.433, 0.15],
      [0.433, 0.103],
      [0.431, 0.097],
    ],
    56,
  );
  turn(
    hub,
    carbon,
    [
      [0.31, 0.188],
      [0.313, 0.193],
      [0.331, 0.193],
      [0.334, 0.19],
    ],
    56,
  );
  turn(
    hub,
    zinc,
    [
      [0.376, 0.19],
      [0.378, 0.193],
      [0.385, 0.193],
      [0.388, 0.19],
    ],
    56,
  );
  turn(
    hub,
    gun,
    [
      [0.427, 0.154],
      [0.434, 0.154],
      [0.437, 0.151],
      [0.437, 0.144],
      [0.431, 0.143],
    ],
    56,
  );
  for (let j = 0; j < 6; j++) {
    const a = (tau * (j + 0.5)) / 6;
    const point = (u: number) => at(u, 0.128 * Math.sin(a), 0.128 * Math.cos(a));
    p.rod(shadow, point(0.432), point(0.435), 0.014, 12);
    p.rod(zinc, point(0.434), point(0.443), 0.0107, 12);
    p.rod(carbon, point(0.442), point(0.444), 0.0057, 6);
  }
  p.rod(gun, at(0.431), at(0.48), 0.098, 40);
  p.rod(zinc, at(0.456), at(0.469), 0.101, 40);
  p.rod(anodized, at(0.475), at(0.492), 0.079, 48);
  p.rod(gun, at(0.491), at(0.495), 0.055, 40);
  p.rod(shadow, at(0.494), at(0.497), 0.034, 6);
  const m = y < 1 ? 1 : -1;
  const rise = m * 0.555;
  const inset = -0.226;
  const link = (t: number) => at(0.352, rise * t, inset * t);
  const travel = Math.hypot(rise, inset);
  arm(p, link(bracePin / travel), Math.atan2(d * inset, rise), travel - bracePin);
  p.box(cast, at(0.345, rise + 0.059 * m, inset), [0.155, 0.226, 0.192], 0.033);
  socket(p, link(1), s, false);
  damper(p, at(0.352, m * damperPin, damperOffset), m, d);
  p.box(cast, at(0.344, 0.64 * m, 0.006), [0.15, 0.176, 0.303], 0.028);
  socket(p, at(0.352, 0.64 * m, damperOffset), s, true);
  const knee = y < 1 ? -0.415 : 0.416;
  p.rod(cast, at(0.265, knee, -0.092), at(0.421, knee, -0.092), 0.088, 40);
  p.rod(carbon, at(0.418, knee, -0.092), at(0.427, knee, -0.092), 0.07, 40);
  p.rod(zinc, at(0.426, knee, -0.092), at(0.437, knee, -0.092), 0.053, 40);
  p.rod(gun, at(0.436, knee, -0.092), at(0.448, knee, -0.092), 0.034, 6);
  const shield = (x: number, r: number, w: number) =>
    new T.CylinderGeometry(r, r, w, 20, 1, true, -0.55, 1.16)
      .rotateZ(-Math.PI / 2)
      .rotateX(d > 0 ? 0 : Math.PI)
      .translate(...at(x));
  p.add(ceramic, shield(0, 0.438, 0.404));
  for (const side of [-1, 1]) {
    p.add(gun, shield(side * 0.192, 0.442, 0.023));
    const edge = new T.RingGeometry(0.417, 0.442, 20, 1, -0.61, 1.16);
    p.add(
      gun,
      edge
        .rotateY(-Math.PI / 2)
        .rotateX(d > 0 ? 0 : Math.PI)
        .translate(...at(side * 0.203)),
    );
  }
  p.add(dark, shield(0, 0.419, 0.404));
  p.add(anodized, shield(0.157, 0.44, 0.019));
  for (const a of [-0.55, 0.61]) {
    p.box(gun, at(0, -d * 0.43 * Math.sin(a), 0.43 * Math.cos(a)), [0.407, 0.014, 0.025], 0.004, [
      a,
      0,
      0,
    ]);
  }
  p.rod(gun, at(-0.334, 0, 0.24), at(-0.207, 0, 0.434), 0.055, 24);
  p.rod(zinc, at(-0.228, 0, 0.426), at(0.021, 0, 0.426), 0.022, 20);
}

export function frame(p: Parts, s: number) {
  const x = s * railX;
  p.box(gun, [s * 2.491, 1.417, railZ], [0.176, 3.137, 1.164], 0.036);
  for (const y of [-0.1, 1.43, 3.01]) {
    p.box(cast, [s * 2.472, y, railZ], [0.231, 0.199, 1.379], 0.027);
    p.box(anodized, [s * 2.493, y, railZ - 0.699], [0.167, 0.105, 0.021], 0.007);
  }
  for (const y of rollerLevels) {
    for (const d of [-1, 1]) axle(p, s, y, d);
  }
  for (const d of [-1, 1]) {
    const z = railZ + d * 0.442;
    p.rod(cast, [x + s * 0.354, 0.406, z], [x + s * 0.354, -0.009, railZ + d * 0.346], 0.061, 32);
    p.rod(cast, [x + s * 0.354, 2.474, z], [x + s * 0.354, 2.89, railZ + d * 0.346], 0.061, 32);
    p.rod(
      gun,
      [x + s * 0.354, -0.009, railZ + d * 0.346],
      [x - s * 0.453, -0.12, railZ + d * 0.348],
      0.064,
      32,
    );
    p.rod(
      gun,
      [x + s * 0.354, 2.89, railZ + d * 0.346],
      [x - s * 0.453, 3.01, railZ + d * 0.348],
      0.064,
      32,
    );
    p.rod(gun, [x + s * 0.345, 0.955, z], [x + s * 0.345, 1.917, z], 0.051, 28);
  }
  p.box(cast, [x + s * 0.343, 1.43, railZ], [0.157, 0.996, 0.88], 0.065);
  p.box(gun, [x + s * 0.424, 1.43, railZ], [0.051, 0.699, 0.655], 0.025);
  p.rod(dark, [x + s * 0.444, 1.43, railZ], [x + s * 0.502, 1.43, railZ], 0.273, 56);
  p.rod(anodized, [x + s * 0.498, 1.43, railZ], [x + s * 0.517, 1.43, railZ], 0.22, 56);
  p.rod(gun, [x + s * 0.512, 1.43, railZ], [x + s * 0.533, 1.43, railZ], 0.173, 56);
  for (const dy of [-0.278, 0.278])
    for (const dz of [-0.251, 0.251]) {
      const at = (u: number): V => [x + s * u, 1.43 + dy, railZ + dz];
      p.rod(dark, at(0.443), at(0.455), 0.032, 12);
      p.rod(zinc, at(0.454), at(0.469), 0.019, 6);
    }
  p.box(warm, [x + s * 0.534, 1.43, railZ], [0.009, 0.032, 0.172]);
}

function tractionShadow() {
  const p = positionLocal;
  const x = p.x.abs().sub(railX);
  const dy = p.y.sub(1.44).abs().sub(1.034);
  const dz = p.z
    .sub(railZ)
    .abs()
    .sub(wheelRadius + railFace);
  const radial = vec2(dy, dz).length();
  const sleeve = x
    .sub(0.247)
    .abs()
    .smoothstep(0.037, 0.096)
    .oneMinus()
    .mul(radial.smoothstep(0.172, 0.286).oneMinus());
  const joint = vec2(dy.add(0.555), dz.add(0.226))
    .length()
    .smoothstep(0.079, 0.156)
    .oneMinus()
    .mul(x.sub(0.419).abs().smoothstep(0.002, 0.047).oneMinus());
  const seal = radial
    .sub(0.097)
    .abs()
    .smoothstep(0.004, 0.019)
    .oneMinus()
    .mul(x.sub(0.434).abs().smoothstep(0.008, 0.023).oneMinus());
  const slot = x.sub(0.352).abs().smoothstep(0.018, 0.051).oneMinus();
  const toes = vec2(dy.add(0.199), dz.add(0.081))
    .length()
    .min(vec2(dy.add(0.182), dz.sub(0.089)).length())
    .smoothstep(0.031, 0.079)
    .oneMinus()
    .mul(slot);
  return sleeve.mul(0.63).max(joint.mul(0.66)).max(seal.mul(0.58)).max(toes.mul(0.7)).oneMinus();
}

export function travelGear(ctx: VehicleContext, carrier: T.Group, limb: T.Node<'vec2'>) {
  const finish = structure(ctx, limb);
  const shade = tractionShadow();
  finish.colorNode = (finish.colorNode as T.Node<'vec3'>).mul(shade);
  finish.emissiveNode = (finish.emissiveNode as T.Node<'vec3'>).mul(shade);
  const bogies = new Parts();
  const rails = new Parts();
  for (const side of [-1, 1]) {
    frame(bogies, side);
    const x = railX * side;
    rails.box(dark, [x, 0.5, railZ], [0.324, 1, 0.116]);
    for (const edge of [-1, 1]) {
      rails.box(zinc, [x + edge * 0.169, 0.5, railZ], [0.024, 1, 2 * railFace]);
      rails.box(rubber, [x + edge * 0.095, 0.5, railZ], [0.043, 1, 2 * railFace]);
      rails.box(anodized, [x + edge * 0.041, 0.5, railZ], [0.014, 1, 0.12]);
    }
  }
  stabilizer(rails);
  const [track] = rails.meshes(ctx);
  const induction = inductionRail(ctx, limb);
  track!.name = induction.material.name;
  track!.material = induction.material;
  track!.scale.y = 4096;
  track!.position.y = -2048;
  carrier.add(track!);
  mount(ctx, carrier, 'traction frames', bogies, finish);
  const spin = buildWheels(ctx, carrier, finish);
  const guide = guideCarriage(ctx, carrier, finish, guidePort);
  return (s: ElevatorState) => {
    spin(s);
    guide(s);
    induction.update(s);
  };
}
