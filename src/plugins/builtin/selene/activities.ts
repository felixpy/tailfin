import type { Group } from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';
import { createExperiences, activitySound, localized as text } from '@/plugins/sdk/experiences';
import { createPool } from '@/plugins/sdk/pool/pavilion';
import { poolBerths } from './ship-drum';
import { createQuarters } from './quarters';
import { createElevator } from '@/plugins/sdk/orbital/elevator';

export function orbitalActivities(ctx: VehicleContext, root: Group, exterior?: Group) {
  const room = createQuarters(ctx, root);
  let pool: ReturnType<typeof createPool> | undefined;
  let elevator: ReturnType<typeof createElevator> | undefined;
  const action = createExperiences(
    [
      {
        id: 'quarters',
        title: text('Observation quarters', '观景生活舱', '觀景生活艙'),
        description: text(
          'Walk from the workbench to the observation port and follow the horizon.',
          '穿过工作区，走到舷窗前，俯瞰地球弧线。',
          '穿過工作區，走到舷窗前，俯瞰地球弧線。',
        ),
        category: text('On board', '舱内', '艙內'),
        create: () => room,
        matches: (status) => !!status.habitat,
      },
      {
        id: 'dive',
        title: text('10 m platform', '十米跳台', '十公尺跳台'),
        description: text(
          'Pick an entry, step to the edge and line up a clean dive with Earth beneath you.',
          '选择跳水动作，走到台沿起跳，调整姿态，垂直入水。',
          '選擇跳水動作，走到臺沿起跳，調整姿態，垂直入水。',
        ),
        category: text('Aquatics', '水上运动', '水上運動'),
        create: () => (pool ??= createPool(ctx, root, undefined, poolBerths)),
      },
      {
        id: 'elevator',
        title: text('Space elevator', '太空电梯', '太空電梯'),
        description: text(
          'Pick a sky park and watch it approach through the shuttle window. The doors open to your quarters.',
          '选择一座空中乐园，看它从云海中逐渐靠近。接驳完成后，开门进入自己的小屋。',
          '選擇一座空中樂園，看它從雲海中逐漸靠近。接駁完成後，開門進入自己的小屋。',
        ),
        category: text('Transfer', '换乘', '轉乘'),
        create: () => (elevator ??= createElevator(ctx, root, undefined, exterior)),
      },
    ],
    text('Activities', '轨道体验', '軌道體驗'),
  );
  return {
    action,
    sound: activitySound(() =>
      elevator?.following ? elevator.sound : pool?.following ? pool.sound : room.sound,
    ),
  };
}
