import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  MathUtils,
  Vector3,
} from 'three/webgpu';
import { nacelleAngle, radial } from './corona-geometry';
import { auxiliaries } from './sky-gate-outriggers';
import { spanX } from './sky-gate-span';
import type { Point, ShipId } from './spec';

interface Layer {
  line: Point[];
  width: number;
  height: number;
  strength: number;
  releaseZ?: number;
}

function rimJet(bank: number, lane: number): Layer {
  const angle = nacelleAngle(bank);
  const exit = radial(angle, 1662.3, -7, lane * 48);
  return {
    line: [0, 0.18, 0.44, 0.72, 1].map((u) => {
      const travel = u * 208;
      const axial = travel * (1 - 0.48 * u);
      return [
        exit.x + Math.sin(angle) * axial,
        exit.y - u * u * 5,
        exit.z - Math.cos(angle) * axial + (travel - axial),
      ];
    }),
    width: 7.5,
    height: 5.5,
    strength: 0.78,
  };
}

function bypassJet([x, y, z, radius]: (typeof auxiliaries)[number]): Layer {
  const lip = z + 1.48 * radius;
  const side = spanX(x) + 0.75 * radius;
  const top = y + 0.31 * radius;
  return {
    line: [
      [side, top, lip],
      [side + 4, top, lip + 158],
      [side + 15, top - 6, lip + 406],
      [side + 32, top - 18, lip + 720],
    ],
    width: 23,
    height: 15,
    strength: 0.82,
  };
}

const layers: Record<ShipId, Layer[]> = {
  corona: [2, 3].flatMap((bank) => [-1, 0, 1].map((lane) => rimJet(bank, lane))),
  nadir: [
    {
      line: [
        [901, 882, -145],
        [908, 882, -95],
        [913, 882, -40],
        [915, 883, 0],
        [924, 886, 70],
        [948, 891, 173],
        [970, 893, 294],
      ],
      width: 10,
      height: 6.5,
      strength: 0.89,
      releaseZ: 0,
    },
  ],
  'sky-gate': [
    ...auxiliaries.map(bypassJet),
    {
      line: [
        [2496, 538, 3690],
        [2501, 539, 3790],
        [2522, 532, 4060],
        [2556, 507, 4510],
      ],
      width: 20,
      height: 13,
      strength: 0.91,
    },
  ],
};

export const eddyScaleM = { corona: 160, nadir: 230, 'sky-gate': 390 };

export function hullFlowShape(id: ShipId) {
  const shape = new BufferGeometry();
  const position: number[] = [],
    tangent: number[] = [],
    section: number[] = [],
    pressure: number[] = [],
    index: number[] = [];
  for (const [i, layer] of layers[id].entries()) {
    const curve = new CatmullRomCurve3(layer.line.map(([x, y, z]) => new Vector3(x, y, z)));
    const length = curve.getLength();
    const count = Math.max(16, Math.ceil((length / eddyScaleM[id]) * 8));
    const points = curve.getSpacedPoints(count);
    const releaseZ = layer.releaseZ ?? points[0]!.z;
    for (const side of [-1, 1]) {
      const seed = 0.713 * i + side * 0.28;
      for (const [k, p] of points.entries()) {
        const u = k / count;
        const dir = curve.getTangentAt(u);
        const downstream = Math.max(0, p.z - releaseZ);
        const free = downstream * MathUtils.smoothstep(downstream, 0, length * 0.7);
        const spread = 0.57 + MathUtils.smoothstep(u, 0, 0.65) * 0.56;
        const envelope = MathUtils.smoothstep(u, 0, 0.12) * (1 - MathUtils.smoothstep(u, 0.26, 1));
        const base = position.length / 3;
        for (const edge of [-1, 1]) {
          position.push(side * p.x, p.y, p.z);
          tangent.push(side * dir.x, dir.y, dir.z, layer.width * spread);
          section.push(u * length, edge, layer.height * spread, free);
          pressure.push(seed, side, layer.strength * envelope);
        }
        if (k < count) index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
      }
    }
  }
  shape.setAttribute('position', new Float32BufferAttribute(position, 3));
  shape.setAttribute('flowAxis', new Float32BufferAttribute(tangent, 4));
  shape.setAttribute('flowBand', new Float32BufferAttribute(section, 4));
  shape.setAttribute('flowDensity', new Float32BufferAttribute(pressure, 3));
  shape.setIndex(index);
  shape.computeBoundingSphere();
  shape.boundingSphere!.radius += eddyScaleM[id];
  return shape;
}
