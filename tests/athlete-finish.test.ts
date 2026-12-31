import { DisposableBag } from '@engine/core/disposable';
import { disposeObject3D } from '@engine/three/dispose';
import { readFile } from 'node:fs/promises';
import {
  Bone,
  Color,
  FrontSide,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  MeshStandardNodeMaterial,
  Skeleton,
  SkinnedMesh,
  UniformNode,
  Vector3,
  type Object3D,
} from 'three/webgpu';
import { expect, it, onTestFinished } from 'vitest';
import { createJumper } from '@/plugins/builtin/skypark/poses';
import { layout } from '@/plugins/builtin/skypark/sky-gate-layout';
import { athleteGrain } from '@/plugins/sdk/athlete-grain';
import { clothing } from '@/plugins/sdk/deck/outfit';
import { flightGear } from '@/plugins/sdk/deck/suit';
import { defaultOutfit, type Model, type VehicleContext } from '@/plugins/sdk';
import { kit } from '@/plugins/sdk/pool/diver-suit';
import { rescueSuit, swimmerFilm } from '@/plugins/sdk/pool/rescue-suit';
import { swimContact } from '@/plugins/sdk/pool/swim-contact';
import { dressCrew } from '@/plugins/sdk/surface';
import { parseGlb } from '../scripts/parse-glb.mjs';

it('shares one mipmapped finish within a flight and releases it when changing craft', () => {
  const a = new DisposableBag(),
    b = new DisposableBag();
  const atlas = athleteGrain(a);
  let disposed = 0;
  atlas.addEventListener('dispose', () => disposed++);
  expect(athleteGrain(a)).toBe(atlas);
  expect(atlas.generateMipmaps).toBe(true);
  const other = athleteGrain(b);
  expect(other).not.toBe(atlas);
  b.dispose();
  expect(disposed).toBe(0);
  a.dispose();
  expect(disposed).toBe(1);
});

it('keeps hand shadows attached through a rebase and a change in hand pose', () => {
  const hand = new Bone(),
    finger = new Bone();
  hand.name = 'WristL';
  finger.name = 'Middle2L';
  hand.add(finger);
  hand.position.set(-0.27, 1.11, 0.24);
  finger.position.set(0, -0.115, 0);
  const matrixWorld = new Matrix4().makeRotationY(1.37).setPosition(-2701, 10491, 63);
  const skeleton = new Skeleton([hand, finger]);
  onTestFinished(() => skeleton.dispose());
  const contact = swimContact({ matrixWorld, skeleton });
  const anchors = new Set<Vector3>();
  contact.exposure.traverse((node) => {
    if (node instanceof UniformNode && node.value instanceof Vector3) anchors.add(node.value);
  });
  const distance = (target: Vector3) =>
    Math.min(...Array.from(anchors, (p) => p.distanceTo(target)));
  function advance() {
    hand.updateMatrixWorld(true);
    hand.matrixWorld.premultiply(matrixWorld);
    finger.matrixWorld.premultiply(matrixWorld);
    contact.update();
  }
  advance();
  expect(distance(hand.position)).toBeLessThan(1e-9);
  const start = hand.position.clone().add(finger.position);
  expect(distance(start)).toBeLessThan(1e-9);
  matrixWorld.setPosition(15024, -71, 1092);
  hand.rotation.x = Math.PI / 2;
  advance();
  expect(distance(hand.position)).toBeLessThan(1e-9);
  expect(distance(start)).toBeGreaterThan(0.1);
  expect(distance(hand.position.clone().add(new Vector3(0, 0, -0.115)))).toBeLessThan(1e-9);
});

const isSkinned = (value: unknown): value is SkinnedMesh => value instanceof SkinnedMesh;
const isMesh = (value: unknown): value is Mesh => value instanceof Mesh;

async function rig(path: string) {
  const scene = await parseGlb(await readFile('public/assets/plugins/' + path));
  const bag = new DisposableBag();
  onTestFinished(() => {
    bag.dispose();
    disposeObject3D(scene);
  });
  const byName = new Map<string, Object3D>();
  scene.traverse((node) => byName.set(node.name, node));
  const model: Model = {
    scene,
    byName,
    getNode: (id) => byName.get(id),
    animations: [],
    gltf: {} as Model['gltf'],
  };
  const outfit = { ...defaultOutfit };
  const ctx: VehicleContext = {
    model,
    bag,
    id: 'sky-gate',
    outfit: () => outfit,
    lighting: { sunElevation: 21, sunAzimuth: 30 },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
  };
  return { byName, bag, model, ctx, outfit };
}

