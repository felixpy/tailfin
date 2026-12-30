import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  type Vector2,
} from 'three/webgpu';
import { expect, it } from 'vitest';
import { distantProfile, Profiles } from '@/plugins/builtin/skypark/hull-profiles';

function eye(z: number) {
  const camera = new PerspectiveCamera(90, 1, 1, 5000);
  camera.position.z = z;
  camera.updateMatrixWorld();
  return camera;
}

function fixture(bits = 16) {
  const hub = bits === 32 ? 65536 : 10;
  const positions = new BufferAttribute(new Float32Array((hub + 1) * 3), 3);
  positions.setXYZ(hub, 300, 0, 0);
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5;
    positions.setXYZ(i, 300 + 300 * Math.cos(angle), 300 * Math.sin(angle), 0);
  }
  const faces = (...ids: number[]) => ids.flatMap((i) => [hub, i, (i + 1) % 10]);
  const geometry = new BufferGeometry().setAttribute('position', positions);
  geometry.setIndex(faces(0, 1, 2, 3, 4, 5, 6, 7, 8, 9));
  const profiles = new Profiles();
  profiles.add(3, 6, true);
  profiles.add(6, 12, false);
  profiles.add(15, 18, true);
  profiles.add(18, 27, false);
  const chords = [hub, 2, 4, hub, 6, 9];
  profiles.coarse.push(...chords);
  profiles.register(geometry);
  const select = distantProfile(geometry)!;
  const hull = new Mesh(geometry);
  const draw = (camera: Camera, mesh = hull, height?: number) =>
    select(
      {
        getRenderTarget: () => (height ? { height } : null),
        getDrawingBufferSize: (size: Vector2) => size.set(1000, 1000),
      } as unknown as Parameters<Mesh['onBeforeRender']>[0],
      camera,
      mesh,
      geometry.drawRange,
    );
  return { geometry, hull, draw, faces, chords };
}

it.each([16, 32])(
  'preserves Uint%i indices and keeps retractable rails in distant shadows',
  (bits) => {
    const { geometry, draw, faces, chords } = fixture(bits);
    const index = geometry.index!;
    expect(index.array).toBeInstanceOf(bits === 32 ? Uint32Array : Uint16Array);
    const indices = (camera: Camera) => {
      const { start, count } = draw(camera);
      return [...index.array.subarray(start, start + count)];
    };
    const common = faces(0, 4, 9);
    const rails = faces(1, 5);
    const full = [...faces(2, 3, 6, 7, 8), ...rails, ...common];
    expect(indices(eye(500))).toEqual(full);
    expect(indices(eye(700))).toEqual([...common, ...chords]);
    const shadow = new OrthographicCamera(-700, 700, 700, -700);
    expect(indices(shadow)).toEqual([...rails, ...common, ...chords]);
    shadow.zoom = 2;
    shadow.updateProjectionMatrix();
    expect(indices(shadow)).toEqual(full);
    expect(distantProfile(geometry)).toBeUndefined();
    expect(geometry.index).toBe(index);
  },
);

it('tracks hysteresis independently for each lens and each mirrored hull sharing the index', () => {
  const { draw, geometry, hull } = fixture();
  const port = hull.clone();
  port.scale.x = -1;
  port.updateMatrixWorld();
  const camera = eye(700);
  const far = { start: 21, count: 15 };
  const near = geometry.drawRange;
  expect(draw(camera)).toEqual(far);
  camera.position.z = 600;
  camera.updateMatrixWorld();
  expect(draw(camera, port)).toBe(near);
  expect(draw(eye(600))).toBe(near);
  expect(draw(camera)).toEqual(far);
  camera.position.z = 500;
  camera.updateMatrixWorld();
  expect(draw(camera)).toBe(near);
  camera.position.z = 600;
  camera.updateMatrixWorld();
  expect(draw(camera)).toBe(near);
});

it('uses the closest end of a rotated hull even when its centre is distant', () => {
  const { hull, draw, geometry } = fixture();
  hull.rotation.y = -Math.PI / 2;
  hull.updateMatrixWorld();
  const camera = eye(1100);
  expect(draw(camera)).toBe(geometry.drawRange);
  hull.scale.x = -1;
  hull.updateMatrixWorld();
  expect(draw(camera)).toEqual({ start: 21, count: 15 });
});

it('resolves zoom, target resolution and non-uniform hull scale in projected pixels', () => {
  const { hull, draw, geometry } = fixture();
  const camera = eye(700);
  expect(draw(camera, hull, 2000)).toBe(geometry.drawRange);
  camera.zoom = 2;
  camera.updateProjectionMatrix();
  expect(draw(camera)).toBe(geometry.drawRange);
  expect(draw(camera, hull, 500)).toEqual({ start: 21, count: 15 });
  hull.scale.y = 2;
  hull.updateMatrixWorld();
  expect(draw(camera, hull, 500)).toBe(geometry.drawRange);
});

it('leaves manual ranges and unsupported cameras alone', () => {
  const { draw, geometry } = fixture();
  expect(draw(new Camera())).toBe(geometry.drawRange);
  geometry.setDrawRange(3, 30);
  expect(draw(eye(900))).toEqual({ start: 3, count: 30 });
  geometry.setDrawRange(0, 12);
  expect(draw(eye(900))).toEqual({ start: 0, count: 12 });
});

it('does not repack unmarked or entirely retractable geometry', () => {
  const geometry = new BufferGeometry().setIndex([0, 1, 2]);
  const index = geometry.index;
  const profiles = new Profiles();
  profiles.register(geometry);
  expect(distantProfile(geometry)).toBeUndefined();
  profiles.add(0, 3, true);
  profiles.register(geometry);
  expect(distantProfile(geometry)).toBeUndefined();
  expect(geometry.index).toBe(index);
  expect(geometry.drawRange).toEqual({ start: 0, count: Infinity });
});
