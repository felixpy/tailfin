import { DisposableBag } from '@engine/core/disposable';
import { float, mix, normalize, positionLocal, smoothstep, uniform, vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import type {
  AtmosphereCloudsHandle,
  AtmosphereUpdateInput,
  WeatherPreset,
  WeatherStyle,
} from '@/contracts';
import {
  EARTH_RADIUS_M,
  type AtmosphereUniforms,
  type SkyRadianceEvalFn,
} from './atmosphere-uniforms';
import { installSolarFilter } from './solar-penumbra';
import { createOrbitalSky } from './orbital-sky';
import { cockpitView, FLEET } from '@/config/fleet.catalog';
import { MOON_DIRECTION } from '@/config/celestial';
import type { SkyPalette } from './sky-shader';
import { aircraftLightTransmission } from './weather-lighting';

const SHADOW_HALF_EXTENT = 7;

type ShadowView = Pick<
  AtmosphereUpdateInput,
  | 'aircraft'
  | 'aircraftPos'
  | 'camera'
  | 'cameraMode'
  | 'orbit'
  | 'shadowFocus'
  | 'shadowHalfExtentM'
>;

export function fitSunShadow(
  sunLight: THREE.DirectionalLight,
  input: ShadowView,
  keyDir: THREE.Vector3,
) {
  const interior = cockpitView(input.aircraft, input.cameraMode);
  const requested = input.shadowHalfExtentM;
  const extent =
    requested !== undefined && Number.isFinite(requested) && requested > 0 ? requested : undefined;
  const half =
    extent ??
    (input.orbit?.interior
      ? SHADOW_HALF_EXTENT
      : (interior?.shadowHalfExtentM ??
        (input.aircraft === null
          ? SHADOW_HALF_EXTENT
          : FLEET[input.aircraft].effects.shadowHalfExtentM)));
  const anchor =
    extent === undefined && (interior || input.orbit?.interior)
      ? input.camera.position
      : (input.shadowFocus ?? input.aircraftPos);
  const shadow = sunLight.shadow;
  const distance = extent !== undefined || half > 100 ? Math.max(42, half * 1.65) : 42;
  if (shadow.camera.right !== half || shadow.camera.far !== 2 * distance + 1) {
    shadow.camera.far = 2 * distance + 1;
    shadow.camera.left = shadow.camera.bottom = -half;
    shadow.camera.right = shadow.camera.top = half;
    shadow.camera.updateProjectionMatrix();
  }
  const texelWorld = (half * 2) / shadow.mapSize.x;
  const local = (extent !== undefined && half <= 24) || !!interior || !!input.orbit?.interior;
  shadow.normalBias = texelWorld * (local ? 0.78 : 1.7);
  shadow.bias = -(texelWorld * (local ? 0.52 : 1)) / (shadow.camera.far - shadow.camera.near);
  shadow.radius = 1.6;
  sunLight.target.position.set(
    Math.round(anchor.x / texelWorld) * texelWorld,
    Math.round(anchor.y / texelWorld) * texelWorld,
    Math.round(anchor.z / texelWorld) * texelWorld,
  );
  if (local && extent !== undefined) sunLight.target.position.copy(anchor);
  sunLight.position.copy(sunLight.target.position).addScaledVector(keyDir, distance);
  sunLight.target.updateMatrixWorld();
  return local;
}

export interface AtmosphereLightingRig {
  readonly orbitalRadiance: ReturnType<typeof createOrbitalSky>['radiance'];
  readonly prepareOrbitCapture: ReturnType<typeof createOrbitalSky>['prepareCapture'];
  readonly endOrbitCapture: () => void;
  readonly skyDome: THREE.Mesh;
  readonly sunLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly lightningLight: THREE.PointLight;
  updateLighting(
    input: AtmosphereUpdateInput,
    uniforms: AtmosphereUniforms,
    currentStyle: WeatherStyle,
    density: AtmosphereCloudsHandle['sampleCloudDensityCPU'],
  ): void;
  rebuildSkyPMREM(weather: WeatherPreset, sunEl: number, sunAz: number, nowSec: number): void;
  maybeRebuildSkyPMREM(weather: WeatherPreset, sunEl: number, sunAz: number, nowSec: number): void;
}

export function createAtmosphereLightingRig(params: {
  scene: THREE.Scene;
  renderer: THREE.WebGPURenderer;
  group: THREE.Group;
  disposables: DisposableBag;
  palette: SkyPalette;
  sunDirection: THREE.Vector3;
  evalSkyRadiance: SkyRadianceEvalFn;
}): AtmosphereLightingRig {
  const { scene, renderer, group, disposables, palette, sunDirection, evalSkyRadiance } = params;

  const skyGeo = disposables.track(new THREE.SphereGeometry(1, 56, 36));
  const skyMat = disposables.track(
    new THREE.MeshBasicNodeMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
      fog: false,
    }),
  );
  skyMat.colorNode = evalSkyRadiance(normalize(positionLocal), float(1.0), float(1.0));
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.name = 'PhysicalSkyDome';
  skyDome.scale.setScalar(280_000);
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -100;
  group.add(skyDome);
  const orbitalSky = createOrbitalSky(scene, disposables);

  const sunLight = new THREE.DirectionalLight(palette.sunColor, palette.sunLightIntensity);
  sunLight.name = 'SunDirectionalLight';
  sunLight.castShadow = true;
  const updateFilter = renderer.reversedDepthBuffer
    ? installSolarFilter(sunLight.shadow)
    : undefined;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -SHADOW_HALF_EXTENT;
  sunLight.shadow.camera.right = SHADOW_HALF_EXTENT;
  sunLight.shadow.camera.top = SHADOW_HALF_EXTENT;
  sunLight.shadow.camera.bottom = -SHADOW_HALF_EXTENT;
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 85;
  sunLight.position.copy(sunDirection).multiplyScalar(42);
  group.add(sunLight);
  group.add(sunLight.target);
  disposables.add(() => {
    sunLight.dispose();
  });

  const hemiLight = new THREE.HemisphereLight(
    palette.midSkyColor,
    palette.groundBounceColor,
    palette.hemiIntensity,
  );
  hemiLight.name = 'SkyHemisphereLight';
  group.add(hemiLight);
  disposables.add(() => {
    hemiLight.dispose();
  });

  const lightningLight = new THREE.PointLight('#b5d1ff', 0, 0, 2);
  lightningLight.name = 'StormLightningLight';
  lightningLight.castShadow = false;
  group.add(lightningLight);
  disposables.add(() => {
    lightningLight.dispose();
  });

  const pmrem = disposables.track(new THREE.PMREMGenerator(renderer));
  const environmentScene = new THREE.Scene();
  const envMat = disposables.track(new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide }));
  const ground = uniform(palette.groundBounceColor);
  const dir = normalize(positionLocal);
  const sky = evalSkyRadiance(dir, float(0), float(1));
  envMat.colorNode = mix(ground, sky, smoothstep(float(-0.4), float(0.04), dir.y));
  const orbitMat = disposables.track(new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide }));
  const horizon = uniform(-0.33);
  orbitMat.colorNode = mix(
    vec3(0.002, 0.004, 0.01),
    vec3(0.23, 0.39, 0.65),
    smoothstep(horizon.sub(0.03), horizon.add(0.03), dir.y).oneMinus(),
  );
  const envDome = new THREE.Mesh(skyGeo, envMat);
  environmentScene.add(envDome);
  let environment: ReturnType<typeof pmrem.fromScene> | null = null;
  let lastPmremWeather: WeatherPreset | null = null;
  let lastHorizon = horizon.value;
  let lastPmremSunEl = -999;
  let lastPmremSunAz = -999;
  let lastPmremTime = -10;

  const rebuildSkyPMREM = (
    weather: WeatherPreset,
    sunEl: number,
    sunAz: number,
    nowSec: number,
  ) => {
    envDome.material = orbitalSky.visible ? orbitMat : envMat;
    environment = pmrem.fromScene(environmentScene, 0, 0.1, 10, {
      size: 128,
      renderTarget: environment,
    });
    scene.environment = environment.texture;
    lastHorizon = horizon.value;
    lastPmremWeather = weather;
    lastPmremSunEl = sunEl;
    lastPmremSunAz = sunAz;
    lastPmremTime = nowSec;
  };

  disposables.add(() => {
    if (scene.environment === environment?.texture) {
      scene.environment = null;
      scene.environmentIntensity = 1;
    }
    environment?.dispose();
    environment = null;
  });

  const maybeRebuildSkyPMREM = (
    weather: WeatherPreset,
    sunEl: number,
    sunAz: number,
    nowSec: number,
  ) => {
    const horizonShifted = orbitalSky.visible && Math.abs(horizon.value - lastHorizon) > 0.01;
    if (orbitalSky.visible !== (envDome.material === orbitMat) || horizonShifted) {
      rebuildSkyPMREM(weather, sunEl, sunAz, nowSec);
      return;
    }
    if (orbitalSky.visible) return;
    const elevationDelta = Math.abs(sunEl - lastPmremSunEl);
    const changed = elevationDelta >= (sunEl < 8 ? 0.5 : 2) || Math.abs(sunAz - lastPmremSunAz) > 4;
    const weatherChanged = weather !== lastPmremWeather;
    if (
      weatherChanged ||
      elevationDelta > 6 ||
      nowSec < lastPmremTime ||
      (changed && nowSec - lastPmremTime >= 0.16)
    ) {
      rebuildSkyPMREM(weather, sunEl, sunAz, nowSec);
    }
  };

  const updateLighting: AtmosphereLightingRig['updateLighting'] = (
    input,
    uniforms,
    currentStyle,
    density,
  ) => {
    const orbit = input.orbit;
    skyDome.visible = !orbit;
    orbitalSky.visible = Boolean(orbit);
    if (orbit) {
      orbitalSky.update(
        input.camera,
        input.aircraftPos,
        orbit.lat,
        orbit.lon,
        sunDirection,
        input.elapsed,
        orbit.local ?? orbit.interior,
        orbit.imagery,
        renderer.domElement.height,
      );
    }
    const localInCloud = uniforms.uLocalInCloud.value;
    uniforms.uSunColor.value.copy(palette.sunColor);
    uniforms.uZenithColor.value.copy(palette.zenithColor);
    uniforms.uMidSkyColor.value.copy(palette.midSkyColor);
    uniforms.uHorizonColor.value.copy(palette.horizonColor);
    uniforms.uHorizonWarmColor.value.copy(palette.horizonWarmColor);
    uniforms.uCloudTopAmbient.value.copy(palette.cloudTopAmbient);
    uniforms.uCloudBaseAmbient.value.copy(palette.cloudBaseAmbient);
    uniforms.uGroundBounceColor.value.copy(palette.groundBounceColor);

    const moonlight = orbit ? 0 : 1 - THREE.MathUtils.smoothstep(input.sunElevation, -11, -4);
    const keyDir = moonlight > 0 ? MOON_DIRECTION : sunDirection;
    uniforms.uLightDir.value.copy(keyDir);
    if (moonlight > 0) {
      uniforms.uLightColor.value.setRGB(0.006, 0.0115, 0.021).multiplyScalar(moonlight);
    } else {
      uniforms.uLightColor.value.copy(palette.sunColor);
    }
    const localShadow = fitSunShadow(sunLight, input, keyDir);
    updateFilter?.(localShadow);
    if (orbit) {
      const ratio = EARTH_RADIUS_M / (EARTH_RADIUS_M + Math.max(0, input.aircraftPos.y));
      horizon.value = -Math.sqrt(1 - ratio * ratio);
      const sunlight = THREE.MathUtils.smoothstep(sunDirection.y - horizon.value, -0.005, 0.005);
      const earthshine = THREE.MathUtils.smoothstep(input.sunElevation, -18, 26);
      sunLight.color.setRGB(1, 0.967, 0.92);
      sunLight.intensity = orbit.interior ? 0 : 4.35 * sunlight;
      uniforms.uLightColor.value.copy(sunLight.color).multiplyScalar(orbit.interior ? 0 : sunlight);
      uniforms.uSunColor.value.copy(uniforms.uLightColor.value);
      hemiLight.color.setRGB(0.09, 0.13, 0.21);
      hemiLight.groundColor.setRGB(0.37, 0.54, 0.81);
      hemiLight.intensity = orbit.interior ? 0.25 : 0.24 + 0.55 * earthshine;
      scene.environmentIntensity = orbit.interior ? 0.035 : 0.23 + 0.65 * earthshine;
      renderer.toneMappingExposure = orbit.interior
        ? 1.1
        : THREE.MathUtils.lerp(1.48, 1, THREE.MathUtils.smoothstep(input.sunElevation, -19, -1));
      lightningLight.intensity = 0;
      return;
    }
    sunLight.color.copy(palette.sunColor);
    const transmission =
      uniforms.uCloudsEnabled.value > 0.5
        ? aircraftLightTransmission(
            input.aircraftPos,
            moonlight > 0 ? MOON_DIRECTION : sunDirection,
            currentStyle.cloudTop,
            density,
            input.elapsed,
          )
        : 1;
    const imcSunAtten = Math.min(transmission, 1 - localInCloud * 0.88);
    scene.environmentIntensity = 1 - 0.29 * (1 - transmission) - 0.34 * localInCloud;
    if (moonlight > 0) {
      sunLight.color.setRGB(0.52, 0.68, 1);
      sunLight.intensity = 0.41 * moonlight * imcSunAtten * currentStyle.sunVisibility;
    } else {
      sunLight.intensity = palette.sunLightIntensity * imcSunAtten;
    }

    hemiLight.color.copy(palette.midSkyColor).lerp(palette.cloudTopAmbient, localInCloud);
    hemiLight.groundColor
      .copy(palette.groundBounceColor)
      .lerp(palette.cloudTopAmbient, localInCloud * 0.56);
    hemiLight.intensity = THREE.MathUtils.lerp(palette.hemiIntensity, 2.65, localInCloud);

    lightningLight.position.copy(uniforms.uLightningPos.value);
    const lightning = uniforms.uLightningIntensity.value;
    const strikeDistanceSq = lightningLight.position.distanceToSquared(input.aircraftPos);
    lightningLight.intensity = Math.min(32_000_000, strikeDistanceSq * 4.11) * lightning;
    if (lightning > 0) {
      hemiLight.intensity += lightning * (0.8 + localInCloud * 0.64);
      hemiLight.color.lerp(lightningLight.color, lightning * 0.23);
    }
    const ceilingCompensation =
      uniforms.uSkyCover.value * THREE.MathUtils.smoothstep(input.sunElevation, -5, 11);
    renderer.toneMappingExposure =
      (cockpitView(input.aircraft, input.cameraMode) ? 1.15 : 1) *
      (1 + 0.68 * (1 - THREE.MathUtils.smoothstep(input.sunElevation, -11, 4))) *
      (1 + 0.2 * localInCloud + 0.27 * ceilingCompensation);
  };
  return {
    orbitalRadiance: orbitalSky.radiance,
    prepareOrbitCapture: orbitalSky.prepareCapture,
    endOrbitCapture: orbitalSky.endCapture,
    updateLighting,
    skyDome,
    sunLight,
    hemiLight,
    lightningLight,
    rebuildSkyPMREM,
    maybeRebuildSkyPMREM,
  };
}

