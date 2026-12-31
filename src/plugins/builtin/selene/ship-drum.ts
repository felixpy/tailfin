import { Group } from 'three/webgpu';
import { observationGlass } from './ship-district-optics';
import type { VehicleContext } from '@/plugins/sdk';
import type { Finishes } from './ship-surfaces';
import { Yard, tau } from './ship-fabrication';
import { District, orbit } from './ship-district-kit';
import { facade } from './ship-district-glazing';
import { suspension } from './ship-district-bridge';
import { framework } from './ship-crescent-frame';
import { rails } from './ship-crescent-rails';
import { beltGlass, curtain } from './ship-crescent-glass';
import { harbor, observationZ } from './ship-district-harbor';

export { orbit };

export const poolBerths = [0, 1, 2].map((index) => {
  const angle = (index * tau) / 3;
  const x = Math.cos(angle);
  const y = Math.sin(angle);
  return {
    id: index + 1,
    name: 'Selene · pool berth ' + (index + 1),
    angle,
    center: [orbit * x, orbit * y, observationZ],
    down: [x, y, 0],
    forward: [0, 0, -1],
  } as const;
});

export function districts(ctx: VehicleContext, wheel: Group, paint: Finishes) {
  const glazing = facade(ctx);
  const common = new District();
  suspension(common);
  const galleries = new Yard();
  curtain(common, galleries);
  framework(common);
  rails(common);
  galleries.attach(ctx, wheel, { ...paint, blanket: beltGlass(ctx) }, 3);
  const ports = new Yard();
  harbor(common, ports);
  common.place(ctx, wheel, paint, glazing);
  const glass = observationGlass(ctx);
  ports.attach(ctx, wheel, { ...paint, alloy: glass }, 3);
  for (const berth of poolBerths) {
    const water = new Group();
    water.name = berth.name;
    water.position.set(...berth.center);
    water.rotation.z = berth.angle + Math.PI / 2;
    water.userData['berth'] = berth;
    wheel.add(water);
  }
}
