import { Group, LOD, type Material } from 'three/webgpu';
import {
  Envelope,
  enamel,
  graphite,
  interval,
  node,
  pearl,
  titanium,
  white,
} from './promenade-envelope';
import { promenade } from './promenade-layout';
import type { ShipContext } from './spec';

function distantBay() {
  const b = new Envelope();
  const { inside, outside } = promenade;
  const arc = interval / 3;
  b.sweep(
    white,
    [
      [84.4, 6.238, 0.48, -1],
      [93.36, 5.84, 1, -1],
      [94.077, 5.43, 0.91, -1],
    ],
    0,
    interval,
    arc,
  );
  b.sweep(
    enamel,
    [
      [94.077, 5.43, 0.9, -1],
      [94.077, 5.176, 1, -1],
    ],
    0,
    interval,
    arc,
  );
  b.sweep(
    titanium,
    [
      [94.077, 5.176, 0.9, -1],
      [outside, 4.667, 0.49, -1],
    ],
    0,
    interval,
    arc,
  );
  b.sweep(
    titanium,
    [
      [outside, 0.424, 0.49, -1],
      [94.135, 0.008, 0.89, -1],
    ],
    0,
    interval,
    arc,
  );
  b.sweep(
    white,
    [
      [94.135, 0.008, 0.89, -1],
      [93.949, -0.388, 0.97, -1],
      [90.41, -0.828, 0.88, -1],
      [84.4, -1.038, 0.45, -1],
    ],
    0,
    interval,
    arc,
  );
  b.sweep(
    pearl,
    [
      [outside, 4.667, 0.67],
      [87.2, 5.1, 1, 0.32],
      [inside, 4.49, 0.86, 0.24],
      [inside, 0, 0.58],
      [outside, 0.424, 0.68],
    ],
    0,
    interval,
    arc,
  );
  for (let d = 0; d < interval; d += 3) {
    const major = d === 0;
    const width = major ? 0.139 : 0.052;
    const foot = major ? 0.295 : 0.113;
    const r = major ? 93.21 : 93.02;
    b.spar(d, major ? white : titanium, graphite, [
      [0.239, 92.69, r + 0.118, foot, 0.63],
      [1.25, 92.749, r, width, 0.91],
      [3.91, 92.749, r, width, 0.9],
      [4.92, 92.563, r + 0.122, foot, 0.68],
    ]);
    b.glass.pane(
      [d, d + 3].map((a) => [
        [node(a, outside, 0.424).p, 1, 1],
        [node(a, outside, 4.667).p, 1, 1],
      ]),
    );
  }
  return b;
}

export function galleryLevels(ctx: ShipContext, bay: Envelope, paint: Material, glass: Material) {
  const result = new Group();
  result.name = 'Nadir · observation ring';
  const levels = new LOD();
  levels.position.y = (promenade.floor + promenade.ceiling) / 2;
  for (const [model, range] of [
    [bay, 0],
    [distantBay(), 248],
  ] as const) {
    const group = model.assemble(ctx, paint, glass);
    group.position.y = -levels.position.y;
    group.name = range ? 'Nadir · gallery exterior' : 'Nadir · gallery interior';
    group.visible = !range;
    levels.addLevel(group, range, 0.09);
  }
  result.add(levels);
  return result;
}
