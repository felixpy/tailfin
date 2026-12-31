import * as T from 'three/webgpu';
import { bronze, enamel, pane, satin, seal, seat } from './board-lift-finish';
import type { Parts } from './shaft-parts';

export function landingGuard(p: Parts) {
  const width = 1.836,
    height = 2.411;
  for (const s of [-1, 1]) {
    const x = 1.328 * s;
    const sheet = new T.PlaneGeometry(width, height, 2, 2);
    const uv = sheet.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i);
      uv.setXY(i, Math.min(u, 1 - u) * width, Math.min(v, 1 - v) * height);
    }
    p.add(pane, sheet.rotateY((s * Math.PI) / 2).translate(x, 1.2935, 8.621));
    for (const z of [7.661, 9.581]) {
      const face = z < 8 ? 1 : -1;
      p.block(enamel, [1.311 * s, 1.282, z], [0.085, 2.564, 0.101], 0.016);
      p.block(seal, [x, 1.294, z + face * 0.051], [0.029, 2.433, 0.026], 0.005);
      p.block(bronze, [s * 1.354, 1.301, z], [0.012, 2.36, 0.029], 0.004);
      p.block(seat, [s * 1.306, 0.056, z], [0.139, 0.111, 0.114], 0.013);
      p.block(satin, [s * 1.311, 0.115, z], [0.113, 0.015, 0.105], 0.005);
    }

    p.block(seat, [x, 0.041, 8.621], [0.074, 0.082, 1.856], 0.007);
    p.block(bronze, [x, 0.083, 8.621], [0.069, 0.018, 1.848], 0.004);
    p.block(seal, [x, 0.093, 8.621], [0.031, 0.011, 1.847], 0.002);
    p.block(enamel, [x, 2.527, 8.621], [0.078, 0.091, 1.941], 0.015);
    p.block(bronze, [x, 2.485, 8.621], [0.051, 0.022, 1.841], 0.004);
    p.block(seal, [x, 2.476, 8.621], [0.033, 0.014, 1.849], 0.002);
    for (const h of [0.922, 0.948]) {
      p.block(satin, [x, h, 8.621], [0.011, 0.005, 1.854]);
    }
    for (const z of [7.822, 9.352]) {
      for (const y of [0.132, 2.435]) {
        const foot = y < 1 ? 0.014 : -0.014;
        p.block(seat, [x, y - foot, z], [0.028, 0.102, 0.074], 0.011);
        const pin = (d: number): T.Vector3Tuple => [s * d, y, z];
        p.pin(seal, pin(1.311), pin(1.344), 0.032, 20);
        p.pin(bronze, pin(1.344), pin(1.351), 0.03, 20, 0.025);
        p.pin(seat, pin(1.35), pin(1.353), 0.009, 6);
      }
    }
  }
}
