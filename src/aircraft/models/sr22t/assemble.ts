import { cockpitSeat } from '../../cockpit-seat';
import type { DisposableBag } from '@engine/core/disposable';
import * as THREE from 'three/webgpu';
import { createG1000Avionics } from '@/avionics/g1000-system';
import { ASSET_BASE } from '@/config/constants';
import type { CameraMode } from '@/contracts';
import { configureAircraftMaterials, type ConfiguredAircraftMaterials } from './materials';
import { loadWebPTexture } from '../../texture-loader';
import { isMesh } from '../../mesh';
import type { Airframe, AssemblyContext } from '../../runtime';
import { cirrusRig, prepareCirrusWings } from './paint';
import { createCaps } from './caps';
import { fitCirrusPedals } from '../instrument-clearance';
import { footControls } from '../foot-controls';

function applyAircraftWetnessAndCanopyLook(
  materials: ConfiguredAircraftMaterials,
  cameraMode: CameraMode,
  rainWetness: number,
  sunElevation: number,
): void {
  const isInside = cameraMode === 'cockpit';
  const daylight = THREE.MathUtils.smoothstep(sunElevation, -5, 18) * (1 - 0.25 * rainWetness);
  for (const mat of materials.displays) {
    mat.emissiveIntensity = THREE.MathUtils.lerp(0.45, 1.19, daylight);
  }
  materials.panelBounce.intensity = THREE.MathUtils.lerp(0.009, 0.042, daylight);
  materials.mapLight.intensity = 0.68 * (1 - THREE.MathUtils.smoothstep(sunElevation, -6, 5));
  for (const mat of materials.backlights) {
    mat.emissiveIntensity = THREE.MathUtils.lerp(0.22, 0.54, daylight);
  }
  for (const glass of materials.canopyGlassMaterials) {
    glass.opacity = isInside ? 0.055 : 0.46 + rainWetness * 0.065;
    glass.roughness = 0.078 + rainWetness * 0.085;
    glass.envMapIntensity = isInside ? 0.21 : 0.82;
  }

  for (const mat of materials.fuselagePaintMaterials) {
    mat.roughness = THREE.MathUtils.lerp(1, 0.75, rainWetness);
    if (mat instanceof THREE.MeshPhysicalMaterial) {
      mat.clearcoatRoughness = THREE.MathUtils.lerp(0.17, 0.065, rainWetness);
    }
  }
}

function preparePreview(model: THREE.Object3D, bag: DisposableBag) {
  model.traverse((obj) => {
    if (!isMesh(obj)) return;
    if (
      obj.material instanceof THREE.MeshPhysicalNodeMaterial &&
      obj.material.name === 'Mat_CanopyGlass'
    ) {
      const glass = bag.track(obj.material.clone());
      glass.emissiveNode = null;
      glass.opacity = 0.46;
      glass.envMapIntensity = 0.82;
      obj.material = glass;
    }
    if (!Array.isArray(obj.material) && obj.material.name === 'Mat_PropBlur') obj.visible = false;
    if (!Array.isArray(obj.material) && obj.material.name === 'Mat_PropBlade') {
      const blade = bag.track(obj.material.clone());
      blade.opacity = 1;
      blade.depthWrite = true;
      blade.transparent = false;
      obj.material = blade;
    }
  });
}

export async function assemble(context: AssemblyContext<'sr22t'>): Promise<Airframe> {
  const {
    card,
    bag,
    loadModel,
    params,
    sampleElevation,
    sampleCloudDensity,
    getSatelliteMapSource,
  } = context;
  const { textures } = card.assets;
  const texture = context.loadTexture ?? loadWebPTexture;
  const color = (file: string) => texture(ASSET_BASE + '/' + file, THREE.SRGBColorSpace, bag);
  const data = (file: string) => texture(ASSET_BASE + '/' + file, THREE.NoColorSpace, bag);
  const loadCockpit = () =>
    Promise.all([
      color(textures.cockpitColor),
      data(textures.cockpitNormal),
      data(textures.cockpitArm),
    ]);

  const [{ scene: root }, fuselageColor, fuselageNormal, fuselageArm, propBlur, cockpit] =
    await Promise.all([
      loadModel(),
      color(textures.fuselageColor),
      data(textures.fuselageNormal),
      data(textures.fuselageArm),
      color(textures.propBlur),
      !context.exteriorOnly && params.cameraMode === 'cockpit' ? loadCockpit() : null,
    ]);
  if (bag.isDisposed) throw new Error('Flight closed during cockpit texture load');
  const avionics = context.exteriorOnly
    ? null
    : bag.track(
        createG1000Avionics({
          isAutopilotActive: () => params.autopilot,
          sampleCloudDensity,
          sampleElevation,
        }),
      );
  const pfdTexture = avionics?.pfdTexture ?? null;
  const deck = root.getObjectByName('Cockpit_Interior');
  if (deck && avionics) fitCirrusPedals(deck, bag);
  const mfdTexture = avionics?.mfdTexture ?? null;
  for (const screen of [pfdTexture, mfdTexture]) {
    if (!screen) continue;
    screen.flipY = false;
    screen.needsUpdate = true;
  }
  const materials = configureAircraftMaterials(
    root,
    {
      fuselageColor,
      fuselageNormal,
      fuselageArm,
      propBlur,
      cockpitColor: cockpit?.[0] ?? null,
      cockpitNormal: cockpit?.[1] ?? null,
      cockpitArm: cockpit?.[2] ?? null,
      pfdTexture,
      mfdTexture,
    },
    bag,
    context.exteriorOnly ? undefined : context.reflectSky,
  );
  if (!cockpit && !context.exteriorOnly) {
    void loadCockpit()
      .then((maps) => {
        if (!bag.isDisposed) materials.cockpitAtlas.update(...maps);
      })
      .catch(() => {});
  }
  prepareCirrusWings(root, bag);
  const pedals = deck && avionics ? footControls(bag, 'cirrus') : null;
  if (pedals) {
    pedals.visible = params.cameraMode === 'cockpit';
    deck!.add(pedals);
  }
  if (avionics) {
    root.add(avionics.instrumentFaces);
    materials.displays.push(avionics.instrumentFaces.material);
  }
  const carrier = new THREE.Group();
  carrier.add(root);
  const action = context.exteriorOnly ? undefined : createCaps(carrier, root, bag, sampleElevation);
  return {
    root: carrier,
    ...(action && { action }),
    seat: cockpitSeat(root, 'cirrus'),
    exterior: root,
    rig: cirrusRig(fuselageColor.image as CanvasImageSource, card.model),
    preparePreview,
    activate() {
      if (!avionics) return;
      const source = getSatelliteMapSource();
      if (source) avionics.setSatelliteMapSource?.(source);
    },
    update(telemetry, dt, elapsed, wetness, rain) {
      applyAircraftWetnessAndCanopyLook(
        materials,
        action?.following ? 'chase' : params.cameraMode,
        Math.min(wetness, rain * 1.5),
        params.sunElevation,
      );
      if (pedals) pedals.visible = !action?.following && params.cameraMode === 'cockpit';
      avionics?.update(dt, elapsed, telemetry, params.cameraMode === 'cockpit');
    },
  };
}
