import type { Group } from 'three/webgpu';
import type { VehicleContext } from '../index';
import { basin } from './shell-basin';
import { shellDimensions } from './shell-dimensions';
import { Shell } from './shell-parts';
import { pavilion } from './shell-pavilion';
import { portal } from './shell-portal';

export { prepareShellLighting } from './shell-light';

export function createShell(ctx: VehicleContext, connected = false): Group {
  const b = new Shell();
  const { bottom, height } = shellDimensions(ctx);
  basin(b, bottom, ctx.id !== 'selene');
  const returnHall =
    !connected && (ctx.id === 'sky-gate' || ctx.id === 'corona' || ctx.id === 'nadir');
  pavilion(b, height, ctx.id, connected, returnHall);
  if (height < 10) portal(b, height, connected, returnHall);
  return b.assemble(ctx);
}
