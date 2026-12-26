import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { AIRCRAFT_MODULES } from '@/aircraft/registry';
import type { AircraftRigUpdateInput } from '@/aircraft/runtime';
import { loadTestModel } from './glb';
import { meshes } from './mesh-clearance';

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

function trailingEdge(surface: THREE.Object3D, fraction: number) {
  const axis = surface.name.startsWith('JetYaw') ? 'y' : 'x';
  const position = (mesh: THREE.Mesh, index: number) =>
    mesh.getVertexPosition(index, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
  const vertices = meshes(surface).flatMap((mesh) => {
    const length = mesh.geometry.getAttribute('position').count;
    return Array.from({ length }, (_, index) => {
      const rest = position(mesh, index);
      return { mesh, index, rest, span: Math.abs(rest[axis]) };
    });
  });
  const span = vertices.map((v) => v.span);
  const station = THREE.MathUtils.lerp(Math.min(...span), Math.max(...span), fraction);
  const nearest = Math.min(...span.map((s) => Math.abs(s - station)));
  const { mesh, index, rest } = vertices
    .filter((v) => Math.abs(v.span - station) <= nearest + 0.01)
    .reduce((a, b) => (a.rest.z > b.rest.z ? a : b));
  return { name: surface.name, rest, delta: () => position(mesh, index).sub(rest) };
}

it.each(['a350-1000', 'c-17', 'an-225'] as const)(
  'moves the %s trailing edges with the flight controls and returns them to neutral',
  { timeout: 20_000 },
  async (id) => {
    const scene = await loadTestModel(id);
    scene.updateMatrixWorld(true);
    const update = AIRCRAFT_MODULES[id].bindControls(scene);
    const pose = (patch: Partial<AircraftRigUpdateInput>) => {
      update({ ...input, ...patch });
      scene.updateMatrixWorld(true);
    };
    const edges = (match: RegExp, count: number, stations = [0.5]) => {
      const parts: THREE.Object3D[] = [];
      scene.traverse((node) => {
        if (match.test(node.name)) parts.push(node);
      });
      expect(parts, match.source).toHaveLength(count);
      return parts.flatMap((part) => stations.map((s) => trailingEdge(part, s)));
    };

    const ailerons = edges(/^JetRoll[LR]\d+$/, 4);
    const elevators = edges(/^JetPitch[LR]\d*$/, id === 'an-225' ? 4 : 2, [0.5, 0.9]);
    const rudders = edges(/^JetYaw(?:[LR]\d+)?$/, id === 'an-225' ? 4 : 1);
    const flaps = edges(/^JetFlap[LR]\d+$/, id === 'an-225' ? 6 : 4);

    for (const sign of [1, -1]) {
      pose({ aileronDeflection: sign });
      for (const { name, rest, delta } of ailerons)
        expect(delta().y * sign * Math.sign(rest.x), name).toBeGreaterThan(0.01);
      pose({ elevatorDeflection: sign });
      for (const { name, delta } of elevators) expect(delta().y * sign, name).toBeGreaterThan(0.01);
      pose({ rudderDeflection: sign * 0.65 });
      for (const { name, delta } of rudders)
        expect.soft(delta().x * sign, `${name} at ${sign * 0.65}`).toBeGreaterThan(0.01);
      pose({});
      for (const { name, delta } of [...ailerons, ...elevators, ...rudders])
        expect(delta().length(), name).toBeLessThan(1e-6);
    }

    pose({ flapsActual: 0.5 });
    const halfway = flaps.map(({ delta }) => delta().y);
    pose({ flapsActual: 1 });
    for (const [i, { name, delta }] of flaps.entries()) {
      expect(halfway[i], name).toBeLessThan(-0.01);
      expect(delta().y, name).toBeLessThan(halfway[i]!);
    }
    pose({});
    for (const { name, delta } of flaps) expect(delta().length(), name).toBeLessThan(1e-6);
  },
);

it('extends both A350 flap sections aft at half and full travel', async () => {
  const scene = await loadTestModel('a350-1000');
  scene.updateMatrixWorld(true);
  const update = AIRCRAFT_MODULES['a350-1000'].bindControls(scene);
  const flaps = ['L1', 'L2', 'R1', 'R2'].map((id) =>
    trailingEdge(scene.getObjectByName('JetFlap' + id)!, 0.5),
  );
  for (const flapsActual of [0.5, 1]) {
    update({ ...input, flapsActual });
    scene.updateMatrixWorld(true);
    for (const { name, delta } of flaps) expect(delta().z, name).toBeGreaterThan(0.01);
  }
});
