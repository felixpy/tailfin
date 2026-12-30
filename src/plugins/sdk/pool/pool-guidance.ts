import { localized as text } from '../experiences';
import type { ActionPrompt } from '../index';
import type { createDive } from './dive';
import type { platformHall } from './platform-hall';
const padAdjust = text(
  'LS ↑ ↓   Centre the mark    ← →   Balance',
  '左摇杆上下对准中心，左右调整平衡',
  '左搖桿上下對準中心，左右調整平衡',
);
const start = text('Dive', '起跳', '起跳');
const again = text('Back to platform', '返回跳台', '返回跳台');
const adjust = text(
  'W / S   Centre the mark    A / D   Balance',
  'W / S 让标记居中　A / D 调整平衡',
  'W / S 讓標記置中　A / D 調整平衡',
);
export const move = text(
  'WASD move · C dive · R rise / climb out · Shift sprint',
  'WASD 移动 · C 下潜 · R 上浮或上岸 · Shift 加速',
  'WASD 移動 · C 下潛 · R 上浮或上岸 · Shift 加速',
);
export const swimPad = text(
  'LS move · RS look · LT dive · RT rise / climb out',
  'LS 移动 · RS 转头 · LT 下潜 · RT 上浮或上岸',
  'LS 移動 · RS 轉頭 · LT 下潛 · RT 上浮或上岸',
);
export const park = text('Return to ship', '返回飞行器', '返回飛行器');
const walking = text('Walk', '走动', '走動');
const hall = {
  approach: text('Walk to the edge', '走到台沿', '走到台沿'),
  down: text('Pool deck', '下到池畔', '下到池畔'),
  up: text('10 m platform', '升到十米台', '升到十公尺台'),
  visit: text('Viewing gallery', '上观景廊', '上觀景廊'),
  leave: text('Pool deck', '回到池畔', '回到池畔'),
  ride: text('Observation lift', '观景电梯', '觀景電梯'),
  walk: walking,
  jump: start,
};
export function hallPrompt(
  action: ReturnType<ReturnType<typeof platformHall>['action']>,
): ActionPrompt {
  return {
    label: hall[action],
    passive: action === 'walk' || action === 'ride' || action === 'approach',
  };
}

const edge = text('Poolside', '池畔', '池畔');
const deep = text('Glass floor', '玻璃池底', '玻璃池底');
const windowView = text('Panorama', '全景窗', '全景窗');
export const diveViews = [
  { id: 1, label: text('Platform', '十米台', '十米台') },
  { id: 2, label: text('Track', '跟拍', '跟拍') },
  { id: 3, label: edge },
  { id: 4, label: deep },
  { id: 5, label: windowView },
  { id: 6, label: text('Observation lift', '观景电梯', '觀景電梯') },
  { id: 7, label: text('Window seat', '舷窗座席', '舷窗座位') },
  { id: 8, label: text('Platform side', '台侧', '台側') },
];
export const swimViews = [
  { id: 1, label: edge },
  { id: 2, label: text('Swim', '水面', '水面') },
  { id: 3, label: deep },
  { id: 4, label: windowView },
  { id: 5, label: text('Through the water', '水下', '水下') },
  { id: 6, label: text('Above the pool', '池上全景', '池上全景') },
];

export function judging(dive: ReturnType<typeof createDive>): ActionPrompt {
  switch (dive.pose.phase) {
    case 'ready':
      return { label: start, detail: adjust, gamepadDetail: padAdjust };
    case 'flight':
      return {
        label: text('In flight', '腾空', '騰空'),
        detail: adjust,
        gamepadDetail: padAdjust,
        speedMps: dive.speed,
      };
    case 'water':
      return { label: text('Entry', '入水', '入水') };
    case 'finish': {
      const result = dive.score + ' / 100';
      return {
        label: again,
        detail: text(
          result + '   ·   Entry error ' + dive.error + '°   ·   Best ' + dive.best,
          result + '　入水偏角 ' + dive.error + '°　最佳 ' + dive.best,
          result + '　入水偏角 ' + dive.error + '°　最佳 ' + dive.best,
        ),
      };
    }
  }
}
