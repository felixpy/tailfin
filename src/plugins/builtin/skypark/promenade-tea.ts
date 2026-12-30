import * as T from 'three/webgpu';
import { lathed, type Kit, type Stock } from './promenade-furniture-kit';

export const ledge = { x: 2.23, z: 1.155, top: 0.597 };
export const coffeeCup = { x: 2.156, z: 1.096, radius: 0.043 };
export const brewCup = { x: 0.59, z: 0.555, top: 1.226 };
export const serviette = { x: 2.246, z: 1.278, yaw: -0.184, width: 0.219, depth: 0.104 };
export const teaspoon = {
  x: serviette.x + 0.002,
  z: serviette.z - 0.008,
  yaw: serviette.yaw + Math.PI + 0.151,
  h: ledge.top + 0.00595,
};
const mirror: Stock = [0xc9c4af, 0.189, 0.81];
const linen: Stock = [0x3b5e55, 0.81, 0.012, 2];
const hem: Stock = [0xd9b377, 0.64, 0.045, 2];

function spoon(b: Kit) {
  const { x, h, z, yaw } = teaspoon;
  const lay = (shape: T.BufferGeometry) => b.add(mirror, shape.rotateY(yaw).translate(x, h, z));
  const bowl = lathed(
    [
      [0, 0],
      [0.005, 0.00014],
      [0.009, 0.00127],
      [0.013, 0.0036],
      [0.015, 0.00596],
      [0.0155, 0.00676],
      [0.0155, 0.00716],
      [0.01496, 0.00731],
      [0.0134, 0.00557],
      [0.0103, 0.00335],
      [0.007, 0.002],
      [0.003, 0.00121],
      [0, 0.0011],
    ],
    42,
  );
  lay(bowl.scale(1.39, 1, 1).translate(-0.061, 0, 0));
  const stem = new T.CylinderGeometry(0.004, 0.004, 0.119, 14, 22);
  const p = stem.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / 0.119 + 0.5;
    const { smoothstep } = T.MathUtils;
    const flare = 0.735 + 0.987 * smoothstep(t, 0.36, 0.89) - 0.83 * smoothstep(t, 0.923, 1);
    const shoulder = smoothstep(t, 0, 0.039);
    const drop = 0.00463 + shoulder * 0.00169 - smoothstep(t, 0.13, 0.95) * 0.00529;
    p.setXYZ(
      i,
      -0.0419 + t * 0.119,
      drop - p.getX(i) * (0.126 + 0.128 * shoulder),
      p.getZ(i) * flare,
    );
  }
  stem.computeVertexNormals();
  lay(stem);
}

export function coffeePlace(b: Kit) {
  const { x, z, width, depth, yaw } = serviette;
  const top = ledge.top;
  const at = (dx: number, dy: number, dz: number): [number, number, number] => [
    x + dx * Math.cos(yaw) + dz * Math.sin(yaw),
    top + dy,
    z + dz * Math.cos(yaw) - dx * Math.sin(yaw),
  ];
  b.block(linen, at(-0.001, 0.0016, 0.0012), [width, 0.0032, depth], 0.0014, 0, yaw + 0.009);
  b.block(linen, at(0, 0.0045, 0), [width, 0.0029, depth], 0.00132, 0, yaw);
  for (const dx of [-0.098, -0.094, 0.094, 0.098]) {
    b.block(hem, at(dx, 0.00612, 0), [0.00093, 0.00046, depth - 0.0032], 0.0002, 0, yaw);
  }
  spoon(b);
}
