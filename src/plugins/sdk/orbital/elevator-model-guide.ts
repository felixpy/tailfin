import * as T from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';
import { fixture, turn } from './capsule-model-skin';
import { Parts, type V, gun, zinc, dark, rubber, orange, shadow } from './room-parts';
import {
  ceramic,
  cast,
  hardChrome,
  anodized,
  mount,
  piston,
  tau,
  type guidePort,
} from './elevator-model-yard';
import type { ElevatorState } from './elevator-model';
import { carScale, timeScale } from './elevator-ride';

export const guideAngle = 0.536;
const radius = 3.58;
export const guideX = -radius * Math.sin(guideAngle);
export const guideZ = -radius * Math.cos(guideAngle);
export const guideFace = 0.052;
export const guideRollerRadius = 0.126;
const rollerLevels = [0.51, 2.408];

export function stabilizer(p: Parts) {
  const rail = fixture(p, [guideX, 0, guideZ], 0, guideAngle);
  rail.box(gun, [0, 0.5, 0], [0.071, 1, 0.076]);
  rail.box(dark, [0, 0.5, 0.04], [0.05, 1, 0.012]);
  rail.box(rubber, [0, 0.5, 0.047], [0.024, 1, 0.004]);
  for (const side of [-1, 1]) {
    rail.rod(hardChrome, [side * 0.04, 0, 0], [side * 0.04, 1, 0], 0.012, 12);
    rail.box(anodized, [side * 0.029, 0.5, 0.039], [0.006, 1, 0.008]);
    rail.box(zinc, [side * 0.04, 0.5, 0.042], [0.015, 1, 0.015]);
    rail.box(cast, [side * 0.03, 0.5, -0.04], [0.021, 1, 0.017]);
  }
}

export function guideAnchors(p: Parts, upper: boolean) {
  const anchor = (y: number): V => [guideX, y, guideZ];
  if (upper) {
    p.rod(gun, [-3.553, 5.291, 1.25], anchor(5.35), 0.113);
    p.rod(cast, [-2.288, 5.291, 1.25], anchor(5.35), 0.108);
    p.rod(zinc, [-2.288, 6.848, 2.691], anchor(5.65), 0.069);
    p.rod(cast, [-3.55, 6.848, 2.691], anchor(5.65), 0.07);
    p.rod(cast, anchor(5.08), anchor(5.748), 0.206, 20);
    p.rod(ceramic, anchor(5.13), anchor(5.486), 0.218, 20);
    p.rod(anodized, anchor(5.05), anchor(5.123), 0.213, 20);
    p.rod(gun, anchor(4.794), anchor(5.106), 0.132, 16);
    p.rod(hardChrome, anchor(4.759), anchor(4.837), 0.149, 16);
  } else {
    p.rod(cast, anchor(-2.139), anchor(-1.806), 0.334, 24);
    p.rod(gun, anchor(-1.821), anchor(-1.216), 0.206, 18);
    p.rod(anodized, anchor(-1.271), anchor(-1.19), 0.226, 18);
    p.rod(hardChrome, anchor(-1.204), anchor(-0.894), 0.121, 18);
    p.rod(gun, anchor(-0.955), anchor(-0.85), 0.149, 18);
  }
}

