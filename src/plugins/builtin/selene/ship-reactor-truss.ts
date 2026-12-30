import { carbon, graphite, nickel, pearl, titanium } from './ship-drive-hardware';
import { polar, tau, type Yard } from './ship-fabrication';

const steel = 0x7c8185;
const bays = [3864, 4484, 5104, 5724, 6344];
const socket = 573;
const rail = 0xd4d6d4;
const copper = 0xc78f50;

function conduit({ alloy, oxide, foil }: Yard) {
  oxide.revolve(
    carbon,
    [
      [3904, 136],
      [6390, 136],
    ],
    36,
  );
  for (const z of [3920, 6320]) {
    alloy.band(steel, z, 292, 95, 173, 48);
    alloy.band(titanium, z, 295, 17, 14, 48);
  }
  for (const z of [4414, 5794]) {
    alloy.revolve(
      steel,
      [
        [z - 259, 128],
        [z - 202, 181],
        [z + 202, 181],
        [z + 259, 128],
      ],
      36,
    );
    foil.revolve(
      0xd19a54,
      [
        [z - 201, 178],
        [z - 161, 204],
        [z + 161, 204],
        [z + 201, 178],
      ],
      36,
      { tiles: 6 },
    );
    alloy.band(nickel, z, 210, 24, 28, 36);
  }
  for (let i = 0; i < 6; i++) {
    const a = (tau * (i + 0.5)) / 6;
    const r = i % 2 ? 228 : 246;
    for (const side of [-1, 1]) {
      const at = (z: number) => polar(a, r, z, side * 23);
      alloy.bar(side === 1 ? copper : steel, at(3909), at(6343), 15, 8);
    }
    for (const z of [4213, 5104, 5995]) {
      alloy.block(steel, polar(a, 192, z), 156, 117, 27, a);
    }
  }
}

function chords({ alloy, enamel, oxide }: Yard) {
  const step = tau / 6;
  for (let i = 0; i < 6; i++) {
    const a = i * step;
    const corner = (z: number) => polar(a, socket, z);
    const next = (z: number) => polar(a + step, socket, z);
    alloy.block(steel, corner(5104), 67, 99, 2536, a);
    enamel.block(rail, polar(a, 608, 5104), 25, 114, 2510, a);
    for (const side of [-1, 1])
      alloy.bar(nickel, polar(a, 560, 3862, side * 48), polar(a, 560, 6346, side * 48), 13, 8);
    for (const [j, z] of bays.entries()) {
      alloy.bar(nickel, corner(z), next(z), 26, 8);
      oxide.block(graphite, corner(z), 108, 139, 81, a);
      alloy.shoe(nickel, a, 611, z, 25, 157, 98);
      if (j !== 0 && j !== bays.length - 1) {
        oxide.block(graphite, polar(a, 637, z), 7, 94, 55, a);
        alloy.block(j === 2 ? titanium : steel, polar(a, 641, z), 6, 82, 41, a);
        for (const side of [-1, 1]) alloy.block(nickel, polar(a, 645, z, side * 29), 7, 17, 21, a);
      }
      if (j > 0) {
        const back = bays[j - 1]!;
        const x = (j + i) % 2 === 0;
        const u = x ? corner(back) : next(back),
          v = x ? next(z) : corner(z);
        alloy.bar(rail, u, v, 22, 10);
        for (const [end, far] of [
          [u, v],
          [v, u],
        ] as const) {
          const station = (t: number) => end.clone().lerp(far, t);
          oxide.bar(graphite, station(0.028), station(0.145), 28.5, 10);
          alloy.bar(nickel, station(0.072), station(0.129), 31, 10);
          alloy.bar(titanium, station(0.129), station(0.151), 29, 10);
        }
      }
    }
    alloy.bar(steel, corner(5104), polar(a + step * 0.5, 206, 5104), 20, 8);
    alloy.bar(steel, corner(5104), polar(a - step * 0.5, 206, 5104), 20, 8);
  }
}

function reactorHead({ alloy, enamel, oxide }: Yard) {
  oxide.revolve(
    graphite,
    [
      [6302, 0],
      [6302, 594],
      [6353, 681],
      [6466, 719],
      [6762, 719],
      [6906, 625],
      [6906, 0],
    ],
    72,
  );
  alloy.revolve(
    steel,
    [
      [6282, 0, 0.41],
      [6282, 529, 0.47],
      [6294, 583],
      [6344, 688],
      [6407, 730],
      [6476, 730],
      [6493, 713],
    ],
    72,
  );
  alloy.band(titanium, 6373, 730, 46, 39, 72);
  for (let i = 0; i < 12; i++) {
    const gap = { angle: (i * tau) / 12 + 0.014, span: tau / 12 - 0.028 };
    enamel.revolve(
      pearl,
      [
        [6465, 718, 0.5],
        [6478, 741],
        [6573, 741],
        [6589, 716, 0.55],
      ],
      6,
      gap,
    );
    enamel.revolve(
      0xd3d2cb,
      [
        [6792, 688, 0.4],
        [6807, 704],
        [6866, 675],
        [6881, 632, 0.64],
      ],
      6,
      gap,
    );
    const a = (tau * (i + 0.5)) / 12;
    alloy.block(nickel, polar(a, 723, 6690), 58, 73, 243, a);
  }
  alloy.band(steel, 6604, 743, 37, 33, 72);
  alloy.band(nickel, 6789, 739, 43, 52, 72);
}

export function aftTruss(y: Yard) {
  conduit(y);
  chords(y);
  reactorHead(y);
}
