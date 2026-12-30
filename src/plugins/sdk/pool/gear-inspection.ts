import {
  Group,
  MathUtils,
  Mesh,
  MeshStandardNodeMaterial,
  SkinnedMesh,
  Vector3,
  type Object3D,
} from 'three/webgpu';
import type { GearModel } from '../gear-view';
import type { Model, VehicleContext } from '../index';
import { joint, prepareSkin } from '../model';
import { fitSwimmer } from './water-crew';
import { kit } from './diver-suit';
import { createDiveGear } from './dive-gear';

function isSkin(node: Object3D | undefined): node is SkinnedMesh {
  return node instanceof SkinnedMesh;
}

function settleShoulders(mesh: SkinnedMesh) {
  const { geometry, skeleton } = mesh;
  const triangles = geometry.getIndex()?.array;
  if (!triangles) return;
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const joints = geometry.getAttribute('skinIndex');
  const weights = geometry.getAttribute('skinWeight');
  const samples: { i: number; p: Vector3; mix: number; fan: Vector3[] }[] = [];
  const cache: Vector3[] = [];
  samples.length = positions.count;
  cache.length = positions.count;
  const sample = (i: number) => (cache[i] ??= mesh.getVertexPosition(i, new Vector3()));
  const { smoothstep } = MathUtils;
  for (let i = 0; i < positions.count; i++) {
    if (
      Math.abs(positions.getX(i)) < 0.074 ||
      positions.getY(i) < 1.286 ||
      positions.getY(i) > 1.681
    )
      continue;
    const p = sample(i);
    const mix =
      smoothstep(Math.abs(p.x), 0.086, 0.137) *
      smoothstep(p.y, 1.303, 1.375) *
      (1 - smoothstep(p.y, 1.531, 1.577));
    if (mix > 0.001) samples[i] = { i, p, mix: mix * 0.73, fan: [] };
  }
  for (let j = 0; j < triangles.length; j += 3) {
    const a = triangles[j]!,
      b = triangles[j + 1]!,
      c = triangles[j + 2]!;
    samples[a]?.fan.push(sample(b), sample(c));
    samples[b]?.fan.push(sample(c), sample(a));
    samples[c]?.fan.push(sample(a), sample(b));
  }
  const ring = samples.filter(({ fan }) => fan.length > 0);
  const next = new Vector3(),
    a = new Vector3(),
    b = new Vector3();
  for (let pass = 0; pass < 25; pass++) {
    for (const { p, fan, mix } of ring) {
      next.set(0, 0, 0);
      for (let j = 0; j < fan.length; j += 2) next.add(fan[j]!);
      p.lerp(next.multiplyScalar(2 / fan.length), mix);
    }
  }
  const inverse = skeleton.bones.map((bone, i) =>
    mesh.bindMatrixInverse
      .clone()
      .multiply(bone.matrixWorld)
      .multiply(skeleton.boneInverses[i]!)
      .multiply(mesh.bindMatrix)
      .invert(),
  );
  for (const { i, p, fan } of ring) {
    const toBind = inverse[joints.getX(i)]!;
    weights.setXYZW(i, 1, 0, 0, 0);
    next.set(0, 0, 0);
    for (let j = 0; j < fan.length; j += 2)
      next.add(a.subVectors(fan[j]!, p).cross(b.subVectors(fan[j + 1]!, p)));
    next.transformDirection(toBind);
    normals.setXYZ(i, next.x, next.y, next.z);
    next.copy(p).applyMatrix4(toBind);
    positions.setXYZ(i, next.x, next.y, next.z);
  }
}

