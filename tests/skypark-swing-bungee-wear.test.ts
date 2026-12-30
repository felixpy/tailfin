import { DisposableBag } from '@engine/core/disposable';
import { Vector3 } from 'three/webgpu';
import { it, expect, onTestFinished } from 'vitest';
import { launchZ } from '@/plugins/builtin/skypark/bungee-bed';
import { createFall } from '@/plugins/builtin/skypark/bungee-motion';
import { soleWear } from '@/plugins/builtin/skypark/swing-bungee-wear';
import { liftDoor } from '@/plugins/builtin/skypark/swing-panel';

function pressure({ map, offset, scale }: ReturnType<typeof soleWear>, x: number, y: number) {
  const { data, width, height } = map.image;
  if (!data) throw new Error('Missing contact map');
  const u = Math.floor((offset.x + x * scale.x) * width);
  const v = Math.floor((offset.y + y * scale.y) * height);
  return data[2 * (v * width + u) + 1]!;
}

it.each(['sky-gate', 'corona', 'nadir'] as const)(
  'keeps the pressure on the actual takeoff, lift and wall contacts on %s',
  (id) => {
    const bag = new DisposableBag();
    onTestFinished(() => bag.dispose());
    const ctx = { id, bag };
    const dock = soleWear(ctx, 'dock'),
      lane = soleWear(ctx, 'lane'),
      wall = soleWear(ctx, 'wall');
    expect(pressure(dock, -1.08, liftDoor - 1.16)).toBeGreaterThan(90);
    expect(pressure(dock, 0.55, 1.69)).toBeGreaterThan(90);
    expect(pressure(dock, 0.14, 0.034)).toBeGreaterThan(90);
    expect(pressure(dock, -1.31, 4.09)).toBe(0);
    expect(pressure(lane, 0.22, launchZ)).toBeGreaterThan(90);
    expect(pressure(lane, -0.876, launchZ)).toBe(0);
    const { state, jump, step } = createFall();
    const calm = new Vector3();
    const idle = { pitchAxis: 0, rollAxis: 0, rudderAxis: 0, throttleAxis: 0, level: false };
    jump(2000);
    for (let i = 0; i < 600 && !state.wallKicks; i++) {
      const steps = state.wallSteps;
      step(1 / 120, idle, calm);
      if (state.wallSteps === steps) continue;
      const x = state.position.x - state.wallFoot * 0.161;
      const y = state.wallY + 0.083;
      expect(pressure(wall, x, y)).toBeGreaterThan(105);
      expect(pressure(wall, x, y - 0.49)).toBe(0);
    }
    expect(state.wallSteps).toBe(4);
  },
);
