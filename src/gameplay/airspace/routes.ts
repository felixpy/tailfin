import { flightEnvelope } from '@/config/flight-envelope';
import { FLEET, isAircraft, motionFor } from '@/config/fleet.catalog';
import { KT_TO_MPS } from '@/config/units';
import type { MotionPose } from '@/config/vehicle-motion';
import type { AirspaceExtensions, EncounterPlan, TrafficTrack } from '@/config/airspace';
import type { AircraftId } from '@/contracts';
import { clamp } from '@engine/core/math';
import { compileFormations, offsetPose } from './formations';
import { mixSeed } from './encounters';

const rad = Math.PI / 180;
export function cruisePose(
  x: number,
  y: number,
  z: number,
  yawRad: number,
  speedMps: number,
): MotionPose {
  return {
    x,
    y,
    z,
    vx: -Math.sin(yawRad) * speedMps,
    vy: 0,
    vz: -Math.cos(yawRad) * speedMps,
    yawRad,
    pitchRad: 0,
    bankRightRad: 0,
  };
}

export function localTrack(
  track: TrafficTrack,
  observer: { lat: number; lon: number },
  player: Readonly<MotionPose>,
) {
  const mid = (track.lat + observer.lat) * rad * 0.5;
  const longitude = ((track.lon - observer.lon + 540) % 360) - 180;
  return cruisePose(
    player.x + longitude * 111195 * Math.cos(mid),
    track.altitudeM,
    player.z - (track.lat - observer.lat) * 111195,
    -track.headingDeg * rad,
    track.speedMps,
  );
}

export function encounterStations(
  event: EncounterPlan,
  seed: number,
  budget: number,
  vehicle: AircraftId,
  player: Readonly<MotionPose>,
  extensions: AirspaceExtensions,
) {
  if (!isAircraft(event.vehicle) || (event.kind !== 'cross' && event.kind !== 'escort'))
    throw new Error('Unknown encounter');
  const count = event.count ?? 1;
  const duration = event.durationS ?? (event.kind === 'cross' ? 44 : 65);
  if (
    !Number.isFinite(duration) ||
    duration < 8 ||
    duration > 600 ||
    !Number.isSafeInteger(count) ||
    count < 1
  )
    throw new RangeError('Invalid encounter duration or size');
  const profile = motionFor(event.vehicle);
  const envelope = flightEnvelope(profile);
  const side = seed & 64 ? 1 : -1;
  const crossing = event.kind === 'cross';
  const span = Math.max(FLEET[event.vehicle].span, FLEET[vehicle].span);
  const clearance = crossing ? 155 + (seed % 110) : 12 + span * 0.3 + (seed % 8);
  const y = clamp(
    player.y + (seed & 128 ? 1 : -1) * clearance,
    envelope.minimumM,
    envelope.maximumM,
  );
  if (Math.abs(player.y - y) > 1200 || budget < 1) return [];
  const formation = compileFormations(
    [
      {
        id: 'pass',
        vehicle: event.vehicle,
        count: Math.min(count, budget),
        spacingM: crossing ? Math.max(134, span * 2.3) : Math.max(75, span * 1.85),
        pattern: event.pattern ?? 'wedge',
        offset: [0, 0, 0],
        ...(event.rider !== undefined && { rider: event.rider }),
        ...(event.livery !== undefined && { livery: event.livery }),
        ...(event.behavior !== undefined && { behavior: event.behavior }),
      },
    ],
    vehicle,
    extensions,
  );
  const t = 11 + (seed % 50) / 10;
  const heading = player.vx || player.vz ? Math.atan2(-player.vx, -player.vz) : player.yawRad;
  const yaw = heading + side * (crossing ? (111 + (seed % 36)) * rad : 0);
  const route = cruisePose(player.x, y, player.z, yaw, profile.cruiseKt * KT_TO_MPS);
  if (crossing) {
    const ahead = Math.max(650, span * 10, clearance * (y > player.y ? 7 : 3));
    route.x += (player.vx - route.vx) * t - Math.sin(heading) * ahead;
    route.z += (player.vz - route.vz) * t - Math.cos(heading) * ahead;
  }
  const depth = Math.max(0, ...formation.map((s) => s.offset[2]));
  const lead = depth + Math.max(78, span * 2.15);
  const approach = Math.max(380, span * 9);
  const entry = side < 0 ? -approach * 0.5 : approach * 1.12;
  const flank = Math.max(60, span * 1.78);
  const angle = Math.atan2(flank - entry, Math.max(15, t) * profile.cruiseKt * KT_TO_MPS);
  const inbound = cruisePose(player.x, y, player.z, heading - angle, profile.cruiseKt * KT_TO_MPS);
  return formation.map((station, index) => {
    const [x, h, z] = station.offset;
    const slot = [flank + x, y - player.y + h, z - lead] as const;
    const origin = crossing
      ? offsetPose(route, station.offset)
      : offsetPose(route, [entry + x, h, z - depth - approach]);
    if (!crossing) {
      origin.yawRad = inbound.yawRad;
      origin.vx = inbound.vx;
      origin.vz = inbound.vz;
    }
    return {
      station: {
        ...station,
        id: 'encounter/' + seed + '/' + (index + 1),
        parent: 'player',
        offset: crossing ? station.offset : slot,
        seed: mixSeed(seed + index),
      },
      origin,
      duration,
    };
  });
}
