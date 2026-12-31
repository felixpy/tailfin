import { Color } from 'three/webgpu';
import { type V, type Yard, pt, tau } from './ship-fabrication';

const segments = 32;
const aft = 1485,
  bend = -1542;
const tube = 18,
  radius = 93;

export function returnLine(y: Yard, tubeAxis: V, tint: number, seats: readonly number[]) {
  const path: [number, number, number][] = [[bend, tube, 0.92]];
  for (const z of seats) {
    path.push(
      [z - 47, tube, 0.96],
      [z - 24, tube, 0.33],
      [z + 24, tube, 0.33],
      [z + 47, tube, 0.96],
    );
    if (z > 0) continue;
    const origin = tubeAxis.clone().add(pt(0, 0, z));
    y.alloy.revolve(
      0x7a8286,
      [
        [-26, 17, 0.35],
        [-25, 20, 0.43],
        [-23, 23, 0.81],
        [-19, 25],
        [-15, 25],
        [-13, 24, 0.58],
        [13, 24, 0.58],
        [15, 25],
        [19, 25],
        [23, 23, 0.81],
        [25, 20, 0.43],
        [26, 17, 0.35],
      ],
      segments,
      { origin },
    );
  }
  path.push([aft, tube, 0.84]);
  y.alloy.revolve(tint, path, segments, { origin: tubeAxis });
  const paint = new Color(tint);
  const steps = 10;
  const pipe = tubeAxis.clone().add(pt(0, 0, bend));
  for (let j = 0; j <= steps; j++) {
    const angle = ((1 - j / steps) * Math.PI) / 2;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const center = pipe.clone().add(pt(0, radius * (1 - c), -radius * s));
    for (let i = 0; i <= segments; i++) {
      const u = (i * tau) / segments;
      const normal = pt(Math.sin(u), -c * Math.cos(u), -s * Math.cos(u));
      const v = center.clone().addScaledVector(normal, tube);
      paint.setHex(tint).multiplyScalar(0.92 - 0.76 * s ** 6);
      const k = y.alloy.vertex(v, normal, paint, i / segments, j / steps);
      if (i && j) y.alloy.quad(k - segments - 2, k - segments - 1, k, k - 1);
    }
  }
}
