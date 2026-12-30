import { DisposableBag } from '@engine/core/disposable';
import { Group, Raycaster, Vector3 } from 'three/webgpu';
import { afterAll, expect, it } from 'vitest';
import { isMesh } from '@/aircraft/mesh';
import type { Model } from '@/plugins/sdk';
import { clubFloor, plinth, run, stairCentre } from '@/plugins/sdk/pool/gallery-plan';
import { createShaft } from '@/plugins/sdk/pool/shaft';

const bag = new DisposableBag();
const chamber = createShaft({
  id: 'sky-gate',
  bag,
  lighting: { sunElevation: 18, sunAzimuth: 170 },
  sampleElevation: () => 0,
  reduceFlashes: () => false,
  model: {
    scene: new Group(),
    animations: [],
    gltf: {} as Model['gltf'],
    byName: new Map(),
    getNode: () => undefined,
  },
});
afterAll(() => bag.dispose());
chamber.updateMatrixWorld(true);

function cast(x: number, y: number, z: number, dx: number, dy: number, dz: number) {
  return new Raycaster(new Vector3(x, y, z), new Vector3(dx, dy, dz).normalize()).intersectObject(
    chamber,
  );
}

it('leaves the guide anchor and swimming lane clear down to the 33 m bed', () => {
  for (const [x, z] of [
    [-0.6, -1.58],
    [0, -1.5],
    [2.82, -1.5],
    [0, -4.32],
  ] as const) {
    expect(cast(x, -0.072, z, 0, -1, 0)[0]?.distance).toBeCloseTo(33, 4);
  }
  expect(cast(1, -0.072, -7, 0, -1, 0)[0]?.point.y).toBeCloseTo(-1.55, 4);
  const vault = cast(0, 2, 0, 0, 1, 0)[0]!;
  expect(vault.point.y).toBeGreaterThan(6.48);
  expect(vault.point.y).toBeLessThan(6.824);
  expect(cast(-1, 1.85, -9, 0, 0, -1)[0]?.object.name).toBe('Pool · panoramic glazing');
});

it('places every step and the upper lounge at their walkable heights', () => {
  for (let i = 0; i < run.count; i++) {
    const z = run.z - (i + 0.5) * run.tread;
    const y = plinth + (i + 1) * run.rise;
    expect(cast(stairCentre(z), y + 0.27, z, 0, -1, 0)[0]?.point.y).toBeCloseTo(y, 3);
  }
  expect(cast(6.35, clubFloor + 0.27, 3.56, 0, -1, 0)[0]?.point.y).toBeCloseTo(clubFloor, 3);
});

it('has five west-facing apertures and a continuous 330 degree porcelain wall', () => {
  for (const y of [-10.5072, -15.5216, -20.536, -25.5504, -30.5648]) {
    for (const offset of [-1.68, 0, 1.68]) {
      const hits = cast(-6, y, -1.5 + offset, -1, 0, 0);
      expect(hits[0]?.object.name).toBe('Dive · acrylic');
      expect(hits[0]?.distance).toBeCloseTo(Math.sqrt(9.04 ** 2 - offset ** 2) - 6, 3);
      expect(
        hits.every(
          ({ object }) =>
            isMesh(object) && !Array.isArray(object.material) && object.material.transparent,
        ),
      ).toBe(true);
    }
    for (const a of [0, Math.PI / 3, Math.PI / 2, Math.PI, (4 * Math.PI) / 3, (5 * Math.PI) / 3]) {
      const contact = cast(0, y, -1.5, Math.sin(a), 0, -Math.cos(a))[0];
      expect(contact?.object.name).toBe('Dive · liner');
      expect(contact?.distance).toBeCloseTo(9, 3);
    }
  }
});

it('keeps the optical transition on the pane and seats the oblique view in a bevel at 40 cm', () => {
  for (const y of [-10.5072, -15.5216, -20.536, -25.5504, -30.5648]) {
    for (const sign of [-1, 1]) {
      for (const degrees of [0, 47, 53]) {
        const offset = sign * Math.tan((degrees * Math.PI) / 180);
        for (const [dy, dz] of [
          [offset, 0],
          [0, offset],
        ] as const) {
          const pane = cast(-8.64, y, -1.5, -1, dy, dz)[0];
          expect(pane?.object.name).toBe('Dive · acrylic');
          expect(Math.hypot(pane!.point.x, pane!.point.z + 1.5)).toBeCloseTo(9.04, 3);
        }
      }
      const bevel = cast(-8.64, y, -1.5, -1, 0, sign * Math.tan((85 * Math.PI) / 180))[0];
      expect(bevel?.object.name).toBe('Dive · alloy');
    }
  }
});

it('seats the port in its flange and keeps a single calibrated depth rule beside it', () => {
  const y = -15.5216;
  const rim = cast(-6, y, -1.5 + 1.83, -1, 0, 0)[0];
  expect(rim?.object.name).toBe('Dive · alloy');
  expect(rim?.point.x).toBeGreaterThan(-8.81);
  const bearing = (-5 * Math.PI) / 12;
  for (const d of [4, 15, 26, 32.9]) {
    const mark = cast(0, -0.072 - d, -1.5, Math.sin(bearing), 0, -Math.cos(bearing))[0];
    expect(mark?.object.name).toBe('Dive · print');
    expect(mark?.uv?.y).toBeCloseTo(((d < 17 ? 17 : 33) - d) / 16, 4);
  }
  expect(cast(0, y, -1.5, -1, 0, -1)[0]?.object.name).toBe('Dive · liner');
});

it('flares from the narrow entry and alternates the windows with pressure supports', () => {
  expect(cast(0, -1.96, -1.5, 1, 0, 0)[0]?.distance).toBeCloseTo(3.5, 3);
  expect(cast(0, -5, -1.5, 1, 0, 0)[0]?.distance).toBeCloseTo(6.25, 3);
  expect(cast(0, -7.98, -1.5, 1, 0, 0)[0]?.distance).toBeCloseTo(8.982, 3);
  for (const y of [-13.0144, -18.0288, -23.0432, -28.0576]) {
    const contact = cast(0, y, -1.5, 0, 0, -1)[0];
    expect(contact?.object.name).toBe('Dive · alloy');
    expect(contact?.distance).toBeGreaterThanOrEqual(8.84);
    expect(contact?.distance).toBeLessThan(9);
  }
});

it('aligns the gallery view with the deep ports and keeps the entry steps at a regular pitch', () => {
  const outlook = cast(0, 1.3, -1.5, -1, 0, 0)[0]?.object;
  expect(
    outlook && isMesh(outlook) && !Array.isArray(outlook.material) && outlook.material.transparent,
  ).toBe(true);
  for (let i = 0; i < 5; i++) {
    const tread = cast(0.82, -0.166 - 0.257 * i, 5, 0, 0, 1)[0];
    expect(tread?.point.z).toBeCloseTo(5.7385, 3);
  }
});

it('batches the architectural finishes and keeps all vertex data finite', () => {
  expect(chamber.children.filter(isMesh).length).toBeLessThanOrEqual(7);
  chamber.traverse((mesh) => {
    if (!isMesh(mesh)) return;
    for (const a of Object.values(mesh.geometry.attributes)) {
      expect(a.array.every(Number.isFinite)).toBe(true);
    }
  });
});
