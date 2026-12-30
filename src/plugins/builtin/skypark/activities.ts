import type { Group } from 'three/webgpu';
import { createExperiences, localized as text, type Experience } from '@/plugins/sdk/experiences';
import { createElevator } from '@/plugins/sdk/orbital/elevator';
import { createPool } from '@/plugins/sdk/pool/pavilion';
import { createSuite, suiteTitles } from './suite';
import { createSwing } from './swing';
import { createBridgeTour } from './bridge-tour';
import { createPromenade } from './promenade';
import { poolBerths } from './pool-berths';
import { createBungee } from './bungee';
import { createJump } from './jump';
import { jumpSmoke } from './jump-smoke';
import type { ShipContext } from './spec';

export function createPark(ctx: ShipContext, root: Group, exterior?: Group) {
  let suite: ReturnType<typeof createSuite> | undefined;
  let elevator: ReturnType<typeof createElevator> | undefined;
  let bungee: ReturnType<typeof createBungee> | undefined;
  let swing: ReturnType<typeof createSwing> | undefined;
  let pool: ReturnType<typeof createPool> | undefined;
  let promenade: ReturnType<typeof createPromenade> | undefined;
  const bridge = createBridgeTour(ctx, root);
  const jump = createJump(ctx, root, jumpSmoke);
  let falling: Parameters<typeof jump.resumeFall> | undefined;
  const free = text('Open air', '高空运动', '高空運動');
  function drop(wingsuit: boolean): Experience {
    return {
      id: wingsuit ? 'wingsuit' : 'skydive',
      title: wingsuit
        ? text('Wingsuit', '翼装飞行', '翼裝飛行')
        : text('Freefall', '自由落体', '自由落體'),
      description: wingsuit
        ? text(
            'Choose a launch deck. Trade height for distance before opening your canopy.',
            '选择起跳点，沿船体滑翔，在开伞前飞得更远。',
            '選擇起跳點，沿船體滑翔，在開傘前飛得更遠。',
          )
        : text(
            'Step into a vertical dive. Deploy by hand or let the canopy open at 1,000 m above terrain.',
            '从甲板纵身跃下。可手动开伞，距地 1,000 米自动开伞。',
            '從甲板縱身躍下。可手動開傘，距地 1,000 公尺自動開傘。',
          ),
      category: free,
      create: () => jump.action,
      configure: (action) => {
        if (!wingsuit && falling) {
          jump.resumeFall(...falling);
          falling = undefined;
        } else action.choose?.('pitch', wingsuit ? 0 : 1);
      },
      matches: (state) => state.wingsuit === wingsuit,
    };
  }

  const entries: Experience[] = [
    drop(true),
    drop(false),
    {
      id: 'pool',
      title: text('Sky pool', '云海泳池', '雲海泳池'),
      category: text('Aquatics', '水上运动', '水上運動'),
      description: text(
        'Swim out above the clouds. Look down through the glass floor or pause beside the panoramic windows.',
        '走进水中，透过玻璃池底看云海，或沿池畔走到全景窗前。',
        '走進水中，透過玻璃池底看雲海，或沿池畔走到全景窗前。',
      ),
      create: () => (pool ??= createPool(ctx, root, poolBerths[ctx.id])),
    },
    {
      id: 'bungee',
      title: text('Skybound trampoline', '云海弹床', '雲海彈床'),
      category: free,
      description: text(
        'Bounce into a wall run. Tap for an aerial trick or steer away for a free jump.',
        '借床面回弹连续踏墙，腾空时一键做花式，也可以转向自由跳。',
        '借床面回彈連續踏牆，騰空時一鍵做花式，也可以轉向自由跳。',
      ),
      create: () => (bungee ??= createBungee(ctx, root)),
    },
    {
      id: 'swing',
      title: text('Canyon swing', '云峡巨荡', '雲峽巨盪'),
      category: free,
      description: text(
        'Hang, tuck and turn at the crest. Climb onto the bar for a risky catch. Lose your grip and skydive.',
        '悬垂、举腿、顶点转身。站上横杆挑战回落抓杠，失手后转入自由跳伞。',
        '懸垂、舉腿、頂點轉身。站上橫桿挑戰回落抓槓，失手後轉入自由跳傘。',
      ),
      create: () =>
        (swing ??= createSwing(ctx, root, (p, v, release) => {
          falling = [p, v, undefined, release];
        })),
    },
  ];
  if (ctx.id === 'nadir') {
    entries.push({
      id: 'promenade',
      title: text('Promenade', '环塔观光廊', '環塔觀光廊'),
      description: text(
        'Follow the panoramic windows past the lounge to the tea counter above the clouds.',
        '沿全景窗从休息舱走到茶水台，俯瞰脚下的云海。',
        '沿全景窗從休息艙走到茶水臺，俯瞰腳下的雲海。',
      ),
      category: text('On board', '舱内', '艙內'),
      create: () => (promenade ??= createPromenade(ctx, root)),
    });
  }
  entries.push({
    id: 'bridge',
    art: 'bridge-' + ctx.id,
    title: text('Flight deck', '驾驶室', '駕駛室'),
    category: text('On board', '舱内', '艙內'),
    description: text(
      'Explore the flight deck and watch four live exterior cameras on the overhead screen. Take the helm at the center console.',
      '在驾驶室自由走动，用吊屏查看四路实时舷外画面。回到中央操纵台即可继续驾驶。',
      '在駕駛室自由走動，用吊掛螢幕查看四路即時舷外畫面。回到中央操縱台即可繼續駕駛。',
    ),
    create: () => bridge.action,
  });
  const floors = entries.map(({ id }) => id).concat('elevator');
  const home = () => (suite ??= createSuite(ctx, root, floors));
  entries.push(
    {
      id: 'quarters',
      art: 'quarters-' + ctx.id,
      title: suiteTitles[ctx.id],
      category: text('On board', '舱内', '艙內'),
      description: {
        'sky-gate': text(
          'A writing desk, a private berth and an arched window above the clouds.',
          '在书桌旁歇脚，透过拱窗看云海从天阙舷侧掠过。',
          '在書桌旁歇腳，透過拱窗看雲海從天闕舷側掠過。',
        ),
        corona: text(
          'Pause by the tea table and look across the sunlit inner rim.',
          '坐拥环庭景色的花房，茶桌旁是日冕的弧形长窗。',
          '坐擁環庭景色的花房，茶桌旁是日冕的弧形長窗。',
        ),
        nadir: text(
          'Find the brass telescope and walk out over the survey glass.',
          '从望远镜旁走上玻璃观测窗，俯瞰探渊下方的大地。',
          '從望遠鏡旁走上玻璃觀測窗，俯瞰探淵下方的大地。',
        ),
      }[ctx.id],
      create: home,
      matches: (status) => !!status.habitat,
    },
    {
      id: 'elevator',
      title: text('Space elevator', '太空电梯', '太空電梯'),
      category: text('Transfer', '换乘', '轉乘'),
      description: text(
        'Watch the park fall away and Moonwake draw closer from the shuttle window. Step out into your quarters.',
        '透过舷窗看乐园退远、望舒靠近。接驳舱开门后，走进自己的小屋。',
        '透過舷窗看樂園退遠、望舒靠近。接駁艙開門後，走進自己的小屋。',
      ),
      create: () => (elevator ??= createElevator(ctx, root, ctx.id, exterior)),
    },
  );
  return {
    jump,
    bridge,
    sound() {
      if (bridge.action.following) return bridge.sound;
      if (suite?.following) return suite.sound;
      if (elevator?.following) return elevator.sound;
      if (pool?.following) return pool.sound;
      if (bungee?.following) return bungee.sound;
      if (swing?.following) return swing.sound;
      if (promenade?.following) return promenade.sound;
      return undefined;
    },
    action: createExperiences(entries, text('Activities', '空中乐园', '空中樂園')),
  };
}
