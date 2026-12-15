import * as THREE from 'three/webgpu';
import { createAircraftRig } from '@/aircraft/aircraft-rig';
import { createCameraRig } from '@/camera/camera-rig';
import { CRUISE_ALTITUDE_METERS } from '@/config/constants';
import { DEFAULT_AIRCRAFT, FLEET, supportsCamera } from '@/config/fleet.catalog';
import type {
  AircraftId,
  AltitudeState,
  CameraMode,
  CreateFlightDynamicsOptions,
  FlightDynamicsHandle,
  FlightDynamicsUpdateInput,
  FlightTelemetry,
  FlightView,
  RegionPreset,
  SurveyTarget,
} from '@/contracts';
import { flightTimeStep, getWeatherTurbulenceScale, sampleTurbulence } from './flight-atmosphere';
import { bindFlightInputListeners, readManualFlightAxes } from './flight-input';
import {
  createFlightModel,
  type FlightModelFactory,
  type MotionEnvironment,
  type MotionPose,
} from './flight-model';

export interface GlobalSpawnOptions {
  readonly target?: SurveyTarget;
  readonly view?: FlightView;
  readonly frameDestination?: boolean;
  readonly altM: number;
  readonly headingDeg: number;
  readonly label: string;
  readonly lat: number;
  readonly lon: number;
  readonly immediate?: boolean;
}

export interface ExtendedFlightDynamicsHandle extends FlightDynamicsHandle {
  setTargetAltitude(meters: number): number;
  getAltitudeState(): AltitudeState;
  teleportToGlobalSpawn(opts: GlobalSpawnOptions): void;
  applyOriginShift(shiftX: number, shiftZ: number): void;
  getView(): FlightView;
  getMotion(): Readonly<MotionPose>;
  releaseControls(): void;
}

const NEUTRAL = {
  rollAxis: 0,
  pitchAxis: 0,
  rudderAxis: 0,
  throttleAxis: 0,
  level: false,
} as const;

