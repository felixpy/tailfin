import type { Group } from 'three/webgpu';
import { characterFor, platformGoggles } from '@/gameplay/characters';
import { DisposableBag, type Model, type VehicleContext } from '../index';
import { joint, loadCompressedGLB, prepareSkin } from '../model';
import { fitSleeves } from '../fitted-rig';
import { kit } from './diver-suit';
import { rescueSuit } from './rescue-suit';

export function fitSwimmer(model: Model, ctx: VehicleContext, goggles?: Model) {
  fitSleeves(model, true);
  const wet = rescueSuit(model, ctx);
  if (goggles) {
    const { drop, depth, length, width } = characterFor(ctx.character?.()).goggles;
    kit(goggles, ctx, false);
    goggles.scene.scale.set(width, 1, length);
    goggles.scene.position.set(0, -drop, depth + 0.137 * (length - 1));
    joint(model, 'Helmet').attach(goggles.scene);
  }
  return wet;
}

export function bindWaterCrew(
  ctx: VehicleContext,
  root: Group,
  activity: 'swim' | 'platform' | 'freedive',
  attach: (model: Model, wet: ReturnType<typeof fitSwimmer>, goggles?: Model) => void,
  detach: (failed: boolean) => void,
) {
  let active: string | undefined;
  let lease: DisposableBag | undefined;
  ctx.bag.add(() => lease?.dispose());
  function sync() {
    const pilot = characterFor(ctx.character?.());
    const deep = activity === 'freedive';
    const id = deep ? 'freedive' : pilot.id;
    if (active === id || ctx.bag.isDisposed) return;
    active = id;
    lease?.dispose();
    detach(false);
    const life = new DisposableBag();
    lease = life;
    const load = (path: string) => loadCompressedGLB('assets/plugins/' + path, life);
    void Promise.all([
      load(deep ? 'pool/diver.glb' : pilot.swimmer),
      activity === 'platform' ? load(platformGoggles) : undefined,
    ])
      .then(([model, goggles]) => {
        if (life.isDisposed) return;
        const wet = deep ? kit(model, ctx, true) : fitSwimmer(model, ctx, goggles);
        prepareSkin(model.scene);
        attach(model, wet, goggles);
        root.add(model.scene);
        life.add(() => model.scene.removeFromParent());
      })
      .catch(() => {
        if (life.isDisposed) return;
        life.dispose();
        detach(true);
      });
  }
  sync();
  return sync;
}
