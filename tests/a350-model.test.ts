import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { bindAirbusControls } from '@/aircraft/models/a350/animation';
import type { AircraftRigUpdateInput } from '@/aircraft/runtime';
import { loadTestModel } from './glb';

const input: AircraftRigUpdateInput = {
  dt: 0,
  elapsed: 0,
  weather: 'sky-clear',
  cameraMode: 'chase',
  rpm: 0,
  throttle: 0,
  flapsActual: 0,
  aileronDeflection: 0,
  elevatorDeflection: 0,
  rudderDeflection: 0,
  gearActual: 1,
};

async function rigged(bind = true) {
  const scene = await loadTestModel('a350-1000');
  scene.updateMatrixWorld(true);
  const update = bind ? bindAirbusControls(scene) : () => {};
  const pose = (patch: Partial<AircraftRigUpdateInput>) => {
    update({ ...input, ...patch });
    scene.updateMatrixWorld(true);
  };
  const box = (match: (name: string) => boolean) => {
    const bounds = new THREE.Box3();
    scene.traverse((node) => {
      if (node instanceof THREE.Mesh && match(node.name)) bounds.expandByObject(node, true);
    });
    expect(bounds.isEmpty()).toBe(false);
    return bounds;
  };
  const center = (match: (name: string) => boolean) => box(match).getCenter(new THREE.Vector3());
  return { scene, pose, box, center };
}

it('ships every control clip and the Tailfin nodes', { timeout: 20_000 }, async () => {
  const { scene } = await rigged();
  const clips = scene.animations.map((clip) => clip.name);
  for (const name of ['aileron', 'elevator', 'rudder', 'flaps', 'gear', 'fan_spin.1', 'fan_spin.3'])
    expect(clips).toContain(name);
  const port = scene.getObjectByName('NavLight_Port')!;
  const stbd = scene.getObjectByName('NavLight_Stbd')!;
  expect(port.position.x).toBeLessThan(-30);
  expect(stbd.position.x).toBeGreaterThan(30);
  expect(scene.getObjectByName('Rotor_L')!.position.x).toBeLessThan(0);
  expect(scene.getObjectByName('Rotor_R')!.position.x).toBeGreaterThan(0);
});

it(
  'stands on the contact plane parked, extends its struts in flight, stows the gear and retraces the same pose',
  { timeout: 20_000 },
  async () => {
    const tyres = (name: string) => name.startsWith('tyres');
    // As modelled (parked strut compression) the tyres touch Tailfin's contact plane.
    expect((await rigged(false)).box(tyres).min.y).toBeCloseTo(-6.22, 2);
    const { pose, box } = await rigged();
    // Tailfin has no ground state: the struts hang fully extended, as airborne.
    pose({ gearActual: 1 });
    const hanging = box(tyres).min.y;
    expect(hanging).toBeLessThan(-6.22);
    expect(hanging).toBeGreaterThan(-6.22 - 0.6);
    pose({ gearActual: 0 });
    const stowed = box(tyres).min.y;
    expect(stowed).toBeGreaterThan(-6.22 + 2);
    pose({ gearActual: 0.5 });
    const midway = box(tyres).min.y;
    expect(midway).toBeGreaterThan(hanging);
    expect(midway).toBeLessThan(stowed);
    pose({ gearActual: 1 });
    pose({ gearActual: 0.5 });
    expect(box(tyres).min.y).toBeCloseTo(midway, 6);
  },
);

it('moves the surfaces with Tailfin signs', { timeout: 20_000 }, async () => {
  const { pose, center } = await rigged();
  // Aileron meshes sit outboard on each wing; Tailfin's +X is starboard.
  const aileron = (side: number) => (name: string) =>
    name.startsWith('aileron') && Math.sign(center((n) => n === name).x) === side;
  pose({});
  const rest = { port: center(aileron(-1)), stbd: center(aileron(1)) };
  const elevator = center((n) => n.startsWith('elevator'));
  const rudder = center((n) => n === 'rudder');
  const flaps = center((n) => /^flap\d+$/.test(n));
  pose({ aileronDeflection: 1, elevatorDeflection: 1, rudderDeflection: 1, flapsActual: 1 });
  // Roll right: right trailing edge up, left down.
  expect(center(aileron(-1)).y).toBeLessThan(rest.port.y);
  expect(center(aileron(1)).y).toBeGreaterThan(rest.stbd.y);
  // Nose up: elevator trailing edge up. Nose right: rudder trailing edge to starboard.
  expect(center((n) => n.startsWith('elevator')).y).toBeGreaterThan(elevator.y);
  expect(center((n) => n === 'rudder').x).toBeGreaterThan(rudder.x);
  // Flaps extend aft and down.
  const deployed = center((n) => /^flap\d+$/.test(n));
  expect(deployed.z).toBeGreaterThan(flaps.z);
  expect(deployed.y).toBeLessThan(flaps.y);
});
