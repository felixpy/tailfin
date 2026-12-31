import type { FlightIntent } from '@/config/airspace';
import { flightEnvelope } from '@/config/flight-envelope';
import type { FlightProfile } from '@/config/flight-profiles';
import { KT_TO_MPS } from '@/config/units';
import type { MotionPose } from '@/config/vehicle-motion';
import type { WeatherPreset } from '@/contracts';
import { clamp, headingDegFromYaw, wrapAngleRad, yawRadFromHeadingDeg } from './flight-atmosphere';
import { createMotionIntegrator } from './motion-integrator';

type Pose = Readonly<MotionPose>;
type Sample = (x: number, z: number) => number;

export function trackIntent(pose: Pose): FlightIntent {
  return {
    headingDeg: headingDegFromYaw(pose.yawRad),
    altitudeM: pose.y,
    speedMps: Math.hypot(pose.vx, pose.vz),
  };
}

export function intercept(self: Pose, goal: Pose): FlightIntent {
  const dx = goal.x - self.x,
    dz = goal.z - self.z;
  const closing = 1 / (7 + Math.hypot(dx, dz) / 260);
  const vx = goal.vx + dx * closing;
  const vz = goal.vz + dz * closing;
  return {
    headingDeg: headingDegFromYaw(Math.atan2(-vx, -vz)),
    speedMps: Math.hypot(vx, vz),
    altitudeM: goal.y + goal.vy * 1.8,
  };
}

export function conflictOffset(self: Pose, other: Pose, separation: number, above: boolean) {
  const x = other.x - self.x,
    z = other.z - self.z;
  const vx = other.vx - self.vx,
    vz = other.vz - self.vz;
  const approach = x * vx + z * vz;
  if (approach >= 0 && x * x + z * z >= separation * separation) return 0;
  const t = clamp(-approach / Math.max(0.01, vx * vx + vz * vz), 0, 6);
  if (Math.hypot(x + vx * t, z + vz * t) >= separation) return 0;
  const dy = self.y - other.y + (self.vy - other.vy) * t;
  if (Math.abs(dy) >= separation) return 0;
  return (above ? 1 : -1) * (separation + 36);
}

export function createWingman(profile: FlightProfile, origin: Pose, terrain: Sample) {
  const pose = { ...origin };
  const envelope = flightEnvelope(profile);
  const integrator = createMotionIntegrator(profile, pose, terrain);
  const { output } = integrator;
  const min = profile.minimumKt * KT_TO_MPS;
  const max = profile.maximumKt * KT_TO_MPS;
  const cruise = profile.cruiseKt * KT_TO_MPS;
  const bankLimit = ((profile.model === 'fixed-wing' ? profile.lateral.bank : 34) * Math.PI) / 180;
  let pitchRate = 0;
  let targetAltitudeM = pose.y;
  let horizon = 0;
  let resample = 0;
  let throttle = 0;
  function reset() {
    targetAltitudeM = pose.y;
    pitchRate = 0;
    integrator.reset({
      trackYawRad: pose.yawRad,
      verticalMode: 'altitude',
      flaps: 0,
      flapsTarget: 0,
      elevator: 0,
    });
    throttle = output.throttle ?? 0;
    resample = 0;
  }
  reset();

  function ground(x: number, z: number) {
    const value = terrain(x, z);
    return Number.isFinite(value) ? Math.max(0, value) : 0;
  }

  function step(
    intent: FlightIntent,
    dt: number,
    elapsed: number,
    weather: WeatherPreset,
    locked?: Pose,
  ) {
    if (dt <= 0) return;
    const pitch = pose.pitchRad;
    const bankError = wrapAngleRad(
      integrator.trackYawRad - yawRadFromHeadingDeg(intent.headingDeg),
    );
    const bank = clamp(
      Math.atan((bankError * Math.max(integrator.speedMps, 30)) / 65),
      -bankLimit,
      bankLimit,
    );
    const speed = clamp(intent.speedMps, min, max);
    const normalized =
      profile.model === 'fixed-wing'
        ? 0.24 + (0.76 * (speed - min)) / Math.max(max - min, 1)
        : (speed - min) / Math.max(cruise - min, 1);
    const throttleAxis = clamp((clamp(normalized, 0, 1) - throttle) * 8, -1, 1);
    resample -= dt;
    if (resample <= 0) {
      horizon = 0;
      for (const t of [2, 5, 10, 16])
        horizon = Math.max(horizon, ground(pose.x + pose.vx * t, pose.z + pose.vz * t));
      resample = 0.25;
    }
    targetAltitudeM =
      locked?.y ??
      Math.max(
        horizon + envelope.terrainClearanceM,
        clamp(intent.altitudeM, envelope.minimumM, envelope.maximumM),
      );
    integrator.advance(
      {
        dt,
        elapsed,
        weather,
        autopilot: profile.model === 'integrated',
        airspaceIntent: {
          headingDeg: ((intent.headingDeg % 360) + 360) % 360,
          speedMps: speed,
          altitudeM: targetAltitudeM,
        },
        inCloud: 0,
        gustPitchRad: 0,
        gustYawRad: 0,
        heaveM: 0,
        turnResponse: 'standard',
        autoLevel: true,
        level: false,
        rollAxis: 0,
        pitchAxis: 0,
        rudderAxis: 0,
        throttleAxis,
      },
      () => bank,
      () => targetAltitudeM,
    );
    throttle = output.throttle ?? 0;
    if (locked) Object.assign(pose, locked);
    const floor = ground(pose.x, pose.z) + envelope.minimumAglM;
    pose.y = Math.max(floor, Math.min(envelope.manualCeilingM, pose.y));
    if (pose.y <= floor && pose.vy < 0) pose.vy = 0;
    pitchRate = (pose.pitchRad - pitch) / dt;
  }

  return {
    pose,
    output,
    reset,
    step,
    get pitchRate() {
      return pitchRate;
    },
    get targetAltitudeM() {
      return targetAltitudeM;
    },
    rebase(x: number, z: number) {
      pose.x -= x;
      pose.z -= z;
      integrator.rebase?.(x, z);
    },
  };
}
