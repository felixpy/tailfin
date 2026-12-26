import { cockpitSeat } from '../../cockpit-seat';
import * as THREE from 'three/webgpu';
import { deckCoating, instrumentCarrier } from '@/avionics/deck-panels';
import { createAirbusDisplays } from '@/avionics/widebody-displays';
import type { FlightTelemetry } from '@/contracts';
import type { Airframe, AssemblyContext } from '../../runtime';
import { createAirbusLandingGear } from './gear';
import { airlinerRig } from './paint';

export async function assemble({
  bag,
  params,
  card,
  loadModel,
}: AssemblyContext<'a350-1000'>): Promise<Airframe> {
  const { scene: root } = await loadModel();
  const body = root.getObjectByName('Airframe');
  const deck = root.getObjectByName('FlightDeck');
  if (!body || !deck) throw new Error('Missing airframe or flight deck');
  const displays = createAirbusDisplays(bag);
  const coatings = new Map<string, THREE.MeshPhysicalNodeMaterial>();
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  for (const group of [body, deck]) {
    group.traverse((mesh) => {
      if (!(mesh instanceof THREE.Mesh)) return;
      mesh.castShadow = mesh.receiveShadow = true;
      if (
        group === deck &&
        mesh.material instanceof THREE.MeshStandardMaterial &&
        ['Seat', 'Leather', 'Glare', 'Grip', 'Panel'].includes(mesh.material.name)
      ) {
        const m = bag.track(mesh.material);
        const coating = coatings.get(m.name) ?? deckCoating(m, bag);
        coatings.set(m.name, coating);
        mesh.material = coating;
        return;
      }
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (!(m instanceof THREE.MeshStandardMaterial)) continue;
        materials.set(m.name, m);
        m.envMapIntensity = group === body ? 0.86 : 0.24;
        if (m.name === 'Panes' || m.name === 'Readout') {
          m.color.set(0x070b0e);
          m.emissiveMap = m.name === 'Panes' ? displays.screen : displays.readout;
          m.emissive.set(0xffffff);
          m.envMapIntensity = 0.055;
        }
        if (m.name === 'Plate' && !m.map) m.map = instrumentCarrier(bag, card.model, card.tag);
        if (m.name === 'Backlit') m.emissive.set(0x978c6a);
        if (m.name === 'Glass' || m.name === 'Skylight') m.side = THREE.DoubleSide;
        if (m.name === 'Glass') m.emissive.set(0xffc37c);
        if (m.name === 'Lamps') m.emissive.set(0xffb45a);
      }
    });
  }
  function requireMaterial(name: string) {
    const material = materials.get(name);
    if (!material) throw new Error(card.model + ' is missing material ' + name);
    return material;
  }
  const panes = requireMaterial('Panes');
  const readout = requireMaterial('Readout');
  const lamps = requireMaterial('Lamps');
  const glass = requireMaterial('Glass');
  const beacon = requireMaterial('Beacon');
  const skin = requireMaterial('Skin');
  const wing = requireMaterial('Wing');
  body.add(createAirbusLandingGear(bag));

  const bounce = bag.track(new THREE.PointLight(0xabcff7, 0.4, 2.3));
  bounce.position.set(-0.47, 1.13, -31.42);
  deck.add(bounce);
  const lamp = bag.track(new THREE.PointLight(0xffcb98, 0.08, 2.6));
  lamp.position.set(-0.26, 1.547, -31.148);
  deck.add(lamp);
  const update = (f: FlightTelemetry, _dt: number, elapsed: number, wet: number) => {
    const inside = params.cameraMode === 'cockpit';
    const daylight = THREE.MathUtils.smoothstep(params.sunElevation, -5, 19);
    deck.visible = inside;
    body.visible = !inside;
    if (inside) {
      displays.update(f, elapsed, params.autopilot);
      panes.emissiveIntensity = 0.46 + 0.75 * daylight;
      readout.emissiveIntensity = 0.6 + 0.76 * daylight;
      lamps.emissiveIntensity = 0.4 + daylight * 0.75;
      lamp.intensity = 0.61 + 0.28 * daylight;
      bounce.intensity = 0.08 + daylight * 0.64;
    } else {
      glass.emissiveIntensity = (1 - daylight) * 0.69;
      beacon.emissiveIntensity = elapsed % 1.28 < 0.105 ? 7 : 0.02;
      skin.roughness = 0.255 - 0.092 * wet;
      wing.roughness = 0.32 - 0.095 * wet;
    }
  };

  return {
    root,
    seat: cockpitSeat(root, 'airbus'),
    exterior: body,
    rig: airlinerRig(card.model, card.tag),
    update,
  };
}
