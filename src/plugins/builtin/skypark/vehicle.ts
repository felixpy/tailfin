import { Group, Object3D, Euler } from 'three/webgpu';
import { CabinHull } from '@/plugins/sdk/deck/cabin-hull';
import type { Vehicle } from '@/plugins/sdk';
import { trimHullDraws } from './hull-ranges';
import { exposeHull } from './hull-exposure';
import { attachHullFlow } from './hull-flow';
import { buildShip as skyGate } from './sky-gate';
import { buildShip as nadir } from './nadir';
import { buildShip as corona } from './corona';
import { bridgeFeed } from './bridge-feed';
import { createBridge } from './bridge';
import { createSound } from './sound';
import { activitySound } from '@/plugins/sdk/experiences';
import { attachJetHeat } from '@/plugins/sdk/jet-heat';
import { attachShaftHull } from './shaft-hull';
import { createPark } from './activities';
import type { ShipContext } from './spec';

const hulls = { 'sky-gate': skyGate, nadir, corona };

export async function loadExposure(id: ShipContext['id']) {
  if (import.meta.env.SSR) return;
  const url =
    id === 'nadir'
      ? new URL('./nadir-exposure.bin', import.meta.url)
      : id === 'corona'
        ? new URL('./corona-exposure.bin', import.meta.url)
        : new URL('./sky-gate-exposure.bin', import.meta.url);
  try {
    const response = await fetch(url);
    if (!response.ok || !response.body) return;
    const decoded = response.body.pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(decoded).arrayBuffer());
  } catch {
    return undefined;
  }
}

export function assemble(ctx: ShipContext, exposure?: Uint8Array): Vehicle {
  const root = ctx.exteriorOnly ? new Group() : new CabinHull();
  const body = hulls[ctx.id](ctx);
  root.name = ctx.id;
  if (exposure) exposeHull(body.exterior, exposure);
  attachShaftHull(ctx, body.exterior);
  trimHullDraws(body.exterior, ctx.id === 'sky-gate');
  root.add(body.exterior);
  if (ctx.exteriorOnly)
    return { root, exterior: body.exterior, animate: (pose) => body.animate?.(pose) };
  const bridge = createBridge(ctx);
  const eye = new Object3D();
  eye.position.fromArray(ctx.layout.eye);
  eye.add(bridge.root);
  root.add(eye);
  const { action, jump, sound, bridge: tour } = createPark(ctx, root, body.exterior);
  const heat = attachJetHeat(root, ctx.bag, ctx.id);
  const flow = attachHullFlow(root, ctx);
  const audio = createSound(ctx.id);
  const deckAudio = jump.footfalls.wrap(audio.sound);
  const angles = new Euler(0, 0, 0, 'YXZ');
  return {
    root,
    eye,
    feed: bridgeFeed(root, bridge, action.world, tour),
    exterior: body.exterior,
    action,
    sound: activitySound(() => sound() ?? deckAudio),
    animate(pose) {
      body.animate?.(pose);
      heat(pose.throttle, pose.elapsed, ctx.lighting.sunElevation, body.exterior.visible);
      bridge.root.visible =
        tour.action.following || (pose.cameraMode === 'cockpit' && !action.following);
      flow(
        pose,
        body.exterior.visible && (!action.following || tour.action.following),
        bridge.root.visible,
      );
      if (bridge.root.visible) {
        angles.setFromQuaternion(root.quaternion, 'YXZ');
        bridge.animate(pose, root.position.y, angles.y);
      }
      audio.update(pose, jump.pose, jump.speed(), jump.distance());
    },
  };
}
