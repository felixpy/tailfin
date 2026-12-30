import { Group, Matrix4 } from 'three/webgpu';
import { residence } from '@/plugins/sdk/deck/residence';
import { localized as text } from '@/plugins/sdk/experiences';
import type { ShipContext, ShipId } from './spec';
import { suites, floorMaterial } from './suite-plan';
import { suiteWalk } from './suite-walk';
import { furnishings } from './suite-furnishings';
import { suiteFinish } from './suite-light';
import { prints } from './suite-frames';
import { glazing } from './suite-window';

export const suiteTitles = {
  'sky-gate': text('My sky library', '我的小屋 · 云上书房', '我的小屋 · 雲上書房'),
  corona: text('My sunroom', '我的小屋 · 环庭花房', '我的小屋 · 環庭花房'),
  nadir: text('My observatory', '我的小屋 · 深空观测室', '我的小屋 · 深空觀測室'),
};

export function suiteViews(id: ShipId) {
  const well = id === 'nadir';
  return [
    {
      id: 1,
      label: text('Entrance', '门厅', '門廳'),
      x: -0.132,
      z: 1.41,
      bearing: -0.016,
      pitch: -0.094,
      fov: 66,
    },
    {
      id: 2,
      label: well ? text('Survey glass', '观测窗', '觀測窗') : text('Window seat', '窗边', '窗邊'),
      x: 0.236,
      z: well ? -1.251 : -1.881,
      bearing: 0.065,
      pitch: well ? -1.209 : -0.342,
      fov: 67,
    },
    {
      id: 3,
      label: text('Reading nook', '床边', '床邊'),
      x: 0.51,
      z: -0.817,
      bearing: 1.986,
      pitch: -0.214,
      fov: 56,
    },
    {
      id: 4,
      label: text('Writing desk', '书桌', '書桌'),
      x: 0.548,
      z: 1.488,
      bearing: -1.057,
      pitch: -0.23,
      fov: 58,
    },
  ];
}

function build(ctx: ShipContext) {
  const room = furnishings(ctx, suiteFinish(ctx, suites[ctx.id]));
  glazing(ctx, room);
  prints(ctx, room);
  return room;
}

export function createSuite(
  ctx: ShipContext,
  ship: Group,
  floors: readonly string[] = ['pool', 'wingsuit', 'elevator'],
) {
  const suite = suites[ctx.id];
  return residence(ctx, ship, {
    enter: suiteTitles[ctx.id],
    views: suiteViews(ctx.id),
    floors,
    rest: new Matrix4().makeRotationY(suite.yaw).setPosition(...suite.origin),
    board: suiteWalk(ctx.id),
    floor: (x, z) => floorMaterial(ctx.id, x, z),
    build: (bag) => ({ room: build({ ...ctx, bag }) }),
  });
}