function clevis(p: Parts, y: number, port?: typeof guidePort) {
  const c = Math.cos(guideAngle),
    s = Math.sin(guideAngle);
  const anchorY = y < 1 ? (port?.lower ?? 0.235) : (port?.upper ?? 2.682);
  const x = port
    ? (port.x - guideX) * c - (port.z - guideZ) * s
    : -2.381 * Math.sin(0.707 - guideAngle);
  const z = port
    ? (port.x - guideX) * s + (port.z - guideZ) * c
    : radius - 2.381 * Math.cos(0.707 - guideAngle);
  const pin: V = [x, anchorY, z];
  const root: V = [x, anchorY, z - 0.157];
  p.rod(gun, [x, anchorY, z + 0.008], [x, anchorY, z - 0.049], 0.106, 36);
  p.rod(cast, pin, root, 0.089, 36);
  p.rod(anodized, [x, anchorY, z - 0.11], root, 0.097, 36);
  p.rod(dark, [x, anchorY, z - 0.058], [x, anchorY, z - 0.047], 0.094, 40);
  p.rod(hardChrome, [x, anchorY, z - 0.066], [x, anchorY, z - 0.055], 0.097, 40);
  const axleOffset = guideFace + guideRollerRadius;
  p.rod(cast, root, [-axleOffset, y, 0.133], 0.049, 36);
  piston(p, root, [axleOffset, y, 0.135], 0.05);
  p.wire(
    rubber,
    [
      [x - 0.06, anchorY, z - 0.039],
      [x - 0.106, anchorY, z - 0.273],
      [-0.465, y, 0.16],
      [-0.368, y, 0.124],
    ],
    0.016,
    8,
  );
  for (const d of [-1, 1]) {
    p.box(cast, [0, y, d * 0.111], [2 * axleOffset, 0.088, 0.057], 0.013);
    p.box(dark, [0, y, d * 0.141], [0.198, 0.047, 0.01], 0.004);
    p.box(anodized, [0, y, d * 0.146], [0.141, 0.01, 0.004]);
    for (const side of [-1, 1]) {
      const axle = axleOffset * side;
      const at = (offset: number): V => [axle, y, d * offset];
      const bearing = fixture(p, [axle, y, 0], (d * Math.PI) / 2);
      turn(
        bearing,
        gun,
        [
          [0.076, 0.053],
          [0.081, 0.062],
          [0.137, 0.062],
          [0.141, 0.061],
          [0.144, 0.058],
          [0.144, 0.05],
        ],
        40,
      );
      p.rod(dark, at(0.076), at(0.148), 0.052, 36);
      p.rod(hardChrome, at(0.141), at(0.153), 0.054, 36);
      p.rod(dark, at(0.152), at(0.164), 0.039, 36);
      p.rod(cast, at(0.149), at(0.156), 0.046, 40);
      p.rod(anodized, at(0.163), at(0.175), 0.026, 6);
      p.rod(shadow, at(0.174), at(0.177), 0.013, 6);
    }
    p.rod(gun, [-0.366, y, d * 0.086], [-0.366, y, d * 0.14], 0.054, 36);
    p.rod(zinc, [-0.366, y, d * 0.14], [-0.366, y, d * 0.148], 0.038, 32);
    p.rod(dark, [-0.366, y, d * 0.146], [-0.366, y, d * 0.153], 0.019, 6);
  }
  p.rod(gun, [-0.366, y, -0.114], [-0.366, y, 0.114], 0.038, 28);
  p.rod(cast, [-0.366, y, -0.113], [-0.212, y, -0.113], 0.033, 28);
  p.rod(cast, [-0.366, y, 0.113], [-0.212, y, 0.113], 0.033, 28);
  p.rod(ceramic, root, [-0.366, y, 0.037], 0.055, 36);
}

export function guideCarriage(
  ctx: VehicleContext,
  cabin: T.Group,
  finish: T.Material,
  port?: typeof guidePort,
) {
  const truck = new T.Group();
  truck.name = 'Selene · anti-sway carriage';
  truck.position.set(guideX, 0, guideZ);
  truck.rotation.y = guideAngle;
  cabin.add(truck);
  const links = new Parts();
  for (const y of rollerLevels) clevis(links, y, port);
  mount(ctx, truck, 'stabilizer forks', links, finish);

  const wheel = new Parts(),
    marker = new Parts();
  const axis = (z: number): V => [0, 0, z];
  wheel.rod(cast, axis(-0.067), axis(0.067), 0.092, 56);
  wheel.rod(rubber, axis(-0.034), axis(0.034), guideRollerRadius, 56);
  for (const d of [-1, 1]) {
    const rim = fixture(wheel, [0, 0, 0], (d * Math.PI) / 2);
    turn(
      rim,
      hardChrome,
      [
        [0.029, 0.115],
        [0.033, 0.119],
        [0.046, 0.119],
        [0.052, 0.116],
        [0.054, 0.111],
        [0.054, 0.101],
      ],
      56,
    );
    wheel.rod(ceramic, axis(d * 0.051), axis(d * 0.064), 0.108, 56);
    wheel.rod(shadow, axis(d * 0.063), axis(d * 0.07), 0.084, 56);
    wheel.rod(anodized, axis(d * 0.068), axis(d * 0.077), 0.069, 56);
    marker.add(
      orange,
      new T.RingGeometry(0.085, 0.107, 9, 1, 0.27, 0.671).translate(0, 0, d * 0.066),
    );
  }
  const copies = (p: Parts, name: string) => {
    const [mesh] = p.meshes(ctx);
    const instances = ctx.bag.track(new T.InstancedMesh(mesh!.geometry, finish, 4));
    instances.name = 'Selene · ' + name;
    instances.castShadow = instances.receiveShadow = true;
    instances.instanceMatrix.setUsage(T.DynamicDrawUsage);
    truck.add(instances);
    return instances;
  };
  const rollers = copies(wheel, 'guide rollers');
  const indices = copies(marker, 'guide inspection marks');
  const pose = new T.Matrix4();
  return (s: ElevatorState) => {
    const phase = (s.travel / (guideRollerRadius * carScale)) % tau;
    let i = 0;
    for (const y of rollerLevels)
      for (const side of [-1, 1]) {
        pose.makeRotationZ(-side * phase).setPosition(side * (guideFace + guideRollerRadius), y, 0);
        rollers.setMatrixAt(i, pose);
        indices.setMatrixAt(i++, pose);
      }
    indices.visible = s.speed * timeScale < (ctx.reduceFlashes() ? 0.85 : 6.1);
    indices.instanceMatrix.needsUpdate = rollers.instanceMatrix.needsUpdate = true;
  };
}
