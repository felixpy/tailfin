import type { DisposableBag } from '@engine/core/disposable';
import type { PerspectiveCamera, Vector3, Quaternion, Group } from 'three/webgpu';
import type { Station } from '@/gameplay/airspace/formations';
import type { FlightTelemetry } from '@/contracts';
import type { MotionOutput, MotionPose } from '@/config/vehicle-motion';
import { FLEET, isPaintable } from '@/config/fleet.catalog';
import { flightEnvelope } from '@/config/flight-envelope';
import { createInitialTelemetry, writeFlightTelemetry } from '@/simulation/flight-atmosphere';
import { createAircraftRig } from './aircraft-rig';
import { readFinish } from './finish';
import { bindPaint } from './flight-livery';
import { loadAirframe } from './registry';
import type { AircraftEnvironment } from './runtime';

interface ContactPose {
  pose: MotionPose;
  output: MotionOutput;
  pitchRate: number;
  position: Vector3;
  attitude: Quaternion;
  velocity: Vector3;
  navigation?: Pick<
    FlightTelemetry,
    'lat' | 'lon' | 'locationLabel' | 'locationTag' | 'selectedAltM'
  >;
}

export async function loadContactView(
  station: Station,
  environment: AircraftEnvironment,
  bag: DisposableBag,
  ambient: boolean,
) {
  const id = station.vehicle;
  const params = {
    ...environment.params,
    aircraft: id,
    cameraMode: 'chase' as 'cockpit' | 'chase',
    autopilot: true,
  };
  const { frame } = await loadAirframe(id, bag, { ...environment, params, exteriorOnly: ambient });
  if (bag.isDisposed) throw new Error('Discarded contact');
  const coating = frame.rig ?? frame.bindLivery;
  if (coating && isPaintable(id)) {
    const paint = bindPaint(frame.exterior, coating, bag, false, ambient ? 0.25 : 1);
    const finish = readFinish(id, { livery: station.livery });
    paint(finish);
    if ('airline' in finish) frame.action?.paint?.(finish);
  }
  if (station.rider && !(await frame.riders?.select(station.rider)))
    throw new Error('Cannot seat rider on ' + id);
  if (bag.isDisposed) throw new Error('Discarded contact');
  const rig = createAircraftRig();
  bag.add(() => {
    rig.dispose();
    frame.root.removeFromParent();
    frame.action?.world.removeFromParent();
  });
  rig.attach(frame.root, id);
  const profile = FLEET[id].motion;
  const telemetry = createInitialTelemetry(
    params.region,
    0,
    profile.cruiseKt,
    flightEnvelope(profile),
  );
  const phase = station.seed * ((Math.PI * 2) / 0x100000000);
  let accumulated = 0;
  let initialized = false;
  let lastCockpit = false;
  return {
    rig,
    frame,
    attach(group: Group) {
      frame.activate?.();
      group.add(frame.root);
      if (frame.action) group.add(frame.action.world);
    },
    render(
      state: ContactPose,
      dt: number,
      elapsed: number,
      cockpit: boolean,
      distanceM: number,
      wetness: number,
      rain: number,
      camera: PerspectiveCamera,
      wind: { x: number; z: number },
    ) {
      const { pose, position, attitude, velocity, output, pitchRate } = state;
      rig.syncTransform(position, attitude);
      accumulated += dt;
      if (
        initialized &&
        ambient &&
        distanceM > 1600 &&
        cockpit === lastCockpit &&
        dt > 0 &&
        accumulated < (distanceM > 4000 ? 0.125 : 0.05)
      )
        return;
      lastCockpit = cockpit;
      initialized = true;
      const delta = dt > 0 ? accumulated : 0;
      if (dt > 0) accumulated = 0;
      params.cameraMode = cockpit ? 'cockpit' : 'chase';
      const { weather, sunElevation, sunAzimuth, reduceFlashes, region } = environment.params;
      Object.assign(params, { weather, sunElevation, sunAzimuth, reduceFlashes, region });
      const speedMps = Math.hypot(pose.vx, pose.vz);
      const throttle = output.throttle ?? 0;
      const rpm = output.rpm ?? 0;
      const roll = output.aileron ?? 0,
        pitch = output.elevator ?? 0,
        yaw = output.rudder ?? 0;
      const gLoad = output.loadFactor ?? 1;
      const cycle = output.cycle;
      const common = {
        dt: delta,
        elapsed,
        weather,
        cameraMode: params.cameraMode,
        throttle,
        flapsActual: 0,
        gearActual: 0,
      };
      rig.updateArticulated({
        ...common,
        rpm,
        aileronDeflection: roll,
        elevatorDeflection: pitch,
        rudderDeflection: yaw,
        motion: {
          ...common,
          roll,
          pitch,
          yaw,
          gLoad,
          speedMps,
          verticalSpeedMps: pose.vy,
          pitchRad: pose.pitchRad,
          pitchRateRadS: pitchRate,
          bankRightRad: pose.bankRightRad,
          cycle: cycle && { ...cycle, phaseRad: cycle.phaseRad + phase },
        },
      });
      if (frame.update) {
        if (state.navigation) {
          Object.assign(telemetry, state.navigation);
          const error = telemetry.selectedAltM - pose.y;
          telemetry.altMode = Math.abs(error) < 15 ? 'ALT' : error > 0 ? 'CLB' : 'DES';
        }
        writeFlightTelemetry(telemetry, {
          posX: pose.x,
          posY: pose.y,
          posZ: pose.z,
          groundY: environment.sampleElevation(pose.x, pose.z),
          speedMps,
          verticalSpeedMps: pose.vy,
          yawRad: pose.yawRad,
          pitchRad: pose.pitchRad,
          bankRightRad: pose.bankRightRad,
          throttle,
          rpm,
          loadFactorBase: gLoad,
          gLoadSmoothed: gLoad,
          flapsActual: 0,
          weather,
          inCloud: cockpit ? environment.sampleCloudDensity(pose.x, pose.y, pose.z, elapsed) : 0,
          region,
          activeWaypoint: '',
          tourWaypointIndex: null,
        });
        frame.update(telemetry, delta, elapsed, wetness, rain);
      }
      frame.action?.step(delta, velocity, wind, camera);
    },
  };
}

export type ContactView = Awaited<ReturnType<typeof loadContactView>>;
