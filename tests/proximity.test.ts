import { DisposableBag } from '@engine/core/disposable';
import {
  BoxGeometry,
  InstancedMesh,
  LOD,
  Matrix4,
  MeshBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  Vector3,
} from 'three/webgpu';
import { expect, it } from 'vitest';
import { proximity } from '@/plugins/builtin/skypark/proximity';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';

function fixture() {
  const bag = new DisposableBag();
  const geometry = bag.track(new BoxGeometry(0.3, 0.1, 1).translate(0.5, 1.2, 2));
  const material = bag.track(new MeshBasicMaterial());
  const start = new Matrix4().makeRotationY(0.61).setPosition(2311, 18, -4118);
  const placements = [0, 8, 16, 24, 1010, 1018].map((x) =>
    start.clone().multiply(new Matrix4().makeTranslation(x, 0, 0)),
  );
  const banks = proximity(
    { bag } as ShipContext,
    'Handles',
    geometry,
    material,
    placements,
    100,
    3,
  );
  banks.updateMatrixWorld();
  return { banks, placements, geometry, bag, material };
}

it('reuses the same buffer while retaining each handle’s installed coordinates and conservative bounds', () => {
  const { banks, placements, geometry, bag, material } = fixture();
  try {
    expect(banks.children).toHaveLength(3);
    let k = 0;
    for (const bank of banks.children) {
      expect(bank).toBeInstanceOf(LOD);
      const mesh = bank.children[0] as InstancedMesh;
      expect(mesh.geometry).toBe(geometry);
      expect(Reflect.get(mesh, 'instanceCell')).toBeUndefined();
      expect(mesh.material).toBe(material);
      expect(mesh.visible).toBe(false);
      expect(mesh.castShadow).toBe(false);
      expect(mesh.receiveShadow).toBe(true);
      expect(new Raycaster().intersectObject(mesh)).toEqual([]);
      for (let j = 0; j < mesh.count; j++) {
        const local = new Matrix4();
        mesh.getMatrixAt(j, local);
        const relative = geometry.boundingSphere!.clone().applyMatrix4(local);
        expect(relative.center.length() + relative.radius).toBeLessThanOrEqual(
          mesh.boundingSphere!.radius + 1e-5,
        );
        const expected = placements[k++]!;
        const position = new Vector3(0.33, 0.3, 0.4);
        expect(
          position
            .clone()
            .applyMatrix4(expected)
            .distanceTo(position.applyMatrix4(local).applyMatrix4(mesh.matrixWorld)),
        ).toBeLessThan(0.000005);
      }
    }
    expect(k).toBe(placements.length);
    expect(() => proximity({ bag } as ShipContext, 'x', geometry, material, [], 100, 0)).toThrow(
      RangeError,
    );
  } finally {
    bag.dispose();
  }
});

it('changes only visibility per lens and recovers it on mirrored and cloned hulls', () => {
  const { banks, bag } = fixture();
  try {
    banks.scale.x = -1;
    const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 8500);
    for (const hull of [banks, banks.clone()]) {
      hull.updateMatrixWorld();
      const bank = hull.children[0]! as LOD;
      const anchor = new Vector3().setFromMatrixPosition(bank.matrixWorld);
      const mesh = bank.children[0] as InstancedMesh;
      const version = mesh.instanceMatrix.version;
      const test = (metres: number, visible: boolean, zoom = 1) => {
        camera.position.copy(anchor);
        camera.position.z += metres + mesh.boundingSphere!.radius;
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        bank.update(camera);
        expect(mesh.visible).toBe(visible);
      };
      test(102, false);
      test(98, true);
      test(102, true);
      test(108, false);
      test(328, true, 4);
      test(328, false);
      expect(mesh.instanceMatrix.version).toBe(version);
    }
  } finally {
    bag.dispose();
  }
});
