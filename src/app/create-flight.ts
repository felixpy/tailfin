import type { ViewportControlStore } from '@engine/core/viewport-controls';
import { precompileSceneAsync, yieldToMain } from '@engine/three/asset-loader';
import type { ThreeWebGPUContext, ThreeWebGPUController } from '@engine/three/ThreeWebGPUViewport';
import { createFlightPipeline, terrainLens } from './flight-pipeline';
import * as THREE from 'three/webgpu';
import { createAtmosphereClouds } from '@/atmosphere/atmosphere-system';
import { connectFlightSound } from './flight-sound';
import { registerFlightShortcuts } from '@/aircraft/cockpit-interactions';
import { FLEET, motionFor } from '@/config/fleet.catalog';
import { photoAction } from '@/gameplay/aircraft-action';
import { activityCamera } from '@/capture/activity-camera';
import { createActionView } from './action-view';
import * as transfers from './experience-transfer';
import { createFlightCapture, createFlightShutter } from '@/capture/flight-shutter';
import { createFlightQuality } from '@engine/core/flight-quality';
import { createAirspace } from './airspace/runtime';
import { flightTimeStep, MPS_TO_KT } from '@/simulation/flight-atmosphere';
import { createTimedCourse } from '@/gameplay/timed-course';
import { preloadAircraft } from './preload-aircraft';
import { flightStart, initSceneState } from './flight-start';
import type { Flyby } from '@/navigation/flight-code';
import { createFlightActors } from './flight-actors';
import { buildFlightLayerToggles } from './flight-layers';
import {
  createFlightSyncCallbacks,
  createSceneDirector,
  type SceneDirectorActions,
} from './scene-director';
import type { FlightSettings, FlightRuntime, CockpitToastEvent, FlightEvents } from '@/contracts';
import { createTerrainWorld } from '@/world/terrain-world';

export type { FlightRuntime, CockpitToastEvent, FlightEvents };

