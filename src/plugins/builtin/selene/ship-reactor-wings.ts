import { Group } from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';
import { Yard, pt, tau } from './ship-fabrication';
import type { Finishes } from './ship-surfaces';
import { solarCellFinish } from './ship-reactor-skin';

const pearl = 0xe0e2df;
const titanium = 0xb8c3c9;
const nickel = 0x90979f;
const steel = 0x696e71;
const graphite = 0x303b46;
const seal = 0x101820;
const gold = 0xc69c5c;
export const hubZ = 3200;
const pitch = 681;
const root = 1776;
const tip = 6940;
const half = 530;

function coupling({ alloy, oxide, enamel }: Yard) {
  const profile = [
    [780, 360, graphite],
    [852, 360, graphite],
    [852, 419, nickel],
    [867, 434, titanium],
    [940, 434, titanium],
    [960, 414, nickel],
    [960, 339, nickel],
    [1001, 339, seal],
    [1015, 371, graphite],
    [1050, 371, gold],
    [1050, 355, nickel],
    [1170, 355, pearl],
    [1198, 327, titanium],
    [1198, 276, nickel],
    [1328, 276, graphite],
    [1328, 300, nickel],
    [1366, 300, titanium],
    [1440, 247, nickel],
    [1510, 247, graphite],
    [1510, 0, graphite],
  ] as const;
  const point = (x: number, r: number, a: number) => pt(x, r * Math.cos(a), r * Math.sin(a));
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48;
    const b = ((i + 1) * tau) / 48;
    for (let j = 1; j < profile.length; j++) {
      const [x, r] = profile[j - 1]!;
      const [u, s, color] = profile[j]!;
      const end = point(u, s, a);
      alloy.face(color, end, point(x, r, a), point(x, r, b), s ? point(u, s, b) : end);
    }
    if (i % 3 === 0) {
      oxide.block(graphite, point(965, 378, a), 22, 36, 36);
      alloy.block(titanium, point(977, 378, a), 12, 21, 21);
      enamel.block(pearl, point(1107, 351, a), 89, 35, 35);
    }
  }
}

function crosshead({ alloy, enamel, oxide }: Yard) {
  const at = (x: number, z: number, h = 0) => pt(x, h, z);
  oxide.block(graphite, at(1635, 0), 166, 168, 2240);
  alloy.block(nickel, at(1503, 0), 225, 377, 446);
  for (const s of [-1, 1]) {
    alloy.bar(titanium, at(1306, s * 174), at(1619, s * 1054), 64, 12);
    enamel.block(pearl, at(1626, s * 1136), 191, 190, 194);
    for (const h of [-1, 1]) {
      alloy.bar(steel, at(1479, s * 192, 158 * h), at(1653, s * 633, 82 * h), 31, 10);
      enamel.block(pearl, at(1632, s * 647, 86 * h), 130, 24, 739);
      alloy.block(nickel, at(1635, s * 231, 99 * h), 199, 37, 130);
      alloy.block(gold, at(1631, s * 276, 120 * h), 145, 11, 19);
    }
  }
  const steps = 16;
  const x = (i: number) => root - 12 + (i * (tip - root + 24)) / steps;
  for (const s of [-1, 1]) {
    for (const h of [-1, 1]) {
      alloy.block(steel, at((tip + root) / 2 - 22, s * 60, h * 67), tip - root + 84, 25, 22);
      for (let j = 0; j < steps; j++) {
        const y = j % 2 === 0 ? 1 : -1;
        const p = at(x(j), 60 * s, y * 67);
        if (h === 1) alloy.bar(nickel, p, at(x(j + 1), 60 * s, -y * 67), 9, 6);
        if (s === 1)
          alloy.bar(steel, at(x(j), 60 * y, h * 67), at(x(j + 1), -60 * y, h * 67), 9, 6);
      }
    }
    for (let i = 0; i <= steps; i++) {
      alloy.bar(nickel, at(x(i), s * 60, -63), at(x(i), s * 60, 63), 10, 6);
      if (i % 2 === 0) alloy.block(nickel, at(x(i), s * 111), 34, 67, 108);
    }
    alloy.bar(gold, at(x(0) - 81, 29 * s), at(x(steps), 29 * s), 16, 8);
  }
  alloy.block(steel, at(6962, 0), 48, 91, 2471);
  oxide.block(graphite, at(6931, 0), 91, 169, 161);
}

function collector({ blanket, alloy, oxide, enamel }: Yard, z: number) {
  const mid = (root + tip) / 2;
  const length = tip - root;
  const at = (x: number, h = 0, d = 0) => pt(x, h, z + d);
  const skin = 24;
  alloy.block(steel, at(1730), 98, 136, 1116);
  for (const s of [-1, 1]) {
    const edge = (x: number, h: number) => at(x, h * skin, s * half);
    const end = (h: number, t: number) => at(s < 0 ? root : tip, h * skin, t * half);
    oxide.face(seal, edge(root, -s), edge(tip, -s), edge(tip, s), edge(root, s));
    oxide.face(seal, end(-1, -s), end(1, -s), end(1, s), end(-1, s));
    alloy.block(nickel, at(mid, 0, s * (half + 8)), length, 58, 18);
    alloy.block(gold, at(mid, 0, s * half), length, 60, 5);
    enamel.block(pearl, at(1736, 0, s * (half - 34)), 96, 167, 87);
  }
  for (const h of [-1, 1]) {
    const corner = (x: number, side: number) => at(x, h * skin, h * side * half);
    blanket.face(0xffffff, corner(root, 1), corner(tip, 1), corner(tip, -1), corner(root, -1));
    alloy.block(steel, at(mid, h * skin), length, 13, 25);
    alloy.block(gold, at(mid, h * 31), length, 8, 13);
    for (let i = 1; i < 8; i++) {
      const x = root + (length * i) / 8;
      alloy.block(gold, at(x, h * skin), 12, 10, half * 2);
      const support = (u: number, y: number) => at(x + u, h * y);
      for (const s of [-1, 1]) {
        alloy.block(titanium, at(x, h * 30, s * (half + 8)), 49, 15, 19);
        alloy.block(nickel, support(s * 39, 36), 22, 13, 31);
        oxide.bar(graphite, support(s * 39, 37), support(s * 19, 50), 6, 8);
        alloy.bar(
          titanium,
          at(x - 29, h * 36, s * (half + 9)),
          at(x + 29, h * 36, s * (half + 9)),
          6,
          8,
        );
      }
      alloy.bar(gold, support(-21, 50), support(21, 50), 5, 8);
    }
  }
}

export function wings(ctx: VehicleContext, exterior: Group, paint: Finishes) {
  const pivot = new Group();
  pivot.name = 'Selene · photovoltaic wings';
  pivot.position.z = hubZ;
  pivot.rotation.x = (-26 * tau) / 360;
  exterior.add(pivot);
  const wing = new Yard();
  coupling(wing);
  crosshead(wing);
  for (const z of [-pitch, pitch]) collector(wing, z);
  wing.attach(ctx, pivot, { ...paint, blanket: solarCellFinish(ctx) }, 2);
}
