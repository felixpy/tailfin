import { attachJetHeat } from '@/plugins/sdk/jet-heat';
import { cockpitSeat } from '../../cockpit-seat';
import * as THREE from 'three/webgpu';
import { deckCoating } from '@/avionics/deck-panels';
import { createTransportDisplays } from '@/avionics/transport-displays';
import { transportLegends } from '@/avionics/transport-legends';
import type { Airframe, AssemblyContext } from '../../runtime';
import { createAirdrop } from './airdrop';
import { bundleFabric, compressionPad, holdLining } from './cargo-finishes';
import { transportRig } from './paint';
import { bindTransportExterior, glazing } from '../../glazing';
import { engineFinishes, weatherPanels } from './airframe-finishes';
import { fitStatusDisplays } from './instrument-fit';
import { columnMounts, footControls } from '../foot-controls';
import { flightNotes } from './flight-notes';

export async function assemble(context: AssemblyContext<'c-17'>): Promise<Airframe> {
  const { bag, params, card, loadModel } = context;
  const { scene: root, byName } = await loadModel();
  const body = byName.get('Airframe')!;
  const deck = byName.get('FlightDeck')!;
  const template = byName.get('ReliefPallet')!;
  template.visible = false;
  const { glass, cabin } = glazing(bag, context.reflectSky);
  const finishes = new Map<string, THREE.MeshStandardMaterial>();
  engineFinishes(body, bag);
  function updateExterior(elapsed: number, wet: number) {
    cabin.value = 0.073 * (1 - THREE.MathUtils.smoothstep(params.sunElevation, -5, 19));
    finishes.get('Beacon')!.emissiveIntensity = elapsed % 1.28 < 0.105 ? 6 : 0.01;
    finishes.get('Skin')!.roughness = 0.664 - 0.194 * wet;
    finishes.get('Wing')!.roughness = 0.446 - 0.112 * wet;
    finishes.get('Cowl')!.roughness = 0.473 - 0.159 * wet;
  }
  if (context.exteriorOnly) {
    deck.visible = false;
    byName.get('CargoHold')!.visible = false;
    bindTransportExterior(body, glass, 0.69, finishes);
    return {
      root,
      seat: cockpitSeat(root, 'globemaster'),
      exterior: body,
      rig: transportRig(card.tag),
      update(_f, _dt, elapsed, wet) {
        updateExterior(elapsed, wet);
      },
    };
  }
  fitStatusDisplays(byName.get('FlightInstruments')!, bag);
  const instruments = createTransportDisplays(bag, card.tag);
  const coatings = new Map<string, THREE.MeshPhysicalNodeMaterial>();
  root.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh)) return;
    mesh.castShadow = mesh.receiveShadow = true;
    const m: unknown = mesh.material;
    if (!(m instanceof THREE.MeshStandardMaterial)) return;
    if (m.name === 'Glass') {
      if (!finishes.has(m.name)) finishes.set(m.name, bag.track(m));
      mesh.material = glass;
      return;
    }
    if (['Seat', 'Grip', 'Console', 'Case'].includes(m.name)) {
      const coating = coatings.get(m.name) ?? deckCoating(bag.track(m), bag);
      coating.vertexColors = m.vertexColors;
      coatings.set(m.name, coating);
      mesh.material = coating;
      return;
    }
    if (finishes.has(m.name)) return;
    finishes.set(m.name, m);
    m.envMapIntensity = 0.69;
    switch (m.name) {
      case 'CargoLiner':
        m.map = holdLining(bag);
        m.bumpMap = m.map;
        m.bumpScale = 0.009;
        m.emissiveMap = m.map;
        m.emissive.set(0xb5a388);
        m.emissiveIntensity = 0.269;
        break;
      case 'Honeycomb':
        m.map = compressionPad(bag);
        m.bumpMap = m.map;
        m.bumpScale = 0.00091;
        m.color.set(0xffffff);
        break;
      case 'Canvas':
        m.map = bundleFabric(bag);
        m.bumpMap = m.map;
        m.bumpScale = 0.0031;
        m.color.set(0xffffff);
        break;
      case 'Lamp':
        m.emissive.set(0xffdaa2);
        m.emissiveIntensity = 1.96;
        break;
      case 'GreenLamp':
        m.emissive.set(0x6ffa83);
        break;
      case 'Standby':
        m.map = instruments.gauges;
        m.emissive.set(0xffedd2);
        m.emissiveMap = instruments.gauges;
        m.emissiveIntensity = 0.38;
        break;
      case 'SideSheet':
        mesh.material = bag.track(flightNotes(instruments.log, m));
        break;
      case 'Optic':
        m.transparent = true;
        m.opacity = 0.054;
        m.envMapIntensity = 0.36;
        m.depthWrite = false;
        mesh.castShadow = false;
        break;
      case 'Engraving':
        m.map = transportLegends(bag);
        m.emissive.set(0xfff0ce);
        m.emissiveMap = m.map;
        m.emissiveIntensity = 0.19;
        break;
      case 'Combiner':
        m.map = instruments.glass;
        m.alphaTest = 0.18;
        m.alphaToCoverage = true;
        m.emissive.set(0xffffff);
        m.emissiveMap = instruments.glass;
        m.envMapIntensity = 0;
        mesh.castShadow = false;
        break;
      case 'Placards':
        m.map = instruments.plate;
        m.emissive.set(0xffefde);
        m.emissiveMap = m.map;
        m.emissiveIntensity = 0.139;
        break;
      case 'Scope':
      case 'Guidance':
        m.color.set(0x04090b);
        m.emissiveMap = m.name === 'Scope' ? instruments.screen : instruments.guidance;
        m.emissive.set(0xffffff);
        m.envMapIntensity = 0.056;
        break;
    }
  });
  const fill = bag.track(new THREE.PointLight(0xd8ebff, 0.71, 2.53));
  fill.position.set(-0.61, 1.68, -22.735);
  deck.add(fill, footControls(bag, 'globemaster'), columnMounts(bag, 'globemaster', deck));
  const glow = bag.track(new THREE.PointLight(0xffc085, 0.08, 2.14));
  glow.position.set(0.117, 1.47, -23.079);
  deck.add(glow);
  weatherPanels(bag, finishes.get('Skin')!);
  const scope = finishes.get('Scope')!;
  const readout = finishes.get('Guidance')!;
  const combiner = finishes.get('Combiner')!;
  const heat = attachJetHeat(root, bag, 'c-17');
  const action = createAirdrop(root, body, template, bag, context);
  return {
    root,
    seat: cockpitSeat(root, 'globemaster'),
    action,
    exterior: body,
    rig: transportRig(card.tag),
    preparePreview(model) {
      model.getObjectByName('CargoHold')!.visible = false;
      model.getObjectByName('CargoRamp')!.rotation.x = 0;
      model.getObjectByName('AftDoor')!.rotation.x = 0;
      model.traverse((node) => {
        if (node instanceof THREE.Mesh && node.material === glass)
          node.material = finishes.get('Glass')!;
        if (node.name === 'HoldLight' || node.name.startsWith('JackMount')) node.visible = false;
        if (typeof node.userData['retractM'] === 'number') node.visible = false;
        if (node.userData['doorAxis']) node.quaternion.identity();
      });
    },
    update(f, _dt, elapsed, wet) {
      const inside = !action.following && params.cameraMode === 'cockpit';
      deck.visible = inside;
      body.visible = !inside;
      heat(f.throttle, elapsed, params.sunElevation, body.visible);
      if (inside) {
        const sun = THREE.MathUtils.smoothstep(params.sunElevation, -5, 19);
        instruments.update(f, elapsed, params.autopilot, action.status());
        scope.emissiveIntensity = 0.5 + 0.87 * sun;
        combiner.emissiveIntensity = 0.59 + 1.46 * sun;
        readout.emissiveIntensity = 0.49 + 0.66 * sun;
        fill.intensity = 0.092 + 1.12 * sun;
        glow.intensity = 0.171 + 0.132 * sun;
      } else updateExterior(elapsed, wet);
    },
  };
}
