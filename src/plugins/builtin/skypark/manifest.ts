import { shipNames } from '@/plugins/sdk/orbital-names';
import type { CameraProfile, TailfinPlugin, VehicleSpec } from '@/plugins/sdk';
import { layout as skyGate } from './sky-gate-layout';
import { layout as corona } from './corona-layout';
import { layout as nadir } from './nadir-layout';
import { shipMotion } from './motion';
import type { Layout, ShipId } from './spec';
import { visitDeck } from './notices';

export const loadFlightGear = () => import('./gear-inspection');

function craft(
  id: ShipId,
  formerName: string,
  span: number,
  extent: number,
  layout: Layout,
  exterior: CameraProfile['exterior'],
): VehicleSpec {
  const motion = shipMotion(id);
  return {
    category: 'skypark',
    manufacturer: 'Astra',
    model: shipNames[id].name.en,
    localizedModel: shipNames[id].name,
    prefixWithTag: true,
    tag: shipNames[id].code,
    aliases: [formerName, '翼装', '跳伞', '翼裝', '跳傘', 'wingsuit', 'skydive'],
    span,
    art: 'plugins/skypark/' + id,
    shadowHalfExtentM: extent,
    assets: {
      model: 'plugins/skypark/jumper.glb',
      requiredNodes: ['Pelvis', 'Helmet', 'Chest', 'WristL', 'WristR', 'Suit', 'Visor'],
    },
    motion,
    camera: {
      formationSpanM: 2 * extent,
      inspectExterior: true,
      cockpit: {
        pitchDeg: -8,
        fov: 64,
        shadowHalfExtentM: 7.8,
        lookLeanM: 0.12,
        eyeOffsetM: [0, 0, 0.43],
      },
      wing: { kind: 'wing', opticalZoom: true, ...layout.wing },
      exterior,
    },
    audio: {
      pistonGain: 0,
      turbofans: null,
      cabinGain: 0,
      flapMotor: false,
      cabinCutoffHz: 720,
      cabinResonanceDb: 1.8,
      windRangeKt: motion.cruiseKt,
      windGain: 0.095,
    },
    primary: {
      follow: false,
      label: visitDeck,
      active: { en: 'Opening canopy', 'zh-CN': '开伞中', 'zh-TW': '開傘中' },
    },
    load: async () => {
      const { assemble, loadExposure } = await import('./vehicle');
      const exposure = await loadExposure(id);
      return { createVehicle: (ctx) => assemble({ ...ctx, id, layout }, exposure) };
    },
  };
}

export default {
  apiVersion: 1,
  id: 'skypark',
  riders: {},
  vehicles: {
    'sky-gate': craft('sky-gate', 'Sky Gate', 5000, 6200, skyGate, {
      chase: {
        distance: 1133,
        lead: 409,
        verticalFovDeg: 30.3,
        yawOffset: -2.056,
        pitchOffset: 0.093,
        minAspect: 1.65,
      },
      airToAir: { distance: 857, lead: 0, yawOffset: 0.636, pitchOffset: -0.87, minAspect: 1.76 },
      valley: { distance: 695, lead: 51, minAspect: 1.6 },
    }),
    corona: craft('corona', 'Corona', 3336, 1690, corona, {
      chase: {
        distance: 241,
        lead: -192,
        verticalFovDeg: 34.2,
        yawOffset: 0.224,
        pitchOffset: 0.138,
        minAspect: 1.67,
      },
      airToAir: { distance: 274, lead: -620, yawOffset: 0.51, pitchOffset: -1.97, minAspect: 1.64 },
      valley: { distance: 159, lead: 9, minAspect: 1.57 },
    }),
    nadir: craft('nadir', 'Nadir', 1820, 1390, nadir, {
      chase: {
        distance: 463,
        lead: -107,
        verticalFovDeg: 24.2,
        yawOffset: 0.703,
        pitchOffset: 0.252,
        minAspect: 0.9,
      },
      airToAir: { distance: 378, lead: 145, yawOffset: -0.4, pitchOffset: 0.76, minAspect: 1 },
      valley: { distance: 159, lead: 6, minAspect: 1.1 },
    }),
  },
} as const satisfies TailfinPlugin;
