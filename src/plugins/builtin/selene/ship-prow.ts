import { type Yard, type V, pt, iron, steel, ivory, polar, tau } from './ship-fabrication';
import { shoulder } from './ship-fairings';
import { cradle } from './ship-prow-cradle';
import { cargoGate } from './ship-cargo-gate';
import { conduits } from './ship-service-lines';
import { interfaces } from './ship-ports';
import { tower } from './ship-tower';
import { sensors } from './ship-sensors';
import { freight } from './ship-freight';

function island(y: Yard) {
  const skins = [y.alloy, y.oxide, y.enamel, y.blanket, y.lit, y.foil, y.shield];
  const cursors = skins.map((s) => s.p.length);
  tower(y);
  const p = pt(0, 0, 0);
  const pivot = pt(0, 1140, -7000);
  const mount = pt(0, 1188, -7000);
  for (const [j, s] of skins.entries()) {
    for (let k = cursors[j]!; k < s.p.length; k += 3) {
      p.fromArray(s.p, k).sub(pivot).multiplyScalar(0.286).add(mount).toArray(s.p, k);
    }
  }
}

function coupling({ alloy, oxide, enamel }: Yard) {
  oxide.revolve(
    0x323b40,
    [
      [-1980, 462],
      [-1950, 586],
      [-1908, 605],
      [-1830, 563],
      [-1620, 591],
      [-1498, 624],
      [-1378, 667],
      [-1351, 632],
    ],
    64,
  );
  alloy.band(0xb7b4a9, -1912, 617, 53, 50, 64);
  alloy.band(0x776f62, -1847, 596, 31, 53, 64);
  alloy.band(0xb1a491, -1489, 647, 45, 38, 64);
  alloy.band(0x807e77, -1395, 675, 32, 45, 64);
  const step = tau / 24;
  for (let i = 0; i < 24; i++) {
    const angle = i * step;
    const radius = i % 6 === 0 ? 577 : 603;
    enamel.revolve(
      i % 6 === 0 ? 0x4d555b : 0xdfddd5,
      [
        [-1829, 554, 0.68],
        [-1808, radius],
        [-1546, radius + 34],
        [-1518, 609, 0.72],
      ],
      3,
      { angle: angle + 0.005, span: step - 0.01 },
    );
    const midline = angle + 0.5 * step;
    if (i % 6 === 0) {
      const start = polar(midline, 587, -1808),
        end = polar(midline, 626, -1547);
      alloy.bar(0x999185, start, end, 23, 10);
      alloy.block(steel, polar(midline, 612, -1672), 55, 122, 60, midline);
    }
    alloy.block(0x999893, polar(midline, 649, -1447), 37, 49, 61, midline);
  }
}

function seat({ alloy, oxide, enamel }: Yard) {
  oxide.revolve(0x35393d, [
    [-8963, 0],
    [-8963, 438],
    [-8920, 530],
    [-8732, 621],
    [-8508, 631],
    [-8508, 0],
  ]);
  alloy.band(steel, -8890, 557, 54, 100);
  alloy.band(iron, -8760, 643, 81, 132);
  enamel.band(ivory, -8711, 652, 27, 44);
  for (const side of [-1, 1]) {
    const at = (z: number, x: number, h: number): V => pt(side * x, h, z);
    const root = at(-14718, 338, 526);
    const end = at(-14996, 416, 499);
    const origin = root.clone().lerp(end, 0.55);
    alloy.bar(iron, root, origin, 15, 8);
    alloy.bar(steel, root.clone().lerp(origin, 0.91), end, 6, 8);
    alloy.bar(ivory, root.clone().lerp(origin, 0.76), origin, 18, 8);
    alloy.revolve(
      steel,
      [
        [-15017.5, 0],
        [-15017.5, 4],
        [-15008, 8],
        [-14992, 8],
        [-14990, 0],
      ],
      10,
      { origin: pt(end.x, end.y, 0) },
    );
  }
}

export function prow(y: Yard) {
  for (const side of [-1, 1]) {
    shoulder(y, side);
    cradle(y, side);
    cargoGate(y, side);
    conduits(y, side);
  }
  seat(y);
  coupling(y);
  interfaces(y);
  island(y);
  sensors(y);
  freight(y);
}