export async function createFlight(
  ctx: ThreeWebGPUContext,
  params: FlightSettings,
  viewportControls: ViewportControlStore,
  callbacks?: FlightEvents & { initialFlyby?: Flyby },
): Promise<FlightRuntime> {
  const setupStartMs = performance.now();
  const { renderer, scene, camera, canvas, disposables } = ctx;

  viewportControls.setLoadingProgress(0.05);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  let aircraftLoadRatio = 0;
  let terrainReady = false;
  const updateFetchProgress = () => {
    const ratio = 0.08 + aircraftLoadRatio * 0.44 + (terrainReady ? 0.24 : 0.06);
    viewportControls.setLoadingProgress(Math.min(0.78, ratio));
  };

  const atmosphere = createAtmosphereClouds(scene, renderer, params);
  disposables.add(() => atmosphere.dispose());

  await yieldToMain();
  if (disposables.isDisposed) throw new Error('Scene disposed during atmosphere bootstrap');

  const start = flightStart(params, callbacks?.initialFlyby);
  const terrain = createTerrainWorld({
    ...start.terrain,
    sunLight: atmosphere.sunLight,
    applyAerialPerspective: atmosphere.applyAerialPerspective,
    sampleCloudShadow: atmosphere.sampleCloudShadow,
    sampleCloudReflection: atmosphere.sampleCloudReflection,
  });
  scene.add(terrain.terrainGroup);
  disposables.add(() => terrain.dispose());

  const terrainReadyPromise = terrain.readyPromise.then(() => {
    terrainReady = true;
    updateFetchProgress();
  });

  const { fleet, environment, wardrobe } = transfers.createPlayerFleet(
    ctx,
    params,
    terrain,
    atmosphere,
    callbacks,
  );
  scene.add(fleet.group);
  const aircraftReady = preloadAircraft(params.aircraft, fleet, disposables, (ratio) => {
    aircraftLoadRatio = ratio;
    updateFetchProgress();
  });

  const sound = connectFlightSound(ctx, viewportControls, params, wardrobe.getProfile, callbacks);
  const { audio, setEffectsVolume, setReactionVolume } = sound;

  const [initialAircraft] = await Promise.all([aircraftReady, terrainReadyPromise]);
  if (disposables.isDisposed) throw new Error('Scene disposed during asset & real-Earth tile load');
  viewportControls.setLoadingProgress(0.8);
  const spawn = initialAircraft === params.aircraft ? start.spawn : undefined;
  transfers.syncAircraft(params, initialAircraft, callbacks);

  const {
    controls: activity,
    releaseView,
    inputs,
    showExperienceMenu,
  } = createActionView(
    params,
    fleet,
    () => !disposables.isDisposed && session.controlled === aircraft,
    () => viewportControls.state.paused,
    () => atmosphere.resetTemporalHistory?.(),
    () => director.setCockpitLook(0, 0),
  );
  const { session, aircraft, flightDynamics } = createFlightActors(
    {
      domElement: canvas,
      ...inputs,
      holdCarrier: () => !!fleet.action?.holdCarrier,
      onPhotograph: () => callbacks?.onPhotograph?.(),
      onWave: fleet.wave,
      onSelectView: () => {
        airspace.observer.watch();
        releaseView();
      },
      getObserver: () => airspace.observer.target,
      isPaused: () => viewportControls.state.paused,
      sampleElevation: (x, z) => terrain.sampleElevation(x, z),
      getMaxElevationNear: (x, z, r) => terrain.getMaxElevationNear(x, z, r),
      ...createFlightSyncCallbacks(params, callbacks),
    },
    params,
    camera,
    terrain.getGeoAtWorld,
    (x, y, z, elapsed) =>
      state.cloudsVisible ? atmosphere.sampleCloudDensityCPU(x, y, z, elapsed) : 0,
  );
  disposables.add(() => session.dispose());
  const airspace = createAirspace({
    session,
    group: fleet.group,
    camera,
    environment,
    player: flightDynamics.getMotion,
    locate: terrain.getGeoAtWorld,
    wind: atmosphere.windVelocity,
    initialTraffic: callbacks?.initialTraffic ?? 'normal',
    cut: () => atmosphere.resetTemporalHistory?.(),
  });
  disposables.add(airspace.reset);
  if (!(await fleet.select(params.aircraft, flightDynamics)) || disposables.isDisposed)
    throw new Error('Aircraft selection interrupted during setup');

  const state = initSceneState(params, flightDynamics.getTelemetry(), callbacks);
  let directorRef: SceneDirectorActions | null = null;

  disposables.add(
    viewportControls.registerLayerToggles(
      buildFlightLayerToggles({
        aircraftGroup: fleet.group,
        state,
        atmosphere,
        terrain,
      }),
    ),
  );

  const renderPipeline = createFlightPipeline(ctx, atmosphere);
  const quality = createFlightQuality((status, budget) => {
    terrain.setCityBudget(
      status.level === 'performance' ? 3 : status.level === 'balanced' ? 7 : 13,
    );
    atmosphere.setCloudBudget(budget.clouds);
    viewportControls.setRenderBudget(budget.screen);
    callbacks?.onQuality?.(status);
  }, callbacks?.initialQuality);
  let telemetryNotifyAccum = 0;
  let lastInputCue: string | undefined;
  let lastReportedTileCount = -1;

  sound.initialize(state);

  const transfer = transfers.createExperienceTransfer({
    fleet,
    flightDynamics,
    params,
    state,
    terrain,
    callbacks,
    showExperienceMenu,
    paused: () => viewportControls.state.paused,
    disposed: () => disposables.isDisposed,
    reset(id) {
      if (motionFor(id).environment === 'orbit') audio.clearThunder();
      airspace.reset();
      session.reset();
    },
    present() {
      atmosphere.resetTemporalHistory?.();
      stepSimulation(0, state.lastElapsed);
      fleet.action?.prepare?.(renderPipeline.drawOffscreen);
      callbacks?.onTelemetry?.({ ...state.lastTelemetry });
    },
  });

  const ear = new THREE.Vector3();
  const nose = new THREE.Vector3();
  const photo = activityCamera(camera, () => atmosphere.resetTemporalHistory?.());
  disposables.add(photo.close);
  const stepSimulation = (delta: number, clock: number) => {
    const elapsed = photo.active ? state.lastElapsed : clock;
    const dt = photo.active ? 0 : flightTimeStep(delta);
    state.lastElapsed = elapsed;
    if (dt > 0.0005) state.emaFps = state.emaFps * 0.9 + Math.min(240, 1 / dt) * 0.1;

    if (params.region !== state.currentRegion) {
      if (directorRef) {
        directorRef.setRegion(params.region);
        return;
      }
      state.currentRegion = params.region;
      flightDynamics.setRegion(state.currentRegion);
      atmosphere.resetTemporalHistory?.();
    }
    if (params.targetAltitudeMeters !== state.currentTargetAltM) {
      const snapped = flightDynamics.setTargetAltitude(params.targetAltitudeMeters);
      state.currentTargetAltM = snapped;
      params.targetAltitudeMeters = snapped;
    }
    sound.tune(state);

    const subject = session.controlled;
    const inOrbit =
      motionFor(params.aircraft).environment === 'orbit' || !!fleet.action?.orbitalScene;
    const origin = fleet.action?.pilot?.position ?? subject.position;
    const rebase = terrain.rebaseOrigin(origin.x, origin.z);
    if (rebase) {
      session.applyOriginShift(rebase.shiftX, rebase.shiftZ, rebase.reproject);
      airspace.shift(rebase.shiftX, rebase.shiftZ, rebase.reproject);
      fleet.action?.rebase(rebase.reproject);
      atmosphere.shiftOrigin(rebase.shiftX, rebase.shiftZ);
      camera.position.x -= rebase.shiftX;
      camera.position.z -= rebase.shiftZ;
    }

    environment.airflow.visible = !inOrbit && state.weatherFxVisible && state.cloudsVisible;
    if (!inOrbit) airspace.beforeStep(dt);
    const point = session.step(dt, elapsed);
    const acPos = aircraft.position;
    const geo = subject === aircraft ? point : terrain.getGeoAtWorld(acPos.x, acPos.z);
    state.lastTelemetry = flightDynamics.getTelemetry();
    state.lastTelemetry.lat = geo.lat;
    state.lastTelemetry.lon = geo.lon;
    state.lastTelemetry.locationLabel = state.locationLabel;
    state.lastTelemetry.locationTag = state.locationTag;

    const subjectAircraft = subject === aircraft ? params.aircraft : null;
    if (
      (!params.autopilot && !fleet.action?.pilot && !fleet.action?.manualView) ||
      !subjectAircraft
    )
      releaseView();
    const action = fleet.action;
    let actionCut = false;
    if (action) {
      if (action.pilot && airspace.observer.target) airspace.observer.watch();
      const following = action.following;
      if (photo.active) {
        photo.apply();
        action.pilot?.photoLens?.(camera);
      } else actionCut = action.step(dt, aircraft.velocity, atmosphere.windVelocity, camera);
      if (actionCut || following !== action.following) atmosphere.resetTemporalHistory?.();
    }
    if (!inOrbit)
      airspace.present(
        dt,
        elapsed,
        atmosphere.getRainWetness(),
        atmosphere.getRainIntensity(),
        state.lastTelemetry,
      );
    const watch = airspace.observer.target;
    const pilot = !watch ? action?.pilot : undefined;
    const focus = watch?.actor ?? pilot ?? subject;
    const cameraMode = watch?.mode ?? (action?.following ? 'chase' : params.cameraMode);
    const lens =
      subjectAircraft && cameraMode === 'wing' ? FLEET[subjectAircraft].camera.wing : null;
    renderPipeline.setContactShadow(
      !!pilot || cameraMode === 'cockpit',
      quality.status().level !== 'performance',
      pilot?.waterVolume,
    );
    renderPipeline.setWaterVolume(pilot?.waterVolume);
    renderPipeline.setAperture(
      action?.following ? action.fStop : lens?.kind === 'portrait' ? lens.fStop : undefined,
    );
    atmosphere.update({
      aircraft: pilot ? null : (watch?.actor.station.vehicle ?? subjectAircraft),
      dt,
      elapsed,
      camera,
      aircraftPos: focus.position,
      shadowFocus: watch ? undefined : action?.shadowFocus,
      shadowHalfExtentM: !watch && action?.following ? action.shadowHalfExtentM : undefined,
      aircraftVel: focus.velocity,
      attitude: (watch?.actor ?? subject).attitude,
      cameraMode,
      ...(inOrbit && {
        orbit: {
          ...(pilot?.geo?.(geo) ?? geo),
          imagery: terrain.orbitImagery,
          local: !!pilot,
          interior: !!pilot && !action?.localExterior,
        },
      }),
      weather: inOrbit ? 'sky-clear' : params.weather,
      sunElevation: params.sunElevation,
      sunAzimuth: params.sunAzimuth,
      cloudCoverage: params.cloudCoverage,
      cloudsVisible: !inOrbit && state.cloudsVisible,
      weatherFxVisible: !inOrbit && state.weatherFxVisible,
      region: state.currentRegion,
    });

    const lightningFlash = atmosphere.getLightningFlashIntensity();
    const rainIntensity = atmosphere.getRainIntensity();
    const rainWetness = atmosphere.getRainWetness();
    sound.thunder(
      atmosphere.getStrikeCount(),
      atmosphere.uniforms.uLightningPos.value,
      state,
      focus.position,
    );

    terrain.setStreaming(!inOrbit, focus.position.y, transfer.update(dt));
    if (!inOrbit)
      terrain.update({
        dt,
        elapsed,
        cameraPos: camera.position,
        cameraDirection: camera.getWorldDirection(nose),
        lens: terrainLens(camera, cameraMode),
        aircraftPos: pilot?.position ?? subject.position,
        sunDirection: atmosphere.sunDirection,
        sunColor: atmosphere.getSunColor(),
        skyColor: atmosphere.getSkyColor(),
        horizonColor: atmosphere.uniforms.uHorizonColor.value,
        horizonWarmColor: atmosphere.uniforms.uHorizonWarmColor.value,
        rainWetness,
        windStrength: atmosphere.getWindStrength(),
        lightningFlash,
        latitude: point.lat,
        lightningPos: atmosphere.uniforms.uLightningPos.value,
      });

    const radioStatus = audio.getRadioState?.();
    state.lastTelemetry.radioStation = radioStatus?.stationId ?? state.currentRadioStation;
    state.lastTelemetry.radioState =
      radioStatus?.state ?? (state.currentRadioStation === 'off' ? 'off' : 'playing');
    fleet.update(state.lastTelemetry, dt, elapsed, rainWetness, rainIntensity);
    const listener =
      subjectAircraft && !pilot
        ? state.lastTelemetry
        : {
            ...state.lastTelemetry,
            iasKt: (pilot ?? subject).velocity.length() * MPS_TO_KT,
            inCloud: atmosphere.uniforms.uLocalInCloud.value,
          };
    audio.update(
      dt,
      listener,
      cameraMode,
      state.weatherFxVisible ? rainIntensity : 0,
      subjectAircraft,
      0.5 +
        0.5 *
          ear
            .subVectors(camera.position, acPos)
            .normalize()
            .dot(nose.set(0, 0, -1).applyQuaternion(flightDynamics.aircraftQuaternion)),
      params.flaps,
      subjectAircraft ? fleet.sound : undefined,
      subjectAircraft && action?.following ? action.status().rhythm : undefined,
      viewportControls.state.timeScale,
    );

    telemetryNotifyAccum += dt;
    if (actionCut || action?.inputCue !== lastInputCue || telemetryNotifyAccum >= 0.125) {
      lastInputCue = action?.inputCue;
      telemetryNotifyAccum = 0;
      callbacks?.onTelemetry?.({ ...state.lastTelemetry });
      const stats = terrain.getTileStats();
      const totalTiles = stats.baseTilesLoaded + stats.detailTilesLoaded;
      if (totalTiles !== lastReportedTileCount) {
        lastReportedTileCount = totalTiles;
        ctx.setTelemetryExtra({ entities: totalTiles, entityLabel: 'earth tiles' });
      }
    }
  };

  if (spawn) flightDynamics.teleportToGlobalSpawn(spawn);
  stepSimulation(spawn ? 0 : 1 / 60, 0);
  callbacks?.onTelemetry?.({ ...state.lastTelemetry });

  const initialTileStats = terrain.getTileStats();
  lastReportedTileCount = initialTileStats.baseTilesLoaded + initialTileStats.detailTilesLoaded;
  ctx.setTelemetryExtra({ entities: lastReportedTileCount, entityLabel: 'earth tiles' });

  viewportControls.setLoadingProgress(0.9);
  const render = () => {
    if (terrain.terrainGroup.visible) terrain.renderCityLighting(renderer, camera);
    atmosphere.updateCloudPass?.(renderer, camera, null);
    renderPipeline.monitor(fleet.feed, state.lastElapsed);
    renderPipeline.render(fleet.action?.pilot?.blackout);
  };
  await precompileSceneAsync(renderer, scene, camera, disposables);
  if (!disposables.isDisposed) {
    render();
    fleet.action?.prepare?.(renderPipeline.drawOffscreen);
  }
  const readyMs = Math.round(performance.now() - setupStartMs);
  viewportControls.setLoadingProgress(null);

  const director = createSceneDirector({
    params,
    state,
    camera,
    renderer,
    isWebGPU: ctx.isWebGPU,
    readyMs,
    atmosphere,
    terrain,
    flightDynamics,
    audio,
    ...(callbacks && { callbacks }),
    stepSimulation,
    resetSession: () => {
      fleet.action?.reset();
      airspace.reset();
      session.reset();
    },
    isDisposed: () => disposables.isDisposed,
  });
  directorRef = director;

  const { cycleWeather, cycleTimeOfDay, cycleRadio } = director;
  registerFlightShortcuts({ disposables, cycleWeather, cycleTimeOfDay, cycleRadio });

  const shutter = createFlightShutter(canvas, render, () => disposables.isDisposed);
  const controller: ThreeWebGPUController = {
    observeFrameTime: quality.observe,
    update: stepSimulation,
    render() {
      render();
      shutter.present(atmosphere.getLightningFlashIntensity());
      fleet.afterPresent(scene, camera);
    },
    resize: () => {
      atmosphere.resetTemporalHistory?.();
      stepSimulation(0, state.lastElapsed);
    },
    reset: director.reset,
    dispose: () => viewportControls.setLoadingProgress(null),
  };

  const setReducedFlashes = (reduceFlashes: boolean) => {
    params.reduceFlashes = reduceFlashes;
    callbacks?.onParamsSync?.({ reduceFlashes });
  };
  return {
    controller,
    ...director,
    ...airspace.controls,
    watchActor(id, mode) {
      releaseView();
      airspace.controls.watchActor(id, mode);
      if (id !== null) director.setShot(1);
      stepSimulation(0, state.lastElapsed);
    },
    setShot(id) {
      airspace.observer.watch();
      releaseView();
      director.setShot(id);
    },
    setCockpitLook(yaw, pitch) {
      if (airspace.observer.target?.mode === 'cockpit') {
        airspace.observer.target.rig.setCockpitLook(yaw, pitch);
        stepSimulation(0, state.lastElapsed);
        return;
      }
      releaseView();
      director.setCockpitLook(yaw, pitch);
    },
    ...activity,
    holdMovement: flightDynamics.holdMovement,
    setTouchAxes: flightDynamics.setTouchAxes,
    ...wardrobe,
    canWave: fleet.canWave,
    wave: fleet.wave,
    setActionCamera(enabled) {
      params.actionCamera = enabled;
      if (!enabled) releaseView();
      callbacks?.onParamsSync?.({ actionCamera: enabled });
    },
    setAircraft: transfer.setAircraft,
    startCourse: (course) => session.start(createTimedCourse(course, session.point)),
    endActivity: () => session.endActivity(),
    getActivity: () => session.status,
    ...fleet.hangar,
    setReducedFlashes,
    setEffectsVolume,
    setReactionVolume,
    setQuality: quality.select,
    getQuality: quality.status,
    getView: flightDynamics.getView,
    ...createFlightCapture(
      terrain,
      renderer,
      render,
      atmosphere.prepareOrbitCapture,
      atmosphere.endOrbitCapture,
    ),
    startPhotoMode() {
      const action = fleet.action;
      if (!action?.following || photo.active || state.isNavigating) return;
      const status = action.status();
      if (photoAction(status) !== 'frame') return;
      return photo.begin(
        status.perspective === 'first' ? undefined : action.pilot?.photoSubject?.(),
      );
    },
    capturePhoto: shutter.capturePhoto,
    onLightningFrame: shutter.onLightningFrame,
  };
}
