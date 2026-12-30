import { Group, MathUtils, Vector3 } from 'three/webgpu';
import { pigment } from './outfit';
import { ramAirWing } from './canopy-wing';
import { pilotChute } from './canopy-pilot';
import { rigging, type Pair } from './canopy-lines';
import type { JumpPose, ShipContext } from './spec';

export function createCanopy(ctx: ShipContext) {
  const root = new Group();
  root.name = 'Ram-air parachute';
  root.visible = false;
  const paint = pigment('canopy');
  paint.refresh(ctx.outfit?.());
  const wing = ramAirWing(ctx, paint.dye);
  const rig = rigging(ctx, wing);
  const pilot = pilotChute(ctx, wing);
  root.add(wing.mesh, rig.root, pilot.root);
  const chest = ctx.model?.getNode('Chest');
  const pouch = new Vector3();
  const origin = new Vector3();
  let frozen = false;
  function animate(state: JumpPose, risers: Pair, toggles?: Pair) {
    paint.refresh(ctx.outfit?.());
    if (frozen && state.phase === 'complete') return;
    frozen = state.phase === 'complete';
    root.visible = state.deployment > 0.156 && state.phase !== 'deck';
    if (!root.visible) return;
    origin.lerpVectors(risers[0], risers[1], 0.5);
    const extension = MathUtils.smoothstep(state.deployment, 0.19, 0.34);
    wing.mesh.visible = rig.root.visible = state.deployment > 0.19;
    const extracting = chest && state.deployment < 0.27;
    if (extracting) {
      const lift = MathUtils.smoothstep(state.deployment, 0.178, 0.247);
      pouch.set(0.144 * (1 - lift), -0.26 - 0.79 * lift, -0.232 + 0.054 * lift);
      root.worldToLocal(pouch.applyMatrix4(chest.matrixWorld));
    }
    wing.inflate(state, origin, extension, extracting ? pouch : undefined);
    pilot.extract(state, toggles?.[1] ?? risers[1]);
    if (rig.root.visible) rig.lines(state, origin, risers, toggles, extension);
  }
  return { root, animate };
}
