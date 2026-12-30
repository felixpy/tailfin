import { Group } from 'three/webgpu';
import type { VehicleContext, VehiclePose } from '@/plugins/sdk';
import { bearing, boom, core } from './ship-core';
import { districts, orbit } from './ship-drum';
import { drive } from './ship-drive';
import { probe } from './ship-probe';
import { attachTrackers } from './ship-sensors';
import { prow } from './ship-prow';
import { reactor } from './ship-reactor';
import { attachExposure } from './ship-exposure';
import { finishes } from './ship-surfaces';

const phase = -0.222;
const spin = Math.sqrt(9.81 / orbit);

export function createShip(ctx: VehicleContext) {
  const exterior = new Group();
  exterior.name = 'Selene · orbital habitat';
  const wheel = new Group();
  wheel.name = 'Selene · rotating districts';
  wheel.rotation.z = phase;
  exterior.add(wheel);
  const paint = finishes(ctx);
  districts(ctx, wheel, paint);
  bearing().attach(ctx, wheel, paint);
  core().attach(ctx, exterior, paint);
  const forward = boom();
  prow(forward);
  forward.attach(ctx, exterior, paint);
  probe(ctx, exterior, paint);
  reactor(ctx, exterior, paint);
  const power = drive(ctx, exterior, paint);
  const track = attachTrackers(ctx, exterior, paint);
  attachExposure(ctx, exterior);
  return {
    exterior,
    animate(pose: VehiclePose) {
      wheel.rotation.z = phase + spin * pose.elapsed;
      track(pose.elapsed);
      power(pose.throttle);
    },
  };
}
