import * as T from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';
import { Parts, orange, gun, zinc, dark, rubber, type V } from './room-parts';
import {
  anodized,
  cast,
  ceramic,
  hardChrome,
  bufferStroke,
  railX,
  railZ,
  structure,
  mount,
} from './elevator-model-yard';
import type { ElevatorState } from './elevator-model';
import { guideCarriage } from './elevator-model-guide';
import { lowerContact, releaseStroke, captureStroke } from './elevator-ride';

import { buildWheels, frame } from './elevator-rollers';

function parkingBrake(p: Parts, shoe: Parts, s: number, d: number) {
  const at = (u: number, y: number, z: number): V => [s * (railX + u), y, railZ + d * z];
  p.box(gun, at(0, 1.43, 0.571), [0.791, 0.757, 0.215], 0.042);
  p.box(ceramic, at(0, 1.43, 0.686), [0.72, 0.648, 0.088], 0.042);
  for (const y of [1.22, 1.64]) {
    p.rod(cast, at(0, y, 0.737), at(0, y, 0.413), 0.133, 16);
    p.rod(hardChrome, at(0, y, 0.731), at(0, y, 0.756), 0.094, 16);
    for (const u of [-0.171, 0.171]) {
      p.rod(cast, at(u, y, 0.479), at(u, y, 0.294), 0.098, 12);
      p.rod(anodized, at(u, y, 0.318), at(u, y, 0.285), 0.107, 14);
      shoe.rod(hardChrome, at(u, y, 0.37), at(u, y, 0.154), 0.063, 12);
    }
  }
  p.wire(
    rubber,
    [
      at(-0.353, 2.41, 0.581),
      at(-0.31, 2.13, 0.792),
      at(-0.292, 1.736, 0.753),
      at(-0.212, 1.507, 0.73),
    ],
    0.033,
  );
  p.box(dark, at(0, 1.43, 0.734), [0.616, 0.098, 0.018], 0.008);
  p.box(orange, at(0, 1.43, 0.745), [0.426, 0.035, 0.006]);
  shoe.box(cast, at(0, 1.43, 0.139), [0.526, 0.672, 0.109], 0.022);
  shoe.box(rubber, at(0, 1.43, 0.07825), [0.402, 0.643, 0.0235]);
  for (const side of [-1, 1])
    shoe.box(anodized, at(side * 0.247, 1.43, 0.112), [0.035, 0.528, 0.065]);
}

export function runningGear(ctx: VehicleContext, parent: T.Group, limb: T.Node<'vec2'>) {
  const finish = structure(ctx, limb);
  const frameParts = new Parts(),
    feet = new Parts(),
    jaws = [new Parts(), new Parts()] as const;
  for (const s of [-1, 1]) {
    frame(frameParts, s);
    for (const d of [-1, 1]) {
      const x = s * railX,
        z = railZ + 0.342 * d;
      parkingBrake(frameParts, jaws[d === 1 ? 1 : 0], s, d);
      frameParts.rod(cast, [x, -0.045, z], [x, -0.219, z], 0.103, 16);
      frameParts.rod(gun, [x, -0.16, z], [x, -0.375, z], 0.136, 16);
      frameParts.rod(anodized, [x, -0.337, z], [x, -0.389, z], 0.142, 16);
      frameParts.rod(dark, [x, -0.381, z], [x, -0.4, z], 0.107, 20);
      frameParts.rod(zinc, [x, -0.269, z], [x, -0.286, z], 0.14, 20);
      feet.rod(hardChrome, [x, -0.237, z], [x, -0.472, z], 0.081, 16);
      feet.rod(cast, [x, -0.457, z], [x, -0.503, z], 0.136, 16);
      feet.rod(gun, [x, -0.433, z], [x, -0.468, z], 0.113, 20);
      feet.rod(hardChrome, [x, -0.477, z], [x, -0.49, z], 0.138, 20);
      feet.rod(rubber, [x, -0.502, z], [x, -0.532, z], 0.132, 16);
    }
  }
  mount(ctx, parent, 'suspended drive frames', frameParts, finish);
  const clamps = jaws.map((p) => {
    const group = new T.Group();
    mount(ctx, group, 'parking shoe', p, finish);
    parent.add(group);
    return group;
  });
  const pads = new T.Group();
  mount(ctx, pads, 'landing buffers', feet, finish);
  parent.add(pads);
  const rotate = buildWheels(ctx, parent, finish);
  const guide = guideCarriage(ctx, parent, finish);
  return (s: ElevatorState) => {
    const settle = lowerContact(s.tripTime, s.up);
    const release = releaseStroke(s.tripTime) - captureStroke(s.tripTime);
    pads.position.y = -bufferStroke * settle;
    clamps[0]!.position.z = -0.082 * release;
    clamps[1]!.position.z = 0.082 * release;
    rotate(s);
    guide(s);
  };
}
