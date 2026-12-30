import type { PerspectiveCamera } from 'three/webgpu';
import { createCameraRig } from '@/camera/camera-rig';
import { createFormationShot } from '@/camera/formation-shot';
import type { MotionPose } from '@/config/vehicle-motion';
import { FLEET, supportsCamera } from '@/config/fleet.catalog';
import { getWeatherTurbulenceScale, sampleTurbulence } from '@/simulation/flight-atmosphere';
import type { AircraftEnvironment } from '@/aircraft/runtime';
import type { Contact } from './contact';

export function createObserver(
  environment: AircraftEnvironment,
  cut: () => void,
  player: () => Readonly<MotionPose>,
  roster: ReadonlyMap<string, Contact>,
) {
  let target:
    | {
        actor: Contact;
        mode: 'chase' | 'cockpit';
        rig: ReturnType<typeof createCameraRig>;
        controls: ReturnType<typeof createCameraRig> | ReturnType<typeof createFormationShot>;
        group: ReturnType<typeof createFormationShot> | undefined;
      }
    | undefined;
  function watch(actor?: Contact, view: 'chase' | 'cockpit' | 'group' = 'chase') {
    const mode = view === 'group' ? 'chase' : view;
    if (!actor && !target) return;
    if (actor) {
      const id = actor.station.vehicle;
      if (
        !actor.view ||
        actor.source !== 'formation' ||
        !['chase', 'cockpit'].includes(mode) ||
        !supportsCamera(id, mode)
      )
        throw new Error('Unavailable actor camera');
      const profile = FLEET[id].camera;
      const rig = createCameraRig(profile);
      rig.onCameraModeChanged(mode, profile);
      rig.resetForRegion(actor.pose.yawRad);
      const group = view === 'group' ? createFormationShot() : undefined;
      target = { actor, mode, rig, group, controls: group ?? rig };
    } else target = undefined;
    cut();
  }
  function update(camera: PerspectiveCamera, dt: number, elapsed: number) {
    if (!target) return;
    const { actor, mode, rig } = target;
    if (target.group) {
      target.group.update(
        camera,
        actor.pose.yawRad,
        actor.pose,
        (include) => {
          include(player(), FLEET[environment.params.aircraft].span);
          for (const item of roster.values())
            if (item.source === 'formation') include(item.pose, item.span);
        },
        dt,
      );
      return;
    }
    const { x, y, z, yawRad, pitchRad, bankRightRad } = actor.pose;
    const { sampleElevation, sampleCloudDensity, params } = environment;
    rig.update({
      profile: FLEET[actor.station.vehicle].camera,
      camera,
      cameraMode: mode,
      dt,
      elapsed,
      turbScale: getWeatherTurbulenceScale(params.weather),
      sampleElevation,
      inCloud: sampleCloudDensity(x, y, z, elapsed),
      aircraftPosition: actor.position,
      aircraftQuaternion: actor.attitude,
      pilotEyeLocal: actor.view!.rig.pilotEyeLocal,
      yawRad,
      pitchRad,
      bankRightRad,
      pitchRateRadS: actor.pilot.pitchRate,
      gLoadSmoothed: actor.pilot.output.loadFactor ?? 1,
      throttle: actor.pilot.output.throttle ?? 0,
      sampleTurbulence,
    });
  }
  return {
    get target() {
      return target;
    },
    watch,
    update,
  };
}
