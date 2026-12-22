import { readFile } from 'node:fs/promises';
import { it, expect } from 'vitest';
import { Vector3, type Object3D } from 'three/webgpu';
import { DisposableBag } from '@engine/core/disposable';
import type { LoadedGLB } from '@engine/three/asset-loader';
import { disposeObject3D } from '@engine/three/dispose';
import { ASSET_BASE } from '@/config/constants';
import { riders } from '@/config/fleet.catalog';
import { cockpitSeat } from '@/aircraft/cockpit-seat';
import { AIRCRAFT_MODULES } from '@/aircraft/registry';
import type { VehiclePose } from '@/plugins/sdk';
import { parseGlb } from '../scripts/parse-glb.mjs';
import { loadTestModel } from './glb';

const aircraft = [
  ['sr22t', 'cirrus'],
  ['a350-1000', 'airbus'],
  ['c-17', 'globemaster'],
  ['an-225', 'mriya'],
] as const;
const world = (node: Object3D) => node.getWorldPosition(new Vector3());

it.for(aircraft)(
  'fits controls and returns from waving in %s',
  async ([id, profile], { onTestFinished }) => {
    const bag = new DisposableBag();
    onTestFinished(() => bag.dispose());
    const plane = await loadTestModel(id);
    bag.add(() => disposeObject3D(plane));
    const seat = cockpitSeat(plane, profile);
    const move = AIRCRAFT_MODULES[id].bindControls(plane);
    plane.position.set(64, 4800, -701);
    plane.rotation.set(0.14, 1.08, -0.63);
    for (const key of ['robot', 'pilot'] as const) {
      const spec = riders[key];
      const { createRider } = await spec.load();
      const scene = await parseGlb(await readFile('public' + ASSET_BASE + '/' + spec.assets.model));
      bag.add(() => disposeObject3D(scene));
      const byName = new Map<string, Object3D>();
      scene.traverse((node) => byName.set(node.name, node));
      const model = {
        scene,
        byName,
        animations: [],
        getNode: (name: string) => byName.get(name),
        gltf: {} as LoadedGLB['gltf'],
      };
      const instance = createRider({ id: key, model, bag, seat, seatType: 'cockpit' });
      seat.anchor.add(instance.root);
      instance.mount?.();
      const position = (name: string) => world(byName.get(name)!);
      const worst = [0, 0, 0, 0];
      let high = 0;
      const wrist = byName.get('WristR')!;
      let last = world(wrist);
      let step = 0;
      for (let i = 0; i <= 240; i++) {
        const elapsed = i / 60;
        const phase = elapsed * Math.PI;
        const roll = Math.sin(phase);
        const pitch = Math.cos(phase);
        const throttle = (Math.sin(elapsed * 2.5) + 1) * 0.5;
        const progress = (i - 60) / 120;
        const motion: VehiclePose = {
          cameraMode: 'cockpit',
          weather: 'golden-cumulus',
          dt: 1 / 60,
          elapsed,
          speedMps: 144,
          verticalSpeedMps: 23,
          pitchRad: 0.21,
          bankRightRad: 0.58 * roll,
          throttle,
          roll,
          pitch,
          yaw: 0,
          cycle: undefined,
          ...(progress >= 0 && progress < 1 && { greeting: { progress, bearingRad: 0.12 } }),
        };
        move({
          ...motion,
          motion,
          rpm: 2145,
          flapsActual: 0,
          gearActual: 0,
          aileronDeflection: roll,
          elevatorDeflection: pitch,
          rudderDeflection: 0,
        });
        instance.animate(motion);
        for (const [j, [name, at]] of (
          [
            ['PalmL', seat.leftGrip],
            ['PalmR', seat.rightGrip],
            ['FootL', seat.leftStep],
            ['FootR', seat.rightStep],
          ] as const
        ).entries()) {
          if (j === 1 && motion.greeting) continue;
          worst[j] = Math.max(worst[j]!, world(at).distanceTo(position(name)));
        }
        if (i > 0) step = Math.max(step, last.distanceTo(world(wrist)));
        last = world(wrist);
        if (i === 120) {
          const tip = seat.anchor.worldToLocal(position('Index3R'));
          const palm = seat.anchor.worldToLocal(position('PalmR'));
          high = tip.y - palm.y;
        }
      }
      expect(Math.max(...worst), key + ' missed a flight control').toBeLessThan(0.001);
      expect(high).toBeGreaterThan(0.025);
      expect(step).toBeLessThan(0.112);
      instance.root.removeFromParent();
    }
  },
);
