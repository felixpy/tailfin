import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three/webgpu';
import { DisposableBag } from '@engine/core/disposable';
import type { LoadedGLB, loadCompressedGLB } from '@engine/three/asset-loader';
import {
  createModelLibrary,
  createTextureLibrary,
  type FlightTextureLoader,
} from '@/aircraft/model-library';

function template() {
  const bone = new THREE.Bone();
  bone.name = 'elbow';
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  const geometry = new THREE.BufferGeometry();
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = 'wing';
  mesh.add(bone);
  mesh.bind(new THREE.Skeleton([bone]));
  const scene = new THREE.Group();
  scene.add(mesh, new THREE.Mesh(geometry, [material, material]));
  const byName = new Map<string, THREE.Object3D>([
    ['wing', mesh],
    ['elbow', bone],
  ]);
  const glb: LoadedGLB = {
    scene,
    byName,
    animations: [],
    getNode: (id) => byName.get(id),
    gltf: {} as LoadedGLB['gltf'],
  };
  return { glb, mesh, geometry, material, bone };
}

describe('Flight model library', () => {
  it('leases external maps by color space and frees them on last release', async () => {
    const scope = new DisposableBag(),
      a = new DisposableBag(),
      b = new DisposableBag();
    const load = vi.fn<FlightTextureLoader>((_url, space, bag) => {
      const texture = bag.track(new THREE.Texture());
      texture.colorSpace = space;
      return Promise.resolve(texture);
    });
    const request = createTextureLibrary(scope, load);
    const [left, right, data] = await Promise.all([
      request('fuselage', THREE.SRGBColorSpace, a),
      request('fuselage', THREE.SRGBColorSpace, b),
      request('fuselage', THREE.NoColorSpace, a),
    ]);
    expect(load).toHaveBeenCalledTimes(2);
    expect(left).toBe(right);
    expect(left).not.toBe(data);
    const disposeColor = vi.spyOn(left, 'dispose'),
      disposeData = vi.spyOn(data, 'dispose');
    a.dispose();
    expect(disposeData).toHaveBeenCalledOnce();
    expect(disposeColor).not.toHaveBeenCalled();
    b.dispose();
    expect(disposeColor).toHaveBeenCalledOnce();
    scope.dispose();
    await expect(request('fuselage', THREE.SRGBColorSpace, b)).rejects.toThrow('closed');
  });

  it('leases one asset to independent skeletal rigs and preserves intra-rig material sharing', async () => {
    const { glb, mesh, geometry, material, bone } = template();
    const root = new DisposableBag();
    const load = vi.fn<typeof loadCompressedGLB>((_url, bag) => {
      bag.track(geometry);
      bag.track(material.map!);
      return Promise.resolve(glb);
    });
    const acquire = createModelLibrary(root, load);
    const left = new DisposableBag(),
      right = new DisposableBag();
    const [a, b] = await Promise.all([acquire('one', left), acquire('one', right)]);
    expect(load).toHaveBeenCalledTimes(1);
    const first = a.getNode('wing') as typeof mesh;
    const second = b.getNode('wing') as typeof mesh;
    expect(first.geometry).toBe(second.geometry);
    expect(first.material.map).toBe(material.map);
    expect(a.gltf.scene).toBe(a.scene);
    expect(first.material).not.toBe(second.material);
    expect(
      (a.scene.children[1] as THREE.Mesh<THREE.BufferGeometry, THREE.Material[]>).material[1],
    ).toBe(first.material);
    expect(first.skeleton.bones[0]).toBe(a.byName.get('elbow'));
    first.skeleton.bones[0]!.rotation.x = 1.3;
    first.material.color.set(0xff0000);
    expect(second.skeleton.bones[0]!.rotation.x).toBeCloseTo(0);
    expect(bone.rotation.x).toBe(0);
    expect(second.material.color.getHex()).toBe(0xffffff);
    const free = vi.spyOn(geometry, 'dispose');
    const unbind = vi.spyOn(first.skeleton, 'dispose');
    const local = vi.spyOn(first.material, 'dispose');
    const other = vi.spyOn(second.material, 'dispose');
    left.dispose();
    expect(local).toHaveBeenCalledTimes(1);
    expect(unbind).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    expect(free).not.toHaveBeenCalled();
    right.dispose();
    root.dispose();
    expect(other).toHaveBeenCalledTimes(1);
    expect(free).toHaveBeenCalledTimes(1);
  });

  it('drops a late clone without cancelling another user or caching a failed decode', async () => {
    const scope = new DisposableBag();
    const { glb } = template();
    const load = vi
      .fn<typeof loadCompressedGLB>()
      .mockRejectedValueOnce(new Error('missing'))
      .mockResolvedValue(glb);
    const acquire = createModelLibrary(scope, load);
    const keep = new DisposableBag(),
      abandon = new DisposableBag();
    await expect(acquire('model', keep)).rejects.toThrow('missing');
    const discarded = acquire('model', abandon);
    const kept = acquire('model', keep);
    abandon.dispose();
    await expect(discarded).rejects.toThrow('released');
    expect((await kept).getNode('wing')).toBeDefined();
    expect(load).toHaveBeenCalledTimes(2);
    keep.dispose();
    scope.dispose();
  });
});
