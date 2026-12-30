import type { TailfinPlugin } from '@/plugins/sdk';
import { liveries } from './liveries';
import { soaring } from './flight';
import { ADULT_SCALE, WINGSPAN_M } from './proportions';

export default {
  apiVersion: 1,
  id: 'wyverns',
  riders: {},
  worldEvents: {
    'ridge-flight': {
      cooldownS: 140,
      encounter({ vehicle, altitudeM, sunElevation, weather, speedMps }) {
        if (
          vehicle !== 'vesper' ||
          speedMps < 100 ||
          altitudeM > 14000 ||
          sunElevation < -5 ||
          weather === 'imc-storm'
        )
          return;
        return {
          vehicle,
          count: 2,
          pattern: 'echelon',
          kind: 'escort',
          rider: null,
          durationS: 62,
        };
      },
    },
  },
  vehicles: {
    vesper: {
      manufacturer: 'Vesper',
      model: 'Wyvern',
      tag: 'VESPER',
      aliases: ['dragon', '巨龙', '飛龍', '龙', '飛竜', 'ドラゴン', '드래곤', 'wyvern', '双足飞龙'],
      span: WINGSPAN_M,
      art: 'plugins/wyverns/vesper',
      covers: {
        pilot: {
          exterior: 'plugins/wyverns/vesper/pilot',
          cockpit: 'plugins/wyverns/vesper/pilot-saddle',
          liveries: {
            rime: {
              exterior: 'plugins/wyverns/vesper/pilot-rime',
              cockpit: 'plugins/wyverns/vesper/pilot-rime-saddle',
            },
            verdigris: {
              exterior: 'plugins/wyverns/vesper/pilot-verdigris',
              cockpit: 'plugins/wyverns/vesper/pilot-verdigris-saddle',
            },
          },
        },
      },
      shadowHalfExtentM: 24 * ADULT_SCALE,
      seat: 'astride',
      liveries,
      assets: {
        model: 'plugins/wyverns/vesper.glb',
        requiredNodes: [
          'Chest',
          'Skull',
          'Mandible',
          'Mouth',
          'Seat',
          'Tack',
          'GripL',
          'GripR',
          'ReinGuideL',
          'ReinGuideR',
          'ReinRingL',
          'ReinRingR',
          'StepL',
          'StepR',
          'HumerusR',
          'HumerusL',
          'CarpusR',
          'CarpusL',
          'Tail13',
          'Sail',
        ],
      },
      motion: soaring,
      camera: {
        formationSpanM: Math.ceil(WINGSPAN_M),
        exterior: {
          chase: {
            distance: 2.72 * ADULT_SCALE,
            lead: 0.866 * ADULT_SCALE,
            minAspect: 1.783,
            yawOffset: -0.298,
            pitchOffset: 0.103,
          },
          airToAir: {
            distance: 3.54 * ADULT_SCALE,
            lead: 1.82 * ADULT_SCALE,
            minAspect: 1.67,
            yawOffset: -0.248,
            pitchOffset: 0.113,
          },
          valley: { distance: 3.44 * ADULT_SCALE, lead: 1.66 * ADULT_SCALE, minAspect: 1.62 },
        },
        cockpit: {
          open: true,
          lookLeanM: 0.214,
          pitchDeg: -19,
          fov: 82,
          shadowHalfExtentM: 11 * ADULT_SCALE,
          eyeOffsetM: [0, 0, 0],
        },
        wing: {
          kind: 'portrait',
          fStop: 2.32,
          zoomLiftM: 0.74,
          eyeM: [2.66, 0.58, -4.024],
          targetM: [0, -0.54, 0.026],
          fov: 25.5,
        },
      },
      audio: {
        pistonGain: 0,
        turbofans: null,
        cabinGain: 0,
        flapMotor: false,
        cabinCutoffHz: 17800,
        cabinResonanceDb: 0,
        windRangeKt: soaring.cruiseKt,
        windGain: 0.32,
      },
      primary: {
        follow: true,
        label: {
          en: 'Breathe fire',
          'zh-CN': '喷火',
          'zh-TW': '噴火',
          ja: '炎を吐く',
          ko: '불 뿜기',
          fr: 'Cracher du feu',
          de: 'Feuer speien',
          es: 'Lanzar fuego',
          'pt-BR': 'Cuspir fogo',
          it: 'Sputa fuoco',
          nl: 'Vuur spuwen',
          pl: 'Ziejący ogień',
          ru: 'Огненное дыхание',
        },
        active: {
          en: 'Breathing fire',
          'zh-CN': '喷火中',
          'zh-TW': '噴火中',
          ja: '炎を吐いています',
          ko: '불 뿜는 중',
          fr: 'Souffle de feu',
          de: 'Feueratem',
          es: 'Lanzando fuego',
          'pt-BR': 'Cuspindo fogo',
          it: 'Soffio di fuoco',
          nl: 'Vuuradem',
          pl: 'Zieje ogniem',
          ru: 'Пламя',
        },
      },
      load: () => import('./vehicle'),
    },
  },
} as const satisfies TailfinPlugin;
