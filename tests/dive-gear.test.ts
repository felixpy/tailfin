import { readFile } from 'node:fs/promises';
import { DisposableBag } from '@engine/core/disposable';
import { disposeObject3D } from '@engine/three/dispose';
import {
  Bone,
  Color,
  Mesh,
  MeshStandardNodeMaterial,
  Raycaster,
  SkinnedMesh,
  UniformNode,
  Vector3,
} from 'three/webgpu';
import { describe, expect, it, onTestFinished } from 'vitest';
import { defaultOutfit } from '@/plugins/sdk';
import { createDiveGear } from '@/plugins/sdk/pool/dive-gear';
import { parseGlb } from '../scripts/parse-glb.mjs';

const isSwimmer = (value: unknown): value is SkinnedMesh => value instanceof SkinnedMesh;
const isBone = (value: unknown): value is Bone => value instanceof Bone;
const isMesh = (value: unknown): value is Mesh => value instanceof Mesh;

async function rig() {
  const root = await parseGlb(await readFile('public/assets/plugins/pool/diver.glb'));
  const bag = new DisposableBag();
  onTestFinished(() => {
    bag.dispose();
    disposeObject3D(root);
  });
  const node = (name: string) => root.getObjectByName(name)!;
  const body = node('Streamline');
  if (!isSwimmer(body)) throw new Error('Swimmer mesh missing');
  const suit = body.material;
  expect(node('Swim_goggles').visible).toBe(true);
  const outfit = { ...defaultOutfit };
  const gear = createDiveGear({ bag, outfit: () => outfit }, root);
  expect(body.material).toBe(suit);
  root.updateMatrixWorld(true);
  body.skeleton.update();
  return { node, root, body, gear, outfit };
}

function dye(mesh: unknown) {
  if (!isMesh(mesh) || !(mesh.material instanceof MeshStandardNodeMaterial))
    throw new Error('Equipment material missing');
  const colors = new Set<string>();
  mesh.material.colorNode?.traverse((node) => {
    if (node instanceof UniformNode && node.value instanceof Color)
      colors.add('#' + node.value.getHexString());
  });
  return [...colors];
}

describe('Freediving equipment on the actual swimmer rig', () => {
  it('swaps out both pool goggles and switches the mask with the view', async () => {
    const { node, gear, outfit } = await rig();
    const mask = node('Low volume mask');
    expect(mask.parent).toBe(node('Helmet'));
    expect(node('Seal').visible).toBe(false);
    expect(node('Swim_goggles').visible).toBe(false);
    const rim = node('Mask rim and pivot buckles'),
      left = node('Left long fin'),
      right = node('Right long fin');
    expect(dye(rim)).toEqual([defaultOutfit.mask]);
    expect(dye(left)).toEqual([defaultOutfit.fins]);
    outfit.mask = '#c1ca31';
    outfit.fins = '#ff909b';
    gear.update(1, 0, 0, true);
    expect(mask.visible).toBe(false);
    expect(left.visible).toBe(true);
    expect(dye(rim)).toEqual([outfit.mask]);
    expect(dye(left)).toEqual([outfit.fins]);
    expect(dye(right)).toEqual([outfit.fins]);
    gear.update(1, 0, 0, false);
    expect(mask.visible).toBe(true);
  });

  it('keeps both lenses above the brow and the silicone pocket clear of the nose', async () => {
    const { node, body } = await rig();
    const head = node('Helmet'),
      ray = new Raycaster();
    for (const x of [-0.032, 0, 0.032]) {
      const target = node(x ? 'Inclined glass lenses' : 'Silicone skirt and split strap');
      ray.ray.origin.set(x, 0.21, x ? 0.104 : 0.062).applyMatrix4(head.matrixWorld);
      ray.ray.direction.set(0, -1, 0).transformDirection(head.matrixWorld);
      const clearance =
        ray.intersectObject(body, false)[0]!.distance -
        ray.intersectObject(target, false)[0]!.distance;
      expect(clearance).toBeGreaterThan(0.003);
      expect(clearance).toBeLessThan(x ? 0.035 : 0.015);
    }
  });

  it('covers the toes of each skinned foot through opposite ankle pitches', async () => {
    const { node, body, root, gear } = await rig();
    const ids = body.geometry.getAttribute('skinIndex'),
      point = new Vector3(),
      ray = new Raycaster();
    for (const side of ['Left', 'Right']) {
      const ankle = node('Ankle' + side[0]);
      if (!isBone(ankle)) throw new Error('Missing ankle');
      const joint = body.skeleton.bones.indexOf(ankle),
        pocket = node(side + ' full-foot pocket');
      expect(pocket.parent).toBe(ankle);
      for (const kick of [-1, 1]) {
        ankle.rotation.x = -0.66 - 0.17 * kick;
        gear.update(1 + kick, kick, -kick, false);
        root.updateMatrixWorld(true);
        body.skeleton.update();
        ray.ray.direction.set(0, 0, 1).transformDirection(ankle.matrixWorld);
        let samples = 0;
        for (let i = 0; i < ids.count; i += 47) {
          if (ids.getX(i) !== joint) continue;
          body.getVertexPosition(i, point);
          ankle.worldToLocal(body.localToWorld(point));
          if (point.y < 0.058) continue;
          ray.ray.origin.copy(point).applyMatrix4(ankle.matrixWorld);
          expect(ray.intersectObject(pocket, false).length).toBeGreaterThan(0);
          samples++;
        }
        expect(samples).toBeGreaterThan(10);
      }
    }
  });

  it('pins the blade socket to the sole while the tip bends under changing drag', async () => {
    const { node, gear } = await rig();
    const left = node('Left long fin'),
      right = node('Right long fin');
    if (!isMesh(left) || !isMesh(right)) throw new Error('Missing blades');
    const sheet = (mesh: Mesh, t: number) => {
      const uv = mesh.geometry.getAttribute('uv'),
        position = mesh.geometry.getAttribute('position');
      const p = new Vector3();
      for (let i = 0; i < uv.count; i++) {
        if (uv.getY(i) === t && uv.getX(i) === 0) return p.fromBufferAttribute(position, i);
      }
      throw new Error('Missing blade centreline');
    };
    const socket = sheet(left, 0),
      tip = sheet(left, 1);
    for (let i = 0; i <= 24; i++) {
      const kick = Math.sin(i / 16);
      gear.update(i / 60, kick, -kick, false);
    }
    expect(sheet(left, 0)).toEqual(socket);
    expect(sheet(left, 1).z - tip.z).toBeGreaterThan(0.06);
    expect(tip.z - sheet(right, 1).z).toBeGreaterThan(0.06);
    for (const blade of [left, right]) {
      expect(sheet(blade, 1).distanceTo(sheet(blade, 0))).toBeCloseTo(0.69, 1);
    }
  });
});
