import { Group, Matrix3, PerspectiveCamera, Ray, Sphere, Vector3 } from 'three/webgpu';
import { expect, it } from 'vitest';
import { orbitalFootprint } from '@/atmosphere/orbital-footprint';
import type { OrbitalTile } from '@/atmosphere/orbital-pages';

const rad = Math.PI / 180;
const radius = 6371;

function scene(lat = 46.585, lon = 7.98, height = 380, fov = 56) {
  const sp = Math.sin(lat * rad);
  const cp = Math.cos(lat * rad);
  const sl = Math.sin(lon * rad);
  const cl = Math.cos(lon * rad);
  const frame = new Matrix3().set(cl, sl * cp, sl * sp, 0, sp, -cp, -sl, cl * cp, cl * sp);
  const observer = new Vector3(0, radius + height, 0).applyMatrix3(frame);
  const camera = new PerspectiveCamera(fov, 16 / 9, 0.035, 360000);
  camera.rotation.x = -Math.PI / 2;
  const sun = observer.clone().normalize();
  const visible = (heightPx = 1080) => orbitalFootprint(camera, observer, frame, sun, heightPx);
  return { camera, observer, frame, sun, visible };
}

function covers(lat: number, lon: number) {
  const t = 0.5 - Math.asinh(Math.tan(lat * rad)) / (2 * Math.PI);
  return ({ z, x, y }: OrbitalTile) =>
    Math.floor((lon / 360 + 0.5) * 2 ** z) === x && Math.floor(t * 2 ** z) === y;
}

function depth(tiles: OrbitalTile[], lat: number, lon: number) {
  return Math.max(...tiles.filter(covers(lat, lon)).map(({ z }) => z));
}

function slots(tiles: OrbitalTile[]) {
  return new Set(tiles.map(({ z, x, y }) => [z, x % 8, y % 8].join('/')));
}

it('loads cruise ground and parents before resolving fine details over the same location', () => {
  const { visible } = scene();
  const tiles = visible();
  const layers = tiles.filter(covers(46.585, 7.98)).map(({ z }) => z);
  expect(layers.slice(0, 3)).toEqual([6, 7, 8]);
  expect(tiles.slice(0, 4).some(covers(46.585, 7.98))).toBe(true);
  expect(visible()).toEqual(tiles);
  expect(slots(tiles).size).toBe(tiles.length);
  expect(tiles.length).toBeLessThanOrEqual(88);
});

it('covers the actual Earth window from its nearer sill up to the grazing centre ray', () => {
  const { camera, visible } = scene(0, 1, 380, 43);
  const room = new Group();
  room.add(camera);
  room.position.set(281, -127, 900);
  room.rotation.set(-Math.acos(radius / (radius + 380)) - 0.047, 0, 0, 'YXZ');
  camera.rotation.x = -0.048;
  const tiles = visible();
  expect(depth(tiles, 8.964, 1)).toBeGreaterThanOrEqual(7);
  expect(depth(tiles, 5.032, 1)).toBeGreaterThanOrEqual(8);
  expect(depth(tiles, 3.367, 1)).toBeGreaterThanOrEqual(8);
  expect(tiles.slice(0, 6).some(covers(5.032, 1))).toBe(true);
  expect(tiles.some(covers(0, 1))).toBe(false);
  room.rotation.y = Math.PI;
  expect(depth(visible(), -8.964, 1)).toBeGreaterThanOrEqual(7);
});

it('prioritizes the Alpine window in the first six transfers and fills the oblique footprint', () => {
  const { camera, frame, observer, visible } = scene(46.585, 7.98, 380, 43);
  camera.rotation.set(-Math.acos(radius / (radius + 380)) - 0.095, 19 * rad, 0, 'YXZ');
  const tiles = visible();
  const globe = new Sphere(new Vector3(), radius);
  const ray = new Ray(observer);
  const hit = new Vector3();
  let total = 0;
  let early = 0;
  let complete = 0;
  for (let y = -17; y <= 17; y++) {
    for (let x = -31; x <= 31; x++) {
      ray.direction
        .set(x / 31, y / 17, 0.5)
        .unproject(camera)
        .normalize()
        .applyMatrix3(frame);
      if (!ray.intersectSphere(globe, hit)) continue;
      total++;
      const point = covers(Math.asin(hit.y / radius) / rad, Math.atan2(hit.x, hit.z) / rad);
      const first = tiles.findIndex(point);
      if (first < 0) continue;
      complete++;
      if (first < 6) early++;
    }
  }
  expect(total).toBeGreaterThan(1000);
  expect(early / total).toBeGreaterThan(0.7);
  expect(complete / total).toBeGreaterThan(0.94);
  expect(depth(tiles, 54.962, 2.911)).toBeGreaterThanOrEqual(7);
  expect(depth(tiles, 51.315, 5.361)).toBeGreaterThanOrEqual(8);
});

