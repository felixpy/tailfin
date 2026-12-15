import { CRUISE_ALTITUDE_METERS } from '@/config/constants';
import type { FixedWingProfile } from '@/config/flight-profiles';
import { GRAND_TOUR_WAYPOINTS, REGION_SPAWNS } from '@/config/regions.catalog';
import type { AltitudeState, RegionPreset } from '@/contracts';
import {
  ALTITUDE_MIN_M,
  clamp,
  flightTimeStep,
  computeAltitudeMode,
  computeEffectiveAltitudeTarget,
  createInitialTelemetry,
  damp,
  DEG_TO_RAD,
  getWeatherTurbulenceScale,
  GRAVITY,
  HARD_TERRAIN_FLOOR_M,
  MANUAL_CEILING_M,
  sampleSurroundingTerrainPeak,
  sampleTurbulence,
  selectNearestTourWaypoint,
  snapTargetAltitudeM,
  waypointIndexForRegion,
  wrapAngleRad,
  writeFlightTelemetry,
  yawRadFromHeadingDeg,
} from './flight-atmosphere';
import type {
  FlightModel,
  MotionEnvironment,
  MotionPose,
  MotionSpawn,
  MotionStep,
} from './flight-model';
import { LateralControl } from './lateral-control';
import { LongitudinalControl } from './longitudinal-control';
import { bankLoadFactor, cruisePropulsion, stepLongitudinalPropulsion } from './propulsion';

const MAX_AUTOPILOT_BANK_RAD = 24 * DEG_TO_RAD;
const TERRAIN_CLEARANCE_M = 220;

function validateProfile(profile: FixedWingProfile): void {
  const { lateral, longitudinal, rpm, throttle, pitch, speedResponse, turbulence } = profile;
  for (const envelope of [profile, profile.fullFlaps]) {
    const { minimumKt, cruiseKt, maximumKt } = envelope;
    if (!(
      minimumKt > 0 &&
      minimumKt < maximumKt &&
      minimumKt <= cruiseKt &&
      cruiseKt <= maximumKt &&
      Number.isFinite(maximumKt)
    )) {
      throw new RangeError('Invalid fixed-wing speed envelope');
    }
  }
  const positive = (n: number) => Number.isFinite(n) && n > 0;
  if (!(positive(speedResponse) && Number.isFinite(turbulence) && turbulence >= 0)) {
    throw new RangeError('Invalid speed response or turbulence scale');
  }
  if (!(Object.values(lateral).every(positive) && lateral.bank < 90)) {
    throw new RangeError('Invalid lateral response');
  }
  if (!(
    Object.values(longitudinal).every(positive) &&
    longitudinal.noseUp < 90 &&
    longitudinal.noseDown < 90
  )) {
    throw new RangeError('Invalid longitudinal response');
  }
  const trim = throttle.trim ?? throttle.idle;
  if (!(
    trim >= 0.24 &&
    trim <= 1 &&
    throttle.idle >= 0.24 &&
    throttle.range > 0 &&
    throttle.idle + throttle.range <= 1
  )) {
    throw new RangeError('Invalid throttle range');
  }
  if (!(
    Object.values(rpm).every(Number.isFinite) &&
    rpm.minimum >= 0 &&
    rpm.minimum <= rpm.initial &&
    rpm.initial <= rpm.maximum
  )) {
    throw new RangeError('Invalid RPM range');
  }
  const validPitch =
    pitch.curve === 'path'
      ? Number.isFinite(pitch.trimRad)
      : [pitch.climbDeg, pitch.descentDeg, pitch.exponent].every(positive);
  if (!validPitch) throw new RangeError('Invalid pitch response');
}

