import { DirectionalLight, Group, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { expect, it } from 'vitest';
import { shadowScale } from '@/atmosphere/solar-penumbra';
import { fitSunShadow } from '@/atmosphere/atmosphere-rig';
import { computeSunDirection } from '@/atmosphere/sky-shader';
import { FLEET } from '@/config/fleet.catalog';
import type { VehicleAction } from '@/plugins/sdk';
import { createExperiences, localized } from '@/plugins/sdk/experiences';

const sun = computeSunDirection(15, 250, new Vector3());
type View = Parameters<typeof fitSunShadow>[1];

function roomView(): View {
  const camera = new PerspectiveCamera();
  const aircraftPos = new Vector3(0, 12000, 0);
  const shadowFocus = new Vector3(3255, 10942, 3860);
  camera.position.copy(shadowFocus).add(new Vector3(-2.46, 1.55, 7.53));
  return { aircraft: null, cameraMode: 'chase', aircraftPos, camera, shadowFocus };
}

function shadowCamera(light: DirectionalLight, view: View) {
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.camera.near = 2;
  fitSunShadow(light, view, sun);
  light.updateMatrixWorld(true);
  light.shadow.updateMatrices(light);
  return light.shadow.camera;
}

it('covers the entire curved headwall from a pool berth and returns to pilot scale on exit', () => {
  const light = new DirectionalLight();
  const view = roomView();
  function coverage(half: number | undefined) {
    const camera = shadowCamera(light, { ...view, shadowHalfExtentM: half });
    let covered = 0;
    for (let i = 0; i < 28; i++) {
      const x = -5.6 + i * 0.39;
      const z = -9.955 + 0.416 * ((x + 0.75) / 6.03) ** 2;
      for (let j = 0; j < 15; j++) {
        const p = new Vector3(x, 4.6 - j * 0.3, z).add(view.shadowFocus!).project(camera);
        if (Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) <= 1) ++covered;
      }
    }
    return covered;
  }
  expect(coverage(undefined)).toBe(0);
  expect(coverage(14.5)).toBe(420);
  expect(light.shadow.normalBias).toBeLessThan(29 / 2048);
  expect(light.target.position.distanceTo(view.shadowFocus!)).toBeLessThan(29 / 2048);
  expect(coverage(undefined)).toBe(0);
  expect(light.shadow.camera.right).toBe(7);
  light.dispose();
});

it('keeps the solar disc in world units as the active film gate and room move', () => {
  const light = new DirectionalLight();
  const view = roomView();
  for (const size of [9, 14.5, 19.5]) {
    const camera = shadowCamera(light, { ...view, shadowHalfExtentM: size });
    const { x: texel, y: depthStep, z: width } = shadowScale(light.shadow, true, new Vector3());
    const range = camera.far - camera.near;
    expect(texel * size * 2).toBeCloseTo(depthStep * range, 8);
    expect(2 * width * (5 / range) * texel * size * 2).toBeCloseTo(0.0464, 4);
    expect(light.shadow.bias).toBeLessThan(0);
    expect(-light.shadow.bias).toBeLessThan(depthStep);
    expect(light.target.position.equals(view.shadowFocus!)).toBe(true);
    view.shadowFocus!.addScalar(0.0025);
    shadowCamera(light, { ...view, shadowHalfExtentM: size });
    expect(light.target.position.equals(view.shadowFocus!)).toBe(true);
  }
  const far = { ...view, shadowHalfExtentM: 169 };
  expect(fitSunShadow(light, far, sun)).toBe(false);
  expect(shadowScale(light.shadow, false, new Vector3()).z).toBe(0);
  light.dispose();
});

it('keeps a 33 metre shaft in range as the active descent widens the shadow camera', () => {
  const light = new DirectionalLight();
  const view = roomView();
  const camera = shadowCamera(light, { ...view, shadowHalfExtentM: 35 });
  const bed = view
    .shadowFocus!.clone()
    .add(new Vector3(0, -33, -1.5))
    .project(camera);
  expect(Math.max(Math.abs(bed.x), Math.abs(bed.y), Math.abs(bed.z))).toBeLessThan(1);
  expect(camera.far).toBeGreaterThan(85);
  const cockpit = shadowCamera(light, { ...view, aircraft: 'sr22t', cameraMode: 'cockpit' });
  expect(cockpit.right).toEqual(FLEET.sr22t.camera.cockpit?.shadowHalfExtentM);
  expect(cockpit.far).toBe(85);
  expect(light.target.position.distanceTo(view.camera.position)).toBeLessThan(0.005);
  light.dispose();
});

it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
  'ignores invalid action extent %s',
  (shadowHalfExtentM) => {
    const light = new DirectionalLight();
    const camera = shadowCamera(light, { ...roomView(), shadowHalfExtentM });
    expect(camera.right).toBe(7);
    expect(camera.projectionMatrix.elements.every(Number.isFinite)).toBe(true);
    light.dispose();
  },
);

it('forwards the live focus and extent only for the selected experience', () => {
  const label = localized('Pool', '泳池', '泳池');
  let extent = 14.5;
  let following = false;
  const world = new Group();
  const action: VehicleAction = {
    id: 'primary',
    world,
    get shadowFocus() {
      return world.position;
    },
    get shadowHalfExtentM() {
      return extent;
    },
    get following() {
      return following;
    },
    status: () => ({ following, busy: following, elapsedSeconds: 0 }),
    trigger() {
      following = true;
      return true;
    },
    releaseView() {
      following = false;
    },
    step: () => false,
    rebase() {},
    reset() {},
    orbit() {},
    zoom() {},
  };
  const active = createExperiences(
    [{ id: 'pool', category: label, title: label, description: label, create: () => action }],
    label,
  );
  expect(active.shadowHalfExtentM).toBeUndefined();
  expect(active.startExperience?.('pool')).toBe(true);
  expect(active.shadowHalfExtentM).toBe(14.5);
  expect(active.shadowFocus).toBe(world.position);
  extent = 35;
  expect(active.shadowHalfExtentM).toBe(35);
  active.releaseView();
  expect(active.shadowHalfExtentM).toBeUndefined();
  expect(active.shadowFocus).toBeUndefined();
});
