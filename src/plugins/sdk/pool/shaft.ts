import type { VehicleContext } from '../index';
import { Parts } from './shaft-parts';
import { shaftMaterial } from './shaft-finish';
import { pressureWell } from './shaft-pressure';
import { Shell } from './shell-parts';
import { pavilion } from './shell-pavilion';
import { portal } from './shell-portal';
import { preparePoolIrradiance } from './irradiance';
import { apronExtension, poolDeck } from './shell-basin';
import { deck } from './shaft-deck';
import { furnishClub } from './club';
import { training } from './shaft-training';

export function createShaft(ctx: VehicleContext) {
  const b = new Parts();
  pressureWell(b);
  deck(b);
  training(b);
  const room = b.build(ctx, shaftMaterial);
  const hall = { ...ctx };
  const skin = new Shell();
  poolDeck(skin);
  apronExtension(skin);
  pavilion(skin, 5.3, ctx.id);
  portal(skin, 5.3);
  room.add(skin.assemble(hall));
  const clock = furnishClub(hall, room, true);
  void preparePoolIrradiance(hall, room, false);
  return Object.assign(room, { advanceClock: clock.advance });
}
