import { carbon, graphite, nickel, pearl, titanium, turn } from './ship-drive-hardware';
import { polar, tau, Yard } from './ship-fabrication';
import { radius, gridZ, sides, portOrbit } from './ship-drive-grid';

const steel = 0x858789,
  copper = 0xb68a5a,
  tungsten = 0x787b80;
function powerPlant({ alloy, enamel, blanket, oxide }: Yard) {
  oxide.revolve(
    carbon,
    [
      [7103, 0],
      [7103, 163],
      [7126, 202],
      [7204, 214],
      [8172, 215],
      [8220, 182],
      [8220, 0],
    ],
    48,
  );
  alloy.revolve(
    steel,
    [
      [7084, 0, 0.26],
      [7084, 52, 0.46],
      [7088, 79, 0.77],
      [7090, 129, 0.95],
      [7095, 138, 0.29],
      [7090, 145, 0.57],
      [7090, 158, 1.12],
      [7097, 174],
      [7123, 199],
      [7161, 214],
      [7212, 219],
    ],
    48,
  );
  alloy.revolve(
    titanium,
    [
      [7076, 45, 0.46],
      [7076, 56, 0.61],
      [7087, 63, 0.75],
    ],
    36,
  );
  oxide.revolve(
    graphite,
    [
      [7073, 0],
      [7073, 33],
      [7079, 47],
    ],
    36,
  );
  for (let i = 0; i < 6; i++) {
    const origin = polar((i * tau) / 6, 112, 7083);
    alloy.revolve(
      nickel,
      [
        [0, 0, 0.65],
        [0, 8],
        [10, 9],
      ],
      6,
      { origin },
    );
  }
  alloy.band(nickel, 7162, 219, 19, 9, 48);
  for (const [start, end, color] of [
    [7196, 7644, pearl],
    [7705, 8125, 0xe4e2dc],
  ] as const) {
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8;
      turn(
        blanket,
        color,
        [
          [start, 207, 0.44],
          [start + 8, 224],
          [start + 26, 231],
          [end - 28, 231],
          [end - 10, 227],
          [end, 211, 0.46],
        ],
        6,
        a + 0.008,
        tau / 8 - 0.016,
        0.78,
      );
      if (i % 2 === 0) {
        alloy.shoe(steel, a, 224, (start + end) / 2, 11, 23, end - start - 68);
        enamel.shoe(pearl, a, 231, (start + end) / 2, 8, 14, end - start - 81);
      }
    }
  }
  alloy.band(steel, 7676, 233, 47, 31, 48);
  alloy.band(nickel, 7676, 235, 13, 8, 48);
  alloy.revolve(
    nickel,
    [
      [8114, 220],
      [8132, 236],
      [8168, 236],
      [8178, 221],
      [8211, 216],
      [8240, 182],
      [8240, 147],
    ],
    48,
  );
  alloy.band(copper, 8194, 226, 23, 16, 48);
}

function injector({ alloy, oxide, foil }: Yard) {
  oxide.revolve(
    graphite,
    [
      [8214, 171],
      [8310, 151],
      [8610, 151],
      [8725, 130],
      [8813, 130],
    ],
    48,
  );
  foil.revolve(
    0xc99c64,
    [
      [8264, 151],
      [8286, 174],
      [8408, 174],
      [8426, 149],
    ],
    48,
    { tiles: 7 },
  );
  alloy.revolve(
    steel,
    [
      [8420, 152],
      [8447, 181],
      [8468, 185],
      [8513, 184],
      [8547, 163],
      [8631, 157],
      [8655, 136],
    ],
    48,
  );
  for (const z of [8325, 8486, 8603]) alloy.band(nickel, z, z === 8486 ? 193 : 179, 17, 24, 48);
  for (let j = 0; j < 6; j++) {
    const a = (tau * j) / 6;
    const route = [
      [8136, 218],
      [8193, 244],
      [8278, 240],
      [8386, 209],
      [8511, 209],
      [8588, 165],
    ] as const;
    for (let i = 1; i < route.length; i++) {
      const [z0, r0] = route[i - 1]!,
        [z1, r1] = route[i]!;
      alloy.bar(j % 2 === 0 ? nickel : copper, polar(a, r0, z0 - 4), polar(a, r1, z1 + 4), 10, 8);
    }
    alloy.shoe(steel, a, 175, 8486, 49, 40, 28);
  }
}

function bell({ alloy, oxide }: Yard) {
  turn(
    alloy,
    tungsten,
    [
      [8621, 150, 0.38],
      [8660, 169, 0.85],
      [8735, 169, 0.74],
      [8781, 156, 0.39],
      [8822, 154, 0.55],
      [8910, 170, 0.89],
      [9072, 217, 1.04],
      [9148, 231, 0.72],
      [9197, 234, 0.33],
    ],
    sides,
  );
  alloy.band(nickel, 8714, 176, 32, 11, sides);
  for (const [z, r] of [
    [8866, 169],
    [8923, 181],
    [9045, 217],
  ] as const) {
    alloy.band(0x454951, z, r, 14, 15, sides);
  }
  alloy.revolve(
    graphite,
    [
      [9156, 227],
      [9184, 245],
      [9227, 245],
      [9245, 240],
      [9376, 248],
    ],
    sides,
  );
  turn(
    alloy,
    0x999a9d,
    [
      [9224, 239, 0.58],
      [9242, 252, 0.66],
      [9329, 264, 0.94],
      [9473, 270, 1.14],
      [9506, 269],
      [9518, 264],
      [9518, 251],
      [9503, 245, 0.73],
    ],
    sides,
  );
  alloy.band(steel, 9325, 267, 10, 7, sides);
  alloy.band(nickel, 9494, 272, 13, 7, sides);
  for (let j = 0; j < 4; j++) {
    const a = (tau * (j + 0.25)) / 4;
    for (const flank of [-1, 1]) {
      const route = [
        [8714, 175],
        [8866, 172],
        [8923, 184],
        [9045, 220],
        [9186, 245],
      ] as const;
      for (let k = 1; k < route.length; k++) {
        const [z, r] = route[k]!,
          [z0, r0] = route[k - 1]!;
        alloy.bar(
          flank > 0 ? nickel : copper,
          polar(a, r0, z0 - 2, flank * 9),
          polar(a, r, z + 2, flank * 9),
          5.6,
          8,
        );
      }
    }
    for (const [z, r] of [
      [8714, 176],
      [8923, 184],
      [9045, 220],
      [9186, 245],
    ] as const)
      alloy.block(steel, polar(a, r, z), 16, 41, 12, a);
  }
  oxide.revolve(
    0x35343a,
    [
      [9504, 248],
      [9448, 238, 0.68],
      [9367, 219, 0.46],
      [9314, 196, 0.23],
      [9294, 181, 0.16],
      [gridZ, 160, 0.16],
      [gridZ, radius, 0.25],
    ],
    sides,
  );
  alloy.revolve(
    steel,
    [
      [gridZ + 16, 174, 0.3],
      [gridZ + 15, 169, 0.51],
      [gridZ + 5, 163, 0.73],
      [gridZ + 5, radius + 3, 0.47],
      [gridZ, radius, 0.26],
    ],
    sides,
  );
}

export function thruster() {
  const module = new Yard();
  powerPlant(module);
  injector(module);
  bell(module);
  for (const part of [module.alloy, module.enamel, module.oxide, module.blanket, module.foil]) {
    for (let i = 0; i < part.p.length; i += 3) part.p[i] = part.p[i]! + portOrbit;
  }
  return module;
}
