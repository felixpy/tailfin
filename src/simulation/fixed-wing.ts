import { CRUISE_ALTITUDE_METERS } from '@/config/constants';
import type { FixedWingProfile } from '@/config/flight-profiles';
import { GRAND_TOUR_WAYPOINTS, REGION_SPAWNS } from '@/config/regions.catalog';
import type { AltitudeState, RegionPreset } from '@/contracts';
import {
  ALTITUDE_MAX_M,
  ALTITUDE_MIN_M,
  clamp,
  flightTimeStep,
  computeAltitudeMode,
  computeEffectiveAltitudeTarget,
  computeFlightPathPitchRad,
  computeTargetVerticalSpeedMps,
  createInitialTelemetry,
  damp,
  DEG_TO_RAD,
  getWeatherTurbulenceScale,
  GRAVITY,
  MAX_CLIMB_MPS,
  MAX_DESCENT_MPS,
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
import { bankLoadFactor, cruisePropulsion, stepLongitudinalPropulsion } from './propulsion';

const MAX_AUTOPILOT_BANK_RAD = 24 * DEG_TO_RAD;
const MAX_MANUAL_PITCH_UP_RAD = 25 * DEG_TO_RAD;
const MAX_MANUAL_PITCH_DOWN_RAD = -22 * DEG_TO_RAD;
const PITCH_RESPONSE_SCALE = { gentle: 0.7, standard: 1, quick: 1.25 } as const;
const TERRAIN_CLEARANCE_M = 220;
const HARD_TERRAIN_FLOOR_M = 65;

function validateProfile(profile: FixedWingProfile): void {
  const { lateral, rpm, throttle, pitch, speedResponse, turbulence } = profile;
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
  let manualPitch = false;
  let manualPitchTargetRad = 0;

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
    manualPitch = false;
    manualPitchTargetRad = 0;
    selectedAltM = snapTargetAltitudeM(meters);
    effectiveTargetAltM = Math.max(selectedAltM, msaFloorM);
    syncAltitudeTelemetry();
    return selectedAltM;
  }

  function currentAltitudeMode() {
    if (!manualPitch) return computeAltitudeMode(pose.y, effectiveTargetAltM, pose.vy);
    if (pose.vy > 2.5) return 'CLB' as const;
    if (pose.vy < -2.5) return 'DES' as const;
    return 'ALT' as const;
  }

  function getAltitudeState(): AltitudeState {
    return {
      selectedAltM,
      effectiveTargetAltM,
      currentAltM: pose.y,
      msaFloorM,
      msaActive: !manualPitch && msaFloorM > selectedAltM,
      mode: currentAltitudeMode(),
    };
  }

  function syncAltitudeTelemetry(): void {
    telemetry.selectedAltM = selectedAltM;
    telemetry.msaFloorM = msaFloorM;
    telemetry.msaActive = !manualPitch && msaFloorM > selectedAltM;
    telemetry.altMode = currentAltitudeMode();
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
    manualPitch = false;
    manualPitchTargetRad = 0;
    flapsTarget = flaps;
    flapsActual = flaps;
    elevator = 0;
    gLoadSmoothed = 1;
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
    // A shared frame can be mid-climb, between the selector's 1 km detents.
    if (options.immediate === false) pose.y = Math.max(pose.y, floor);
    else if (options.exactAltitude && Number.isFinite(options.altM)) {
      pose.y = Math.max(clamp(options.altM, ALTITUDE_MIN_M, ALTITUDE_MAX_M), msaFloorM, floor);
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
    manualPitch = false;
    manualPitchTargetRad = 0;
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
    if (pitchAxis !== 0 && !manualPitch) {
      manualPitch = true;
      manualPitchTargetRad = pose.pitchRad;
    }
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
    const horizontalSpeedMps = manualPitch
      ? engine.speedMps * Math.cos(pose.pitchRad)
      : engine.speedMps;
    pose.x -= Math.sin(travelYaw) * horizontalSpeedMps * dt;
    pose.z -= Math.cos(travelYaw) * horizontalSpeedMps * dt;

    const groundY = Math.max(0, sampleElevation(pose.x, pose.z));
    refreshAltitudeTarget();
    const heave = sampleTurbulence(elapsed * 0.55, 2.9) * (0.35 + turbulence * 0.65);
    const gust = sampleTurbulence(elapsed * 0.92, 3.1) * 0.85 * DEG_TO_RAD * turbulence;
    const hardFloor = groundY + HARD_TERRAIN_FLOOR_M;

    if (manualPitch) {
      const pitchRateRadS =
        profile.lateral.rate * 0.85 * PITCH_RESPONSE_SCALE[input.turnResponse] * DEG_TO_RAD;
      if (level) {
        manualPitchTargetRad = 0;
      } else if (pitchAxis !== 0) {
        manualPitchTargetRad = clamp(
          manualPitchTargetRad + pitchAxis * pitchRateRadS * dt,
          MAX_MANUAL_PITCH_DOWN_RAD,
          MAX_MANUAL_PITCH_UP_RAD,
        );
      } else if (input.autoLevel) {
        manualPitchTargetRad = damp(manualPitchTargetRad, 0, 2.4, dt);
      }
      const previousPitch = pose.pitchRad;
      const targetPitch = clamp(
        manualPitchTargetRad + gust,
        MAX_MANUAL_PITCH_DOWN_RAD,
        MAX_MANUAL_PITCH_UP_RAD,
      );
      pose.pitchRad = damp(pose.pitchRad, targetPitch, 5.5, dt);

      const desiredVs = clamp(
        Math.sin(pose.pitchRad) * engine.speedMps + heave,
        -MAX_DESCENT_MPS,
        MAX_CLIMB_MPS,
      );
      pose.vy = damp(pose.vy, desiredVs, 3.2, dt);
      pose.y += pose.vy * dt;

      if (pose.y < hardFloor) {
        pose.y = hardFloor;
        if (pose.vy < 0) pose.vy = 0;
        if (manualPitchTargetRad < 0) manualPitchTargetRad = 0;
        if (pose.pitchRad < 0) pose.pitchRad = damp(pose.pitchRad, 0, 8, dt);
      } else if (pose.y > ALTITUDE_MAX_M) {
        pose.y = ALTITUDE_MAX_M;
        if (pose.vy > 0) pose.vy = 0;
        if (manualPitchTargetRad > 0) manualPitchTargetRad = 0;
        if (pose.pitchRad > 0) pose.pitchRad = damp(pose.pitchRad, 0, 8, dt);
      }

      const pitchRate = (pose.pitchRad - previousPitch) / dt;
      elevator = damp(
        elevator,
        clamp(pitchAxis * 0.7 + pose.pitchRad * 1.4 + pitchRate * 1.6 + gust * 3.8, -1, 1),
        9.5,
        dt,
      );
    } else {
      const desiredVs = computeTargetVerticalSpeedMps(pose.y, effectiveTargetAltM, heave);
      pose.vy = damp(pose.vy, desiredVs, 1.65, dt);
      pose.y += pose.vy * dt;

      if (pose.y < hardFloor) {
        pose.y = hardFloor;
        if (pose.vy < 0) pose.vy = 0;
      }
      const pitch = computeFlightPathPitchRad(pose.vy, engine.speedMps, profile.pitch);
      pose.pitchRad = damp(
        pose.pitchRad,
        clamp(pitch + gust, -8.5 * DEG_TO_RAD, 10.5 * DEG_TO_RAD),
        3.6,
        dt,
      );
      elevator = damp(
        elevator,
        clamp(pitch * 2.6 + gust * 3.8 + (loadFactorBase - 1) * 0.45, -1, 1),
        7.5,
        dt,
      );
    }
    const turbG = sampleTurbulence(elapsed * 2.3, 5.4) * 0.065 * turbulence;
    gLoadSmoothed = damp(gLoadSmoothed, loadFactorBase + turbG, 6, dt);
    syncTelemetry(groundY, loadFactorBase);
  }

  if (previous) {
    // Retain the ground track, not any transient yaw from the old model's pedals.
    const track = pose.vx || pose.vz ? Math.atan2(-pose.vx, -pose.vz) : pose.yawRad;
    lateral.reset(track, pose.bankRightRad);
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
