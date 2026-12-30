import type { Surfaces } from './corona-finishes';
import { casing, pitch, radial, sweep, tau, type Section, type Skin } from './corona-geometry';
import { riser } from './corona-gantry';
import { collectorHeight, root, tip } from './corona-collectors';

const steel = 0x6e7b81;
const trim = 0xc49b60;
const enamel = 0xdddcd3;
const soffit = 79.6;

function ring(surface: Skin, tint: number, path: Section[], v: number) {
  sweep(surface, tint, path, 0, tau, 448, { u: 128, v });
}

function edge(s: Surfaces, inner: boolean) {
  const r = inner ? root : tip;
  const direction = inner ? 1 : -1;
  const top = collectorHeight(r);
  const section = (path: Section[]) => {
    const points = path.map(([d, y, t = 1]): Section => [r + d * direction, y, t]);
    return inner ? points : points.toReversed();
  };
  ring(
    s.ceramic,
    enamel,
    section([
      [12, soffit + 0.24],
      [5, soffit - 0.48],
      [-0.8, soffit + 0.1],
      [-3.3, soffit + 1.4],
      [-4.2, soffit + 3.1],
      [-4.13, soffit + 3.61],
      [-3.957, soffit + 3.68, 0.42],
      [-4.096, soffit + 3.77, 0.89],
      [-3.4, top - 3.9],
      [1.4, top - 3.4, 0.6],
      [2.5, top - 5.8, 0.42],
    ]),
    0.78,
  );
  ring(
    s.carbon,
    0x24323f,
    section([
      [-3.35, top - 4.5],
      [-3.35, top - 1.3],
      [0.65, top - 1.3],
    ]),
    0.28,
  );
  ring(
    s.alloy,
    trim,
    section([
      [-3.32, top - 2.1],
      [-4.12, top - 1.99, 0.71],
      [-4.34, top - 1.83],
      [-4.34, top - 0.759],
      [-4.272, top - 0.569],
      [-3.86, top - 0.205],
      [-3.65, top - 0.14],
      [0.6, top - 0.14],
      [0.6, top - 2.5],
    ]),
    0.34,
  );
}

function compressionRail(s: Surfaces, r: number) {
  ring(
    s.alloy,
    steel,
    [
      [r + 8.5, soffit + 0.2],
      [r + 6.6, 77.35],
      [r - 6.6, 77.35],
      [r - 8.5, soffit + 0.2],
    ],
    0.62,
  );
  ring(
    s.paint,
    enamel,
    [
      [r + 5.3, 77.55],
      [r + 5.3, 76.86],
      [r - 5.3, 76.86],
      [r - 5.3, 77.55],
    ],
    0.5,
  );
}

function bearing(s: Surfaces, a: number, r: number) {
  riser(s.alloy, steel, a, r, 0, [
    [20, 11.6, 10],
    [24.2, 11.6, 10],
    [25.4, 7.7, 8.8],
  ]);
  const flange = [
    [-1, 0.83],
    [-0.64, 1],
    [-0.41, 1],
    [-0.36, 0.94],
    [0.36, 0.94],
    [0.41, 1],
    [0.64, 1],
    [1, 0.83],
  ] as const;
  const plan = [...flange, ...flange.map(([x, z]) => [-x, -z] as const)];
  const stations = [
    [25.4, 2.75, 4.3],
    [26.6, 2.04, 4.05],
    [27, 1.8, 3.92],
    [73.6, 1.8, 3.92],
    [74.1, 2.01, 4.05],
    [75.2, 2.66, 4.3],
  ] as const;
  const ribs = stations.map(([y, w, d]) => plan.map(([x, z]) => radial(a, r + d * z, y, w * x)));
  for (let k = 1; k < ribs.length; k++) {
    const left = ribs[k - 1]!,
      right = ribs[k]!;
    for (let i = 0; i < plan.length; i++) {
      const j = (i + 1) % plan.length;
      const face = [left[i]!, right[i]!, right[j]!, left[j]!];
      const part = i % flange.length;
      if (k === 2 || k === 4) s.alloy.face(trim, face);
      else if (part === 3) s.carbon.face(0x24313b, face);
      else if (part === 2 || part === 4) s.alloy.face(0x9b774e, face);
      else if (part === 7) s.ceramic.face(0xbfc3bd, face);
      else s.paint.face(part === 1 || part === 5 ? 0xdcdad1 : 0xa4aaa9, face);
    }
  }
  riser(s.alloy, steel, a, r, 0, [
    [75.2, 7.7, 8.8],
    [76.2, 10.6, 9.6],
    [77.7, 10.6, 9.6],
  ]);
}

export function colonnade(s: Surfaces) {
  ring(
    s.carbon,
    0x35414c,
    [
      [root, soffit],
      [root, collectorHeight(root) - 6],
      [tip, collectorHeight(tip) - 6],
      [tip, soffit],
      [root, soffit],
    ],
    26,
  );
  edge(s, true);
  edge(s, false);
  for (const r of [1118, 1231, 1347, 1462, 1578]) compressionRail(s, r);
  for (let i = 0; i < 32; i++) {
    const a = i * pitch;
    bearing(s, a, 1118);
    bearing(s, a, 1578);
    casing(s.alloy, steel, a, 0, 79, [
      [1118, 8.1, 2.8, 0.48],
      [1210, 5.8, 2.4, 0.4],
      [1347, 7.4, 2.6, 0.42],
      [1480, 5.8, 2.4, 0.4],
      [1578, 8.1, 2.8, 0.48],
    ]);
  }
}
