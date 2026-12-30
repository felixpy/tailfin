import { graphite, nickel, titanium } from './ship-drive-hardware';
import { Yard, pt } from './ship-fabrication';

const steel = 0x767b80;
const root = 991;
const pitch = 318;
const extent = root + 5 * pitch;

function manifold({ alloy, oxide }: Yard, x: number) {
  const at = (u: number, h: number, z: number) => pt(x + u, h, z);
  for (const side of [-1, 1]) {
    alloy.bar(nickel, at(-137, side * 114, 21), at(137, side * 114, 21), 5.3, 8);
    alloy.bar(steel, at(102 * side, side * 114, 21), at(102 * side, side * 151, 16), 6.5, 8);
    alloy.block(titanium, at(102 * side, side * 148, 15), 17, 24, 19);
    for (const dx of [-136, 136]) {
      oxide.block(graphite, at(dx, side * 114, 19), 14, 23, 13);
      alloy.block(nickel, at(dx, side * 114, 25), 9, 17, 5);
    }
  }
  for (let i = -5; i < 6; i++) {
    const dx = i * 24;
    alloy.bar(i % 4 === 0 ? 0x9fadc1 : 0x6a737c, at(dx, -113, 19), at(dx, 113, 19), 3.05, 8);
  }
}

export function heatRejection() {
  const blade = new Yard();
  const { alloy, enamel, oxide, blanket } = blade;
  oxide.block(graphite, pt(767, 0, 0), 123, 286, 170);
  alloy.block(steel, pt(795, 0, 0), 84, 267, 184);
  alloy.bar(nickel, pt(838, -166, 0), pt(838, 166, 0), 55, 16);
  for (const s of [-1, 1]) {
    alloy.block(titanium, pt(841, s * 155, 0), 99, 37, 99);
    alloy.block(steel, pt(919, s * 84, 0), 174, 47, 63);
    alloy.bar(nickel, pt(758, 0, s * 67), pt(984, s * 124, 0), 15, 8);
    alloy.bar(titanium, pt(788, s * 96, s * 64), pt(1022, s * 151, 0), 12, 8);
    alloy.bar(steel, pt(root - 19, s * 151, 0), pt(extent, s * 151, 0), 16, 8);
    alloy.block(nickel, pt((root + extent) / 2, s * 137, 0), extent - root, 16, 34);
  }
  alloy.block(steel, pt(root - 16, 0, 0), 47, 337, 52);
  for (let i = 0; i < 5; i++) {
    const x = root + (i + 0.5) * pitch;
    oxide.block(graphite, pt(x, 0, 0), pitch - 13, 288, 26);
    blanket.block(0xc8cbcb, pt(x, 0, -14), pitch - 33, 261, 11);
    enamel.block(i % 3 === 1 ? 0x828f98 : 0x7d868c, pt(x, 0, 14), pitch - 33, 261, 11);
    manifold(blade, x);
    for (const side of [-1, 1]) {
      alloy.block(nickel, pt(x + side * (pitch / 2 - 11), 0, 0), 13, 281, 32);
      alloy.block(steel, pt(x + side * (pitch / 2 - 14), side * 151, 0), 53, 42, 39);
    }
  }
  alloy.block(nickel, pt(extent, 0, 0), 17, 330, 40);
  const roll = 0.615;
  const c = Math.cos(roll),
    s = Math.sin(roll);
  for (const surface of [alloy, enamel, oxide, blanket]) {
    for (let i = 0; i < surface.p.length; i += 3) {
      const y = surface.p[i + 1]!,
        z = surface.p[i + 2]!,
        ny = surface.n[i + 1]!,
        nz = surface.n[i + 2]!;
      surface.p[i + 1] = y * c - z * s;
      surface.p[i + 2] = 6688 + y * s + z * c;
      surface.n[i + 1] = ny * c - nz * s;
      surface.n[i + 2] = ny * s + nz * c;
    }
  }
  return blade;
}
