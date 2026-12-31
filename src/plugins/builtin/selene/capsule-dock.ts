import { Group, MathUtils, Quaternion, Vector3, type Material } from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';
import { launchOrigin, launchSleeve, sealHeight, capturePitch } from './capsule-berth';
import {
  ceramic,
  fixture,
  nickel,
  radial,
  tau,
  turn,
} from '@/plugins/sdk/orbital/capsule-model-skin';
import {
  Parts,
  dark,
  gun,
  orange,
  rubber,
  shadow,
  slate,
  zinc,
} from '@/plugins/sdk/orbital/room-parts';

const ramZ = Math.sin(capturePitch) * 2.94;

function socket(y: Parts) {
  const p = fixture(y, [0, 0, ramZ]);
  const h = launchSleeve;
  turn(
    p,
    gun,
    [
      [h - 1.6, 1.15],
      [h - 1.44, 1.46],
      [h - 0.36, 2.62],
      [h - 0.31, 2.62],
      [h - 0.31, 3.09],
      [h, 3.09],
      [h, 0],
    ],
    48,
  );
  turn(
    p,
    dark,
    [
      [h - 1.6, 1.29],
      [h - 1.52, 1.41],
      [h - 1.36, 1.41],
      [h - 1.23, 1.3],
    ],
    48,
  );
  turn(
    p,
    ceramic,
    [
      [3.88, 0.88],
      [4.26, 1.19],
      [h - 1.59, 1.19],
      [h - 1.49, 1.32],
    ],
    48,
  );
  turn(
    p,
    slate,
    [
      [3.76, 0.69],
      [3.76, 0.87],
      [3.96, 0.98],
      [4.1, 0.98],
    ],
    48,
  );
  turn(
    p,
    rubber,
    [
      [4.47, 0.64],
      [3.7, 0.64],
      [3.7, 0.73],
      [3.82, 0.75],
    ],
    48,
  );
  for (let i = 0; i < 4; i++) {
    const angle = (i * tau) / 4;
    p.rod(gun, radial(angle, h - 0.29, 2.46), radial(angle, h - 3.8, 1.03), 0.168, 8);
  }
}

function piston(y: Parts) {
  const p = fixture(y, [0, 0, ramZ]);
  turn(
    p,
    [0x929da3, 0.39, 0.72],
    [
      [2.85, 0.52],
      [3.1, 0.48],
      [12.2, 0.48],
      [12.2, 0],
    ],
    48,
  );
  turn(
    p,
    gun,
    [
      [2.61, 0.35],
      [2.8, 0.62],
      [2.92, 0.66],
      [3.09, 0.61],
      [3.12, 0.48],
    ],
    48,
  );
  turn(
    p,
    nickel,
    [
      [3.12, 0.48],
      [3.12, 0.56],
      [3.21, 0.56],
      [3.24, 0.48],
    ],
    48,
  );
  const c = fixture(y, [0, 0, 0], capturePitch);
  turn(
    c,
    rubber,
    [
      [1.96, 0],
      [1.96, 0.56],
      [1.875, 0.61],
      [sealHeight, 0.627],
      [sealHeight, 0.656],
      [1.866, 0.684],
      [1.866, 0.701],
      [1.769, 0.701],
      [1.769, 0.742],
      [1.85, 0.742],
      [1.865, 0.788],
    ],
    80,
  );
  turn(
    c,
    zinc,
    [
      [1.765, 0.714],
      [1.765, 0.813],
      [1.789, 0.834],
      [1.847, 0.834],
      [1.857, 0.789],
    ],
    80,
  );
  turn(
    c,
    dark,
    [
      [1.826, 0.782],
      [1.964, 0.782],
      [1.991, 0.85],
      [2.092, 0.85],
      [2.15, 0.756],
      [2.322, 0.756],
      [2.66, 0.576],
      [2.95, 0.521],
      [2.95, 0],
    ],
    80,
  );
  turn(
    c,
    nickel,
    [
      [1.958, 0.783],
      [1.976, 0.86],
      [2.005, 0.86],
      [2.015, 0.846],
    ],
    80,
  );
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6,
      span = tau / 6 - 0.04;
    turn(
      c,
      ceramic,
      [
        [2.1, 0.786],
        [2.125, 0.809],
        [2.335, 0.809],
        [2.61, 0.653],
        [2.627, 0.593],
      ],
      12,
      a + 0.02,
      span,
    );
    const latch = fixture(c, radial(a, 1.93, 0.827), 0, -a);
    latch.box(shadow, [0, 0, 0], [0.222, 0.262, 0.074], 0.021);
    latch.box(gun, [0, 0, -0.038], [0.182, 0.23, 0.081], 0.024);
    latch.box(i % 2 ? zinc : orange, [0, -0.019, -0.078], [0.114, 0.129, 0.02], 0.007);
  }
}

export function createCapsuleDock(ctx: VehicleContext, material: Material) {
  const root = new Group();
  root.name = 'Selene · port launch sleeve';
  function fit(build: (p: Parts) => void, name: string) {
    const p = new Parts();
    build(p);
    const m = p.meshes(ctx)[0]!;
    m.name = name;
    m.material = material;
    m.castShadow = m.receiveShadow = true;
    root.add(m);
    return m;
  }
  fit(socket, 'Selene · fixed socket');
  const ram = fit(piston, 'Selene · release piston');
  const seated = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), capturePitch);
  const inverse = new Quaternion(),
    alignment = new Quaternion(),
    delta = new Vector3();
  function animate(station: Group, capsule: Group) {
    root.position
      .set(...launchOrigin)
      .applyQuaternion(station.quaternion)
      .add(station.position);
    root.quaternion.copy(station.quaternion);
    root.visible = root.position.lengthSq() < 5000 ** 2;
    if (!root.visible) return 0;
    delta.copy(root.position).applyQuaternion(inverse.copy(root.quaternion).invert());
    const release = Math.max(
      MathUtils.smoothstep(delta.y, 4.2, 9.6),
      MathUtils.smoothstep(Math.hypot(delta.x, delta.z), 0.1, 0.22),
    );
    ram.position.copy(delta).multiplyScalar(release - 1);
    const gap = delta.y + ram.position.y;
    const contact = 1 - MathUtils.smoothstep(gap, 0, 1.5);
    capsule.quaternion.slerp(alignment.multiplyQuaternions(station.quaternion, seated), contact);
    return contact;
  }
  return { root, animate };
}
