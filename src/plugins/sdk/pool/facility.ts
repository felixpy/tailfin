import { createShell, prepareShellLighting } from './shell';
import { Group, HemisphereLight, DirectionalLight } from 'three/webgpu';
import type { VehicleContext } from '../index';
import { createSurface } from './surface';
import { createTrainingLane } from './lane';
import { floatingGear } from './floating-gear';
import { swimAvatar } from './swim-avatar';
import { furnishClub } from './club';
import { createFurniture } from './furniture';
import { createTower } from './tower';
import { addOrbitTable } from './orbit-table';
import { addOrbitLuggage } from './orbit-luggage';
import { createBoardLift } from './board-lift';
import { orbitalKey } from './irradiance-sources';
import { preparePoolIrradiance } from './irradiance';

export function facility(ctx: VehicleContext, space: boolean, connected = false) {
  const world = new Group();
  world.name = 'Panorama pool';
  world.visible = false;
  const floats = space ? undefined : floatingGear(ctx);
  const surface = createSurface(ctx, false, floats?.rafts);
  if (floats) world.add(floats.root);
  const avatar = swimAvatar(ctx, world, surface.disturb);
  const lift = space ? createBoardLift(ctx) : undefined;
  world.add(createShell(ctx, connected), createFurniture(ctx), surface.mesh);
  if (lift) {
    world.add(createTower(ctx, avatar.root), lift.root);
    addOrbitTable(ctx, world);
    void addOrbitLuggage(ctx, world);
    const skylight = ctx.bag.track(new HemisphereLight(0xd6ebff, 0xedd5b4, 0.82));
    const sun = ctx.bag.track(new DirectionalLight(0xffe3c3, 1.38));
    sun.position.set(...orbitalKey);
    world.add(skylight, sun, sun.target);
  }
  const lane = ctx.id === 'nadir' ? createTrainingLane(ctx) : undefined;
  if (lane) world.add(lane.root);
  const clock = space ? undefined : furnishClub(ctx, world, false, connected);
  prepareShellLighting(ctx, world);
  void preparePoolIrradiance(ctx, world);
  return { world, avatar, surface, lane, lift, clock, floats };
}