export function createFixedWingModel(
  profile: FixedWingProfile,
  environment: MotionEnvironment,
  previous?: FlightModel,
): FlightModel {
  validateProfile(profile);
  const {
    sampleElevation,
    getMaxElevationNear,
    initialRegion = 'swiss-alps',
    initialAutopilot = true,
    initialTargetAltM = CRUISE_ALTITUDE_METERS,
  } = environment;

  const lateral = new LateralControl();
  let engine = cruisePropulsion(profile);
  const pose: MotionPose = previous
    ? { ...previous.pose }
    : {
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        yawRad: 0,
        pitchRad: 0,
        bankRightRad: 0,
      };
  const telemetry = previous
    ? { ...previous.telemetry }
    : createInitialTelemetry(initialRegion, engine.throttle, profile.cruiseKt);
  let autopilot = previous?.autopilot ?? initialAutopilot;
  let flapsTarget = previous?.flapsTarget ?? 0;
  let flapsActual = telemetry.flaps;
  let elevator = previous?.elevator ?? 0;
  let gLoadSmoothed = telemetry.gLoad;
  const longitudinal = new LongitudinalControl();

  const altitude = previous?.getAltitudeState();
  let selectedAltM = altitude?.selectedAltM ?? snapTargetAltitudeM(initialTargetAltM);
  let msaFloorM = altitude?.msaFloorM ?? ALTITUDE_MIN_M;
  let effectiveTargetAltM = altitude?.effectiveTargetAltM ?? selectedAltM;
  let headingHoldRad = previous?.headingHoldRad ?? null;
  let waypointIndex = telemetry.tourWaypointIndex ?? 0;

  function refreshAltitudeTarget(): void {
    const sin = Math.sin(lateral.trackYawRad);
    const cos = Math.cos(lateral.trackYawRad);
    const terrainPeakM = sampleSurroundingTerrainPeak(
      sampleElevation,
      getMaxElevationNear,
      pose.x,
      pose.z,
      -sin,
      -cos,
      cos,
      -sin,
    );
    const target = computeEffectiveAltitudeTarget(selectedAltM, terrainPeakM);
    msaFloorM = target.msaFloorM;
    effectiveTargetAltM = Math.max(target.effectiveTargetAltM, terrainPeakM + TERRAIN_CLEARANCE_M);
  }

  function setTargetAltitude(meters: number): number {
    longitudinal.mode = 'altitude';
    selectedAltM = snapTargetAltitudeM(meters);
    effectiveTargetAltM = Math.max(selectedAltM, msaFloorM);
    syncAltitudeTelemetry();
    return selectedAltM;
  }

  function altitudeMode(): AltitudeState['mode'] {
    if (longitudinal.mode === 'altitude')
      return computeAltitudeMode(pose.y, effectiveTargetAltM, pose.vy);
    if (Math.abs(pose.vy) < 0.5) return 'ALT';
    return pose.vy > 0 ? 'CLB' : 'DES';
  }

  function getAltitudeState(): AltitudeState {
    return {
      selectedAltM,
      effectiveTargetAltM,
      currentAltM: pose.y,
      msaFloorM,
      msaActive: msaFloorM > selectedAltM,
      mode: altitudeMode(),
    };
  }

  function syncAltitudeTelemetry(): void {
    telemetry.selectedAltM = selectedAltM;
    telemetry.msaFloorM = msaFloorM;
    telemetry.msaActive = msaFloorM > selectedAltM;
    telemetry.altMode = altitudeMode();
  }

  function syncTelemetry(groundY: number, loadFactorBase: number): void {
    pose.vx = -Math.sin(lateral.trackYawRad) * engine.speedMps;
    pose.vz = -Math.cos(lateral.trackYawRad) * engine.speedMps;
    pose.yawRad = lateral.yawRad;
    pose.bankRightRad = lateral.bankRightRad;
    const waypoint = GRAND_TOUR_WAYPOINTS[waypointIndex] ?? GRAND_TOUR_WAYPOINTS[0];
    syncAltitudeTelemetry();
    writeFlightTelemetry(telemetry, {
      posX: pose.x,
      posY: pose.y,
      posZ: pose.z,
      groundY,
      speedMps: engine.speedMps,
      verticalSpeedMps: pose.vy,
      yawRad: pose.yawRad,
      pitchRad: pose.pitchRad,
      bankRightRad: pose.bankRightRad,
      throttle: engine.throttle,
      rpm: engine.rpm,
      loadFactorBase,
      gLoadSmoothed,
      flapsActual,
      weather: telemetry.weather,
      inCloud: telemetry.inCloud,
      region: telemetry.region,
      activeWaypoint:
        headingHoldRad === null
          ? (waypoint?.name ?? telemetry.activeWaypoint)
          : telemetry.activeWaypoint,
      tourWaypointIndex: headingHoldRad === null ? waypointIndex : null,
    });
  }

  function resetKinematics(flaps: number): void {
    engine = cruisePropulsion(profile);
    pose.pitchRad = 0;
    pose.vy = 0;
    flapsTarget = flaps;
    flapsActual = flaps;
    elevator = 0;
    gLoadSmoothed = 1;
    longitudinal.reset(pose, engine.speedMps);
    telemetry.inCloud = 0;
    syncTelemetry(Math.max(0, sampleElevation(pose.x, pose.z)), 1);
  }

  function setRegion(region: RegionPreset): void {
    const start = REGION_SPAWNS[region];
    telemetry.region = start.id;
    headingHoldRad = null;
    waypointIndex = waypointIndexForRegion(start.id);
    lateral.reset(start.yaw);
    pose.x = start.x;
    pose.z = start.z;
    refreshAltitudeTarget();
    pose.y = effectiveTargetAltM;
    resetKinematics(start.flaps);
  }

  function spawn(options: MotionSpawn): void {
    selectedAltM = snapTargetAltitudeM(options.altM);
    lateral.reset(yawRadFromHeadingDeg(options.headingDeg));
    headingHoldRad = lateral.trackYawRad;
    telemetry.activeWaypoint = options.label.trim().toUpperCase() || 'GLOBAL';
    pose.x = 0;
    pose.z = 0;
    const floor = Math.max(0, sampleElevation(0, 0)) + HARD_TERRAIN_FLOOR_M;
    refreshAltitudeTarget();
    // A shared flight can be outside the autopilot's selectable altitude range.
    if (options.immediate === false) pose.y = Math.max(pose.y, floor);
    else if (options.exactAltitude && Number.isFinite(options.altM)) {
      pose.y = Math.max(floor, Math.min(options.altM, MANUAL_CEILING_M));
    } else pose.y = effectiveTargetAltM;
    resetKinematics(0);
  }

  function applyOriginShift(shiftX: number, shiftZ: number): void {
    if (headingHoldRad === null) {
      headingHoldRad = lateral.trackYawRad;
      telemetry.activeWaypoint = 'HDG';
      telemetry.tourWaypointIndex = null;
    }
    pose.x -= shiftX;
    pose.z -= shiftZ;
    telemetry.posX = pose.x;
    telemetry.posZ = pose.z;
  }

  function setAutopilot(enabled: boolean): void {
    if (autopilot === enabled) return;
    autopilot = enabled;
    if (!enabled) return;
    longitudinal.mode = 'altitude';
    syncAltitudeTelemetry();
    if (headingHoldRad !== null) headingHoldRad = lateral.trackYawRad;
    else waypointIndex = selectNearestTourWaypoint(pose.x, pose.z, lateral.trackYawRad);
  }

  function setFlaps(flaps: number): void {
    const target = clamp(flaps, 0, 1);
    if (Math.abs(flapsTarget - target) >= 0.001) flapsTarget = target;
  }

  function autopilotBank(): number | null {
    if (!autopilot) return null;
    let desiredYaw = headingHoldRad;
    if (desiredYaw === null) {
      const target = GRAND_TOUR_WAYPOINTS[waypointIndex] ?? GRAND_TOUR_WAYPOINTS[0];
      if (!target) return 0;
      const dx = target.x - pose.x;
      const dz = target.z - pose.z;
      const radius = engine.speedMps ** 2 / (GRAVITY * Math.tan(MAX_AUTOPILOT_BANK_RAD));
      if (Math.hypot(dx, dz) < Math.max(2200, radius * 0.65)) {
        waypointIndex = (waypointIndex + 1) % GRAND_TOUR_WAYPOINTS.length;
      }
      desiredYaw = Math.atan2(-dx, -dz);
    }
    const error = wrapAngleRad(desiredYaw - lateral.trackYawRad);
    return clamp(-error * 0.85, -MAX_AUTOPILOT_BANK_RAD, MAX_AUTOPILOT_BANK_RAD);
  }

  function step(input: MotionStep): void {
    const dt = flightTimeStep(input.dt);
    const { elapsed, weather, inCloud, rollAxis, pitchAxis, rudderAxis, level, throttleAxis } =
      input;
    telemetry.weather = weather;
    telemetry.inCloud = inCloud;
    if (dt <= 0) {
      // Captures can receive better terrain between redraws without advancing the flight.
      refreshAltitudeTarget();
      syncTelemetry(
        Math.max(0, sampleElevation(pose.x, pose.z)),
        bankLoadFactor(pose.bankRightRad),
      );
      return;
    }
    if (rollAxis !== 0 || pitchAxis !== 0 || rudderAxis !== 0 || level) setAutopilot(false);
    flapsActual = damp(flapsActual, flapsTarget, 2.8, dt);
    const loadFactorBase = stepLongitudinalPropulsion(profile, engine, {
      dt,
      autopilot,
      throttleAxis,
      flapsActual,
      bankRightRad: lateral.bankRightRad,
      verticalSpeedMps: pose.vy,
    });
    const turbulence = (getWeatherTurbulenceScale(weather) + inCloud * 0.58) * profile.turbulence;
    const travelYaw = lateral.step({
      dt,
      speedMps: engine.speedMps,
      rollAxis,
      rudderAxis,
      tuning: profile.lateral,
      level,
      response: input.turnResponse,
      autoLevel: input.autoLevel,
      autopilotBankRad: autopilotBank(),
      gustRad: sampleTurbulence(elapsed * 0.85, 0.7) * 1.05 * DEG_TO_RAD * turbulence,
    });
    pose.x -= Math.sin(travelYaw) * engine.speedMps * dt;
    pose.z -= Math.cos(travelYaw) * engine.speedMps * dt;

    const groundY = Math.max(0, sampleElevation(pose.x, pose.z));
    refreshAltitudeTarget();
    const heave = sampleTurbulence(elapsed * 0.55, 2.9) * (0.35 + turbulence * 0.65);
    const gust = sampleTurbulence(elapsed * 0.92, 3.1) * 0.85 * DEG_TO_RAD * turbulence;

    const pitchDemand = longitudinal.step(pose, {
      dt,
      pitchAxis,
      level,
      speedMps: engine.speedMps,
      targetAltitudeM: effectiveTargetAltM,
      heaveM: heave,
      pitch: profile.pitch,
      tuning: profile.longitudinal,
      response: input.turnResponse,
      autoLevel: input.autoLevel,
      gustRad: gust,
    });

    if (pose.y > MANUAL_CEILING_M) {
      pose.y = MANUAL_CEILING_M;
      if (pose.vy > 0) pose.vy = 0;
    }
    const hardFloor = groundY + HARD_TERRAIN_FLOOR_M;
    if (pose.y < hardFloor) {
      pose.y = hardFloor;
      if (pose.vy < 0) pose.vy = 0;
    }
    elevator = damp(elevator, clamp(pitchDemand + (loadFactorBase - 1) * 0.45, -1, 1), 7.5, dt);
    const turbG = sampleTurbulence(elapsed * 2.3, 5.4) * 0.065 * turbulence;
    gLoadSmoothed = damp(gLoadSmoothed, loadFactorBase + turbG, 6, dt);
    syncTelemetry(groundY, loadFactorBase);
  }

  if (previous) {
    // Retain the ground track, not any transient yaw from the old model's pedals.
    const track = pose.vx || pose.vz ? Math.atan2(-pose.vx, -pose.vz) : pose.yawRad;
    lateral.reset(track, pose.bankRightRad);
    longitudinal.reset(pose, engine.speedMps, previous.verticalMode);
    engine.rpm = telemetry.rpm;
    syncTelemetry(Math.max(0, sampleElevation(pose.x, pose.z)), bankLoadFactor(pose.bankRightRad));
  } else {
    setRegion(initialRegion);
  }

  return {
    pose,
    telemetry,
    get autopilot() {
      return autopilot;
    },
    get verticalMode() {
      return longitudinal.mode;
    },
    get flapsTarget() {
      return flapsTarget;
    },
    get headingHoldRad() {
      return headingHoldRad;
    },
    get aileron() {
      return lateral.aileron;
    },
    get rudder() {
      return lateral.rudder;
    },
    get elevator() {
      return elevator;
    },
    step,
    setRegion,
    spawn,
    applyOriginShift,
    setAutopilot,
    setFlaps,
    setTargetAltitude,
    getAltitudeState,
  };
}
