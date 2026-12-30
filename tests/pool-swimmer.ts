import { characterFor } from '@/gameplay/characters';
import { readFile } from 'node:fs/promises';
import type { LoadedGLB } from '@engine/three/asset-loader';
import { disposeObject3D } from '@engine/three/dispose';
import { Group, type Object3D } from 'three/webgpu';
import { onTestFinished } from 'vitest';
import { fitSleeves } from '@/plugins/sdk/fitted-rig';
import { loungePose } from '@/plugins/sdk/pool/lounge-pose';
import { parseGlb } from '../scripts/parse-glb.mjs';
import { isSkin } from './crew-measurements';

export async function swimmer(path: string = characterFor().swimmer) {
  const scene: Group = await parseGlb(await readFile(`public/assets/plugins/${path}`));
  onTestFinished(() => disposeObject3D(scene));
  const byName = new Map<string, Object3D>();
  scene.traverse((node) => byName.set(node.name, node));
  const model: LoadedGLB = {
    scene,
    byName,
    getNode: (key) => byName.get(key),
    animations: [],
    gltf: {} as LoadedGLB['gltf'],
  };
  const root = new Group();
  root.add(scene);
  fitSleeves(model, true);
  const skin = byName.get('Streamline');
  if (!isSkin(skin)) throw new Error('Missing swim skin');
  const pose = loungePose(model, root);
  onTestFinished(pose.restore);
  return { root, skin, pose, byName, model };
}
