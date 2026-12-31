import { shipNames } from '@/plugins/sdk/orbital-names';
import type { TailfinPlugin } from '@/plugins/sdk';
import { orbitalMotion } from './motion';
import { enter, leave } from './signs';

export default {
  apiVersion: 1,
  id: 'selene',
  riders: {},
  vehicles: {
    selene: {
      category: 'space',
      manufacturer: 'Astra',
      model: shipNames.selene.name.en,
      localizedModel: shipNames.selene.name,
      prefixWithTag: true,
      tag: shipNames.selene.code,
      aliases: [
        'Selene',
        '轨道飞船',
        '軌道飛船',
        'orbital cruiser',
        '轨道',
        '空间站',
        '太空',
        '公寓',
        '軌道',
        '太空站',
        'orbital',
        'station',
        'quarters',
      ],
      span: 14000,
      shadowHalfExtentM: 16200,
      art: 'plugins/selene/selene',
      assets: { model: 'plugins/selene/capture-collar.glb', requiredNodes: ['CaptureCollar'] },
      motion: orbitalMotion,
      camera: {
        landmarks: false,
        formationSpanM: 30200,
        cockpit: null,
        wing: {
          kind: 'wing',
          opticalZoom: true,
          eyeM: [-390, 172, -14165],
          targetM: [13, 50, -11760],
          fov: 50,
        },
        exterior: {
          chase: {
            distance: 1546,
            lead: 552,
            yawOffset: -1.952,
            pitchOffset: 0.273,
            minAspect: 1.62,
          },
          airToAir: {
            distance: 2560,
            lead: 11630,
            yawOffset: -2.004,
            pitchOffset: 0.342,
            minAspect: 1.51,
          },
          valley: { distance: 1130, lead: 138, minAspect: 1.46 },
        },
      },
      audio: {
        pistonGain: 0,
        turbofans: null,
        cabinGain: 0,
        flapMotor: false,
        cabinCutoffHz: 400,
        cabinResonanceDb: 0,
        windRangeKt: orbitalMotion.cruiseKt,
        windGain: 0,
      },
      primary: { follow: false, label: enter, active: leave },
      load: () => import('./vehicle'),
    },
  },
} as const satisfies TailfinPlugin;
