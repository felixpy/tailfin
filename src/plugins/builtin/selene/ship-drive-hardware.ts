import { Color } from 'three/webgpu';
import { polar, tau, type Paint, type Yard } from './ship-fabrication';

export const carbon = 0x181d23,
  graphite = 0x393e43,
  pearl = 0xeeeee8,
  titanium = 0xbca888,
  nickel = 0xb2b9bc;
export const rim = 192;

type Profile = readonly (readonly [z: number, radius: number, exposure?: number])[];

export function turn(
  shell: Yard['alloy'],
  tint: Paint,
  section: Profile,
  steps = rim,
  angle = 0,
  span = tau,
  edgeExposure = 1,
) {
  const color = new Color(tint);
  const ring = steps + 1;
  for (let j = 0; j < section.length; j++) {
    const [z, r, light = 1] = section[j]!;
    const [a, ra] = section[Math.max(0, j - 1)]!;
    const [b, rb] = section[Math.min(section.length - 1, j + 1)]!;
    const shade = color.clone().multiplyScalar(light);
    const edge = shade.clone().multiplyScalar(edgeExposure);
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const theta = angle + u * span;
      const n = polar(theta, b - a, ra - rb).normalize();
      const id = shell.vertex(
        polar(theta, r, z),
        n,
        i === 0 || i === steps ? edge : shade,
        u,
        j / (section.length - 1),
      );
      if (i && j) shell.quad(id - ring - 1, id - ring, id, id - 1);
    }
  }
}
