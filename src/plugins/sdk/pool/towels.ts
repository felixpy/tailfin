import { Mesh, type Group } from 'three/webgpu';
import type { VehicleContext } from '../index';
import { prepareShellLighting } from './shell-light';
import { towelContacts } from './towels-contact';
import { fetchTowels, stitchTowels, type TowelPlacement } from './towels-data';
import { terryMaterial } from './towels-terry';

export type { TowelPlacement } from './towels-data';

export async function addPoolTowels(
  ctx: VehicleContext,
  room: Group,
  placements: readonly TowelPlacement[],
): Promise<boolean> {
  if (!placements.length || ctx.bag.isDisposed) return false;
  const assets = await fetchTowels(ctx).catch(() => undefined);
  if (!assets || ctx.bag.isDisposed) return false;
  const mesh = new Mesh(stitchTowels(ctx, assets, placements), terryMaterial(ctx, assets.loops));
  mesh.name = mesh.material.name;
  mesh.castShadow = mesh.receiveShadow = true;
  const contacts = towelContacts(ctx, assets, placements);
  room.add(mesh, contacts);
  ctx.bag.add(() => room.remove(mesh, contacts));
  if (ctx.id === 'selene') prepareShellLighting(ctx, room);
  return true;
}
