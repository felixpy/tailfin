import { DisposableBag } from '@engine/core/disposable';
import {
  Box3,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  type Object3D,
  PerspectiveCamera,
  Vector3,
} from 'three/webgpu';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createChaseOrbit } from '@/camera/chase-orbit';
import skypark from '@/plugins/builtin/skypark/manifest';
import type { Ship, ShipContext, ShipId } from '@/plugins/builtin/skypark/spec';
import type { Model } from '@/plugins/sdk';
import { indexStaticRaycasts } from './static-raycasts';

type Source = Pick<ShipContext, 'id' | 'layout'> & { build(ctx: ShipContext): Ship };

export function useStaticShip({ id, layout, build }: Source, lighting: ShipContext['lighting']) {
  const bag = new DisposableBag();
  let fixture: { ctx: ShipContext; exterior: Group } | undefined;
  beforeAll(() => {
    const ctx: ShipContext = {
      id,
      layout,
      bag,
      lighting,
      model: {
        scene: new Group(),
        animations: [],
        gltf: {} as Model['gltf'],
        getNode: () => undefined,
        byName: new Map(),
      },
      sampleElevation: () => 0,
      reduceFlashes: () => true,
    };
    const { exterior } = build(ctx);
    exterior.updateMatrixWorld(true);
    indexStaticRaycasts(exterior);
    fixture = { ctx, exterior };
  });
  afterAll(() => {
    fixture = undefined;
    bag.dispose();
  });
  return () => fixture!;
}

function isMesh(node: Object3D): node is Mesh {
  return node instanceof Mesh;
}

export function projectedHull(root: Object3D, camera: PerspectiveCamera) {
  const view = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const base = new Matrix4();
  const matrix = new Matrix4();
  const point = new Vector3();
  const bounds = new Box3();
  root.traverseVisible((node) => {
    if (!isMesh(node)) return;
    const position = node.geometry.getAttribute('position');
    base.multiplyMatrices(view, node.matrixWorld);
    const batch = node instanceof InstancedMesh ? node : undefined;
    for (let i = 0; i < (batch?.count ?? 1); i++) {
      if (batch) {
        batch.getMatrixAt(i, matrix);
        matrix.premultiply(base);
      } else matrix.copy(base);
      for (let j = 0; j < position.count; j++)
        bounds.expandByPoint(point.fromBufferAttribute(position, j).applyMatrix4(matrix));
    }
  });
  return bounds;
}

export function checkChaseFraming(id: ShipId, exterior: () => Object3D) {
  it.each([
    [1440, 700],
    [1440, 810],
    [820, 700],
  ] as const)('frames the hull above the navigation notice at %i × %i', (width, height) => {
    const profile = skypark.vehicles[id].camera;
    const camera = new PerspectiveCamera(46, width / height, 1, 360000);
    const focus = new Vector3();
    camera.fov = createChaseOrbit(profile).update(
      { profile, camera, dt: 0, yawRad: 0, pitchRad: 0, bankRightRad: 0 },
      true,
      camera.position,
      focus,
    );
    camera.lookAt(focus);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const { min, max } = projectedHull(exterior(), camera);
    const notice = 44 + 74 + height * 0.037;
    expect(((1 + min.y) * height) / 2).toBeGreaterThan(notice + 12);
    expect(((1 - max.y) * height) / 2).toBeGreaterThan(24);
    expect(((1 - Math.max(-min.x, max.x)) * width) / 2).toBeGreaterThan(24);
    const span = id === 'nadir' ? max.y - min.y : max.x - min.x;
    expect(span / 2).toBeGreaterThan({ 'sky-gate': 0.5, corona: 0.72, nadir: 0.67 }[id]);
  });
}
