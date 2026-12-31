import type { AirspaceExtensions, FormationPlan, StationOffset } from '@/config/airspace';
import type { MotionPose } from '@/config/vehicle-motion';
import {
  FLEET,
  isAircraft,
  isLiveryChoice,
  isRiderChoice,
  type AircraftId,
  type RiderId,
} from '@/config/fleet.catalog';
import { checkList, mixSeed } from './encounters';

export interface Station {
  id: string;
  parent: string;
  offset: StationOffset;
  mode: 'track' | 'wingman';
  vehicle: AircraftId;
  rider: RiderId | null;
  livery: string | undefined;
  behavior: string | undefined;
  seed: number;
}

export function offsetPose(
  leader: Readonly<MotionPose>,
  [right, up, aft]: StationOffset,
): MotionPose {
  const sin = Math.sin(leader.yawRad);
  const cos = Math.cos(leader.yawRad);
  return {
    ...leader,
    x: leader.x + right * cos + aft * sin,
    y: leader.y + up,
    z: leader.z - right * sin + aft * cos,
  };
}

export function distance(a: Readonly<MotionPose>, b: Readonly<MotionPose>) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function vector(v: StationOffset): StationOffset {
  if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite))
    throw new RangeError('Invalid offset. Expected [right, up, aft] in metres');
  return v;
}

export function compileFormations(
  plans: readonly FormationPlan[],
  player: AircraftId,
  extensions: AirspaceExtensions,
) {
  checkList(plans, 128, 'formations');
  const byId = new Map<string, FormationPlan>();
  const stations: Station[] = [];
  const anchors = new Map<string, string>();
  const visiting = new Set<string>();
  let playerUsed = false;
  let total = 0;
  for (const plan of plans) {
    if (
      !plan ||
      typeof plan.id !== 'string' ||
      !/^[a-z][a-z0-9-]*$/.test(plan.id) ||
      byId.has(plan.id) ||
      plan.id === 'player'
    )
      throw new Error('Invalid or duplicate formation ID');
    if (!Number.isSafeInteger(plan.count) || plan.count < 1 || (total += plan.count) > 128)
      throw new RangeError('Invalid formation size or scene exceeds the 128 station budget');
    if (
      !isAircraft(plan.vehicle) ||
      (plan.mode !== undefined && plan.mode !== 'track' && plan.mode !== 'wingman')
    )
      throw new Error('Unknown formation vehicle or mode');
    if (plan.includePlayer !== undefined && typeof plan.includePlayer !== 'boolean')
      throw new Error('Invalid includePlayer');
    if (plan.includePlayer) {
      if (playerUsed || plan.vehicle !== player || plan.parent || plan.offset)
        throw new Error('The player can lead one matching, unshifted formation');
      playerUsed = true;
    }
    if (plan.members !== undefined) checkList(plan.members, plan.count, 'members');
    byId.set(plan.id, plan);
  }

  function visit(id: string): string {
    const anchor = anchors.get(id);
    if (anchor) return anchor;
    const plan = byId.get(id);
    if (!plan || visiting.has(id)) throw new Error('Missing or cyclic formation parent: ' + id);
    visiting.add(id);
    const parent = plan.parent === undefined ? 'player' : visit(plan.parent);
    if (!isAircraft(plan.vehicle)) throw new Error('Unknown vehicle');
    const gap = plan.spacingM ?? Math.max(100, FLEET[plan.vehicle].span * 2.5);
    const origin = vector(plan.offset ?? [0, 0, plan.includePlayer ? 0 : gap * 2]);
    const pattern = plan.pattern ?? 'wedge';
    if (!Object.hasOwn(extensions.formations, pattern) || !Number.isFinite(gap) || gap <= 0)
      throw new RangeError('Invalid formation or spacing');
    const shape = extensions.formations[pattern]!;
    const first = plan.includePlayer ? 'player' : id + '/1';
    let lead: StationOffset = [0, 0, 0];
    for (let index = 0; index < plan.count; index++) {
      const member = plan.members?.[index];
      if (index === 0 && plan.includePlayer) {
        if (member && Object.keys(member).length)
          throw new Error('Use player commands for the lead');
        continue;
      }
      const vehicle = member?.vehicle ?? plan.vehicle;
      const behavior = member?.behavior ?? plan.behavior;
      const livery = member?.livery ?? plan.livery;
      const rider = member?.rider === undefined ? (plan.rider ?? null) : member.rider;
      if (
        !isAircraft(vehicle) ||
        (livery !== undefined && !isLiveryChoice(vehicle, livery)) ||
        (rider !== null && !isRiderChoice(vehicle, rider)) ||
        (behavior !== undefined && !Object.hasOwn(extensions.behaviors, behavior))
      )
        throw new Error('Invalid vehicle, finish, rider or behavior in ' + id);
      const slot = vector(member?.offset ?? shape.slot(index, plan.count, gap));
      if (index === 0) lead = slot;
      const offset = vector(
        index === 0
          ? [origin[0] + slot[0], origin[1] + slot[1], origin[2] + slot[2]]
          : [slot[0] - lead[0], slot[1] - lead[1], slot[2] - lead[2]],
      );
      stations.push({
        id: id + '/' + (index + 1),
        vehicle,
        behavior,
        livery,
        rider,
        parent: index === 0 ? parent : first,
        offset,
        mode: plan.mode ?? 'wingman',
        seed: mixSeed(stations.length + 1),
      });
    }
    visiting.delete(id);
    anchors.set(id, first);
    return first;
  }
  for (const plan of plans) visit(plan.id);
  return stations;
}
