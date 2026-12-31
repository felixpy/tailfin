import { BufferGeometry, Float32BufferAttribute, MathUtils } from 'three/webgpu';
import type { DeckFrame } from './deck-frame';
import type { Point } from './spec';

type Section = readonly [height: number, projection: number];
const { smoothstep } = MathUtils;
const porcelain = 0xdcdcd3;
const seal = 0x1b2830;
const alloy = 0x7f9096;

function breadth(x: number) {
  return (0.086 + 0.914 * smoothstep(x, 4.26, 7.46)) * (1 - smoothstep(x, 12.82, 24.2));
}

function shell(sign: number, sections: Section[]) {
  const points: number[] = [];
  const indices: number[] = [];
  const rows = sections.length;
  for (let i = 0; i <= 40; i++) {
    const x = 4.16 + 0.504 * i;
    const scale = breadth(x);
    for (let j = 0; j < rows; j++) {
      const [y, projection] = sections[j]!;
      const a = points.length / 3;
      points.push(sign * x, y, 0.08 - projection * scale);
      if (i === 0 || j === 0) continue;
      const b = a - rows;
      if (sign > 0) indices.push(a - 1, b - 1, b, a - 1, b, a);
      else indices.push(b, b - 1, a - 1, a, b, a - 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(points, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function porthole(parts: DeckFrame, sign: number, n: number) {
  const { painted, graphite, doors, steel, lights } = parts;
  const first = 6.48 + n * 2.118;
  const chord = (u: number, y: number, d = 0): Point => {
    const x = first + 2.118 * u;
    return [sign * x, y, 0.08 - 2.41 * breadth(x) - d];
  };
  const strip = (
    layer: typeof painted,
    hex: number,
    y: number,
    h: number,
    d: number,
    depth: number,
    margin: number,
  ) => {
    layer.beam(hex, chord(margin, y, d), chord(1 - margin, y, d), depth, h);
  };
  strip(graphite, seal, 1.125, 2.236, 0.047, 0.161, 0.005);
  strip(doors, n % 3 === 0 ? 0x335264 : 0x233e4d, 1.13, 1.977, 0.145, 0.067, 0.042);
  strip(steel, alloy, 0.758, 0.057, 0.175, 0.098, 0.019);
  strip(graphite, seal, 2.054, 0.108, 0.194, 0.094, 0.035);
  strip(lights, 0x8b6849, 2.036, 0.021, 0.247, 0.018, 0.094);
  strip(painted, porcelain, 0.03, 0.136, 0.191, 0.241, 0.002);
  strip(painted, porcelain, 2.242, 0.185, 0.184, 0.219, 0.002);
  for (const u of [0.018, 0.982]) {
    steel.box(alloy, chord(u, 1.165, 0.141), 0.073, 2.177, 0.203, 0.021);
    painted.box(porcelain, chord(u, 1.165, 0.23), 0.059, 2.163, 0.089);
  }
}

export function gallery(parts: DeckFrame, accent: number) {
  const { graphite, painted, steel } = parts;
  for (const side of [-1, 1]) {
    painted.add(
      porcelain,
      shell(side, [
        [-4.538, -0.28],
        [-4.426, 0.23],
        [-4.135, 0.879],
        [-3.725, 1.38],
        [-3.112, 1.908],
        [-2.633, 2.136],
        [-1.352, 2.451],
        [-0.921, 2.503],
      ]),
    );
    graphite.add(
      seal,
      shell(side, [
        [-0.921, 2.503],
        [-0.852, 2.422],
        [-0.456, 2.441],
      ]),
    );
    painted.add(
      accent,
      shell(side, [
        [-0.753, 2.464],
        [-0.612, 2.47],
      ]),
    );
    steel.add(
      alloy,
      shell(side, [
        [-0.456, 2.441],
        [-0.356, 2.595],
        [-0.21, 2.682],
        [-0.132, 2.669],
        [-0.045, 2.4],
      ]),
    );
    painted.add(
      0xc5cac4,
      shell(side, [
        [-0.045, 2.4],
        [0.097, 2.384],
        [2.236, 2.368],
        [2.369, 2.563],
        [2.578, 2.592],
        [2.926, 2.541],
        [3.461, 2.305],
        [3.963, 1.97],
        [4.453, 1.422],
        [4.761, 0.824],
        [4.923, 0.116],
        [4.972, -0.21],
      ]),
    );
    for (let bay = 0; bay < 6; bay++) porthole(parts, side, bay);
  }
}
