import { Group } from 'three/webgpu';
import type { Vehicle, VehicleContext } from '@/plugins/sdk';
import { createShip } from './ship';
import { orbitalActivities } from './activities';

export function createVehicle(ctx: VehicleContext): Vehicle {
  const root = new Group();
  root.name = 'Selene';
  const ship = createShip(ctx);
  root.add(ship.exterior);
  const collar = ctx.model.scene;
  collar.position.z = -11843;
  ship.exterior.add(collar);
  const activities = ctx.exteriorOnly ? undefined : orbitalActivities(ctx, root, ship.exterior);
  return {
    root,
    exterior: ship.exterior,
    ...activities,
    animate: ship.animate,
  };
}
