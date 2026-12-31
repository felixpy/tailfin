import { Group } from 'three/webgpu';
import type { VehicleContext } from '../index';
import { createPaceClock } from './club-clock';
import { addClubKit } from './club-kit';
import { addClubLockers } from './club-lockers';
import { addPoolTowels } from './towels';
import { rescueMount } from './shell-gallery';
import { benchTop, loungeOffset, plinth } from './gallery-plan';
import { addRescuePost } from './rescue';
import { cleanTowels } from './poolside-basket';
import { sunTowel } from './poolside-chaises';

export function furnishClub(ctx: VehicleContext, hall: Group, shaft: boolean, connected = false) {
  const room = new Group();
  room.name = 'Training equipment';
  const clock = createPaceClock(ctx);
  clock.root.position.set(3.362, 1.205, -2.833);
  room.add(clock.root);
  hall.add(room);
  if (!connected) {
    const rescue = addRescuePost(ctx, room, shaft);
    rescue.position.set(...rescueMount);
  }
  const lockers = new Group();
  lockers.position.set(loungeOffset, plinth, 0);
  room.add(lockers);
  addClubLockers(ctx, lockers, true);
  addClubKit(ctx, room, shaft);
  void addPoolTowels(
    ctx,
    room,
    shaft ? [{ kind: 'drape', x: benchTop.x, y: benchTop.y, z: 0.81 }] : [sunTowel, cleanTowels],
  );
  return clock;
}
