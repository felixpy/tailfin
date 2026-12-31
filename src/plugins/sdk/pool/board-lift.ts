import * as T from 'three/webgpu';
import type { VehicleContext } from '../index';
import { leaf, portal, stroke } from './board-lift-doors';
import { bronze, cove, enamel, liftFinishes, satin, seal, seat } from './board-lift-finish';
import { landingGuard } from './board-lift-guard';
import { carShell, windows } from './board-lift-shell';
import { wayfinding, wayfindingFrames } from './board-wayfinding';
import { quartersLift } from './orbital-return';
import { Parts } from './shaft-parts';
import { level } from './tower-parts';

function runners(p: Parts) {
  for (const s of [-1, 1]) {
    const x = s * 1.186;
    p.block(enamel, [x, 6.451, 9.591], [0.198, 12.902, 0.116], 0.026);
    p.block(seat, [x, 6.441, 9.538], [0.122, 12.882, 0.035], 0.009);
    p.block(bronze, [x, 6.424, 9.519], [0.036, 12.848, 0.029]);
    p.block(satin, [x, 6.421, 9.481], [0.061, 12.842, 0.055], 0.004);
    p.block(seat, [x, 0.046, 9.578], [0.224, 0.092, 0.132], 0.017);
    p.block(enamel, [x, 12.839, 8.623], [0.193, 0.173, 1.983], 0.046);
    p.block(seal, [x, 12.743, 9.455], [0.084, 0.046, 0.134], 0.011);
    p.block(enamel, [s * 1.244, 12.63, 7.669], [0.111, 0.37, 0.096], 0.02);
    p.block(seat, [s * 1.25, 12.737, 7.749], [0.083, 0.083, 0.112], 0.009);
  }
  p.block(enamel, [0, 12.839, 9.556], [2.441, 0.162, 0.156], 0.042);
}

export function createBoardLift(ctx: VehicleContext) {
  const root = new T.Group(),
    car = new T.Group();
  root.name = 'Pool · observation lift';
  car.name = 'Pool · observation car';
  const paint = liftFinishes(ctx, car);
  function assemble(
    name: string,
    make: (p: Parts) => void,
    stationary = false,
    parts = new Parts(),
  ) {
    make(parts);
    const section = parts.build(ctx, paint);
    section.name = name;
    for (const child of section.children) {
      if (!stationary) child.castShadow = false;
      if (
        child instanceof T.Mesh &&
        child.material instanceof T.Material &&
        child.material.transparent
      )
        child.renderOrder = 3;
    }
    return section;
  }
  const glazing = new Parts();
  car.add(
    assemble('Cabin trim', (p) => {
      carShell(p);
      portal(p, true, false, glazing);
    }),
  );
  car.add(assemble('Observation glazing', windows, false, glazing));
  root.add(assemble('Twin rear guides', runners, true), car);
  root.add(
    assemble(
      'Quarters lift',
      (p) => {
        quartersLift(p);
        wayfindingFrames(p);
      },
      true,
    ),
  );
  const signs = wayfinding(ctx);
  if (signs) root.add(signs);

  function doors(parent: T.Group, z: number) {
    const left = assemble('Port leaf', (p) => leaf(p, -1, z));
    const right = assemble('Starboard leaf', (p) => leaf(p, 1, z));
    parent.add(left, right);
    return (open: number) => {
      left.position.x = -stroke * open;
      right.position.x = stroke * open;
    };
  }
  const pointer = assemble('Height indicator', (p) =>
    p.block(cove, [0.629, 1.225, 7.856], [0.006, 0.01, 0.002]),
  );
  car.add(pointer);
  const cabin = doors(car, 7.759);
  const stops = [0, level].map((y) => {
    const station = assemble(
      y ? 'Platform landing' : 'Pool landing',
      (p) => {
        portal(p, false, y > 0);
        if (y === 0) landingGuard(p);
      },
      true,
    );
    station.position.y = y;
    root.add(station);
    const light = station.children.find(
      (child) => child instanceof T.Mesh && child.material === paint(ctx, 'lamp'),
    );
    const open = doors(station, 7.673);
    return (distance: number, amount: number) => {
      if (light) light.visible = distance < 0.001;
      open(amount);
    };
  });

  function pose(floorY: number, doorOpen: number) {
    const y = T.MathUtils.clamp(floorY, 0, level);
    car.position.y = y;
    pointer.position.x = (0.064 * y) / level;
    const opening = T.MathUtils.clamp(doorOpen, 0, 1);
    const low = y < 0.001 ? opening : 0,
      high = y > level - 0.001 ? opening : 0;
    cabin(low + high);
    stops[0]!(y, low);
    stops[1]!(level - y, high);
  }
  pose(0, 0);
  return { root, pose };
}
