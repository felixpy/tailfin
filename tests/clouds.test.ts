import { createCloudHistory } from '@/atmosphere/clouds/cloud-history';
import { Matrix4, PerspectiveCamera, Vector2, Vector3 } from 'three/webgpu';
import { afterAll, describe, expect, it } from 'vitest';
import {
  createAtmosphereUniforms,
  sampleCloudDensityOnCpu,
  moveWeatherFrame,
  MAX_CLOUD_RESOLVE_EDGE,
  WEATHER_TEX_SIZE,
} from '@/atmosphere/atmosphere-uniforms';
import {
  createCloudDetail3DTexture,
  createCloudNoise3DTexture,
  createWeatherMapTexture,
} from '@/atmosphere/clouds/cloud-noise';
import { cloudResolveSize } from '@/atmosphere/clouds/cloud-raymarch-pass';
import { createCloudSamplingTexture, setCloudSubpixel } from '@/atmosphere/clouds/cloud-sampling';
import { createSkyPalette } from '@/atmosphere/sky-shader';
import { WEATHER_STYLES } from '@/config/weather.presets';
import type { WeatherPreset } from '@/contracts';

const weatherMap = createWeatherMapTexture();
const noise = createCloudNoise3DTexture();
const detail = createCloudDetail3DTexture();
afterAll(() => {
  weatherMap.texture.dispose();
  noise.dispose();
  detail.dispose();
});

function createProbe(weather: WeatherPreset) {
  const uniforms = createAtmosphereUniforms({
    sunDirection: new Vector3(0, 1, 0),
    palette: createSkyPalette(),
    initStyle: WEATHER_STYLES[weather],
    initCoverage: 0.58,
    initWeather: weather,
    initCloudsActive: weather !== 'sky-clear',
    initCamMode: 'chase',
    initSpawnX: 0,
    initSpawnZ: 0,
    initAltMeters: 12_000,
    weatherTexture: weatherMap.texture,
    noise3DTexture: noise,
    detail3DTexture: detail,
  });
  return {
    uniforms,
    sample: (x: number, y: number, z: number) =>
      sampleCloudDensityOnCpu(uniforms, weatherMap, x, y, z),
  };
}

describe('Cirrus cloud sampling', () => {
  it('spreads each sampling phase evenly over a periodic blue-noise tile', () => {
    const ranks = createCloudSamplingTexture();
    const { data, width, height } = ranks.image;
    if (!data) throw new Error('Missing cloud noise samples');
    for (let c = 0; c < 4; c++) {
      const count = Array<number>(256).fill(0);
      let neighbors = 0;
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const at = (a: number, b: number) => data[((b % height) * width + (a % width)) * 4 + c]!;
          const rank = at(x, y);
          count[rank] = count[rank]! + 1;
          if (rank < 32 && (at(x + 1, y) < 32 || at(x, y + 1) < 32)) neighbors++;
        }
      expect(count.every((n) => n === (width * height) / 256)).toBe(true);
      expect(neighbors).toBeLessThan(width * height * 0.002);
    }
    ranks.dispose();
  });

  it('centres temporal subpixel samples and bounds the full-resolution history', () => {
    const point = new Vector2(),
      centre = new Vector2();
    const x = new Set<number>();
    const y = new Set<number>();
    for (let frame = 0; frame < 8; frame++) {
      setCloudSubpixel(point, frame);
      expect(Math.max(Math.abs(point.x), Math.abs(point.y))).toBeLessThan(0.5);
      x.add(point.x);
      y.add(point.y);
      centre.add(point);
    }
    expect(centre.lengthSq()).toBe(0);
    expect([x.size, y.size]).toEqual([8, 8]);
    expect(cloudResolveSize(1920, 1080)).toEqual([1920, 1080]);
    expect(cloudResolveSize(0, 0)).toEqual([1, 1]);
    expect(cloudResolveSize(2160, 3840)).toEqual([
      Math.round((MAX_CLOUD_RESOLVE_EDGE * 9) / 16),
      MAX_CLOUD_RESOLVE_EDGE,
    ]);
  });
});