export function waterGear(ctx: VehicleContext, goggles?: Model): GearModel {
  const { model } = ctx;
  const diving = ctx.id === 'freedive';
  const root = new Group();
  root.name = diving ? 'Freediver' : 'Swimmer';
  if (diving) kit(model, ctx, true);
  else fitSwimmer(model, ctx, goggles);
  model.scene.rotation.y = Math.PI;
  const offset = diving ? -0.51 : -0.85;
  model.scene.position.y = offset;
  root.add(model.scene);
  const fins = diving ? createDiveGear(ctx, model.scene) : undefined;
  if (diving) {
    model.scene.traverse((node) => {
      if (node.name !== 'Streamline' && !node.name.endsWith(' long fin')) return;
      if (node instanceof Mesh && node.material instanceof MeshStandardNodeMaterial)
        node.material.emissiveNode = null;
    });
  }
  prepareSkin(model.scene);

  const spine = joint(model, 'Spine');
  const chest = joint(model, 'Chest');
  const neck = joint(model, 'Nape');
  const head = joint(model, 'Helmet');
  const sides = (['L', 'R'] as const).map((suffix) => {
    const bone = (name: string) => joint(model, name + suffix);
    const sign = suffix === 'L' ? -1 : 1;
    bone('Clavicle').rotation.y = sign * 0.31;
    bone('Arm').rotation.set(-0.145 + sign * 0.07, sign * 2.735, 0);
    const elbow = bone('Elbow');
    elbow.rotation.set(-0.38 + sign * 0.065, sign * 0.34, 0);
    bone('Wrist').rotation.set(0.07, -sign * 0.079, sign * 0.046);
    return {
      sign,
      elbow,
      cuff: bone('ElbowFold'),
      hip: bone('Hip'),
      seat: bone('SeatFold'),
      knee: bone('Knee'),
      cap: bone('Kneecap'),
      foot: bone('Ankle'),
    };
  });

  function update(seconds: number) {
    const breath = Math.sin(seconds * 1.76);
    const drift = Math.sin(0.81 * seconds);
    spine.rotation.set(-0.028 + 0.007 * breath, 0, -0.036);
    chest.rotation.set(0.006 + 0.009 * breath, 0, -0.04);
    neck.rotation.set(-0.015 - 0.006 * breath, 0, 0.071);
    head.rotation.set((diving ? 0.066 : -0.015) - 0.008 * breath, 0.019, 0.064 + 0.014 * drift);
    for (const { sign, elbow, cuff, hip, seat, knee, cap, foot } of sides) {
      elbow.rotation.x = -0.38 + sign * (0.065 + 0.038 * drift);
      cuff.quaternion.identity().slerp(elbow.quaternion, 0.51);
      const stride = sign * (0.115 + 0.029 * drift);
      hip.rotation.set(0.09 + stride, -sign * (diving ? 0.075 : 0.043), 0);
      seat.quaternion.identity().slerp(hip.quaternion, 0.55);
      knee.rotation.x = -0.19 - 0.48 * stride;
      cap.rotation.x = knee.rotation.x * 0.5;
      foot.rotation.x = (diving ? -0.876 : -0.65) - 0.34 * stride;
    }
    fins?.update(0, 0, 0, false);
  }
  update(0);
  root.updateMatrixWorld(true);
  const torso = model.byName.get('Streamline');
  if (diving && isSkin(torso)) {
    torso.geometry = ctx.bag.track(torso.geometry.clone());
    settleShoulders(torso);
  }
  return {
    root,
    update,
    focus(part) {
      if (part === 'portrait') {
        return {
          target: new Vector3(0, 1.554 + offset, 0.036),
          yaw: 0.29,
          pitch: 0.091,
          pitchRange: [-0.45, 0.85],
          width: 0.49,
          height: 0.686,
        };
      }
      if (part === 'mask' || part === 'goggles') {
        return {
          target: new Vector3(0, (diving ? 1.682 : 1.674) + offset, diving ? 0.073 : 0.065),
          yaw: diving ? -0.175 : 0.38,
          pitch: diving ? 0 : 0.04,
          pitchRange: [-0.64, 1.48],
          width: 0.34,
          height: 0.36,
        };
      }
      if (part === 'fins') {
        return {
          target: new Vector3(0, -0.356 + offset, 0.048),
          yaw: -0.46,
          pitch: 0.19,
          pitchRange: [-1.48, 1.18],
          width: 1.064,
          height: 1.218,
        };
      }
      return {
        target: new Vector3(),
        yaw: -0.38,
        pitch: 0.022,
        width: diving ? 1.22 : 0.88,
        height: diving ? 3.19 : 2.39,
      };
    },
  };
}
