import { prepareBerthLight } from '@/plugins/sdk/orbital/room-irradiance';
import { Group } from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';
import { board } from '@/plugins/sdk/deck/floor';
import { block } from '@/plugins/sdk/deck/plan';
import { residence } from '@/plugins/sdk/deck/residence';
import { cabinAudio } from './room-audio';
import { createRoom } from './room';
import { createFurniture } from './furniture';
import { enter, leave } from './signs';
const stoolX = 3.34 - 1.082;
const stoolZ = -0.965 - 0.491;
const stoolRadius = 0.242;
export function quartersWalk() {
  const grips = [-1, 1].map((side) => block(-2.123, -0.739 + side * 1.184, 0.03, 0.03, 0.015));
  return board(true, [
    block(stoolX, stoolZ, stoolRadius * 2, stoolRadius * 2, stoolRadius),
    block(2.378, 1.242, 0.748, 0.88, 0.085),
    ...grips,
  ]);
}
const stations = [
  {
    id: 1,
    label: { en: 'Quarters', 'zh-CN': '生活舱', 'zh-TW': '生活艙' },
    x: 0,
    z: 1.56,
    pitch: 0,
    yaw: 0,
    fov: 65,
  },
  {
    id: 2,
    label: { en: 'Earth', 'zh-CN': '地球窗景', 'zh-TW': '地球窗景' },
    x: 0,
    z: -2.55,
    pitch: -0.048,
    yaw: 0,
    fov: 43,
  },
  {
    id: 3,
    label: { en: 'Berth', 'zh-CN': '床侧', 'zh-TW': '床側' },
    x: -0.092,
    z: -0.11,
    pitch: -0.204,
    yaw: 1.334,
    fov: 58,
  },
  {
    id: 4,
    label: { en: 'Workstation', 'zh-CN': '工作台', 'zh-TW': '工作臺' },
    x: 1.15,
    z: 0.03,
    pitch: -0.315,
    yaw: -1.145,
    fov: 55,
  },
] as const;
export function createQuarters(ctx: VehicleContext, ship: Group) {
  return residence(ctx, ship, {
    enter,
    leave,
    views: stations.map(({ yaw, ...v }) => ({ ...v, bearing: yaw })),
    board: quartersWalk(),
    floors: ['dive', 'elevator'],
    audio: cabinAudio,
    build(bag) {
      const options = { ...ctx, bag };
      const advanceLight = prepareBerthLight(options, new URL('./room-light.bin', import.meta.url));
      const furniture = createFurniture(options);
      const shell = createRoom(options, furniture.root);
      const room = new Group();
      room.add(shell.root, furniture.root);
      return {
        room,
        animate(dt: number) {
          advanceLight(dt);
          shell.animate(dt);
        },
      };
    },
  });
}
