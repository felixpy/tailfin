import { planarReflection } from '@engine/three/planar-reflection';
import { defocus } from '@/camera/depth-of-field';
import { floorImmersion } from '@/plugins/sdk/pool/shell-bed';
import * as T from 'three/webgpu';
import { expect, it, onTestFinished, vi } from 'vitest';

function initialize(camera: T.PerspectiveCamera | T.OrthographicCamera) {
  camera.coordinateSystem = T.WebGPUCoordinateSystem;
  if (!camera.reversedDepth) Object.defineProperty(camera, 'reversedDepth', { value: true });
  camera.updateProjectionMatrix();
}

it.each([0.035, 0.321])(
  'separates the far ring fascia at a %s m near clip while preserving the focal plane',
  (near) => {
    const camera = new T.PerspectiveCamera(6, 16 / 9, near, 360000);
    camera.coordinateSystem = T.WebGPUCoordinateSystem;
    camera.updateProjectionMatrix();
    const z = (distance: number) => new T.Vector3(0, 0, -distance).project(camera).z;
    expect(Math.fround(z(2075))).toBe(Math.fround(z(2075.12)));
    initialize(camera);
    expect(Math.fround(z(2075))).toBeGreaterThan(Math.fround(z(2075.12)));
    camera.focus = 8;
    const limits = defocus(camera, 2.8, new T.Vector2());
    const blur = (d: number) => T.MathUtils.lerp(limits.x, limits.y, z(d));
    expect(blur(1)).toBeLessThan(0);
    expect(blur(8)).toBeCloseTo(0, 9);
    expect(blur(900)).toBeGreaterThan(0);
  },
);

it.each(['perspective', 'orthographic'])(
  'clips the correct half-space on first and subsequent %s reflections',
  (kind) => {
    const camera =
      kind === 'perspective'
        ? new T.PerspectiveCamera(65, 16 / 9, 0.035, 360000)
        : new T.OrthographicCamera(-4, 4, 3, -3, 0.035, 360000);
    camera.setViewOffset(1920, 1080, 144, 90, 1584, 900);
    initialize(camera);
    const mirror = planarReflection({ bounces: false });
    const scene = new T.Scene();
    const material = new T.MeshBasicMaterial();
    onTestFinished(() => {
      mirror.dispose();
      material.dispose();
    });
    const before = vi.fn<() => void>();
    scene.onBeforeRender = before;
    const { target, reflector } = mirror;
    scene.add(camera, target);
    const eye = reflector.getVirtualCamera(camera) as typeof camera;
    const renderer = {
      getDrawingBufferSize: (v: T.Vector2) => v.set(1440, 810),
      getRenderTarget: () => null,
      setRenderTarget: () => {},
      getMRT: () => null,
      setMRT: () => {},
      coordinateSystem: T.WebGPUCoordinateSystem,
      render() {
        if (!eye.reversedDepth) initialize(eye);
        Reflect.apply(scene.onBeforeRender, scene, [renderer, scene, eye, null]);
      },
    };
    const frame = { camera, scene, material, renderer } as unknown as T.NodeFrame;
    const original = camera.projectionMatrix.clone();
    const immersion: number[] = [];
    for (const sign of [1, -1]) {
      target.rotation.x = (-sign * Math.PI) / 2;
      for (const x of [3.5, 0, -1.82]) {
        camera.position.set(x, sign * 1.6, 0);
        camera.up.set(0, 0, -1);
        camera.lookAt(0, 0, 0);
        scene.updateMatrixWorld();
        reflector.updateBefore(frame);
        const z = (height: number) => new T.Vector3(0, sign * height, 0).project(eye).z;
        expect(z(0)).toBeCloseTo(1, 8);
        expect(z(0.02)).toBeLessThan(1);
        expect(z(0.02)).toBeGreaterThan(0);
        expect(z(-0.02)).toBeGreaterThan(1);
        expect(camera.projectionMatrix).toEqual(original);
        const identity = eye.projectionMatrix.clone().multiply(eye.projectionMatrixInverse);
        identity.elements.forEach((v, i) => expect(v).toBeCloseTo(i % 5 === 0 ? 1 : 0, 8));
        if (kind === 'perspective') immersion.push(floorImmersion(eye, eye.position.y));
        expect(scene.onBeforeRender).toBe(before);
      }
    }
    expect(immersion).toEqual(kind === 'perspective' ? [0, 0, 0, 1, 1, 1] : []);
    expect(before).toHaveBeenCalledTimes(6);
  },
);
