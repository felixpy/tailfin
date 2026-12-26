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

function trailingEdge(surface: THREE.Object3D) {
  const axis = surface.name.startsWith('JetYaw') ? 'y' : 'x';
  const position = (mesh: THREE.Mesh, index: number) =>
    mesh.getVertexPosition(index, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
  const vertices = meshes(surface).flatMap((mesh) => {
    const length = mesh.geometry.getAttribute('position').count;
    return Array.from({ length }, (_, index) => ({ mesh, index, rest: position(mesh, index) }));
  });
  const span = vertices.map((v) => v.rest[axis]);
  const middle = (Math.min(...span) + Math.max(...span)) / 2;
  const nearest = Math.min(...span.map((s) => Math.abs(s - middle)));
  const { mesh, index, rest } = vertices
    .filter((v) => Math.abs(v.rest[axis] - middle) <= nearest + 0.01)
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
    const edges = (match: RegExp, count: number) => {
      const parts: THREE.Object3D[] = [];
      scene.traverse((node) => {
        if (match.test(node.name)) parts.push(node);
      });
      expect(parts, match.source).toHaveLength(count);
      return parts.map(trailingEdge);
    };

    const ailerons = edges(/^JetRoll[LR]\d+$/, 4);
    const elevators = edges(/^JetPitch[LR]\d*$/, id === 'an-225' ? 4 : 2);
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
