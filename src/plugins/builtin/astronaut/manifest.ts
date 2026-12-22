import type { TailfinPlugin } from '@/plugins/sdk';
import { bipedJoints } from '@/plugins/sdk/biped-joints';

export default {
  apiVersion: 1,
  id: 'astronaut',
  vehicles: {},
  riders: {
    astronaut: {
      name: {
        en: 'Astronaut',
        'zh-CN': '宇航员',
        'zh-TW': '太空人',
        de: 'Astronaut',
        es: 'Astronauta',
        fr: 'Astronaute',
        it: 'Astronauta',
        ja: '宇宙飛行士',
        ko: '우주비행사',
        nl: 'Astronaut',
        pl: 'Astronauta',
        'pt-BR': 'Astronauta',
        ru: 'Космонавт',
      },
      seats: ['astride'],
      covers: {
        vesper: {
          exterior: 'plugins/astronaut/vesper',
          cockpit: 'plugins/astronaut/vesper-saddle',
          liveries: {
            rime: {
              exterior: 'plugins/astronaut/vesper-rime',
              cockpit: 'plugins/astronaut/vesper-rime-saddle',
            },
            verdigris: {
              exterior: 'plugins/astronaut/vesper-verdigris',
              cockpit: 'plugins/astronaut/vesper-verdigris-saddle',
            },
          },
        },
      },
      assets: { model: 'plugins/astronaut/astronaut.glb', requiredNodes: bipedJoints },
      load: () => import('./rider'),
    },
  },
} as const satisfies TailfinPlugin;
