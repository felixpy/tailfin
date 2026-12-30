import { PlaneGeometry } from 'three/webgpu';
import { landscape, routeTile } from './promenade-doors-art';
import { pilasters } from './promenade-fixtures';
import {
  brass,
  carbon,
  ink,
  light,
  oak,
  rad,
  shell,
  walnut,
  type Kit,
} from './promenade-furniture-kit';
import { galleryArc, promenade } from './promenade-layout';

function directionBlade(wall: Kit, art: Kit) {
  const height = 2.831,
    depth = 0.706;
  wall.block(carbon, [0, height, 0.085], [0.181, 0.432, 0.036], 0.015);
  for (const offset of [-0.115, 0.115]) {
    wall.block(brass, [0, height + offset, 0.153], [0.058, 0.039, 0.108], 0.007);
  }
  wall.block(brass, [0, height, depth], [0.072, 0.305, 1.035], 0.014);
  wall.block(ink, [0, height, depth], [0.081, 0.291, 1.022], 0.012);
  art.angle = wall.angle;
  for (const side of [-1, 1]) {
    art.add(
      [0xffffff, 0.493, 0.028, 0, 0.724],
      new PlaneGeometry(0.985, 0.249)
        .rotateY((side * Math.PI) / 2)
        .translate(side * 0.042, height, depth),
      routeTile(side > 0),
    );
  }
}

function wallStations(wall: Kit, art: Kit) {
  const { start, step, count, y, front, half } = pilasters;
  for (let i = 0; i < count; i++) {
    wall.angle = (start + step * i) * rad;
    wall.block(ink, [0, 2.282, 0.033], [0.346, 2.641, 0.054], 0.011);
    wall.block(walnut, [0, 2.282, 0.057], [0.319, 2.618, 0.038], 0.009);
    if (i === 0 || i === count - 1) directionBlade(wall, art);
    wall.block(carbon, [0, y, 0.082], [0.208, 1.035, 0.03], 0.011);
    for (const s of [-1, 1]) {
      wall.block(brass, [s * 0.144, 2.286, 0.076], [0.011, 2.572, 0.006]);
      const at = y + s * (half + 0.028);
      wall.pin(brass, [0, at, 0.086], [0, at, front], 0.032, 10);
      wall.pin(carbon, [0, at, front], [0, at + 0.057 * s, front], 0.045, 12, 0.036);
      wall.pin(brass, [0, at - 0.032 * s, front], [0, at + 0.006 * s, front], 0.058, 16, 0.061);
    }
    wall.pin(light, [0, y - half, front], [0, y + half, front], 0.045, 16);
    for (let j = 0; j < 8; j++)
      wall.block(ink, [0, 3.184 + j * 0.034, 0.078], [0.208, 0.012, 0.005]);
  }
}

export function bulkheads(wall: Kit, art: Kit, shade: Kit) {
  wallStations(wall, art);
  const width = promenade.outside - promenade.inside;
  const height = promenade.ceiling - promenade.floor;
  for (const [at, side, photo] of [
    [galleryArc.first, -1, 1],
    [galleryArc.last, 1, 2],
  ] as const) {
    wall.angle = art.angle = shade.angle = at * rad;
    wall.block(ink, [0, height * 0.5, width * 0.5], [0.17, height + 0.01, width - 0.006]);
    for (let i = 0; i < 8; i++) {
      const z = (i + 0.5) * 0.8;
      wall.block(shell, [side * 0.098, 4.25, z], [0.03, 1.694, 0.794]);
      wall.block(i === 0 || i === 7 ? walnut : oak, [side * 0.105, 1.77, z], [0.05, 3.176, 0.794]);
    }
    wall.block(carbon, [side * 0.105, 0.086, 3.1], [0.075, 0.171, 6.2]);
    wall.block(brass, [side * 0.143, 0.142, 3.08], [0.006, 0.011, 6.16]);
    wall.block(carbon, [side * 0.141, 2.07, 3.15], [0.046, 2.14, 4.18], 0.015);
    wall.block(brass, [side * 0.165, 2.07, 3.15], [0.015, 2.08, 4.11], 0.005);
    art.add(
      [0xffffff, 0.61, 0.03],
      new PlaneGeometry(4.06, 2.03)
        .rotateY((side * Math.PI) / 2)
        .translate(side * 0.175, 2.07, 3.15),
      landscape(photo),
    );
    for (const s of [-1, 1]) {
      wall.block(walnut, [side * 0.194, 2.07, 3.15 + s * 2.096], [0.102, 2.274, 0.082], 0.013);
      wall.block(brass, [side * 0.243, 2.07, 3.15 + s * 2.073], [0.009, 2.174, 0.014], 0.003);
      wall.block(walnut, [side * 0.194, 2.07 + s * 1.096, 3.15], [0.102, 0.082, 4.144], 0.013);
      wall.block(brass, [side * 0.243, 2.07 + s * 1.073, 3.15], [0.009, 0.014, 4.141], 0.003);
    }
    wall.block(carbon, [side * 0.212, 3.376, 3.12], [0.268, 0.07, 6.23], 0.012);
    wall.block(brass, [side * 0.343, 3.367, 3.12], [0.012, 0.021, 6.21], 0.005);
    wall.block(light, [side * 0.298, 3.338, 3.15], [0.044, 0.009, 4.17]);
    wall.block(carbon, [side * 0.405, 0.071, 3.25], [0.54, 0.142, 5.37]);
    wall.block(ink, [side * 0.433, 0.382, 3.25], [0.61, 0.489, 5.45]);
    for (let bay = 0; bay < 7; bay++) {
      const z = 0.925 + bay * 0.775;
      wall.block(walnut, [side * 0.746, 0.372, z], [0.018, 0.451, 0.769], 0.006);
      wall.block(ink, [side * 0.756, 0.551, z], [0.007, 0.058, 0.357], 0.002);
      wall.block(brass, [side * 0.77, 0.569, z], [0.028, 0.013, 0.311], 0.005);
    }
    wall.block(oak, [side * 0.465, 0.654, 3.25], [0.67, 0.064, 5.54], 0.017);
    for (let i = 0; i < 4; i++)
      wall.block(brass, [side * (0.282 + i * 0.13), 0.687, 3.25], [0.025, 0.006, 5.37]);
    shade.shadow(side * 0.404, 3.25, 1.36, 6.46, 0.77);
  }
}
