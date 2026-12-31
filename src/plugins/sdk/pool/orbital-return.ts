import type { Vector3Tuple } from 'three/webgpu';
import { arch } from './board-lift-doors';
import { bronze, cove, enamel, satin, seal, seat } from './board-lift-finish';
import { quartersBay } from './board-route';
import type { Parts, Stock } from './shaft-parts';

const { x, station, sill } = quartersBay;
const graphite: Stock = ['alloy', 0x2b3639, 0.341, 0.478];
const porcelain: Stock = ['alloy', 0xd8d1be, 0.347, 0.168];
const shale: Stock = ['alloy', 0x35565b, 0.303, 0.276];
const status: Stock = ['lamp', 0xffc17a, 0, 0, 1.274];

function panels(p: Parts) {
  p.block(seal, [x, 1.092, 9.929], [1.251, 2.18, 0.036]);
  for (const side of [-1, 1]) {
    const centre = x + side * 0.292;
    p.block(seat, [centre, 1.105, 9.901], [0.583, 2.192, 0.036], 0.008);
    p.block(porcelain, [centre, 1.195, 9.882], [0.574, 2, 0.018], 0.008);
    p.block(bronze, [x + side * 0.016, 1.092, 9.873], [0.012, 2.161, 0.004]);
    p.block(graphite, [centre, 0.098, 9.882], [0.577, 0.17, 0.015], 0.007);
    p.block(bronze, [centre, 0.163, 9.874], [0.571, 0.008, 0.003]);
    p.block(shale, [centre, 0.901, 9.871], [0.564, 0.096, 0.006], 0.002);
    p.block(satin, [centre, 0.956, 9.871], [0.564, 0.005, 0.005]);
    p.block(bronze, [centre, 0.846, 9.871], [0.564, 0.004, 0.005]);
  }
  arch(p, seal, 0.537, 0.147, 0.021, 9.851, 0.055, 2.017, x);
  arch(p, graphite, 0.564, 0.174, 0.028, 9.818, 0.119, 2.017, x);
  arch(p, satin, 0.598, 0.208, 0.013, 9.805, 0.064, 2.017, x);
  arch(p, enamel, 0.617, 0.227, 0.054, 9.799, 0.141, 2.017, x);
  arch(p, seat, 0.677, 0.287, 0.022, 9.808, 0.138, 2.017, x);
  p.block(bronze, [x, 0.002, sill + 0.076], [1.421, 0.006, 0.152], 0.002);
  p.block(graphite, [x, 0.006, 9.889], [1.119, 0.003, 0.022]);
  for (let i = 0; i < 4; i++)
    p.block(seat, [x, 0.0057, sill + 0.017 + i * 0.018], [1.079, 0.002, 0.005]);
}

function callStation(p: Parts) {
  p.block(seal, [station, 1.227, 9.924], [0.202, 0.349, 0.036], 0.017);
  p.block(bronze, [station, 1.227, 9.899], [0.195, 0.343, 0.034], 0.012);
  p.block(graphite, [station, 1.227, 9.883], [0.18, 0.329, 0.011], 0.005);
  for (const side of [-1, 1]) {
    const u = station + side * 0.074;
    for (const y of [1.083, 1.373]) {
      p.pin(seat, [u, y, 9.878], [u, y, 9.876], 0.0055, 12);
      p.pin(satin, [u, y, 9.876], [u, y, 9.874], 0.0048, 12, 0.0041);
      p.pin(seal, [u, y, 9.8741], [u, y, 9.8737], 0.002, 6);
    }
  }
  p.block(seal, [station, 1.334, 9.877], [0.123, 0.048, 0.003]);
  const at = (z: number): Vector3Tuple => [station, 1.193, z];
  p.pin(seal, at(9.879), at(9.874), 0.063, 48);
  p.pin(satin, at(9.874), at(9.866), 0.059, 48, 0.054);
  p.pin(status, at(9.866), at(9.864), 0.051, 48);
  p.pin(seal, at(9.864), at(9.863), 0.044, 48);
  p.pin(shale, at(9.863), at(9.859), 0.042, 48, 0.039);
}

export function quartersLift(p: Parts) {
  panels(p);
  callStation(p);
  p.block(graphite, [x, 2.404, 9.891], [1.387, 0.262, 0.119], 0.028);
  p.block(bronze, [x, 2.404, 9.828], [1.357, 0.238, 0.026], 0.012);
  p.block(graphite, [x, 2.404, 9.811], [1.342, 0.225, 0.023], 0.011);
  p.block(cove, [x, 2.282, 9.829], [1.046, 0.011, 0.023], 0.004);
}
