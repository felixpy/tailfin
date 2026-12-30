import type { Group } from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';
import { Yard, polar, tau } from './ship-fabrication';
import { graphite, nickel, pearl, titanium, turn } from './ship-drive-hardware';
import type { Finishes } from './ship-surfaces';
import { heatRejection } from './ship-thermal';
import { wings, hubZ } from './ship-reactor-wings';
import { aftTruss } from './ship-reactor-truss';

const satin = 0x69727a;
const slice = tau / 20;

function spine({ oxide, alloy, blanket }: Yard) {
  oxide.revolve(
    graphite,
    [
      [1000, 0],
      [1000, 799],
      [1050, 799],
      [1140, 760],
      [1410, 760],
      [1540, 821],
      [1630, 803],
      [2370, 724],
      [2615, 791],
      [2727, 822],
      [3680, 822],
      [3887, 631],
      [3892, 0],
    ],
    80,
  );
  alloy.revolve(
    satin,
    [
      [1005, 791, 0.4],
      [1005, 828],
      [1030, 855],
      [1124, 855],
      [1195, 789],
      [1214, 756, 0.4],
    ],
    80,
  );
  alloy.band(nickel, 1065, 862, 39, 18, 80);
  alloy.revolve(
    satin,
    [
      [1297, 751, 0.5],
      [1322, 784],
      [1470, 854],
      [1540, 854],
      [1570, 809, 0.4],
    ],
    80,
  );
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    turn(
      blanket,
      i % 3 ? 0xdddcd5 : pearl,
      [
        [1559, 810, 0.52],
        [1604, 838],
        [1801, 817],
        [2314, 762],
        [2406, 745],
        [2487, 738, 0.56],
      ],
      8,
      a + 0.005,
      tau / 12 - 0.01,
      0.8,
    );
    alloy.shoe(satin, a, 783, 1756, 46, 41, 269);
  }
  alloy.band(nickel, 2020, 813, 23, 67, 80);
  alloy.band(titanium, 2494, 791, 48, 64, 80);
  alloy.revolve(
    satin,
    [
      [2498, 759],
      [2543, 799],
      [2608, 834],
      [2704, 839],
      [2730, 819],
    ],
    80,
  );
  alloy.band(nickel, 2660, 852, 28, 18, 80);
  alloy.revolve(
    satin,
    [
      [3660, 811],
      [3690, 841],
      [3754, 813],
      [3885, 685],
      [3912, 598],
      [3912, 0, 0.57],
    ],
    80,
  );
  alloy.band(nickel, 3711, 842, 47, 53, 80);
  for (let i = 0; i < 20; i++) {
    const a = (i + 0.5) * slice;
    alloy.revolve(
      nickel,
      [
        [1197, 755, 0.6],
        [1220, 792],
        [1282, 792],
        [1305, 757, 0.6],
      ],
      4,
      { angle: a - slice / 2 + 0.015, span: slice - 0.03 },
    );
  }
}

function pivot({ alloy, oxide, enamel }: Yard) {
  for (const side of [-1, 1]) {
    const start = alloy.p.length;
    alloy.revolve(
      graphite,
      [
        [618, 482],
        [666, 535, 0.61],
        [773, 535],
        [861, 493],
        [890, 493],
        [906, 476],
        [906, 446],
        [846, 446, 0.4],
        [846, 344, 0.5],
        [746, 344],
      ],
      64,
    );
    alloy.band(nickel, 876, 501, 30, 22, 64);
    alloy.band(titanium, 897, 492, 12, 19, 64);
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) * tau) / 16;
      alloy.block(satin, polar(a, 513, 812), 27, 49, 73, a);
    }
    for (let i = start; i < alloy.p.length; i += 3) {
      const x = alloy.p[i]!,
        nx = alloy.n[i]!;
      alloy.p[i] = side * alloy.p[i + 2]!;
      alloy.p[i + 2] = hubZ - side * x;
      alloy.n[i] = side * alloy.n[i + 2]!;
      alloy.n[i + 2] = -side * nx;
    }
  }
  for (const side of [-1, 1]) {
    const top = (side * Math.PI) / 2;
    for (let i = -2; i <= 2; i++) {
      const a = top + i * slice;
      const opt = { angle: a - slice / 2 + 0.009, span: slice - 0.018 };
      const cap = i === 0 ? oxide : enamel;
      cap.revolve(
        i === 0 ? graphite : 0xd6d4ce,
        [
          [hubZ - 528, 813, 0.38],
          [hubZ - 447, 899],
          [hubZ - 377, 912],
          [hubZ + 377, 912],
          [hubZ + 447, 899],
          [hubZ + 528, 813, 0.38],
        ],
        6,
        opt,
      );
    }
    alloy.shoe(satin, top, 897, hubZ, 35, 316, 611);
    enamel.shoe(pearl, top, 921, hubZ, 23, 263, 516);
  }
}

export function reactor(ctx: VehicleContext, exterior: Group, paint: Finishes) {
  const assembly = new Yard();
  spine(assembly);
  pivot(assembly);
  aftTruss(assembly);
  assembly.attach(ctx, exterior, paint);
  heatRejection().attach(ctx, exterior, paint, 6, Math.PI / 2);
  wings(ctx, exterior, paint);
}