describe('Cirrus cloud contact', () => {
  it('preserves a drifting cloud bank through a world origin shift', () => {
    const { sample, uniforms } = createProbe('golden-cumulus');
    const wind = uniforms.uWindOffset.value;
    moveWeatherFrame(wind, 1730, -1205);
    const column = (dx: number, dz: number) =>
      Array.from({ length: 128 }, (_, k) =>
        sample(31100 - dx + 314 * k, 5460 + (k % 8) * 220, -17020 - dz - k * 43),
      );
    const before = column(0, 0);
    expect(before.some((v) => v > 0.05)).toBe(true);
    moveWeatherFrame(wind, 31000, -17000);
    column(31000, -17000).forEach((v, k) => expect(v).toBeCloseTo(before[k]!, 6));
  });

  it('keeps a broken cumulus deck and a continuous rain layer at the same coverage setting', () => {
    const cover = (weather: WeatherPreset) => {
      const { sample } = createProbe(weather);
      const { cloudBase, cloudTop } = WEATHER_STYLES[weather];
      let occupied = 0;
      let columns = 0;
      for (let x = -64_000; x < 64_000; x += 4000) {
        for (let z = -64_000; z < 64_000; z += 4000) {
          columns++;
          for (let i = 0; i < 10; i++) {
            const y = cloudBase + ((cloudTop - cloudBase) * (i + 0.5)) / 10;
            if (sample(x, y, z) > 0.1) {
              occupied++;
              break;
            }
          }
        }
      }
      return occupied / columns;
    };
    const cumulus = cover('golden-cumulus');
    expect(cumulus).toBeGreaterThan(0.08);
    expect(cumulus).toBeLessThan(0.6);
    expect(cover('overcast-rain')).toBeGreaterThan(0.8);
    expect(cover('sky-clear')).toBe(0);
  });

  it('keeps cloud contact continuous as wind carries the weather map across texel boundaries', () => {
    const { uniforms, sample } = createProbe('overcast-rain');
    // Find the steepest transition over a full weather period, then zoom in to verify C0 continuity without duplicating shader warp constants.
    const coarseSteps = WEATHER_TEX_SIZE * 8;
    const coarseStep = 1 / coarseSteps;
    let peakIndex = 1;
    let peakJump = 0;
    let partialContacts = 0;
    uniforms.uWindOffset.value.x = 0;
    let previous = sample(0, 6800, 0);
    for (let i = 1; i <= coarseSteps; i++) {
      uniforms.uWindOffset.value.x = i * coarseStep;
      const current = sample(0, 6800, 0);
      if (current > 0 && current < 1) partialContacts++;
      const jump = Math.abs(current - previous);
      if (jump > peakJump) {
        peakJump = jump;
        peakIndex = i;
      }
      previous = current;
    }
    expect(partialContacts).toBeGreaterThan(0);

    const fineSteps = 128;
    const startX = (peakIndex - 1) * coarseStep;
    const fineStep = coarseStep / fineSteps;
    let microMaxJump = 0;
    uniforms.uWindOffset.value.x = startX;
    previous = sample(0, 6800, 0);
    for (let i = 1; i <= fineSteps; i++) {
      uniforms.uWindOffset.value.x = startX + i * fineStep;
      const current = sample(0, 6800, 0);
      microMaxJump = Math.max(microMaxJump, Math.abs(current - previous));
      previous = current;
    }
    expect(microMaxJump).toBeLessThan(0.01);
  });

  it('clears contact outside the layer or when clouds are disabled, including forced IMC', () => {
    const { sample } = createProbe('thunderstorm');
    expect(sample(0, 0, 0)).toBe(0);
    expect(sample(-28_000, 17_000, 20_000)).toBe(0);
    const imc = createProbe('imc-storm');
    expect(imc.sample(0, 12_000, 0)).toBeGreaterThan(0.9);
    imc.uniforms.uCloudsEnabled.value = 0;
    expect(imc.sample(0, 12_000, 0)).toBe(0);
  });
});

describe('Cloud reprojection', () => {
  it('consumes wind and camera motion exactly once, including a second draw at the same instant', () => {
    const history = createCloudHistory();
    const camera = new PerspectiveCamera(48, 16 / 9, 0.15, 360000);
    camera.updateMatrixWorld();
    expect(history.begin(camera).valid).toBe(false);
    const initial = new Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    camera.position.set(4, 1, -5);
    camera.rotateZ(0.05);
    camera.updateMatrixWorld();
    history.advect(1, 2);
    history.advect(2, 3);
    const move = history.begin(camera);
    expect(move.previous.equals(initial)).toBe(true);
    expect(move.wind.toArray()).toEqual([3, 5]);
    expect(move.motion).toBeGreaterThan(0);
    const phase = move.sample;
    const capture = history.begin(camera);
    expect(capture.sample).not.toBe(phase);
    expect(capture.valid).toBe(true);
    expect(capture.motion).toBeCloseTo(0, 5);
    expect(capture.wind.length()).toBe(0);
    expect(
      capture.previous.equals(
        new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      ),
    ).toBe(true);
  });
  it('preserves the projection across a floating origin shift but drops history at a cut', () => {
    const camera = new PerspectiveCamera();
    const history = createCloudHistory();
    camera.position.x = 31000;
    camera.updateMatrixWorld();
    history.begin(camera);
    history.rebase(31000, 0);
    camera.position.x = 0;
    camera.updateMatrixWorld();
    const shift = history.begin(camera);
    expect(shift.valid).toBe(true);
    expect(shift.previous.elements[12]).toBeCloseTo(0, 6);
    camera.rotateZ(1);
    camera.updateMatrixWorld();
    expect(history.begin(camera).valid).toBe(false);
    expect(history.begin(camera).valid).toBe(true);
    history.reset();
    expect(history.begin(camera).valid).toBe(false);
  });
});
