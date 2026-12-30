import {
  BufferGeometry,
  Group,
  Mesh,
  MeshStandardNodeMaterial,
  SkinnedMesh,
  type Object3D,
  type Material,
} from 'three/webgpu';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Model, VehicleContext } from '../index';
import type { Grasp } from '../articulation';
import { prepareSkin } from '../model';
import { dressCrew } from '../surface';
import type { Clothing } from './outfit';
import { flightGear } from './suit';
export const closed: Grasp = {
  fingers: [
    [1.08, 1.13, 0.82],
    [1.13, 1.12, 0.68],
    [1.07, 1.15, 0.84],
    [0.98, 1.12, 0.73],
  ],
  thumb: [-0.22, 0.51, 0.31, -0.87, -0.36],
};

export function copyJumper(ctx: VehicleContext, paint: Clothing): Model {
  const scene = clone(ctx.model.scene) as Group;
  const byName = new Map<string, Object3D>();
  const loose: Object3D[] = [];
  const dressed = new Map<MeshStandardNodeMaterial, MeshStandardNodeMaterial>();
  const copy = (material: Material) => {
    if (!(material instanceof MeshStandardNodeMaterial)) return material.clone();
    const replica = material.clone();
    replica.setupLightingModel = material.setupLightingModel;
    dressed.set(replica, material);
    return replica;
  };
  scene.traverse((node) => {
    if (node.name) byName.set(node.name, node);
    if (node instanceof SkinnedMesh) {
      const mesh: Mesh = node;
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(copy) : copy(mesh.material);
      ctx.bag.track(node.skeleton);
      node.skeleton.pose();
    } else if (node instanceof Mesh) loose.push(node);
  });
  for (const panel of loose) panel.removeFromParent();
  scene.position.set(0, -0.96, 0);
  const model = { ...ctx.model, scene, byName, getNode: (name: string) => byName.get(name) };
  dressCrew({ model, ...(ctx.reflectSky && { reflectSky: ctx.reflectSky }) }, [0.088, 0.17, 0.25]);
  flightGear({ ...ctx, model }, paint);
  for (const [replica, original] of dressed) {
    replica.normalScale.copy(original.normalScale);
    replica.aoNode = original.aoNode;
  }
  scene.traverse((node) => {
    if (!(node instanceof SkinnedMesh)) return;
    const mesh: Mesh = node;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material])
      ctx.bag.track(m);
  });
  prepareSkin(scene);
  return model;
}

export function helmetView(ctx: VehicleContext, model: Model) {
  const covers = ['Visor', 'Shell'].map((name) => model.getNode(name)!);
  const panel = model.getNode('Gasket');
  if (!(panel instanceof SkinnedMesh)) throw new Error('Missing jumper gasket');
  const seal: Mesh = panel;
  const outer = seal.geometry;
  const ix = outer.getIndex()!;
  const skin = outer.getAttribute('skinIndex');
  const head = panel.skeleton.bones.map((b) => b.name === 'Helmet' || b.name === 'Nape');
  const indices: number[] = [];
  for (let i = 0; i < ix.count; i += 3) {
    if (head[skin.getX(ix.getX(i))]) continue;
    indices.push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2));
  }
  const inner = ctx.bag.track(new BufferGeometry());
  for (const [name, attribute] of Object.entries(outer.attributes))
    inner.setAttribute(name, attribute);
  inner.setIndex(indices);
  return (first: boolean) => {
    for (const cover of covers) cover.visible = !first;
    seal.geometry = first ? inner : outer;
  };
}