it('preserves useful tiles during a second of cruise and updates the nadir during a long move', () => {
  const keys = (tiles: OrbitalTile[]) => new Set(tiles.map(({ z, x, y }) => [z, x, y].join('/')));
  const start = keys(scene().visible());
  const next = keys(scene(46.654).visible());
  const common = [...start].filter((tile) => next.has(tile));
  expect(common.length).toBeGreaterThan(0.78 * start.size);
  const moved = scene(-29, -115).visible();
  expect(depth(moved, -29, -115)).toBeGreaterThanOrEqual(8);
  expect(moved.some(covers(46.585, 7.98))).toBe(false);
});

it('tracks optical zoom, actual render height and descent independently', () => {
  const { camera, visible } = scene(2.12, 4.81);
  const atCentre = (tiles: OrbitalTile[]) => depth(tiles, 2.12, 4.81);
  const cruise = atCentre(visible());
  expect(atCentre(visible(540))).toBeLessThan(cruise);
  expect(atCentre(scene(2.12, 4.81, 650).visible())).toBeLessThan(cruise);
  camera.zoom = 4;
  camera.updateProjectionMatrix();
  expect(atCentre(visible())).toBeGreaterThan(cruise);
  expect(atCentre(scene(2.12, 4.81, 12).visible())).toBe(11);
});

it('uses the off-axis projection when a high-resolution capture requests a subview', () => {
  const { camera, visible } = scene(0, 0);
  camera.setViewOffset(3840, 2160, 1920, 0, 1920, 1080);
  const topRight = visible();
  expect(topRight.some(covers(1, 1.8))).toBe(true);
  expect(topRight.some(covers(-1, -1.8))).toBe(false);
  camera.setViewOffset(3840, 2160, 0, 1080, 1920, 1080);
  expect(visible().some(covers(-1, -1.8))).toBe(true);
});

it('skips ground when even the coarsest tile would be rejected by the shader', () => {
  const { visible } = scene(0, 0);
  expect(visible(36)).toEqual([]);
  expect(visible(128).length).toBeGreaterThan(0);
});

it('wraps the date line without aliasing the per-level cache on an oblique view', () => {
  const { camera, visible } = scene(2.7, 179.99, 650, 78);
  camera.rotation.x = -52 * rad;
  const tiles = visible(2160);
  expect(tiles.some(({ x }) => x === 0)).toBe(true);
  expect(tiles.some(({ z, x }) => x === 2 ** z - 1)).toBe(true);
  expect(tiles.length).toBeLessThanOrEqual(88);
  expect(slots(tiles).size).toBe(tiles.length);
  for (const { z, x, y } of tiles) {
    expect(z >= 6 && z <= 11).toBe(true);
    expect(Number.isInteger(x) && x >= 0 && x < 2 ** z).toBe(true);
    expect(Number.isInteger(y) && y >= 0 && y < 2 ** z).toBe(true);
  }
});

it.each([-1, 1])('hands the polar cap to the global map without smearing row %i', (side) => {
  expect(scene(90 * side, 0, 250, 30).visible()).toEqual([]);
  const edge = scene(84.8 * side, 0, 380, 56).visible();
  expect(edge.length).toBeGreaterThan(0);
  expect(edge.every(({ z, y }) => y >= 0 && y < 2 ** z)).toBe(true);
  expect(slots(edge).size).toBe(edge.length);
});

it('uses only night lights on the dark hemisphere and skips space or a zero-height viewport', () => {
  const { camera, sun, visible } = scene();
  expect(visible(0)).toEqual([]);
  sun.negate();
  const dark = visible();
  expect(dark.length).toBeGreaterThan(0);
  expect(dark.every(({ night, z }) => night && z <= 8)).toBe(true);
  sun.negate();
  camera.rotation.x = Math.PI / 2;
  expect(visible()).toEqual([]);
});

it('follows the sun across the terminator instead of testing the observer alone', () => {
  const { sun, visible } = scene(0, 0);
  sun.set(1, 0, 0);
  const tiles = visible();
  expect(tiles.length).toBeGreaterThan(0);
  expect(tiles.some((t) => t.night)).toBe(true);
  expect(tiles.some((t) => !t.night)).toBe(true);
  expect(tiles.every(({ z, x, night }) => (night ? x < 2 ** (z - 1) : x >= 2 ** (z - 1)))).toBe(
    true,
  );
});
