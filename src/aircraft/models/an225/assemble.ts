import { cockpitSeat } from '../../cockpit-seat';
import * as THREE from 'three/webgpu';
import { createPaint } from '@engine/three/canvas-texture';
import { deckCoating } from '@/avionics/deck-panels';
import { createMriyaDisplays } from '@/avionics/mriya';
import { glazing } from '../../glazing';
import type { Airframe, AssemblyContext } from '../../runtime';
import { createLaunch } from './launch';
import { mriyaRig, wheelFinish } from './paint';
import { duralumin, heatShield } from './thermal';

export async function assemble(context: AssemblyContext<'an-225'>): Promise<Airframe> {
  const { bag, params, loadModel, card } = context;
  const { scene: root, byName } = await loadModel();
  const body = byName.get('Airframe')!;
  const deck = byName.get('FlightDeck')!;
  const { glass, cabin } = glazing(bag, context.reflectSky, 0.184);
  const dials = createMriyaDisplays(bag, card.tag);
  const wheels = createPaint(512, 512, bag);
  wheelFinish(wheels.ctx);
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const interior = new Map<string, THREE.MeshPhysicalNodeMaterial>();
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const m: unknown = node.material;
    if (!(m instanceof THREE.MeshStandardMaterial)) return;
    node.castShadow = node.receiveShadow = true;
    if (m.name === 'Glass' || m.name === 'Quartz') {
      if (!materials.has(m.name)) materials.set(m.name, bag.track(m));
      node.material = glass;
      return;
    }
    if (['Vinyl', 'Panel', 'Seat', 'Liner', 'Yoke'].includes(m.name)) {
      const coating = interior.get(m.name) ?? deckCoating(bag.track(m), bag);
      coating.vertexColors = m.vertexColors;
      interior.set(m.name, coating);
      node.material = coating;
      return;
    }
    if (materials.has(m.name)) return;
    materials.set(m.name, m);
    m.envMapIntensity = 0.699;
    switch (m.name) {
      case 'Rubber':
      case 'Hub':
        m.color.set(0xffffff);
        m.map = m.bumpMap = wheels.texture;
        m.bumpScale = m.name === 'Rubber' ? 0.006 : 0.002;
        break;
      case 'Skin':
        duralumin(bag, m);
        break;
      case 'Thermal':
      case 'Delta':
      case 'Rudder':
      case 'Belly':
      case 'Blanket':
        heatShield(bag, m);
        break;
      case 'Mat_LandingBeam':
        m.emissive.set(0xffedd6);
        break;
      case 'Placards':
        m.map = dials.placards;
        m.color.set(0xffffff);
        break;
      case 'Gauges':
      case 'Stencils':
        m.map = m.emissiveMap = m.name === 'Gauges' ? dials.gauges : dials.stencils;
        m.emissive.set(0xfff1dc);
        m.color.set(0xffffff);
        m.emissiveIntensity = m.name === 'Gauges' ? 0.485 : 0.16;
        break;
    }
  });
  const key = bag.track(new THREE.PointLight(0xcce8ff, 1, 3.118));
  key.position.set(-0.748, 3.513, -34.459);
  const fill = bag.track(new THREE.PointLight(0xffc791, 0.12, 2.21));
  fill.position.set(0.166, 3.251, -34.427);
  deck.add(key, fill);
  const action = createLaunch(root, body, bag, context);
  const beacon = materials.get('Beacon')!;
  const skin = materials.get('Skin')!;
  const wings = materials.get('Wings')!;
  return {
    root,
    seat: cockpitSeat(root, 'mriya'),
    action,
    exterior: body,
    rig: mriyaRig(card.tag),
    preparePreview(model) {
      model.getObjectByName('Buran')!.visible = true;
      model.traverse((node) => {
        if (node instanceof THREE.Mesh && node.material === glass)
          node.material = materials.get('Glass')!;
        if (
          node instanceof THREE.Mesh &&
          node.material instanceof THREE.MeshStandardMaterial &&
          node.material.name === 'Core'
        )
          node.material = materials.get('Core')!;
        if (typeof node.userData['retractM'] === 'number') node.visible = false;
        if (node.userData['doorAxis'] || node.userData['releaseSide']) node.quaternion.identity();
      });
    },
    update(f, _dt, elapsed, wet) {
      const inside = !action.following && params.cameraMode === 'cockpit';
      deck.visible = inside;
      body.visible = !inside;
      const sun = THREE.MathUtils.smoothstep(params.sunElevation, -5, 24);
      cabin.value = 0.052 * (1 - sun);
      if (inside) {
        dials.update(f, elapsed);
        key.intensity = 0.128 + 1.027 * sun;
        fill.intensity = 0.315 - 0.143 * sun;
      } else {
        beacon.emissiveIntensity = elapsed % 1.238 < 0.126 ? 4.6 : 0.013;
        skin.roughness = 0.559 - wet * 0.179;
        wings.roughness = 0.433 - wet * 0.159;
      }
    },
  };
}