export function createFlightDynamics(
  options: CreateFlightDynamicsOptions,
  makeModel: FlightModelFactory = createFlightModel,
): ExtendedFlightDynamicsHandle {
  const {
    domElement,
    sampleElevation,
    getMaxElevationNear,
    initialRegion = 'swiss-alps',
    initialCameraMode = 'chase',
    initialAutopilot = true,
    initialTargetAltM = CRUISE_ALTITUDE_METERS,
    onCameraModeChange,
    onAutopilotChange,
    onFlapsChange,
    onRegionChange,
  } = options;

  const environment: MotionEnvironment = {
    sampleElevation,
    ...(getMaxElevationNear && { getMaxElevationNear }),
    initialRegion,
    initialAutopilot,
    initialTargetAltM,
  };
  let aircraft = options.initialAircraft ?? DEFAULT_AIRCRAFT;
  let model = makeModel(FLEET[aircraft].motion, environment);
  let cameraMode: CameraMode = supportsCamera(aircraft, initialCameraMode)
    ? initialCameraMode
    : 'chase';
  let controlled = true;
  let disposed = false;

  const aircraftPosition = new THREE.Vector3();
  const aircraftVelocity = new THREE.Vector3();
  const aircraftQuaternion = new THREE.Quaternion();
  const aircraftEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const aircraftRig = createAircraftRig();
  const cameraRig = createCameraRig(FLEET[aircraft].camera);
  const isControlled = () => controlled && (options.isControlled?.() ?? true);

  function syncAircraftTransform(): void {
    const { x, y, z, vx, vy, vz, yawRad, pitchRad, bankRightRad } = model.pose;
    aircraftPosition.set(x, y, z);
    aircraftVelocity.set(vx, vy, vz);
    aircraftEuler.set(pitchRad, yawRad, -bankRightRad, 'YXZ');
    aircraftQuaternion.setFromEuler(aircraftEuler);
    aircraftRig.syncTransform(aircraftPosition, aircraftQuaternion);
  }

  function syncRegion(): void {
    inputBindings.clear();
    const jungfrau =
      model.telemetry.region === 'swiss-alps'
        ? { x: -1320, z: 4820, elevation: 4158, fov: 42 }
        : undefined;
    cameraRig.resetForRegion(model.pose.yawRad, false, jungfrau);
    syncAircraftTransform();
    onFlapsChange?.(model.flapsTarget);
  }

  function setRegion(region: RegionPreset): void {
    const previous = model.telemetry.region;
    model.setRegion(region);
    syncRegion();
    if (previous !== region) onRegionChange?.(region);
  }

  function teleportToGlobalSpawn(opts: GlobalSpawnOptions): void {
    inputBindings.clear();
    model.spawn({
      altM: opts.altM,
      headingDeg: opts.headingDeg,
      label: opts.label,
      immediate: opts.immediate ?? true,
      exactAltitude: !!opts.view,
    });
    cameraRig.resetForRegion(model.pose.yawRad, opts.frameDestination, opts.target, opts.view);
    syncAircraftTransform();
  }

  function applyOriginShift(shiftX: number, shiftZ: number): void {
    model.applyOriginShift(shiftX, shiftZ);
    cameraRig.shift(shiftX, shiftZ);
    syncAircraftTransform();
  }

  function setCameraMode(mode: CameraMode): void {
    if (cameraMode === mode || !supportsCamera(aircraft, mode)) return;
    cameraMode = mode;
    cameraRig.onCameraModeChanged(mode, FLEET[aircraft].camera);
    onCameraModeChange?.(mode);
  }

  function setAutopilot(enabled: boolean): void {
    if (model.autopilot === enabled) return;
    model.setAutopilot(enabled);
    onAutopilotChange?.(enabled);
  }

  function setFlaps(flaps: number): void {
    const previous = model.flapsTarget;
    model.setFlaps(flaps);
    if (previous !== model.flapsTarget) onFlapsChange?.(model.flapsTarget);
  }

  function attachAircraft(root: THREE.Object3D, id: AircraftId): void {
    // Validate the new solver before rebinding the scene, then commit both together.
    const next = aircraft === id ? model : makeModel(FLEET[id].motion, environment, model);
    aircraftRig.attach(root, id);
    if (aircraft !== id) {
      aircraft = id;
      model = next;
      inputBindings.clear();
      if (!supportsCamera(id, cameraMode)) setCameraMode('chase');
      else cameraRig.onCameraModeChanged(cameraMode, FLEET[id].camera);
    }
    syncAircraftTransform();
  }

  const inputBindings = bindFlightInputListeners({
    domElement,
    isPaused: options.isPaused,
    isDisposed: () => disposed,
    isControlled,
    getCameraMode: () => cameraMode,
    onSelectCameraMode: setCameraMode,
    onToggleAutopilot: () => setAutopilot(!model.autopilot),
    onCycleFlaps: () => setFlaps(model.flapsTarget < 0.25 ? 0.5 : model.flapsTarget < 0.75 ? 1 : 0),
    onPointerDrag: (dx, dy) => cameraRig.applyPointerDrag(cameraMode, dx, dy),
    onWheelZoom: (deltaY) => cameraRig.applyWheelZoom(cameraMode, deltaY),
  });

  function update(input: FlightDynamicsUpdateInput): FlightTelemetry {
    const dt = flightTimeStep(input.dt);
    const { elapsed, camera, weather, inCloud } = input;
    controlled = input.controlled ?? true;
    const piloted = isControlled();
    if (piloted) {
      setCameraMode(input.cameraMode);
      setAutopilot(input.autopilot);
      model.setFlaps(input.flaps);
      if (input.region !== model.telemetry.region) {
        if (model.headingHoldRad !== null) model.telemetry.region = input.region;
        else setRegion(input.region);
      }
    } else {
      inputBindings.clear();
      model.setAutopilot(true);
    }
    const controls = piloted ? readManualFlightAxes(inputBindings.sampleKeys(dt)) : NEUTRAL;
    const previousLoad = model.telemetry.gLoad;
    model.step({
      dt,
      elapsed,
      weather,
      inCloud,
      ...controls,
      turnResponse: input.turnResponse,
      autoLevel: input.autoLevel,
    });
    if (piloted && model.autopilot !== input.autopilot) onAutopilotChange?.(model.autopilot);
    syncAircraftTransform();
    const { rpm, throttle, flaps } = model.telemetry;
    aircraftRig.updateArticulated({
      dt,
      elapsed,
      weather,
      cameraMode,
      rpm,
      throttle,
      flapsActual: flaps,
      aileronDeflection: model.aileron,
      elevatorDeflection: model.elevator,
      rudderDeflection: model.rudder,
    });
    if (piloted)
      cameraRig.update({
        profile: FLEET[aircraft].camera,
        camera,
        cameraMode,
        dt,
        elapsed,
        turbScale: getWeatherTurbulenceScale(weather),
        inCloud,
        aircraftPosition,
        aircraftQuaternion,
        pilotEyeLocal: aircraftRig.pilotEyeLocal,
        yawRad: model.pose.yawRad,
        pitchRad: model.pose.pitchRad,
        bankRightRad: model.pose.bankRightRad,
        gLoadSmoothed: previousLoad,
        throttle,
        sampleTurbulence,
        sampleElevation,
      });
    return model.telemetry;
  }

  syncRegion();

  return {
    aircraftPosition,
    aircraftVelocity,
    aircraftQuaternion,
    attachAircraft,
    setRegion,
    setCameraMode,
    setAutopilot,
    setFlaps,
    setCockpitLook: cameraRig.setCockpitLook,
    setTargetAltitude: (meters) => model.setTargetAltitude(meters),
    getAltitudeState: () => model.getAltitudeState(),
    teleportToGlobalSpawn,
    applyOriginShift,
    getView: () => cameraRig.getView(cameraMode, aircraftPosition),
    getTelemetry: () => model.telemetry,
    getMotion: () => model.pose,
    releaseControls: inputBindings.clear,
    update,
    reset: () => {
      model.setTargetAltitude(initialTargetAltM);
      setRegion(initialRegion);
      setAutopilot(initialAutopilot);
      setCameraMode(initialCameraMode);
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      inputBindings.dispose();
      aircraftRig.dispose();
    },
  };
}
