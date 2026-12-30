import { afterEach, describe, expect, it, vi } from 'vitest';
import { uniform } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { apronGeometry } from '@/world/airports/airfield';
import { createAirports } from '@/world/airports/airports';
import { beacons } from '@/world/airports/lights';
import { projectStrip, zurich } from '@/world/airports/strip';
import type { CityLighting } from '@/world/city/city-material';
import { createGlobalGeoTransform, worldToGeo } from '@/world/geo-math';

afterEach(() => vi.unstubAllGlobals());

describe('Zürich 14/32 approach', () => {
  it('places both physical ends and the displaced landing threshold across Mercator rebases', () => {
    for (const origin of [zurich.start, { lat: 47.707, lon: 8.67 }, { lat: 47.24, lon: 8.39 }]) {
      const geo = createGlobalGeoTransform(origin.lat, origin.lon);
      const strip = projectStrip(zurich, origin);
      const project = (at: number) => {
        const x = strip.origin.x - Math.sin(strip.yaw) * at * strip.scale;
        const z = strip.origin.z - Math.cos(strip.yaw) * at * strip.scale;
        return worldToGeo(geo, x, z);
      };
      const start = project(0),
        end = project(zurich.length);
      expect(start.lat).toBeCloseTo(zurich.start.lat, 7);
      expect(start.lon).toBeCloseTo(zurich.start.lon, 7);
      expect(end.lat).toBeCloseTo(zurich.end.lat, 7);
      expect(end.lon).toBeCloseTo(zurich.end.lon, 7);
      const threshold = project(zurich.thresholdOffset);
      expect(Math.abs(threshold.lat - 47.482093) * 111320).toBeLessThan(1);
      expect(Math.abs(threshold.lon - 8.536077) * 75250).toBeLessThan(1);
      expect(Math.abs(strip.scale - 1)).toBeLessThan(0.006);
    }
  });
  it('keeps the graded strip flat and fades the shoulder back to the existing terrain', () => {
    const f = projectStrip(zurich, zurich.start);
    const h = (x: number, at: number) =>
      f.elevation(
        f.origin.x + (at * f.ux - x * f.uz) * f.scale * f.scale,
        f.origin.z + (at * f.uz + x * f.ux) * f.scale * f.scale,
        461,
      );
    for (let at = 0; at <= 3300; at += 5) {
      expect(h(-30, at)).toBeCloseTo(427.3296);
      expect(h(0, at)).toBeCloseTo(427.3296);
      expect(h(30, at)).toBeCloseTo(427.3296);
    }
    const ramp = Array.from({ length: 181 }, (_, i) => h(i, 1635));
    expect(ramp).toEqual(ramp.toSorted((a, b) => a - b));
    expect(ramp.at(-1)).toBe(461);
    expect(h(0, 3470)).toBe(461);
  });
  it('tiles the runway without inverted triangles or unpadded texture seams', () => {
    const g = apronGeometry(zurich);
    const p = g.getAttribute('position'),
      uv = g.getAttribute('uv');
    const index = g.getIndex()!;
    let area = 0;
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i),
        b = index.getX(i + 1),
        c = index.getX(i + 2);
      const det =
        (p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) -
        (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a));
      if (!(det > 0 && uv.getY(a) > 0 && uv.getY(a) < 1)) throw new Error('Invalid triangle ' + i);
      area += det / 2;
    }
    expect(area).toBeCloseTo(3300 * 144, 1);
    g.dispose();
  });
  it('keeps runway edge hardware outside taxiway exits and centreline lights flush', () => {
    const lights = beacons(zurich);
    expect(new Set(lights.map((l) => [l.x, l.at].join(','))).size).toBe(lights.length);
    const raised = lights.filter((l) => l.raised && l.at >= 0);
    const approach = lights.filter((l) => l.at < 0);
    expect(approach.every((l) => l.raised && l.backward === 'dark')).toBe(true);
    expect(Math.min(...approach.map((l) => l.at))).toBe(150 - 900);
    const entry = lights.filter((l) => l.at === 150);
    expect(entry).toHaveLength(19);
    expect(entry.every((l) => l.forward === 'green' && l.backward === 'red')).toBe(true);
    expect(raised.length).toBeGreaterThan(90);
    expect(raised.every((l) => Math.abs(l.x) > 30)).toBe(true);
    for (const at of [598, 2436, 2735, 3222, 3289]) {
      expect(raised.some((l) => l.x > 0 && Math.abs(l.at - at) < 35)).toBe(false);
    }
    const centre = lights.filter((l) => l.x === 0 && l.at > 150 && l.at < 3299);
    expect(centre).toHaveLength(209);
    expect(centre.at(-1)?.forward).toBe('red');
    expect(centre[0]?.forward).toBe('white');
  });
  it('builds once near the site, follows terrain visibility and releases on departure', () => {
    const canvas = { getContext: () => null };
    const createElement = vi.fn<() => typeof canvas>(() => canvas);
    vi.stubGlobal('document', { createElement });
    const land = uniform(1);
    const lighting = {
      samplers: {},
      uniforms: {
        uLandVisible: land,
        uSkyColor: uniform(new THREE.Color()),
        uSunColor: uniform(new THREE.Color()),
        uSunDir: uniform(new THREE.Vector3(0, 1, 0)),
      },
    } as unknown as CityLighting;
    const a = createAirports(lighting, () => 621);
    a.setOrigin({ lat: 30, lon: 12 });
    a.update(0, 0, 480);
    expect(createElement).not.toHaveBeenCalled();
    expect(a.sampleElevation(0, 0)).toBe(621);
    expect(a.excludes(0, 0)).toBe(false);
    a.setOrigin(zurich.start);
    expect(a.sampleElevation(0, 0)).toBeCloseTo(427.3296);
    expect(a.excludes(0, 0)).toBe(true);
    a.update(0, 0, 480);
    expect(a.scene.visible).toBe(true);
    expect(a.scene.children).toHaveLength(1);
    a.scene.updateMatrixWorld();
    const lights = beacons(zurich);
    for (const { x, at } of lights) {
      const p = new THREE.Vector3(x, 0, -at).applyMatrix4(a.scene.matrixWorld);
      expect(a.excludes(p.x, p.z)).toBe(true);
    }
    for (const { x, at } of lights.filter((l) => l.at >= 0)) {
      const p = new THREE.Vector3(x, 0, -at).applyMatrix4(a.scene.matrixWorld);
      expect(a.sampleElevation(p.x, p.z)).toBeCloseTo(p.y);
    }
    const nearOutside = new THREE.Vector3(42, 0, 560).applyMatrix4(a.scene.matrixWorld);
    expect(a.excludes(nearOutside.x, nearOutside.z)).toBe(false);
    const meshes = a.scene.children[0]!.children;
    const disposed = vi.fn<() => void>();
    for (const m of meshes) {
      if (!(m instanceof THREE.Mesh)) throw new Error('Unexpected node');
      const mesh = m as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
      mesh.material.addEventListener('dispose', disposed);
      mesh.geometry.addEventListener('dispose', disposed);
    }
    land.value = 0;
    a.update(0, 0, 480);
    expect(a.scene.visible).toBe(false);
    land.value = 1;
    a.update(0, 0, 480);
    expect(createElement).toHaveBeenCalledTimes(1);
    a.update(32000, 0, 480);
    expect(a.scene.children).toHaveLength(0);
    a.dispose();
    expect(disposed).toHaveBeenCalledTimes(2 * meshes.length);
  });
});