export function blendWeatherStyleInPlace(
  currentStyle: WeatherStyle,
  targetStyle: Readonly<WeatherStyle>,
  effectiveTargetTop: number,
  dt: number,
): void {
  const blend = 1.0 - Math.exp(-dt * 3.4);
  const lerpNum = (a: number, b: number) => a + (b - a) * blend;

  currentStyle.cloudBase = lerpNum(currentStyle.cloudBase, targetStyle.cloudBase);
  currentStyle.cloudTop = lerpNum(currentStyle.cloudTop, effectiveTargetTop);
  currentStyle.coverageBias = lerpNum(currentStyle.coverageBias, targetStyle.coverageBias);
  currentStyle.coverageScale = lerpNum(currentStyle.coverageScale, targetStyle.coverageScale);
  currentStyle.densityMultiplier = lerpNum(
    currentStyle.densityMultiplier,
    targetStyle.densityMultiplier,
  );
  currentStyle.extinctionSigma = lerpNum(currentStyle.extinctionSigma, targetStyle.extinctionSigma);
  currentStyle.overcastMix = lerpNum(currentStyle.overcastMix, targetStyle.overcastMix);
  currentStyle.stormDarkening = lerpNum(currentStyle.stormDarkening, targetStyle.stormDarkening);
  currentStyle.sunVisibility = lerpNum(currentStyle.sunVisibility, targetStyle.sunVisibility);
  currentStyle.cirrusStrength = lerpNum(currentStyle.cirrusStrength, targetStyle.cirrusStrength);
  currentStyle.aerialExtinction = lerpNum(
    currentStyle.aerialExtinction,
    targetStyle.aerialExtinction,
  );
  currentStyle.rainIntensity = lerpNum(currentStyle.rainIntensity, targetStyle.rainIntensity);
  currentStyle.rainWetness = lerpNum(currentStyle.rainWetness, targetStyle.rainWetness);
  currentStyle.windSpeedX = lerpNum(currentStyle.windSpeedX, targetStyle.windSpeedX);
  currentStyle.windSpeedZ = lerpNum(currentStyle.windSpeedZ, targetStyle.windSpeedZ);
  currentStyle.heroClearance = lerpNum(currentStyle.heroClearance, targetStyle.heroClearance);
  currentStyle.sunIntensityScale = lerpNum(
    currentStyle.sunIntensityScale,
    targetStyle.sunIntensityScale,
  );
  currentStyle.hemiIntensityScale = lerpNum(
    currentStyle.hemiIntensityScale,
    targetStyle.hemiIntensityScale,
  );
  currentStyle.imcCoreStrength = lerpNum(currentStyle.imcCoreStrength, targetStyle.imcCoreStrength);
}
