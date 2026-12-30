// @vitest-environment jsdom
import { expect, it, onTestFinished, vi } from 'vitest';
import { Fn, normalize, positionLocal, uniform, vec3 } from 'three/tsl';
import * as T from 'three/webgpu';
import { DETAIL_MEAN, orbitalDetail } from '@/atmosphere/orbital-detail';
import { RADIUS_KM } from '@/atmosphere/orbital-field';
import { createOrbitalImagery } from '@/atmosphere/orbital-imagery';
import { deepSpace, starVisibility } from '@/atmosphere/orbital-space';
import { visibleEarth } from '@/atmosphere/orbital-surface';
import { cloudLayers } from '@/atmosphere/orbital-weather';

it('keeps clear-sky perturbations centred and cloud shading continuous across the tile seams', () => {
  const detail = orbitalDetail();
  onTestFinished(() => detail.dispose());
  expect(detail.wrapS).toBe(T.RepeatWrapping);
  expect(detail.wrapT).toBe(T.RepeatWrapping);
  expect(detail.anisotropy).toBeGreaterThan(1);
  expect(detail.anisotropy).toBeLessThanOrEqual(4);
  expect(detail.minFilter).toBe(T.LinearMipmapLinearFilter);
  expect(detail.generateMipmaps).toBe(true);
  const { width, height, data } = detail.image;
  const read = (x: number, y: number, c: number) =>
    data![4 * (((y + height) % height) * width + ((x + width) % width)) + c]! / 255;
  let total = 0,
    error = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      total += read(x, y, 2);
      const gradient = (dx: number, dy: number) =>
        T.MathUtils.clamp(0.5 + 2 * (read(x + dx, y + dy, 2) - read(x - dx, y - dy, 2)), 0, 1);
      error = Math.max(
        error,
        Math.abs(read(x, y, 0) - gradient(1, 0)),
        Math.abs(read(x, y, 1) - gradient(0, 1)),
      );
    }
  expect(total / (width * height)).toBeCloseTo(DETAIL_MEAN, 3);
  expect(error).toBeLessThanOrEqual(2.51 / 255);
});

function canCompile(builder: T.WGSLNodeBuilder): builder is T.WGSLNodeBuilder & { build(): void } {
  return 'build' in builder && typeof builder.build === 'function';
}

function fragment(scope: 'clouds' | 'surface' | 'space') {
  const material = new T.MeshBasicNodeMaterial();
  const day = new T.Texture();
  const night = new T.Texture();
  const clouds = new T.Texture();
  const detail = orbitalDetail();
  const mesh = new T.Mesh(new T.SphereGeometry(1, 4, 2), material);
  const renderer = new T.WebGPURenderer({ canvas: document.createElement('canvas') });
  onTestFinished(() => {
    mesh.geometry.dispose();
    material.dispose();
    detail.dispose();
    day.dispose();
    night.dispose();
    clouds.dispose();
    return renderer.dispose();
  });
  material.colorNode = Fn(() => {
    const normal = normalize(positionLocal);
    const top = normalize(normal.add(vec3(0.001, 0.002, 0.001)));
    const sun = normalize(uniform(new T.Vector3(0.43, 0.65, 0.57)));
    const direction = normalize(normal.negate().add(vec3(-0.36, 0.1, 0.05)));
    if (scope === 'space') return deepSpace(direction, sun, uniform(0.001), uniform(1));
    const wind = uniform(new T.Matrix3());
    const maps = { day, night, clouds, detail };
    const altitude = uniform(380);
    if (scope === 'surface')
      return visibleEarth(
        normal,
        top,
        sun,
        direction,
        wind,
        maps,
        createOrbitalImagery(),
        altitude,
      );
    const layers = cloudLayers(normal, top, sun, direction, wind, maps, altitude);
    return layers.composite(layers.shadow, vec3(0.5));
  })();
  vi.spyOn(renderer, 'hasFeature').mockReturnValue(false);
  Reflect.deleteProperty(renderer, '_bindings');
  const builder = new T.WGSLNodeBuilder(mesh, renderer);
  builder.camera = new T.PerspectiveCamera();
  if (!canCompile(builder)) throw new Error('Missing shader builder');
  builder.build();
  if (!('fragmentShader' in builder) || typeof builder.fragmentShader !== 'string')
    throw new Error('Missing orbital fragment program');
  return builder.fragmentShader;
}

function visibility(altitudeKm: number, solarElevation: number) {
  const elevation = T.MathUtils.degToRad(solarElevation);
  const observer = new T.Vector3(0, 0, RADIUS_KM + altitudeKm);
  const sun = new T.Vector3(Math.cos(elevation), 0, Math.sin(elevation));
  return starVisibility(observer, sun);
}

it('washes out stars in a sunlit elevator sky and preserves twilight above the dipped horizon', () => {
  for (const altitude of [0, 10.605, 10.928, 14]) {
    expect(visibility(altitude, 30)).toBe(0);
    expect(visibility(altitude, -18)).toBe(1);
    const dusk = visibility(altitude, -8);
    expect(dusk).toBeGreaterThan(0);
    expect(dusk).toBeLessThan(1);
  }
  expect(visibility(14, -8)).toBeLessThan(visibility(0, -8));
});

it('restores stellar contrast gradually on ascent and keeps it at full strength in orbit', () => {
  expect(fragment('space')).not.toMatch(/NaN|undefined|Infinity|textureSample/);
  let previous = visibility(0, 45);
  for (let km = 1; km <= 100; km++) {
    const current = visibility(km, 45);
    expect(current - previous).toBeGreaterThanOrEqual(0);
    expect(current - previous).toBeLessThan(0.04);
    previous = current;
  }
  expect(previous).toBe(1);
  expect(visibility(380, 90)).toBe(1);
});

it('compiles both cloud shells and their shadows against only the cover and detail maps', () => {
  const wgsl = fragment('clouds');
  expect(wgsl).not.toMatch(/NaN|undefined/);
  expect(wgsl.match(/texture_2d</g)).toHaveLength(2);
  const reads = wgsl.split('\n').filter((line) => line.includes('textureSample'));
  expect(
    reads.filter((line) => /textureSampleBias\(.*?,\s*0\.[1-9]\d*\s*\)/.test(line)),
  ).toHaveLength(2);
  const indent = (line: string) => line.length - line.trimStart().length;
  const outermost = Math.min(...reads.map(indent));
  expect(reads.filter((line) => indent(line) === outermost).length).toBeLessThanOrEqual(22);
  expect(reads.length).toBeLessThanOrEqual(34);
});

it('preserves both streamed imagery and solar scattering in one bounded surface program', () => {
  const wgsl = fragment('surface');
  expect(wgsl).not.toMatch(/NaN|undefined|Infinity/);
  expect(wgsl.match(/texture_2d</g)).toHaveLength(4);
  expect(wgsl.match(/texture_2d_array</g)).toHaveLength(1);
  expect(wgsl.match(/textureSample\w*\(/g)?.length).toBeLessThanOrEqual(48);
});
