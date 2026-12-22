import { cockpitSeat } from '../../cockpit-seat';
import * as THREE from 'three/webgpu';
import type { FlightTelemetry } from '@/contracts';
import type { Airframe, AssemblyContext } from '../../runtime';
import { A350_CLIPS } from './animation';
import { liveryRig, type LiveryImages } from './paint';

export async function assemble({
  bag,
  params,
  card,
  loadModel,
}: AssemblyContext<'a350-1000'>): Promise<Airframe> {
  const { scene: root, animations } = await loadModel();
  const body = root.getObjectByName('Airframe');
  const deck = root.getObjectByName('FlightDeck');
  if (!body || !deck) throw new Error('Missing airframe or flight deck');
  for (const name of A350_CLIPS) {
    if (!animations.some((clip) => clip.name === name))
      throw new Error(card.model + ' is missing clip ' + name);
  }
  // The control binding receives only the root, so the clips travel with it.
  root.animations = [...animations];

  const materials = new Map<string, THREE.MeshStandardMaterial[]>();
  body.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh)) return;
    mesh.castShadow = mesh.receiveShadow = true;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!(m instanceof THREE.MeshStandardMaterial)) continue;
      const list = materials.get(m.name) ?? [];
      if (!list.includes(m)) list.push(m);
      materials.set(m.name, list);
      m.envMapIntensity = 0.86;
    }
  });
  function requireMaterials(name: string) {
    const list = materials.get(name);
    if (!list?.length) throw new Error(card.model + ' is missing material ' + name);
    return list;
  }
  const glass = requireMaterials('Glass');
  const beacon = requireMaterials('Beacon');
  const skin = requireMaterials('Skin');
  const wing = requireMaterials('Wing');
  const gear = requireMaterials('Gear');
  for (const m of glass) m.emissive.set(0xffc37c);
  // The default (house) livery is the one baked into the model.
  const image = (list: THREE.MeshStandardMaterial[]) => {
    const source = list.find((m) => m.map)?.map?.image as CanvasImageSource | undefined;
    if (!source) throw new Error(card.model + ' has no baked texture on ' + list[0]!.name);
    return source;
  };
  const house: LiveryImages = { body: image(skin), wing: image(wing), gear: image(gear) };
  const rig = await liveryRig(house);
  const dry = new Map([...skin, ...wing].map((m) => [m, m.roughness] as const));
  // The model has no flight-deck interior; the cockpit view keeps the airframe in view.
  const hasDeck = deck.children.some((child) => child.name !== 'Pilot_Eye_Anchor');

  const update = (_f: FlightTelemetry, _dt: number, elapsed: number, wet: number) => {
    const inside = params.cameraMode === 'cockpit';
    const daylight = THREE.MathUtils.smoothstep(params.sunElevation, -5, 19);
    deck.visible = inside;
    body.visible = !inside || !hasDeck;
    for (const m of glass) m.emissiveIntensity = (1 - daylight) * 0.69;
    const flash = elapsed % 1.28 < 0.105 ? 7 : 0.02;
    for (const m of beacon) m.emissiveIntensity = flash;
    for (const [m, roughness] of dry) m.roughness = roughness * (1 - 0.35 * wet);
  };
  bag.add(() => root.animations.splice(0));

  return { root, seat: cockpitSeat(root, 'airbus'), exterior: body, rig, update };
}
