import * as THREE from 'three/webgpu';
import type { VehiclePose } from '@/plugins/sdk';
import { fanAngle, fans, orbit, rotorRadius } from './nadir-ducts';
import { polar, turn, type Frame } from './nadir-frame';
import type { ShipContext } from './spec';

export { fanAngle, fans, orbit, rotorRadius, sector } from './nadir-ducts';

export function turbines({ bag }: ShipContext, frame: Frame, exterior: THREE.Group) {
  const shape = bag.track(new THREE.BufferGeometry());
  const positions: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const chord = [
    [-1, 0],
    [-0.86, -0.59],
    [-0.32, -1],
    [0.42, -0.52],
    [1, 0],
    [0.44, 0.38],
    [-0.3, 0.5],
    [-0.9, 0.34],
  ] as const;
  const width = chord.length;
  const bladeCount = 15;
  for (let blade = 0; blade < bladeCount; blade++) {
    const root = positions.length / 3;
    for (let row = 0; row <= 8; row++) {
      const t = row / 8;
      const r = 29 + (rotorRadius - 29) * t;
      for (let j = 0; j < width; j++) {
        const [u, d] = chord[j]!;
        const a = (turn * blade) / bladeCount + 0.31 * t * t + u * (0.178 - 0.068 * t);
        const h = u * (9.1 - 4 * t) + d * (2.41 - 1.57 * t) - 1.9 * (1 - u * u);
        const i = positions.length / 3;
        positions.push(r * Math.sin(a), h, -r * Math.cos(a));
        uv.push(t, u * 0.5 + 0.5);
        const shade =
          (j === 0 ? 0.96 : j === 1 ? 0.84 : j === 4 ? 0.16 : 0.55 - 0.31 * t) *
          (row === 8 ? 0.57 : 1);
        colors.push(shade, shade, shade);
        if (row) {
          const n = root + row * width + ((j + 1) % width);
          indices.push(i - width, i, n, i - width, n, n - width);
        }
      }
    }
    const tip = root + 8 * width;
    for (let j = 1; j < width - 1; j++) indices.push(tip, tip + j + 1, tip + j);
  }
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  const blades = bag.track(new THREE.InstancedMesh(shape, frame.paint.silver, 2 * fans));
  blades.name = 'Lift fans';
  blades.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  blades.receiveShadow = true;
  const centers = Array.from({ length: 2 * fans }, (_, i) =>
    polar(fanAngle(i % fans), [orbit, i < fans ? 754 : 908]),
  );
  const matrix = new THREE.Matrix4();
  const reverse = new THREE.Matrix4().makeRotationX(Math.PI);
  function spin(phase: number) {
    centers.forEach((at, i) => {
      const upper = i >= fans;
      matrix.makeRotationY((upper ? -phase : phase) + i * 0.371);
      if (upper) matrix.multiply(reverse);
      blades.setMatrixAt(i, matrix.setPosition(at));
    });
    blades.instanceMatrix.needsUpdate = true;
  }
  spin(0);
  exterior.add(blades);
  let phase = 0;
  return ({ dt, throttle }: VehiclePose) => {
    if (dt === 0 || !exterior.visible) return;
    phase = (phase + Math.min(0.12, dt) * (0.27 + 0.91 * throttle)) % turn;
    spin(phase);
  };
}
