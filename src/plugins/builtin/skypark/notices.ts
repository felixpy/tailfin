import type { ActionPrompt, LocalizedText } from '@/plugins/sdk';
import type { Exit, JumpPose, Layout } from './spec';

function label(en: string, zh: string, tw: string): LocalizedText {
  return { en, 'zh-CN': zh, 'zh-TW': tw };
}

export const visitDeck = label('Jump deck', '前往跳台', '前往跳台');
const jump = label('Jump', '起跳', '起跳');
const approach = label('Run and jump', '助跑起跳', '助跑起跳');
const running = label('Running up', '助跑中', '助跑中');
const walk = label('WASD move · Shift sprint', 'WASD 移动 · Shift 助跑', 'WASD 移動 · Shift 助跑');
const pad = label(
  'LS move · RS look · L3 sprint',
  'LS 移动 · RS 环顾 · L3 助跑',
  'LS 移動 · RS 環顧 · L3 助跑',
);
const deploy = label('Open canopy', '开伞', '開傘');
const open = label('Opening canopy', '开伞中', '開傘中');
const back = label('Return to aircraft', '返回飞行器', '返回飛行器');
const exit = label('Exit', '出口', '出口');
const jumpType = label('Jump type', '跳伞方式', '跳傘方式');
const soar = label('Wingsuit', '翼装飞行', '翼裝飛行');
const dive = label('Skydive', '自由落体', '自由落體');
const glide = label('Under canopy', '伞降中', '傘降中');

function exitName({ label: name, zh }: Exit) {
  return label(name, zh, zh);
}

export function prompt(
  pose: JumpPose | undefined,
  exits: Layout['exits'],
  selected: 0 | 1,
  altitudeM: number,
  speedMps: number,
  distanceM: number,
  canJump: boolean,
  approaching: boolean,
): ActionPrompt {
  if (!pose) return { label: visitDeck };
  const readings = { altitudeM, speedMps, distanceM };
  switch (pose.phase) {
    case 'deck':
      return {
        label: approaching ? running : canJump ? jump : approach,
        detail: walk,
        gamepadDetail: pad,
        choices: [
          {
            axis: 'roll',
            label: exit,
            options: [exitName(exits[0]), exitName(exits[1])],
            selected,
          },
          {
            axis: 'pitch',
            label: jumpType,
            options: [soar, dive],
            selected: pose.wingsuit ? 0 : 1,
          },
        ],
      };
    case 'flight':
      return { ...readings, label: deploy, detail: pose.wingsuit ? soar : dive };
    case 'opening':
      return { ...readings, label: open };
    case 'canopy':
      return { ...readings, label: glide };
    case 'complete':
      return { label: back };
  }
}