it('keeps live dyes, eight jumper attributes and authored normal maps under fibre relief', async () => {
  const { byName, bag, model, ctx, outfit } = await rig('skypark/jumper.glb');
  const parts = ['Harness', 'Suit', 'Gloves', 'Shell'].map((name) => {
    const skin = byName.get(name);
    if (!isSkinned(skin) || !(skin.material instanceof MeshStandardMaterial)) throw Error(name);
    return { skin, normal: skin.material.normalMap };
  });
  dressCrew({ model, bag }, [0.088, 0.17, 0.25]);
  const paint = clothing(ctx);
  flightGear(ctx, paint);
  outfit.suit = '#4677ff';
  paint.update();
  const colours = new Set<string>();
  for (const { skin, normal } of parts) {
    if (!(skin.material instanceof MeshStandardNodeMaterial)) throw Error(skin.name);
    expect(Object.keys(skin.geometry.attributes)).toHaveLength(8);
    expect(skin.material.normalMap).toBe(normal);
    expect(skin.material.normalNode).toBeTruthy();
    expect(skin.material.roughnessNode).toBeTruthy();
    expect(skin.material.aoNode).toBeTruthy();
    if (skin.name === 'Suit')
      skin.material.colorNode?.traverse((node) => {
        if (node instanceof UniformNode && node.value instanceof Color)
          colours.add('#' + node.value.getHexString());
      });
  }
  expect(colours).toContain(outfit.suit);
});

it('deflates both skins flush on deck and confines inflated cells to the span between seams', async () => {
  const { ctx } = await rig('skypark/jumper.glb');
  const actor = createJumper({ ...ctx, id: 'sky-gate', layout });
  const measure = (name: string) => {
    const part = actor.root.getObjectByName(name);
    if (!isMesh(part) || Array.isArray(part.material)) throw Error(name);
    expect(part.material.side).toBe(FrontSide);
    const points = part.geometry.getAttribute('position');
    const pattern = part.geometry.getAttribute('uv1');
    const count = points.count / 2;
    let body = 0,
      seam = 0;
    for (let i = 0; i < count; i++) {
      const width = Math.abs(points.getY(i) - points.getY(i + count));
      const t = pattern.getX(i);
      if (!t || !pattern.getY(i) || (name === 'Leg wing' && t === 1)) seam = Math.max(seam, width);
      body = Math.max(body, width);
    }
    return { body, seam };
  };
  const state = { wingsuit: true, time: 4, deployment: 0, pitch: -0.3, turn: 0, brake: 0, dt: 0.4 };
  const names = ['Left arm wing', 'Right arm wing', 'Leg wing'];
  actor.animate({ ...state, phase: 'deck' });
  for (const name of names) expect(measure(name).body).toBe(0);
  actor.animate({ ...state, phase: 'flight' });
  for (const name of names) {
    const { body, seam } = measure(name);
    expect(body).toBeGreaterThan(0.067);
    expect(seam).toBeLessThan(0.009);
  }
});

it('dries the skin, hair and fabric together without sharing the film with the next swimmer', async () => {
  const { byName, model, ctx } = await rig('pool/ronan.glb');
  const wet = rescueSuit(model, ctx);
  const body = byName.get('Streamline');
  if (!isSkinned(body) || !(body.material instanceof MeshStandardNodeMaterial))
    throw Error('Missing rescue suit');
  const film = swimmerFilm(body.material);
  for (const channel of [body.material.colorNode, body.material.roughnessNode, film]) {
    let linked = false;
    channel?.traverse((node) => {
      if (node === wet) linked = true;
    });
    expect(linked).toBe(true);
  }
  const other = new MeshStandardNodeMaterial();
  expect(swimmerFilm(other)).not.toBe(film);
  other.dispose();
});

it.each([false, true])(
  'links both colour and roughness to the same wetness control (freedive=%s)',
  async (freedive) => {
    const { byName, model, ctx } = await rig('pool/diver.glb');
    const wet = kit(model, ctx, freedive);
    const body = byName.get('Streamline');
    if (!isSkinned(body) || !(body.material instanceof MeshStandardNodeMaterial))
      throw Error('Missing Streamline suit');
    const { colorNode, roughnessNode } = body.material;
    for (const channel of [colorNode, roughnessNode]) {
      let linked = false;
      channel?.traverse((node) => {
        if (node === wet) linked = true;
      });
      expect(linked).toBe(true);
    }
  },
);
