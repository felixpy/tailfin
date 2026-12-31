import { cockpitSeat } from '../../cockpit-seat';
import * as THREE from 'three/webgpu';
import { deckCoating, instrumentCarrier } from '@/avionics/deck-panels';
import { createAirbusDisplays } from '@/avionics/widebody-displays';
import type { FlightTelemetry } from '@/contracts';
import type { Airframe, AssemblyContext } from '../../runtime';
import { glazing } from '../../glazing';
import { isMesh } from '../../mesh';
import { fitAirbusGlareshield } from '../instrument-clearance';
import { createAirbusLandingGear } from './gear';
import { trentSurfaces } from './trent';
import { cabinLights, seatPorts } from './ports';
import { airlinerFinish, airlinerRig } from './paint';
import { attachJetHeat } from '@/plugins/sdk/jet-heat';
import { passengerSequence } from './passenger';
import { wingFlex } from './wing-flex';
import { footwells, rudderPedals, tableEdges } from './flight-deck';
import { airbusConsole } from './kccu';

export async function assemble({
  bag,
  params,
  card,
  loadModel,
  sampleElevation,
  exteriorOnly,
  reflectSky,
}: AssemblyContext<'a350-1000'>): Promise<Airframe> {
  const { scene: root } = await loadModel();
  const body = root.getObjectByName('Airframe');
  const deck = root.getObjectByName('FlightDeck');
  if (!body || !deck) throw new Error('Missing airframe or flight deck');
  const displays = exteriorOnly ? null : createAirbusDisplays(bag);
  if (displays) fitAirbusGlareshield(deck, bag);
  const coatings = new Map<string, THREE.MeshPhysicalNodeMaterial>();
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  trentSurfaces(body, bag);
  const windshield = displays && reflectSky ? glazing(bag, reflectSky, 0.134) : undefined;
  let windows: THREE.MeshStandardNodeMaterial | undefined;
  if (windshield) windshield.glass.side = THREE.DoubleSide;
  for (const group of displays ? [body, deck] : [body]) {
    group.traverse((mesh) => {
      if (!isMesh(mesh)) return;
      mesh.castShadow = mesh.receiveShadow = !exteriorOnly;
      if (
        group === deck &&
        mesh.material instanceof THREE.MeshStandardMaterial &&
        ['Seat', 'Leather', 'Glare', 'Grip', 'Panel'].includes(mesh.material.name)
      ) {
        const m = bag.track(mesh.material);
        const coating = coatings.get(m.name) ?? deckCoating(m, bag);
        if (m.name === 'Glare' && !coatings.has(m.name)) footwells(coating);
        coatings.set(m.name, coating);
        mesh.material = coating;
        return;
      }
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (!(m instanceof THREE.MeshStandardMaterial)) continue;
        materials.set(m.name, m);
        m.envMapIntensity = group === body ? 0.86 : 0.24;
        if (displays && (m.name === 'Panes' || m.name === 'Readout')) {
          m.color.set(0x070b0e);
          m.emissiveMap = m.name === 'Panes' ? displays.screen : displays.readout;
          m.emissive.set(0xffffff);
          m.envMapIntensity = 0.055;
        }
        if (m.name === 'Plate' && !m.map) {
          const plate = instrumentCarrier(bag, card.model, card.tag);
          tableEdges(plate);
          m.map = plate;
        }
        if (m.name === 'Backlit') m.emissive.set(0x978c6a);
        if (m.name === 'Glass' || m.name === 'Skylight') m.side = THREE.DoubleSide;
        if (m.name === 'Glass') {
          windows = cabinLights(mesh, m, bag, displays ? reflectSky : undefined);
          if (windows) mesh.material = windows;
        }
        if (
          mesh.parent?.name === 'Doors_windows_and_ports' &&
          (m.name === 'Inlay' || m.name === 'Vane')
        )
          seatPorts(mesh, m.name, bag);
        if (m.name === 'Skylight' && windshield) mesh.material = windshield.glass;
        if (m.name === 'Lamps') m.emissive.set(0xffb45a);
      }
    });
  }
  function requireMaterial(name: string) {
    const material = materials.get(name);
    if (!material) throw new Error(card.model + ' is missing material ' + name);
    return material;
  }
  const glass = requireMaterial('Glass');
  const beacon = requireMaterial('Beacon');
  const skin = requireMaterial('Skin');
  const wing = requireMaterial('Wing');
  const cowling = requireMaterial('Nacelle');
  if (displays) airlinerFinish(bag, skin);
  const updateExterior = (_f: FlightTelemetry, _dt: number, elapsed: number, wet: number) => {
    const daylight = THREE.MathUtils.smoothstep(params.sunElevation, -5, 19);
    glass.emissiveIntensity = 0.014 + (1 - daylight) * 0.86;
    if (windows) windows.emissiveIntensity = glass.emissiveIntensity;
    if (windshield) windshield.cabin.value = (1 - daylight) * 0.025;
    beacon.emissiveIntensity = elapsed % 1.28 < 0.105 ? 7 : 0.02;
    skin.roughness = (displays ? 0.399 : 0.35) - 0.12 * wet;
    wing.roughness = 0.32 - 0.095 * wet;
    cowling.roughness = 0.31 - 0.105 * wet;
  };
  const frame = {
    root,
    seat: cockpitSeat(root, 'airbus'),
    exterior: body,
    rig: airlinerRig(card.model, card.tag),
  };
  if (!displays) {
    deck.visible = false;
    return { ...frame, update: updateExterior };
  }
  const heat = attachJetHeat(root, bag, 'a350-1000');
  const { action, atmosphere, preparePreview } = passengerSequence(
    root,
    body,
    bag,
    params,
    sampleElevation,
  );
  const flex = wingFlex(body, bag);
  const panes = requireMaterial('Panes');
  const readout = requireMaterial('Readout');
  const lamps = requireMaterial('Lamps');
  body.add(createAirbusLandingGear(bag));
  deck.add(rudderPedals(bag));
  airbusConsole(deck, bag);

  const bounce = bag.track(new THREE.PointLight(0xabcff7, 0.4, 2.3));
  bounce.position.set(-0.47, 1.13, -31.42);
  deck.add(bounce);
  const lamp = bag.track(new THREE.PointLight(0xffcb98, 0.08, 2.6));
  lamp.position.set(-0.26, 1.547, -31.148);
  deck.add(lamp);
  const update = (f: FlightTelemetry, dt: number, elapsed: number, wet: number) => {
    const inside = !action.following && params.cameraMode === 'cockpit';
    deck.visible = inside;
    body.visible = !inside;
    heat(f.throttle, elapsed, params.sunElevation, body.visible);
    flex(f, dt, elapsed);
    atmosphere(f, dt);
    if (inside) {
      const daylight = THREE.MathUtils.smoothstep(params.sunElevation, -5, 19);
      displays.update(f, elapsed, params.autopilot);
      panes.emissiveIntensity = 0.46 + 0.75 * daylight;
      readout.emissiveIntensity = 0.6 + 0.76 * daylight;
      lamps.emissiveIntensity = 0.4 + daylight * 0.75;
      lamp.intensity = 0.61 + 0.28 * daylight;
      bounce.intensity = 0.08 + daylight * 0.64;
    } else updateExterior(f, dt, elapsed, wet);
  };

  return {
    ...frame,
    update,
    action,
    preparePreview(model) {
      preparePreview(model);
      if (windshield || windows)
        model.traverse((mesh) => {
          if (!isMesh(mesh)) return;
          if (mesh.material === windshield?.glass) mesh.material = requireMaterial('Skylight');
          if (mesh.material === windows) mesh.material = glass;
        });
    },
  };
}
