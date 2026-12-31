import { uniform } from 'three/tsl';
import type { Group } from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';
import { carbon, graphite, nickel, pearl, titanium } from './ship-drive-hardware';
import { Yard, polar, tau } from './ship-fabrication';
import { thruster } from './ship-drive-plate';
import { nozzleMetal, nozzleLiner } from './ship-drive-finish';
import { ionGrids, portCount, portOrbit } from './ship-drive-grid';
import type { Finishes } from './ship-surfaces';

const cast = 0x6e7376;
function distributor({ alloy, oxide, enamel }: Yard) {
  oxide.revolve(
    graphite,
    [
      [6800, 0],
      [6800, 572],
      [6912, 620],
      [6950, 626],
      [7048, 571],
      [7260, 442],
      [8046, 389],
      [8371, 380],
      [8518, 284],
      [8540, 201],
      [8540, 0],
    ],
    72,
  );
  alloy.revolve(
    cast,
    [
      [6840, 598],
      [6888, 661],
      [6920, 663],
      [6972, 642],
      [7098, 557],
      [7132, 487, 0.5],
    ],
    72,
  );
  alloy.band(titanium, 6949, 665, 29, 32, 72);
  for (const z of [7310, 7902, 8158]) alloy.band(nickel, z, z === 7310 ? 454 : 410, 54, 54, 72);
  for (let i = 0; i < portCount; i++) {
    const a = (tau * i) / portCount;
    enamel.revolve(
      pearl,
      [
        [7328, 422, 0.47],
        [7380, 445],
        [7804, 414],
        [7879, 392, 0.39],
      ],
      10,
      { angle: a + 0.128, span: tau / portCount - 0.256 },
    );
    const at = (r: number, z: number, u = 0) => polar(a, r, z, u);
    for (const d of [-1, 1]) {
      alloy.bar(nickel, at(494, 7044, d * 132), at(610, 7342, d * 89), 30, 10);
      alloy.bar(cast, at(390, 7910, d * 117), at(622, 7680, d * 87), 32, 10);
      alloy.bar(titanium, at(394, 8217, d * 88), at(635, 8466, d * 72), 16, 8);
      alloy.bar(nickel, at(379, 8190, d * 129), at(611, 8128, d * 108), 17, 8);
    }
    for (const z of [7310, 7676, 8153]) {
      alloy.block(cast, at(498, z), 248, 137, 77, a);
      oxide.block(carbon, at(portOrbit - 231, z), 39, 211, 109, a);
      alloy.block(nickel, at(portOrbit - 219, z), 32, 242, 73, a);
    }
    const gap = a + tau / (portCount * 2);
    const rack = (r: number, z: number, u = 0) => polar(gap, r, z, u);
    for (const d of [-1, 1]) {
      alloy.bar(titanium, rack(508, 7013, d * 34), rack(495, 8290, d * 34), 19, 8);
      alloy.bar(nickel, rack(495, 8290, d * 34), rack(319, 8451, d * 34), 19, 8);
    }
    for (const z of [7310, 7902, 8158]) alloy.block(cast, rack(445, z), 139, 126, 23, gap);
  }
  alloy.revolve(
    cast,
    [
      [8275, 376],
      [8315, 394],
      [8385, 392],
      [8492, 331],
      [8533, 291],
      [8533, 235],
      [8522, 225],
    ],
    72,
  );
  alloy.band(titanium, 8367, 398, 16, 19, 72);
  alloy.revolve(
    nickel,
    [
      [8525, 224],
      [8548, 218],
      [8555, 195],
      [8555, 161],
      [8546, 150],
    ],
    48,
  );
  oxide.revolve(
    carbon,
    [
      [8550, 167],
      [8547, 159],
      [8547, 0],
    ],
    48,
  );
}

export function drive(ctx: VehicleContext, exterior: Group, paint: Finishes) {
  const assembly = new Yard();
  distributor(assembly);
  assembly.attach(ctx, exterior, paint);
  const load = uniform(0.5);
  const alloy = nozzleMetal(ctx, paint.alloy);
  const oxide = nozzleLiner(ctx, paint.oxide, load);
  thruster().attach(ctx, exterior, { ...paint, alloy, oxide }, portCount);
  return ionGrids(ctx, exterior, load);
}
